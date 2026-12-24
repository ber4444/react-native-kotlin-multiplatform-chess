// Locates the compose-multiplatform-chess checkout that the asset scripts read from:
// COMPOSE_CHESS_PATH if set, otherwise a clone next to this repository.
const fs = require('fs');
const path = require('path');

const composeRoot = path.resolve(
  process.env.COMPOSE_CHESS_PATH || path.join(__dirname, '../../../compose-multiplatform-chess'),
);

if (!fs.existsSync(composeRoot)) {
  throw new Error(
    `No compose-multiplatform-chess checkout at ${composeRoot}. `
    + 'Clone it next to this repository, or set COMPOSE_CHESS_PATH.',
  );
}

module.exports = composeRoot;
