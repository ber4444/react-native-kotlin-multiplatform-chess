import { requireOptionalNativeModule } from 'expo';

/** What every platform's Stockfish offers. */
export interface StockfishEngine {
  /** Best move in UCI notation (e.g. "e7e5"), or null if the engine failed. */
  getBestMove(fen: string, thinkTimeMs: number): Promise<string | null>;
  /** Whether the bundled Stockfish can run on this device. */
  isAvailable(): Promise<boolean>;
  /** Web only: starts downloading the engine before the first move needs it. */
  preload?(): void;
}

/**
 * The Stockfish Expo module: android/.../StockfishModule.kt and ios/StockfishModule.swift.
 * The web build uses index.web.ts instead. Null in a dev client built without the module.
 */
export default requireOptionalNativeModule<StockfishEngine>('Stockfish');
