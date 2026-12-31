// UCI client for Stockfish running in a Web Worker, which posts and receives one UCI line per
// message. Web counterpart of the Android and iOS modules and of electron/stockfish-bridge.cjs.
//
// Every failure (script missing, crash, no answer in time) resolves to null, which the Kotlin core
// treats as "no engine move" and answers with its built-in CPU player. It also drops the worker, so
// the next call starts a fresh one.
//
// Takes the worker as a factory and has no runtime imports, so tests/stockfish-worker.test.mjs can
// drive it with a fake under plain Node.

export type EngineWorker = Pick<
  Worker,
  'postMessage' | 'terminate' | 'onmessage' | 'onmessageerror' | 'onerror'
>;

// How long one move waits for the engine to load. Running out is not a failure: the 7 MB download
// carries on, and a later move gets the engine.
const LOAD_TIMEOUT_MS = 5000;
// How far past its think time a search may run, as in the core's UciProtocolClient.
const REPLY_GRACE_MS = 5000;

// UCI is newline-delimited, so a FEN carrying CR/LF could smuggle extra commands into the engine.
// Same allowlist as the Android module (StockfishModule.kt).
const FEN_CHARS = /^[A-Za-z0-9/ -]+$/;

/** One worker's lifetime. A replaced worker keeps its own state, so its late events are harmless. */
interface Engine {
  worker: EngineWorker;
  /** Resolves true after the UCI handshake, or false if the worker fails first. */
  ready: Promise<boolean>;
  settleReady: (ready: boolean) => void;
  settleMove: ((move: string | null) => void) | null;
}

export class StockfishWorker {
  private engine: Engine | null = null;
  private queue: Promise<unknown> = Promise.resolve();
  private readonly createWorker: () => EngineWorker;

  constructor(createWorker: () => EngineWorker) {
    this.createWorker = createWorker;
  }

  /** Starts loading the engine, so that it is ready by the time a move is needed. */
  preload(): void {
    this.start();
  }

  /** Whether the engine loads in this browser. */
  async isAvailable(): Promise<boolean> {
    return (await this.start()?.ready) ?? false;
  }

  /** Best move in UCI notation, or null. Calls are queued: UCI allows one search at a time. */
  getBestMove(fen: string, thinkTimeMs: number): Promise<string | null> {
    const move = this.queue.then(() => this.search(fen, thinkTimeMs));
    this.queue = move;
    return move;
  }

  private async search(fen: string, thinkTimeMs: number): Promise<string | null> {
    if (!FEN_CHARS.test(fen)) return null;
    if (!Number.isInteger(thinkTimeMs) || thinkTimeMs <= 0) return null;
    const engine = this.start();
    if (!engine || !(await within(LOAD_TIMEOUT_MS, engine.ready, false))) return null;

    const reply = new Promise<string | null>((resolve) => { engine.settleMove = resolve; });
    engine.worker.postMessage(`position fen ${fen}`);
    engine.worker.postMessage(`go movetime ${thinkTimeMs}`);
    const move = await within(thinkTimeMs + REPLY_GRACE_MS, reply, undefined);
    if (move !== undefined) return move;
    this.drop(engine, 'no answer in time');
    return null;
  }

  private start(): Engine | null {
    if (this.engine) return this.engine;
    let worker: EngineWorker;
    try {
      worker = this.createWorker();
    } catch (error) {
      console.warn('[stockfish] unavailable, using the built-in CPU player:', error);
      return null;
    }
    let settleReady: Engine['settleReady'] = () => {};
    const ready = new Promise<boolean>((resolve) => { settleReady = resolve; });
    const engine: Engine = { worker, ready, settleReady, settleMove: null };
    worker.onmessage = (event) => this.handleLine(engine, String(event.data).trim());
    // Also how a script that fails to download is reported.
    worker.onerror = (event) => this.drop(engine, event.message || 'the worker failed to load');
    worker.onmessageerror = () => this.drop(engine, 'unreadable message');
    this.engine = engine;
    worker.postMessage('uci');
    return engine;
  }

  private handleLine(engine: Engine, line: string): void {
    if (line === 'uciok') {
      engine.worker.postMessage('isready');
    } else if (line === 'readyok') {
      engine.settleReady(true);
    } else if (line.startsWith('bestmove')) {
      const move = line.split(/\s+/)[1];
      engine.settleMove?.(move && move !== '(none)' ? move : null);
      engine.settleMove = null;
    }
  }

  private drop(engine: Engine, reason: string): void {
    console.warn('[stockfish] stopped, using the built-in CPU player for this move:', reason);
    engine.worker.terminate();
    engine.settleReady(false);
    engine.settleMove?.(null);
    engine.settleMove = null;
    if (this.engine === engine) this.engine = null;
  }
}

/** `promise`, or `fallback` if it takes longer than `ms`. */
function within<T, F>(ms: number, promise: Promise<T>, fallback: F): Promise<T | F> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(fallback), ms);
    promise.then((value) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}
