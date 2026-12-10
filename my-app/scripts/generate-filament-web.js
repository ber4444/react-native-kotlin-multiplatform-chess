// Generate the RN web Filament glue and copy its runtime assets from the Compose source.
// Compose's Filament Wasm implementation remains the renderer source of truth.
const fs = require('fs');
const path = require('path');

const composeRoot = process.env.COMPOSE_CHESS_PATH;
if (!composeRoot) throw new Error('COMPOSE_CHESS_PATH must point to compose-multiplatform-chess');

const rendererSource = path.join(
  composeRoot,
  'app/src/wasmJsMain/kotlin/com/example/myapplication/board3d/FilamentWasmChessRenderer.kt',
);
const conventionsSource = path.join(
  composeRoot,
  'chess-core/src/commonMain/kotlin/com/example/myapplication/board3d/ChessSetMeshNames.kt',
);
const output = path.resolve(__dirname, '../src/components/chess/board-renderer/filament-web-renderer.generated.ts');
const publicDir = path.resolve(__dirname, '../public');
const kotlin = fs.readFileSync(rendererSource, 'utf8');
const conventions = fs.readFileSync(conventionsSource, 'utf8');
const tripleQuote = '"'.repeat(3);
const match = new RegExp('internal val CHESS3D_FILAMENT_JS = ' + tripleQuote + '\\n([\\s\\S]*?)\\n' + tripleQuote).exec(kotlin);
if (!match) throw new Error('Could not find CHESS3D_FILAMENT_JS in Compose renderer source');

let glue = match[1];
const replacements = [
  [/\$\{ChessSetConventions\.PIECE_SCALE\}/g, '0.5'],
  [/\$\{ChessSetConventions\.MAX_PIECES\}/g, '32'],
  [/\$\{ChessSetConventions\.MAX_HIGHLIGHTS\}/g, '4'],
  [/\$\{ChessSetConventions\.HIGHLIGHT_NODE_NAMES\.joinToString\(prefix = "\[", postfix = "\]"\) \{ "'" + it + "'" \}\}/g,
    "['Highlight', 'HighlightGood', 'HighlightInaccurate', 'HighlightBad']"],
  [/\$\{ChessSetConventions\.KIND_NAMES\.joinToString\(", "\) \{ "'\$it'" \}\}/g,
    "['king', 'queen', 'rook', 'bishop', 'knight', 'pawn']"],
  [/\$\{ChessSetConventions\.IBL_ASSET\}/g, 'papermill_ibl.ktx'],
  [/\$\{ChessSetConventions\.IBL_INTENSITY\}/g, '30000'],
  [/\$\{ChessSetConventions\.SKYBOX_ASSET_BLURRED\}/g, 'papermill_skybox_blurred.ktx'],
  [/\$\{ChessSetConventions\.GLB_ASSET\}/g, 'chess.glb'],
];
for (const [pattern, value] of replacements) glue = glue.replace(pattern, value);
glue = glue.replace('Filament.Camera${\'$\'}Fov.VERTICAL', 'Filament.Camera$Fov.VERTICAL');
glue = glue.replace(/^const HIGHLIGHT_NODE_NAMES = .*$/m, "const HIGHLIGHT_NODE_NAMES = ['Highlight', 'HighlightGood', 'HighlightInaccurate', 'HighlightBad'];");
glue = glue.replace(/^const KIND_NAMES = .*$/m, "const KIND_NAMES = ['king', 'queen', 'rook', 'bishop', 'knight', 'pawn'];");
if (/\$\{ChessSetConventions\.|\$\{'\$'\}/.test(glue)) {
  throw new Error('Unresolved Compose interpolation in generated Filament renderer');
}

const highlightLine = /HIGHLIGHT_NODE_NAMES: List<String> =\s*listOf\(([^)]*)\)/.exec(conventions)?.[1] ?? '';
for (const node of ['Highlight', 'HighlightGood', 'HighlightInaccurate', 'HighlightBad']) {
  if (!highlightLine.includes('"'+node+'"')) throw new Error('Compose highlight convention changed: ' + node);
}
const generated = '// AUTO-GENERATED from Compose Filament Wasm renderer; do not edit.\n'
  + 'export const CHESS3D_FILAMENT_JS = ' + JSON.stringify(glue) + ';\n';
fs.writeFileSync(output, generated);

for (const file of ['papermill_ibl.ktx', 'papermill_skybox_blurred.ktx']) {
  const source = path.join(composeRoot, 'app/src/wasmJsMain/resources', file);
  if (!fs.existsSync(source)) throw new Error('Missing Compose Filament web asset: ' + source);
  fs.copyFileSync(source, path.join(publicDir, file));
}
console.log('Generated Filament Web renderer and copied KTX assets.');
