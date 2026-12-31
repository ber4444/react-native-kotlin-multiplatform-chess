import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';

import { StockfishWorker } from '../modules/stockfish/StockfishWorker.ts';

const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

/** A scripted worker: records what it is sent and, unless told not to, completes the handshake. */
function fakeWorker({ handshake = true } = {}) {
  const worker = {
    sent: [],
    terminated: false,
    reply: (line) => worker.onmessage({ data: line }),
    postMessage(command) {
      worker.sent.push(command);
      if (!handshake) return;
      if (command === 'uci') queueMicrotask(() => { worker.reply('id name Fake'); worker.reply('uciok'); });
      if (command === 'isready') queueMicrotask(() => worker.reply('readyok'));
    },
    terminate() { worker.terminated = true; },
  };
  return worker;
}

/** An engine whose workers are the given ones, in the order it creates them. */
function engineWith(...workers) {
  const created = [];
  const engine = new StockfishWorker(() => {
    created.push(workers[created.length]);
    return created.at(-1);
  });
  return { engine, created };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

beforeEach(() => {
  mock.timers.enable({ apis: ['setTimeout'] });
  mock.method(console, 'warn', () => {});
});
afterEach(() => {
  mock.timers.reset();
  mock.restoreAll();
});

test('asks for a move only after the handshake, and returns it', async () => {
  const worker = fakeWorker();
  const move = engineWith(worker).engine.getBestMove(START, 100);
  await settle();
  assert.deepEqual(worker.sent, ['uci', 'isready', `position fen ${START}`, 'go movetime 100']);
  worker.reply('info depth 1 score cp 20 pv e2e4');
  worker.reply('bestmove e2e4 ponder e7e5');
  assert.equal(await move, 'e2e4');
});

test('one worker serves every move, and preload starts it early', async () => {
  const worker = fakeWorker();
  const { engine, created } = engineWith(worker);
  engine.preload();
  assert.equal(created.length, 1);
  for (const expected of ['e2e4', 'd2d4']) {
    const move = engine.getBestMove(START, 100);
    await settle();
    worker.reply(`bestmove ${expected}`);
    assert.equal(await move, expected);
  }
  assert.equal(created.length, 1);
});

test('"bestmove (none)" resolves to null and keeps the worker', async () => {
  const worker = fakeWorker();
  const move = engineWith(worker).engine.getBestMove(START, 100);
  await settle();
  worker.reply('bestmove (none)');
  assert.equal(await move, null);
  assert.equal(worker.terminated, false);
});

test('overlapping searches run one at a time', async () => {
  const worker = fakeWorker();
  const { engine } = engineWith(worker);
  const first = engine.getBestMove(START, 100);
  const second = engine.getBestMove(START, 200);
  await settle();
  assert.equal(worker.sent.includes('go movetime 200'), false);
  worker.reply('bestmove e2e4');
  assert.equal(await first, 'e2e4');
  await settle();
  worker.reply('bestmove d2d4');
  assert.equal(await second, 'd2d4');
});

test('a script that fails to load resolves to null, and the next move tries again', async () => {
  const [broken, working] = [fakeWorker({ handshake: false }), fakeWorker()];
  const { engine } = engineWith(broken, working);
  const first = engine.getBestMove(START, 100);
  await settle();
  broken.onerror({ message: '' });
  assert.equal(await first, null);
  assert.equal(broken.terminated, true);

  const second = engine.getBestMove(START, 100);
  await settle();
  working.reply('bestmove e2e4');
  assert.equal(await second, 'e2e4');
});

test('a browser without workers resolves to null', async () => {
  const engine = new StockfishWorker(() => { throw new Error('no workers here'); });
  engine.preload();
  assert.equal(await engine.isAvailable(), false);
  assert.equal(await engine.getBestMove(START, 100), null);
});

test('a slow download gives up on the move but keeps loading for the next one', async () => {
  const worker = fakeWorker({ handshake: false });
  const { engine, created } = engineWith(worker);
  const first = engine.getBestMove(START, 100);
  await settle();
  mock.timers.tick(5000);
  assert.equal(await first, null);
  assert.equal(worker.terminated, false);

  worker.reply('uciok');
  worker.reply('readyok');
  const second = engine.getBestMove(START, 100);
  await settle();
  worker.reply('bestmove e2e4');
  assert.equal(await second, 'e2e4');
  assert.equal(created.length, 1);
});

test('a search that never answers is replaced, and its late answer goes nowhere', async () => {
  const [stuck, working] = [fakeWorker(), fakeWorker()];
  const { engine } = engineWith(stuck, working);
  const first = engine.getBestMove(START, 100);
  await settle();
  mock.timers.tick(5099);
  await settle();
  assert.equal(stuck.terminated, false);
  mock.timers.tick(1);
  assert.equal(await first, null);
  assert.equal(stuck.terminated, true);

  const second = engine.getBestMove(START, 100);
  await settle();
  stuck.reply('bestmove a2a3');
  working.reply('bestmove e2e4');
  assert.equal(await second, 'e2e4');
});

test('a FEN or think time that could inject UCI commands never reaches the engine', async () => {
  const worker = fakeWorker();
  const { engine } = engineWith(worker);
  engine.preload();
  assert.equal(await engine.getBestMove(`${START}\nquit`, 100), null);
  assert.equal(await engine.getBestMove(START, '100\nquit'), null);
  await settle();
  assert.deepEqual(worker.sent, ['uci', 'isready']);
});
