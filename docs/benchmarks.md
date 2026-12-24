# Web benchmarks: React Native and Compose Multiplatform

The same chess game, built twice for the browser: this app
([react-native-chess-web.fly.dev](https://react-native-chess-web.fly.dev)) and the
[Compose Multiplatform version](https://github.com/ber4444/compose-multiplatform-chess)
([compose-chess-web.fly.dev](https://compose-chess-web.fly.dev)). Measured on the live sites on
December 23, 2026.

## Loading

| | React Native | Compose |
|---|---|---|
| 3D board visible, first visit | **0.58 s** | 1.24 s |
| 3D board visible, repeat visit | **0.29 s** | 0.46 s |
| 3D board visible, first visit on simulated fast 4G | **3.0 s** | 15.6 s |
| Download, first visit | **2.7 MB** | 13.7 MB, plus 6.3 MB for Stockfish |

Much of the gap is hosting, not the framework. This app's 3D files are shrunk and compressed for the web
(2.0 MB), while the Compose site serves its originals (8.2 MB). The rest is mostly app code: about 0.7 MB
here, and about 5 MB of WebAssembly and JavaScript for Compose.

## Memory, CPU and GPU

| | React Native | Compose | Compose without Stockfish |
|---|---|---|---|
| Page memory | **123 MB** | 342 MB | 249 MB |
| Graphics process memory | **233 MB** | 272 MB | 272 MB |
| CPU while rotating the board (100% = one core) | 44% | 46% | 47% |
| GPU while rotating the board | 36% | 38% | 32% |

CPU and GPU use are effectively a tie, and both apps use almost nothing when idle.

## Memory leaks

Switching between the 2D and 3D boards 60 times, once per app, showed no runaway leak. Page memory grew
from 92 to 490 MB here and from 300 to about 650 MB in Compose, then flattened. The JavaScript heap stayed
under 16 MB in both.

## Method

- Chrome with a new profile for every run, in a 1280 × 900 window on an Apple M4 Mac with 24 GB of memory.
- Both apps used the Three.js renderer. Compose's AI features were off and its coach server was blocked.
  Its default renderer is Filament, so a first visit with default settings will differ.
- Compose loads Stockfish at startup, and this app's web version doesn't have it yet
  ([#32](https://github.com/ber4444/react-native-kotlin-multiplatform-chess/issues/32)).
- Values are medians: 5 runs for loading, 3 on simulated 4G (8.1 Mbps, 165 ms latency), 4 for memory, CPU
  and GPU, and 2 for Compose without Stockfish.
- "Visible" is when the middle of the board matches its final picture. The servers were already awake; both
  sleep when idle, and waking this app's server adds about 1.6 s.
- Stockfish's download is not slowed by the 4G simulation. GPU use is for the whole machine, minus what it
  used before the page opened.
