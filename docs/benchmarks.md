# Benchmarks: React Native and Compose Multiplatform

The same chess game, built twice: this app and the
[Compose Multiplatform version](https://github.com/ber4444/compose-multiplatform-chess). Measured on
December 23 and 24, 2026, with the 3D board on and Compose's AI features off. Values are medians.

## Android

Release builds on a Pixel 7a (Android 17). The board was rotated in landscape.

| | React Native | Compose |
|---|---|---|
| Cold start, first frame | 0.50 s | **0.12 s** |
| Cold start, 3D board visible | 0.92 s | **0.45 s** |
| Memory (PSS) | 573 MB | **421 MB** |
| CPU, board untouched (100% = one core) | 14% | **0%** |
| CPU while rotating the board | 165% | **126%** |
| GPU power, board untouched | 0 mW | 0 mW |
| GPU power while rotating the board | **341 mW** | 606 mW |
| App size, arm64 | 114 MB | **91 MB** |

Both apps draw the 3D board only when something changes. This app's remaining 14% isn't drawing: about 8% is
also there with the 2D board, and the rest is the 3D engine waking up on every screen refresh. Stockfish is
65 MB of both app sizes.

## iOS

Release builds on an iPhone 17e simulator (iOS 27) on an Apple M4 Mac, in landscape. A real iPhone will give
different numbers, so only compare the two columns.

| | React Native | Compose |
|---|---|---|
| Cold start, 3D board visible | 2.6 s | **1.8 s** |
| Memory | **210 MB** | 294 MB |
| CPU, board untouched (100% = one core) | 1% | 0% |
| CPU while rotating the board | 50% | **28%** |
| App size, simulator build | **73 MB** | 161 MB |

Both start times include about 1.5 s of blank launch screen. Compose includes Stockfish, whose data files
are 74 MB of its app size. This app had no Stockfish on iOS yet and used the Kotlin computer player.

## Desktop

This app in Electron and Compose on the JVM, on an Apple M4 Mac with macOS 27, both in an 800 × 900 window.

| | React Native | Compose |
|---|---|---|
| Launch, 3D board visible | **0.52 s** | 0.80 s |
| Memory, without Stockfish | 395 MB | 386 MB |
| CPU, board untouched (100% = one core) | 0% | 0% |
| CPU while rotating the board | 39% | 38% |
| GPU while rotating the board | 22% | **8%** |

Stockfish adds 156 MB to both. Each app used its default renderer: Three.js here, native Filament in Compose.

## Method for Android, iOS and desktop

- This app was built from this branch, and Compose from its `main` branch at `448da2cc`. Compose's
  opponent was set to Stockfish instead of its default, Maia, which this app doesn't have.
- The two apps took turns. Runs per app: 10 for the Android first frame, 5 for "board visible" on each
  platform, 5 for the other Android rows, 3 for memory, CPU and GPU on iOS and desktop, and 2 for CPU while
  rotating on iOS.
- "Visible" is when the middle of the screen matches its final picture. Android and iOS were timed from the
  first sign of launch in a screen recording, desktop from starting the process with snapshots the app took
  of its own window.
- CPU and GPU were averaged over 8 to 10 seconds, untouched and then under the same steady drag. On iOS the
  drag was shorter, so its CPU use is over one second.
- Both Android apps had their bundled baseline profiles installed. GPU power is the phone's own reading for
  the whole GPU.
- The desktop apps ran unpackaged (Electron) and as the packaged app without code shrinking (Compose), so
  their sizes aren't compared. Desktop GPU use is for the whole machine, minus its use with the board untouched.

## Web

[react-native-chess-web.fly.dev](https://react-native-chess-web.fly.dev) against
[compose-chess-web.fly.dev](https://compose-chess-web.fly.dev), measured on the live sites.

### Loading

| | React Native | Compose |
|---|---|---|
| 3D board visible, first visit | **0.58 s** | 1.24 s |
| 3D board visible, repeat visit | **0.29 s** | 0.46 s |
| 3D board visible, first visit on simulated fast 4G | **3.0 s** | 15.6 s |
| Download, first visit | **2.7 MB** | 13.7 MB, plus 6.3 MB for Stockfish |

Much of the gap is hosting, not the framework. This app's 3D files are shrunk and compressed for the web
(2.0 MB), while the Compose site serves its originals (8.2 MB). The rest is mostly app code: about 0.7 MB
here, and about 5 MB of WebAssembly and JavaScript for Compose.

### Memory, CPU and GPU

| | React Native | Compose | Compose without Stockfish |
|---|---|---|---|
| Page memory | **123 MB** | 342 MB | 249 MB |
| Graphics process memory | **233 MB** | 272 MB | 272 MB |
| CPU while rotating the board (100% = one core) | 44% | 46% | 47% |
| GPU while rotating the board | 36% | 38% | 32% |

CPU and GPU use are effectively a tie, and both apps use almost nothing when idle.

### Memory leaks

Switching between the 2D and 3D boards 60 times, once per app, showed no runaway leak. Page memory grew
from 92 to 490 MB here and from 300 to about 650 MB in Compose, then flattened. The JavaScript heap stayed
under 16 MB in both.

### Web method

- Chrome with a new profile for every run, in a 1280 × 900 window on an Apple M4 Mac with 24 GB of memory.
- Both apps used the Three.js renderer. Compose's AI features were off and its coach server was blocked.
  Its default renderer is Filament, so a first visit with default settings will differ.
- Compose loads Stockfish at startup. This app's web version didn't have it yet, and has since started
  loading it too ([#32](https://github.com/ber4444/react-native-kotlin-multiplatform-chess/issues/32)).
- Values are medians: 5 runs for loading, 3 on simulated 4G (8.1 Mbps, 165 ms latency), 4 for memory, CPU
  and GPU, and 2 for Compose without Stockfish.
- "Visible" is when the middle of the board matches its final picture. The servers were already awake; both
  sleep when idle, and waking this app's server adds about 1.6 s.
- Stockfish's download is not slowed by the 4G simulation. GPU use is for the whole machine, minus what it
  used before the page opened.
