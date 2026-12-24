import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { test } from 'node:test';

import bridgeModule from '../electron/stockfish-bridge.cjs';

const { StockfishBridge } = bridgeModule;
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** A scripted engine: records what it is sent and completes the UCI handshake. */
function fakeEngine() {
  const engine = new EventEmitter();
  engine.sent = [];
  engine.stdout = new EventEmitter();
  engine.stdin = new EventEmitter();
  engine.kill = () => { engine.killed = true; };
  engine.stdin.write = (text) => {
    engine.sent.push(text.trim());
    if (text === 'uci\n') queueMicrotask(() => engine.stdout.emit('data', 'id name Fake\nuciok\n'));
    if (text === 'isready\n') queueMicrotask(() => engine.stdout.emit('data', 'readyok\n'));
  };
  return engine;
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test('returns the best move, even when it arrives in split chunks', async () => {
  const engine = fakeEngine();
  const move = new StockfishBridge(() => engine).getBestMove(START, 100);
  await settle();
  assert.deepEqual(engine.sent.slice(-2), [`position fen ${START}`, 'go movetime 100']);
  engine.stdout.emit('data', 'info depth 1\nbestm');
  engine.stdout.emit('data', 'ove e2e4 ponder e7e5\n');
  assert.equal(await move, 'e2e4');
});

test('a missing binary resolves to null instead of crashing or hanging', async () => {
  const bridge = new StockfishBridge(() => spawn('no-such-stockfish-binary'));
  assert.equal(await bridge.getBestMove(START, 100), null);
});

test('an engine that exits mid-search resolves to null, and so do later calls', async () => {
  const engine = fakeEngine();
  const bridge = new StockfishBridge(() => engine);
  const move = bridge.getBestMove(START, 100);
  await settle();
  engine.emit('exit', 1);
  assert.equal(await move, null);
  assert.equal(await bridge.getBestMove(START, 100), null);
});

test('"bestmove (none)" resolves to null', async () => {
  const engine = fakeEngine();
  const move = new StockfishBridge(() => engine).getBestMove(START, 100);
  await settle();
  engine.stdout.emit('data', 'bestmove (none)\n');
  assert.equal(await move, null);
});

test('a FEN or think time that could inject UCI commands never reaches the engine', async () => {
  const engine = fakeEngine();
  const bridge = new StockfishBridge(() => engine);
  assert.equal(await bridge.getBestMove(`${START}\nquit`, 100), null);
  assert.equal(await bridge.getBestMove(START, '100\nquit'), null);
  assert.equal(engine.sent.some((line) => line.startsWith('position')), false);
});

test('overlapping searches run one at a time', async () => {
  const engine = fakeEngine();
  const bridge = new StockfishBridge(() => engine);
  const first = bridge.getBestMove(START, 100);
  const second = bridge.getBestMove(START, 200);
  await settle();
  assert.equal(engine.sent.includes('go movetime 200'), false);
  engine.stdout.emit('data', 'bestmove e2e4\n');
  assert.equal(await first, 'e2e4');
  await settle();
  engine.stdout.emit('data', 'bestmove d2d4\n');
  assert.equal(await second, 'd2d4');
});
