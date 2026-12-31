import type { StockfishEngine } from './index';
import { StockfishWorker } from './StockfishWorker';

/**
 * Stockfish.js from public/, in a Web Worker. The single-threaded build needs no cross-origin
 * isolation headers, and loads the .wasm next to the script. Nothing starts before the first call,
 * so prerendering, where there is no Worker, can import this.
 */
const stockfish: StockfishEngine = new StockfishWorker(
  () => new Worker('/stockfish-18-lite-single.js'),
);

export default stockfish;
