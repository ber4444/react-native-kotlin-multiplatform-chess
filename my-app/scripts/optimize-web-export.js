// Shrinks the exported web build (dist-web/) for hosting. Used by scripts/deploy-web.sh.
//
// The 3D assets are most of a first visit's download, and only the copies in the export are
// touched: Electron and the native apps keep the originals.
//   - chess.glb: PNG textures become JPEG. They are all opaque, and JPEG is part of core glTF, so
//     both web renderers can read it.
//   - *.hdr: halved. One is a blurred backdrop, the other only feeds the lighting.
//   - everything compressible gets .br and .gz siblings, which Caddy serves as they are.
//
// Run: node scripts/optimize-web-export.js [dist-web]

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { promisify } = require('util');

const { NodeIO } = require('@gltf-transform/core');
const sharp = require('sharp');

const brotli = promisify(zlib.brotliCompress);
const gzip = promisify(zlib.gzip);

const DIST = path.resolve(process.argv[2] ?? path.join(__dirname, '../dist-web'));
const COMPRESSIBLE = new Set([
  '.html', '.js', '.css', '.json', '.svg', '.wasm', '.glb', '.hdr', '.ktx', '.ico', '.txt', '.ttf',
]);

async function shrinkGlb(file) {
  const io = new NodeIO();
  const document = await io.read(file);
  const normalMaps = new Set(document.getRoot().listMaterials().map((m) => m.getNormalTexture()));
  for (const texture of document.getRoot().listTextures()) {
    if (texture.getMimeType() !== 'image/png') continue;
    const image = sharp(Buffer.from(texture.getImage()));
    if (!(await image.stats()).isOpaque) continue;
    // 4:4:4, because normal and metallic-roughness maps keep separate data in each channel.
    const jpeg = await image
      .removeAlpha()
      // Compression noise in a normal map shows up as grain in the board's reflections.
      .jpeg({ quality: normalMaps.has(texture) ? 97 : 90, chromaSubsampling: '4:4:4', mozjpeg: true })
      .toBuffer();
    texture.setImage(new Uint8Array(jpeg)).setMimeType('image/jpeg');
  }
  await io.write(file, document);
}

/** Decodes a run-length encoded Radiance file into RGBE bytes. */
function decodeHdr(data) {
  const header = data.toString('latin1', 0, 4096).match(/^#\?RADIANCE\n[\s\S]*?\n\n-Y (\d+) \+X (\d+)\n/);
  if (!header) throw new Error('Unsupported HDR header');
  const height = Number(header[1]);
  const width = Number(header[2]);
  const pixels = Buffer.alloc(width * height * 4);
  let at = header[0].length;
  for (let y = 0; y < height; y++) {
    if (data[at] !== 2 || data[at + 1] !== 2) throw new Error('Expected run-length encoded HDR');
    at += 4;
    for (let channel = 0; channel < 4; channel++) {
      for (let x = 0; x < width;) {
        const count = data[at++];
        const isRun = count > 128;
        const length = isRun ? count - 128 : count;
        for (let i = 0; i < length; i++, x++) {
          pixels[(y * width + x) * 4 + channel] = isRun ? data[at] : data[at + i];
        }
        at += isRun ? 1 : length;
      }
    }
  }
  return { width, height, pixels };
}

function halveHdr(file) {
  const source = decodeHdr(fs.readFileSync(file));
  const width = source.width / 2;
  const height = source.height / 2;
  const out = Buffer.alloc(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const rgb = [0, 0, 0];
      for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
        const p = ((y * 2 + dy) * source.width + x * 2 + dx) * 4;
        const scale = source.pixels[p + 3] ? 2 ** (source.pixels[p + 3] - 136) : 0;
        for (let c = 0; c < 3; c++) rgb[c] += (source.pixels[p + c] * scale) / 4;
      }
      const peak = Math.max(...rgb);
      if (peak < 1e-32) continue;
      const exponent = Math.floor(Math.log2(peak)) + 1;
      const o = (y * width + x) * 4;
      for (let c = 0; c < 3; c++) out[o + c] = Math.min(255, Math.round(rgb[c] * 2 ** (8 - exponent)));
      out[o + 3] = exponent + 128;
    }
  }
  // Written without run-length encoding: readers accept it, and brotli packs it better. A first
  // pixel that looks like a run-length marker would be misread.
  if (out[0] === 2 && out[1] === 2 && out[2] < 128) throw new Error('Ambiguous first HDR pixel');
  const header = `#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y ${height} +X ${width}\n`;
  fs.writeFileSync(file, Buffer.concat([Buffer.from(header, 'latin1'), out]));
}

async function compress(file) {
  const data = fs.readFileSync(file);
  const [br, gz] = await Promise.all([
    brotli(data, { params: { [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length } }),
    gzip(data, { level: 9 }),
  ]);
  if (br.length < data.length) fs.writeFileSync(`${file}.br`, br);
  if (gz.length < data.length) fs.writeFileSync(`${file}.gz`, gz);
  return [path.relative(DIST, file), data.length, br.length];
}

async function main() {
  // The export starts from an empty folder, so sidecars mean this copy was already processed.
  if (fs.existsSync(path.join(DIST, 'index.html.br'))) {
    throw new Error(`${DIST} is already optimized; run npm run build:web first`);
  }
  await shrinkGlb(path.join(DIST, 'chess.glb'));
  halveHdr(path.join(DIST, 'papermill_ibl.hdr'));
  halveHdr(path.join(DIST, 'papermill_skybox.hdr'));

  const files = fs
    .readdirSync(DIST, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && COMPRESSIBLE.has(path.extname(entry.name)))
    .map((entry) => path.join(entry.parentPath, entry.name));
  const sizes = await Promise.all(files.map(compress));
  for (const [name, raw, br] of sizes.filter(([, raw]) => raw > 50_000)) {
    console.log(`${name}: ${Math.round(raw / 1000)} KB, ${Math.round(br / 1000)} KB as brotli`);
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
