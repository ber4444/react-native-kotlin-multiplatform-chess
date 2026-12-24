// UCI bridge to the system Stockfish binary, run as a child process.
//
// Every failure (not installed, crashed, malformed FEN) resolves to null, which the
// Kotlin core treats as "no engine move" and answers with its built-in CPU player.

const { spawn } = require('child_process');

// UCI is newline-delimited, so a FEN carrying CR/LF could smuggle extra commands into the
// engine. Same allowlist as the Android module (StockfishModule.kt).
const FEN_CHARS = /^[A-Za-z0-9/ -]+$/;

class StockfishBridge {
  constructor(spawnEngine = () => spawn('stockfish')) {
    this.lineBuffer = '';
    this.alive = true;
    this.pendingMove = null;
    this.queue = Promise.resolve();
    this.ready = new Promise((resolve) => { this.resolveReady = resolve; });

    this.process = spawnEngine();
    // A missing binary is reported through this event, not as an exception from spawn().
    this.process.on('error', (error) => {
      console.warn('[stockfish] unavailable, using the built-in CPU player:', error.message);
      this.markDead();
    });
    this.process.on('exit', () => this.markDead());
    // Writing to an engine that just died raises EPIPE here; 'exit' does the cleanup.
    this.process.stdin.on('error', () => {});
    this.process.stdout.on('data', (chunk) => this.handleData(chunk));

    this.send('uci');
  }

  /** Best move in UCI notation, or null. Calls are queued: UCI allows one search at a time. */
  getBestMove(fen, thinkTimeMs) {
    const move = this.queue.then(() => this.search(fen, thinkTimeMs));
    this.queue = move;
    return move;
  }

  dispose() {
    this.markDead();
    this.process.kill();
  }

  async search(fen, thinkTimeMs) {
    if (typeof fen !== 'string' || !FEN_CHARS.test(fen)) return null;
    if (!Number.isInteger(thinkTimeMs) || thinkTimeMs <= 0) return null;
    await this.ready;
    if (!this.alive) return null;
    return new Promise((resolve) => {
      this.pendingMove = resolve;
      this.send(`position fen ${fen}`);
      this.send(`go movetime ${thinkTimeMs}`);
    });
  }

  send(command) {
    this.process.stdin.write(`${command}\n`);
  }

  handleData(chunk) {
    this.lineBuffer += chunk.toString();
    const lines = this.lineBuffer.split('\n');
    this.lineBuffer = lines.pop(); // keep the partial trailing line
    for (const line of lines) this.handleLine(line.trim());
  }

  handleLine(line) {
    if (line === 'uciok') {
      this.send('isready');
    } else if (line === 'readyok') {
      this.resolveReady();
    } else if (line.startsWith('bestmove')) {
      const move = line.split(/\s+/)[1];
      this.settleMove(move && move !== '(none)' ? move : null);
    }
  }

  settleMove(move) {
    this.pendingMove?.(move);
    this.pendingMove = null;
  }

  markDead() {
    this.alive = false;
    this.resolveReady();
    this.settleMove(null);
  }
}

module.exports = { StockfishBridge };
