// Copies Stockfish 17's neural networks into the iOS module (modules/stockfish/ios), from the
// Compose app's iOS target. ChessKitEngine doesn't ship them, and at 78 MB they are not committed.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const composeRoot = require('./compose-root');

const NETWORKS = ['nn-1111cefa1111.nnue', 'nn-37f18f62d772.nnue'];
const sourceDir = path.join(composeRoot, 'iosApp/iosApp/Resources');
const outputDir = path.resolve(__dirname, '../modules/stockfish/ios/Resources');

fs.mkdirSync(outputDir, { recursive: true });
for (const name of NETWORKS) {
  const data = fs.readFileSync(path.join(sourceDir, name));
  // Stockfish names a network after its checksum. It exits, and the app with it, on a bad one.
  const checksum = crypto.createHash('sha256').update(data).digest('hex').slice(0, 12);
  if (name !== `nn-${checksum}.nnue`) throw new Error(`${name} in ${sourceDir} is damaged`);
  fs.writeFileSync(path.join(outputDir, name), data);
}
console.log('Copied the Stockfish networks for iOS.');
