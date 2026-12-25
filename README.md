# React Native + Kotlin Multiplatform Chess

[![CI](https://github.com/ber4444/react-native-kotlin-multiplatform-chess/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/ber4444/react-native-kotlin-multiplatform-chess/actions/workflows/ci.yml)
[![CodeQL](https://github.com/ber4444/react-native-kotlin-multiplatform-chess/actions/workflows/codeql.yml/badge.svg?branch=main)](https://github.com/ber4444/react-native-kotlin-multiplatform-chess/actions/workflows/codeql.yml)
[![License: GPL-3.0](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](LICENSE)

A cross-platform 3D chess app: a React Native shell (Expo SDK 57, React Native 0.86, Fabric) with all
game logic in Kotlin, compiled to JavaScript. It runs on iOS and Android natively, on the web through
React Native Web, and on desktop (Linux, macOS, Windows) in Electron.

**Play it in the browser: [react-native-chess-web.fly.dev](https://react-native-chess-web.fly.dev).**
[Benchmarks](docs/benchmarks.md) compare it with the Compose Multiplatform version on Android, iOS, desktop and web.

It is a port of [compose-multiplatform-chess](https://github.com/ber4444/compose-multiplatform-chess),
and consumes that repository's published `io.github.ber4444:chess-core` artifact and
`@ber4444/chess-three-renderer` package, so no Kotlin is duplicated between the two.

![The 3D board in the web app](docs/images/web-3d.jpg)

| iOS | Android | Web, 2D board |
| :-: | :-: | :-: |
| <img src="docs/images/ios-3d.jpg" height="360" alt="The 3D board on an iPhone"> | <img src="docs/images/android-3d.jpg" height="360" alt="The 3D board on Android, with the camera orbited"> | <img src="docs/images/web-2d.jpg" width="420" alt="The 2D board in dark mode, showing a pawn's legal moves"> |

I wrote about how it was built in
[Building a 3D game in React Native + Kotlin Multiplatform](https://medium.com/@gabor.berenyi.california/building-a-3d-game-in-react-native-kotlin-multiplatform-526b3c2ddb6a).

## Engineering highlights

- **One tested core, no rewritten logic.** Rules, notation, camera math and tap picking are Kotlin,
  consumed as a versioned package. The TypeScript types are generated from the Kotlin API, so the two
  can't drift apart.
- **Real-time 3D on every platform.** One Kotlin scene model drives Metal, Vulkan / OpenGL ES and WebGL
  through interchangeable renderers.
- **Native code where it pays off.** Stockfish runs on Android through a Kotlin Expo module, and on
  desktop through an Electron bridge.
- **It degrades instead of breaking.** Without Stockfish the Kotlin CPU player takes over, and without
  WebGL the web and desktop game continues in 2D.
- **CI builds all of it**: Kotlin tests, type checks, lint, unit tests, and the web, iOS and Android
  apps.

## Features

- Every chess rule: legal-move highlighting, castling, en passant, promotion, and draws by
  threefold repetition, the fifty-move rule, insufficient material or agreement.
- A 2D board and a 3D board, switched with a toggle. The 3D board uses React Native Filament (Metal
  on iOS, Vulkan or OpenGL ES on Android), and on web and Electron a choice of Filament or Three.js.
- A Stockfish opponent on Electron and Android, and the Kotlin core's CPU player elsewhere
  ([#32](https://github.com/ber4444/react-native-kotlin-multiplatform-chess/issues/32),
  [#33](https://github.com/ber4444/react-native-kotlin-multiplatform-chess/issues/33)).

The Compose app has more than this port: saved games and History, hints, Settings, the Maia-3
opponent and the AI coach are not here.

[docs/architecture.md](docs/architecture.md) covers how it fits together: the system diagram, the
directory layout, the renderers, Stockfish per platform, and asset generation.

## Setup

You need Node.js 22+, JDK 21, Xcode for iOS, Android Studio for Android, and a clone of
[compose-multiplatform-chess](https://github.com/ber4444/compose-multiplatform-chess) next to this one
(or `COMPOSE_CHESS_PATH` set to where it is). For Stockfish on desktop, install it so that `stockfish`
is on your `PATH`, for example with `brew install stockfish`.

You also need a GitHub token with `read:packages`, because GitHub Packages requires authentication even
for public packages:

- for npm, export it as `CHESS_PACKAGES_TOKEN` before `npm install`;
- for Gradle, set `gpr.user` and `gpr.key` in `~/.gradle/gradle.properties`, or the `GITHUB_ACTOR`
  and `GITHUB_PACKAGES_TOKEN` environment variables.

```bash
cd my-app
npm install
npm run build:core       # Kotlin/JS bundles and types into src/generated/
npm run prepare:assets   # split glb, piece paths, Filament web assets
```

The last two generate files that aren't committed, so run them once after cloning.

```bash
npm run web             # browser
npm run build:desktop   # Electron (exports the web build, then launches it)
npm run deploy:web      # build, shrink and deploy the web app to Fly.io
npm run ios             # iOS development build
npm run android         # Android development build
```

`my-app/android/` and `my-app/ios/` are generated by `npx expo prebuild` and never committed.
[CLAUDE.md](CLAUDE.md) covers native configuration, local Expo modules, development builds, and the
test commands.

## CI

[`ci.yml`](.github/workflows/ci.yml) builds and checks every platform on pushes and pull requests to
`main`, and [`codeql.yml`](.github/workflows/codeql.yml) runs code scanning.

## Licence

GPL-3.0, like compose-multiplatform-chess. See [`LICENSE`](LICENSE), and
[`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md) for the bundled engine, artwork and 3D model.
