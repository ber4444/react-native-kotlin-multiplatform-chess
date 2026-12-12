# React Native + Kotlin Multiplatform Chess

A cross-platform 3D chess app: a **React Native** shell with **all game logic in Kotlin**
(compiled to JavaScript via Kotlin/JS), and platform-specific 3D rendering driven by one Kotlin scene model — **React Native Filament**
(Metal/Vulkan) on native, and a persisted **Filament / Three.js** choice (WebGL2 / WebGL) on
web and Electron.

Rebuilt from [compose-multiplatform-chess](https://github.com/ber4444/compose-multiplatform-chess):
the Compose UI is replaced by React Native components, the four original 3D renderers collapse to
two, and the chess engine/rules/scene-math stay Kotlin (no logic reimplemented in JS/TS). The chess
logic is **published as a Maven artifact** (`io.github.ber4444:chess-core`) from the source repo and
consumed here — there is **no duplicated Kotlin** between the two repos. The web renderer is also
published from that repo as `@ber4444/chess-three-renderer` on GitHub Packages; the RN app consumes
that package for the Three.js option while the Filament Web backend is generated from the
Compose Wasm renderer source. Native mobile rendering stays on Filament.

[Medium article](https://medium.com/@gabor.berenyi.california/building-a-3d-game-in-react-native-kotlin-multiplatform-526b3c2ddb6a)

## Why this design

- **One shell, five platforms.** iOS + Android run React Native natively (New Architecture /
  Fabric, via Expo); Web uses React Native Web; Desktop (Linux/macOS/Windows) is Electron hosting
  the RN Web build.
- **Selectable web renderer, one scene model.** Native uses **Filament** — the same engine the
  original Android backend used, so PBR/IBL/material tuning and `chess.glb` transfer directly, and
  iOS uses Metal (not deprecated `expo-gl`/GL ES). Web/Electron offers a persisted Filament or
  Three.js choice. Both consume the **same** Kotlin `Board3DScene`, so chess logic never knows
  which engine is underneath.
- **Logic stays Kotlin — single source of truth, including the TypeScript types.** The Compose-free
  chess engine core is **published from [compose-multiplatform-chess](https://github.com/ber4444/compose-multiplatform-chess)
  as `io.github.ber4444:chess-core`** (a Kotlin Multiplatform Maven artifact on GitHub Packages) and
  consumed by this repo's thin `chess-core/` wrapper, which adds only the `@JsExport` JS interop
  (`ChessSession`, `JsChessEngineAdapter`). There is **no duplicated Kotlin** between the two repos —
  bump `chessCoreVersion` in `chess-core/gradle.properties` to pick up core changes. The wrapper's
  `generateTypeScriptDefinitions()` emits `chess-core.d.ts` straight from the Kotlin `@JsExport`
  declarations, so the RN app's TypeScript bindings are generated, not hand-written — change the
  Kotlin API, rerun `npm run build:core`, and the TS types update (no gateway file to drift).

## Architecture

### System diagram

A single Kotlin core drives every platform. It compiles to a JS bundle that the React Native app
consumes; the same renderer-agnostic `Board3DScene` feeds two renderers; and a per-platform Stockfish
(or the Kotlin CPU fallback) closes the opponent-move loop back into the session.

```mermaid
flowchart TB
    subgraph CORE["chess-core — Kotlin KMP · commonMain (all game logic)"]
        direction TB
        LOGIC["Chess engine<br/>rules · FEN · UCI · draw detection"]
        SCENE["board3d/ — renderer-agnostic scene<br/>Board3DScene · OrbitCameraController · BoardRayPicker"]
        CPU["pickMoveCPU<br/>(fallback opponent)"]
        FACADE["ChessSession.kt — @JsExport facade<br/>subscribe · playerMove · currentScene"]
        LOGIC --> FACADE
        SCENE --> FACADE
        CPU --> FACADE
    end

    FACADE ==>|"compiled to Kotlin/JS (IR) bundle"| GATEWAY

    subgraph APP["my-app — React Native · Expo SDK 56 · Fabric (JS runtime)"]
        direction TB
        GATEWAY["src/chess-core/<br/>TS gateway to Kotlin/JS"]
        HOOK["hooks/useChessSession<br/>subscribe · attach platform engine"]
        UI2D["components/chess/<br/>2D board (react-native-svg) · dialogs · 2D⇄3D toggle"]
        GATEWAY --> HOOK
        HOOK --> UI2D
    end

    HOOK --> B3D["Board3D.tsx<br/>RN Filament (native)"]
    HOOK --> B3DW["Board3D.web.tsx<br/>Filament or shared Three.js"]

    B3D --> IOS["iOS<br/>Metal"]
    B3D --> AND["Android<br/>Vulkan / GLES"]
    B3DW --> WEB["Web<br/>WebGL"]
    B3DW --> ELE["Desktop · Electron<br/>Chromium WebGL"]

    IOS -. "ChessKit *" .-> ENG
    AND -. "libstockfish.so" .-> ENG
    WEB -. "stockfish.wasm *" .-> ENG
    ELE -. "system stockfish (child_process)" .-> ENG
    ENG["Stockfish / CPU opponent"] -. "best move (UCI)" .-> FACADE

    classDef core fill:#ede7f6,stroke:#5e35b1,color:#311b92;
    classDef app fill:#e3f2fd,stroke:#1976d2,color:#0d47a1;
    classDef rend fill:#e8f5e9,stroke:#2e7d32,color:#1b5e20;
    classDef plat fill:#eceff1,stroke:#546e7a,color:#263238;
    classDef eng fill:#fff8e1,stroke:#f9a825,color:#e65100;
    class LOGIC,SCENE,CPU,FACADE core;
    class GATEWAY,HOOK,UI2D app;
    class B3D,B3DW rend;
    class IOS,AND,WEB,ELE plat;
    class ENG eng;
```

> `*` = planned native engine; CPU fallback runs today. See the
> [Stockfish per platform](#stockfish-per-platform) table below for details.

### Directory layout

```
.
├── chess-core/                    # Thin Kotlin/JS (IR) wrapper → Kotlin/JS bundle + generated .d.ts
│   ├── build.gradle.kts          #   Depends on io.github.ber4444:chess-core (Maven artifact);
│   │                             #   generateTypeScriptDefinitions() emits chess-core.d.ts
│   └── src/commonMain/            #   Only the RN-specific @JsExport interop:
│       ├── ChessSession.kt        #     facade (subscribe, playerMove, currentScene, …)
│       └── JsChessEngineAdapter.kt#     adapts a JS-Promise engine → core's ChessEngine
│                                  #   ↑ all rules/FEN/UCI/scene-math come from the artifact
├── on-device-ai/                  # Kotlin/JS wrapper for io.github.ber4444:ondeviceai + coachapi
│   ├── build.gradle.kts          #   generateTypeScriptDefinitions() emits on-device-ai.d.ts
│   └── src/commonMain/            #   @JsExport facade (OnDeviceAiSession) for the React Native app
├── my-app/                        # React Native app (Expo SDK 56, RN 0.85, Fabric)
│   ├── src/
│   │   ├── chess-core/            #   TS gateway to the Kotlin/JS chess-core bundle
│   │   ├── on-device-ai/          #   TS gateway to the Kotlin/JS on-device-ai bundle
│   │   ├── components/chess/      #   2D board (react-native-svg) + 3D board + dialogs
│   │   │   ├── Board3D.tsx        #     Native: RN Filament (Metal/Vulkan)
│   │   │   ├── Board3D.web.tsx    #     Web: selectable Filament / Three.js
│   │   │   └── board-renderer/    #     BoardRenderer interface + web backend adapters
│   │   ├── hooks/                 #   useChessSession (subscribe + platform engine attach)
│   │   └── constants/             #   strings + theme (ported from the source app)
│   ├── electron/                  # Electron main process + Stockfish child_process bridge
│   ├── modules/stockfish/         # Local Expo module (Kotlin): Android Stockfish + libstockfish.so
│   │                              #   (android/ + ios/ are generated by `expo prebuild`, not committed)
│   ├── assets/3d/                 # chess.glb, papermill IBL/skybox (source; split glbs generated)
│   ├── public/                    # Web assets (chess.glb, HDRs, stockfish.wasm)
│   └── scripts/                   # Asset generation (split glb, convert pieces, Filament web glue)
└── .github/workflows/ci.yml       # CI for all five platforms
```

### The two renderers

| Platform | 3D Renderer | Backend |
|---|---|---|
| iOS | React Native Filament | Metal |
| Android | React Native Filament | Vulkan / OpenGL ES |
| Web | Filament (WebGL2) or `@ber4444/chess-three-renderer` (Three.js) | WebGL2 / WebGL |
| Desktop (Electron) | Filament (WebGL2) or `@ber4444/chess-three-renderer` (Three.js) | WebGL2 / WebGL (Chromium) |

Camera orbit/zoom and tap-to-square picking are both routed through the Kotlin core
(`OrbitCameraController` / `BoardRayPicker`), so 2D and both 3D backends stay in sync — neither
renderer raycasts or animates on its own.

> **Note on native piece transforms:** the Filament backend writes each piece's transform
> *absolutely* via `TransformManager.setTransform` rather than the declarative `<ModelInstance>`
> transform props. Those props default to `multiplyWithCurrentTransform = true` and *accumulate* on
> every value change, which made animated pieces drift off the board. See the header comment in
> [`Board3D.tsx`](my-app/src/components/chess/Board3D.tsx) for the full explanation.

### Stockfish per platform

| Platform | Engine |
|---|---|
| Electron | System `stockfish` via Node `child_process` (UCI) |
| Android | Vendored `libstockfish.so` via the local Expo module [`modules/stockfish`](my-app/modules/stockfish) (UCI child process) |
| Web | `stockfish-18-lite-single.wasm` in a Web Worker *(planned; CPU fallback today)* |
| iOS | ChessKit `StockfishChessEngine` *(planned native module; CPU fallback today)* |

On any platform without a wired-up Stockfish, the Kotlin core's `pickMoveCPU` fallback plays Black —
so the opponent always moves.

## Features

Full parity with the source app: legal-move highlighting, castling, en passant, promotion dialog,
draw detection (threefold repetition / fifty-move / insufficient material), draw offers and
agreements, a 2D⇄3D toggle, a game-over popup, and a Stockfish-or-CPU opponent.

## Build

### Prerequisites

- **Node.js** 20+
- **JDK 21+** (for the chess-core Gradle build)
- **A GitHub Personal Access Token with `read:packages`** — the chess-core Maven artifact lives on
  GitHub Packages, which requires auth even for public packages. Provide it as:
  - **CI:** the `CHESS_PACKAGES_TOKEN` repo secret (already wired in `.github/workflows/ci.yml`).
  - **Local:** `gpr.user` + `gpr.key` in `~/.gradle/gradle.properties`, or `GITHUB_ACTOR` +
    `GITHUB_PACKAGES_TOKEN` env vars.
- The same token lets npm install the published `@ber4444/chess-three-renderer` package. Export
  `CHESS_PACKAGES_TOKEN` in your shell before running `npm install`.
- **Xcode** (for iOS) / **Android Studio** + SDK (for Android)

### First-time setup

```bash
cd my-app
npm install
npm run build:core          # Gradle: compile chess-core → JS, copy into src/generated/
npm run prepare:assets      # Split chess.glb, convert piece SVGs, and generate both web renderers
# Set COMPOSE_CHESS_PATH to the compose-multiplatform-chess checkout when it isn't a sibling repo.
```

`build:core` and `prepare:assets` produce generated files that are intentionally **not** committed
(they're reproducible) — run them once after cloning.

The Three.js web renderer is the published `@ber4444/chess-three-renderer` package from
`ber4444/compose-multiplatform-chess`. Filament Web glue and KTX assets are generated from that
repository's Wasm renderer when you run `npm run prepare:assets`. On web/Electron, the **3D renderer**
control persists the selected backend in local storage. Native iOS/Android always use Filament.

### Native projects (Continuous Native Generation)

`my-app/android/` and `my-app/ios/` are **generated** by `npx expo prebuild` and are not committed.
`npm run android` / `npm run ios` generate them on first run. Never edit them by hand — changes are
lost on the next prebuild. Instead:

- **Native config** (permissions, Gradle/Podfile properties, icons, splash) goes in `app.json`,
  via config plugins such as `expo-build-properties`. Anything they can't express goes in a small
  local plugin under `my-app/plugins/`. For example, `withGradleHeap.js` gives Gradle a 4 GB heap,
  because packaging the two ~80 MB Stockfish binaries runs out of memory with the template's 2 GB.
- **Native code** goes in a local Expo module under `my-app/modules/` (Expo Modules API). It's
  autolinked, so there's nothing to register by hand. See `modules/stockfish`.

After changing `app.json`, adding a package with native code, or pulling a change to either, run
`npx expo prebuild --clean` to regenerate both folders.

`expo-dev-client` is installed, so `npm run android` / `npm run ios` produce a **development
build**. Once it's installed on a device, `npm start` serves JS to it — only rebuild when native
code or config changes.

### Run

```bash
npm run web                 # Web (browser)
npm run build:desktop       # Desktop (Electron — builds web first, then launches)
npm run ios                 # iOS (simulator)
npm run android             # Android (emulator/device)
```

### Verify

```bash
npm run typecheck                       # TypeScript
npm run lint                            # ESLint
cd ../chess-core && ./gradlew jsNodeTest   # chess-core Kotlin unit tests
cd ../on-device-ai && ./gradlew jsNodeTest # on-device-ai Kotlin unit tests
```

## CI

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) builds all five platforms on every push/PR:

| Job | Runner | What it checks |
|---|---|---|
| `chess-core` | ubuntu | Pulls `io.github.ber4444:chess-core` from GitHub Packages (PAT auth), Kotlin/JS build + `jsNodeTest` |
| `on-device-ai` | ubuntu | Pulls `io.github.ber4444:ondeviceai` + `coachapi` from GitHub Packages, Kotlin/JS build + `jsNodeTest` |
| `app-web` | ubuntu | TypeScript + ESLint + `expo export` web bundle (using the Compose source checkout for Filament glue/assets) |
| `electron` | ubuntu | Syntax-checks the Electron main/preload + the `electron` binary |
| `ios` | macOS | `expo prebuild` + `pod install` + `xcodebuild` (no code signing) |
| `android` | ubuntu | `expo prebuild` + `./gradlew assembleDebug` |

## Regenerating assets

If `chess.glb` or the piece drawables change upstream, re-run `npm run prepare:assets`. Individual
generators:

- `scripts/split-chess-glb.js` — splits `assets/3d/chess.glb` → `assets/3d/split/*.glb`
- `scripts/convert-chess-pieces.js` — converts the vector XML drawables → `piece-paths.generated.ts`

## License

This project is licensed **GPL-3.0** — see [`LICENSE`](LICENSE). It is a port of
[compose-multiplatform-chess](https://github.com/ber4444/compose-multiplatform-chess), which is GPL-3.0 too. 
