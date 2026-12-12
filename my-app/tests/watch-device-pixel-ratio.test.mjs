import assert from 'node:assert/strict';
import { test } from 'node:test';

import { watchDevicePixelRatio } from '../src/components/chess/watchDevicePixelRatio.ts';

// Minimal stand-in for a browser window: each matchMedia() call returns a query
// whose 'change' listeners fire when the ratio moves away from the one it was made for.
function fakeWindow(initialRatio) {
  const queries = [];
  const win = {
    devicePixelRatio: initialRatio,
    matchMedia(media) {
      const listeners = new Set();
      const query = {
        media,
        listeners,
        addEventListener: (type, fn) => type === 'change' && listeners.add(fn),
        removeEventListener: (type, fn) => type === 'change' && listeners.delete(fn),
      };
      queries.push(query);
      return query;
    },
    moveToDisplay(ratio) {
      const before = `(resolution: ${win.devicePixelRatio}dppx)`;
      win.devicePixelRatio = ratio;
      for (const q of queries.filter((q) => q.media === before)) {
        for (const fn of [...q.listeners]) fn();
      }
    },
    activeListeners: () => queries.reduce((n, q) => n + q.listeners.size, 0),
    queries,
  };
  return win;
}

test('fires when the ratio changes and follows later changes (issue #30)', () => {
  const win = fakeWindow(1);
  let calls = 0;
  watchDevicePixelRatio(win, () => calls++);

  win.moveToDisplay(2);
  assert.equal(calls, 1);
  win.moveToDisplay(1);
  assert.equal(calls, 2);
  win.moveToDisplay(1.5);
  assert.equal(calls, 3);

  assert.deepEqual(
    win.queries.map((q) => q.media),
    ['(resolution: 1dppx)', '(resolution: 2dppx)', '(resolution: 1dppx)', '(resolution: 1.5dppx)'],
  );
});

test('keeps exactly one listener registered', () => {
  const win = fakeWindow(2);
  watchDevicePixelRatio(win, () => {});
  assert.equal(win.activeListeners(), 1);
  win.moveToDisplay(1);
  win.moveToDisplay(2);
  assert.equal(win.activeListeners(), 1);
});

test('stop removes the listener and later changes are ignored', () => {
  const win = fakeWindow(1);
  let calls = 0;
  const stop = watchDevicePixelRatio(win, () => calls++);
  win.moveToDisplay(2);
  stop();
  assert.equal(win.activeListeners(), 0);
  win.moveToDisplay(1);
  assert.equal(calls, 1);
});
