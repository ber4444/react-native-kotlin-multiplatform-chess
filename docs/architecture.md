# Architecture

One Kotlin core drives every platform. It compiles to a JavaScript bundle that the React Native app
consumes. The same renderer-agnostic `Board3DScene` feeds every 3D backend, and a per-platform
Stockfish, or the Kotlin CPU fallback, plays the opponent's moves back into the session.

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

    subgraph APP["my-app — React Native · Expo SDK 57 · Fabric (JS runtime)"]
        direction TB
        GATEWAY["src/chess-core/<br/>generated TS types"]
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

    IOS -. "ChessKitEngine" .-> ENG
    AND -. "libstockfish.so" .-> ENG
    WEB -. "stockfish.wasm (Web Worker)" .-> ENG
    ELE -. "system stockfish (child_process) or stockfish.wasm" .-> ENG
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

## Kotlin, published once

The chess rules, notation, draw detection and 3D scene math come from `io.github.ber4444:chess-core`,
published from [compose-multiplatform-chess](https://github.com/ber4444/compose-multiplatform-chess)
to GitHub Packages. This repository's `chess-core/` is a thin Kotlin/JS (IR) wrapper that adds only
the `@JsExport` interop (`ChessSession`, `JsChessEngineAdapter`), so no Kotlin is duplicated between
the two repositories. Bump `chessCoreVersion` in `chess-core/gradle.properties` to pick up core
changes. `on-device-ai/` wraps `io.github.ber4444:ondeviceai` and `coachapi` the same way
(`OnDeviceAiSession`); no screen uses it yet.

The wrappers' `generateTypeScriptDefinitions()` emits the `.d.ts` files from the `@JsExport`
declarations, and `npm run build:core` copies the bundles and types into `my-app/src/generated/`.
`src/chess-core/` and `src/on-device-ai/` only re-export those generated types, so the TypeScript API
can't drift from the Kotlin one: change the Kotlin API, rerun `npm run build:core`, and the types
follow.

## Directory layout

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
├── my-app/                        # React Native app (Expo SDK 57, RN 0.86, Fabric)
│   ├── src/
│   │   ├── chess-core/            #   Re-exports the generated chess-core types
│   │   ├── on-device-ai/          #   Re-exports the generated on-device-ai types
│   │   ├── components/chess/      #   2D board (react-native-svg) + 3D board + dialogs
│   │   │   ├── Board3D.tsx        #     Native: RN Filament (Metal/Vulkan)
│   │   │   ├── Board3D.web.tsx    #     Web: selectable Filament / Three.js
│   │   │   └── board-renderer/    #     BoardRenderer interface + web backend adapters
│   │   ├── hooks/                 #   useChessSession (subscribe + platform engine attach), preferences
│   │   └── constants/             #   strings + theme (ported from the source app)
│   ├── electron/                  # Electron main process, static server, Stockfish child_process bridge
│   ├── tests/                     # Unit tests (node --test)
│   ├── deploy/                    # Fly.io config, Dockerfile and Caddyfile for the web app
│   ├── plugins/                   # Config plugins for what app.json can't express
│   ├── modules/stockfish/         # Local Expo module: Stockfish for Android (Kotlin), iOS (Swift) and web
│   │                              #   (android/ + ios/ are generated by `expo prebuild`, not committed)
│   ├── assets/3d/                 # chess.glb, papermill IBL/skybox (source; split glbs generated)
│   ├── public/                    # Web assets (chess.glb, HDRs, Stockfish wasm)
│   └── scripts/                   # Asset generation (split glb, convert pieces, Filament web glue), web deploy
└── .github/workflows/            # ci.yml (every platform), codeql.yml
```

## Renderers

| Platform | 3D renderer | Graphics API |
|---|---|---|
| iOS | React Native Filament | Metal |
| Android | React Native Filament | Vulkan / OpenGL ES |
| Web and Electron | Filament (generated from the Compose app's Wasm renderer) or `@ber4444/chess-three-renderer` (Three.js), chosen in the app and kept in local storage | WebGL2 / WebGL |

Native uses Filament because the Compose Android renderer did, so `chess.glb` and the PBR, IBL and
material tuning carry over, and iOS gets Metal rather than the deprecated `expo-gl`. Camera orbit,
zoom and tap-to-square picking all go through the Kotlin core (`OrbitCameraController`,
`BoardRayPicker`), so the 2D board and every 3D backend stay in sync; no renderer raycasts or animates
on its own.

> **Note on native piece transforms:** the Filament backend writes each piece's transform
> *absolutely* via `TransformManager.setTransform` rather than the declarative `<ModelInstance>`
> transform props. Those props default to `multiplyWithCurrentTransform = true` and *accumulate* on
> every value change, which made animated pieces drift off the board. See the header comment in
> [`Board3D.tsx`](../my-app/src/components/chess/Board3D.tsx) for the full explanation.

## Web hosting

[react-native-chess-web.fly.dev](https://react-native-chess-web.fly.dev) is the static web export behind
Caddy. The [`web-release.yml`](../.github/workflows/web-release.yml) workflow deploys it with
`npm run deploy:web`, then checks that the live site serves that build. The 3D assets are most of a first visit's download, so
`scripts/optimize-web-export.js` shrinks the deployed copies (JPEG textures in `chess.glb`, half-size HDRs)
and precompresses every file with brotli. Electron and the native apps keep the originals.

To deploy, open **Actions → Web release → Run workflow**. It needs a repository secret `FLY_API_TOKEN` with
a deploy token that covers only this app. Set it once:

```bash
gh secret set FLY_API_TOKEN --repo ber4444/react-native-kotlin-multiplatform-chess --body "$(fly tokens create deploy --app react-native-chess-web --name github-actions-web-release)"
```

`npm run deploy:web` in `my-app/` does the same deploy from a computer signed in with `fly auth login`.

## Stockfish per platform

| Platform | Engine |
|---|---|
| Electron | System `stockfish` through Node `child_process` (UCI), or the web engine if it isn't installed |
| Android | Vendored `libstockfish.so` through the local Expo module [`modules/stockfish`](../my-app/modules/stockfish) |
| Web | Stockfish.js 18 lite (`public/stockfish-18-lite-single.{js,wasm}`) in a Web Worker, through `modules/stockfish/index.web.ts` |
| iOS | Stockfish 17 inside [ChessKitEngine](https://github.com/chesskit-app/chesskit-engine), through the same Expo module's `ios/` side |

When an engine has no move to give, the Kotlin core's `pickMoveCPU` plays that move, so the opponent
always moves.

ChessKitEngine is a Swift package, so the pod pulls it in with React Native's `spm_dependency`. It runs
Stockfish inside the app's process and doesn't ship the neural networks, and Stockfish calls `exit()` if
it has to search without them. So the module starts the engine only when both files are in the app bundle.
`npm run prepare:assets` puts them there, and they add 78 MB to the app.

## Assets

`npm run prepare:assets` regenerates everything derived from upstream assets. Rerun it when
`chess.glb` or the piece drawables change:

- `scripts/convert-chess-pieces.js` converts the vector XML drawables into `piece-paths.generated.ts`.
- `scripts/split-chess-glb.js` splits `assets/3d/chess.glb` into `assets/3d/split/*.glb`.
- `scripts/generate-filament-web.js` generates the Filament web glue and KTX assets from the
  compose-multiplatform-chess checkout.
- `scripts/copy-stockfish-networks.js` copies Stockfish's networks for iOS from the same checkout.

The scripts look for that checkout next to this repository, or at `COMPOSE_CHESS_PATH`.
