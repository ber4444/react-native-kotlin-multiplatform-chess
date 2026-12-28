# Third-party notices

The project's own code is GPL-3.0 (see [LICENSE](LICENSE)). These files come from other projects and
keep their own licences. Libraries that npm and Gradle resolve at build time aren't vendored here, and
each is distributed under its own licence.

## Stockfish

- `my-app/modules/stockfish/android/src/main/jniLibs/*/libstockfish.so`: Stockfish 17 executables for
  Android, built with 16 KB page alignment. Source: <https://github.com/official-stockfish/Stockfish/tree/sf_17>
- `my-app/public/stockfish-18-lite-single.{js,wasm}`: Stockfish.js 18, © 2026 Chess.com, LLC. Source:
  <https://github.com/nmrugg/stockfish.js>

- iOS: [ChessKitEngine](https://github.com/chesskit-app/chesskit-engine) 0.7.0 (MIT), a Swift package that
  contains Stockfish 17 and [Leela Chess Zero](https://github.com/LeelaChessZero/lc0) (GPL-3.0; not used
  here). `npm run prepare:assets` adds Stockfish 17's networks, `nn-1111cefa1111.nnue` and
  `nn-37f18f62d772.nnue`, from <https://tests.stockfishchess.org/nns>.

Stockfish is GPL-3.0, by the Stockfish developers. The desktop app runs the copy of Stockfish installed on
the computer, or the bundled Stockfish.js if there is none.

## 2D chess pieces

The piece paths that `npm run prepare:assets` generates, and the app icons drawn from them, are Colin
M.L. Burnett's set from [Wikimedia Commons](https://commons.wikimedia.org/wiki/Category:SVG_chess_pieces),
used here under the GPL (version 2 or later). The "no winner" symbol is a Google Material icon
(Apache-2.0).

## 3D chess model

`my-app/assets/3d/chess.glb` and `my-app/public/chess.glb` come from compose-multiplatform-chess, whose
[notices](https://github.com/ber4444/compose-multiplatform-chess/blob/main/THIRD_PARTY_NOTICES.md)
record the model's origin and licence status.

## Papermill environment maps

`my-app/assets/3d/papermill_*.ktx` and `my-app/public/papermill_*` light the 3D scene and draw its
background. They also come from compose-multiplatform-chess.

## Filament

The web build loads `filament.js` 1.53.4 (Apache-2.0, <https://github.com/google/filament>) from unpkg
at runtime. The native apps use it through
[React Native Filament](https://github.com/margelo/react-native-filament) (MIT).
