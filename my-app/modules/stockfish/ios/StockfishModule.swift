import ExpoModulesCore

/// iOS Stockfish bridge, with the same calls as the Android StockfishModule.kt. `getBestMove`
/// resolves nil on any failure, and the Kotlin core's `pickMoveCPU` fallback takes over.
public class StockfishModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Stockfish")

    // An async closure runs off the main thread, which must stay free: ChessKitEngine reads the
    // engine's output through its run loop.
    AsyncFunction("getBestMove") { (fen: String, thinkTimeMs: Int) async -> String? in
      await StockfishEngine.shared.bestMove(fen: fen, thinkTimeMs: thinkTimeMs)
    }

    AsyncFunction("isAvailable") {
      StockfishEngine.hasNetworks
    }
  }
}
