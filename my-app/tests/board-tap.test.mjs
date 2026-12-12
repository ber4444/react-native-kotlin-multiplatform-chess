import assert from 'node:assert/strict';
import { test } from 'node:test';

import { resolveBoardTap } from '../src/components/chess/boardTap.ts';

// Starting position: White pawns on row 6, back rank on row 7.
const whitePieces = [
  ...Array.from({ length: 8 }, (_, col) => ({ row: 6, col })),
  ...Array.from({ length: 8 }, (_, col) => ({ row: 7, col })),
];

const idle = {
  animating: false,
  turn: 'WHITE',
  hasSelection: false,
  selectedRow: -9,
  selectedCol: -9,
  piecesWhite: whitePieces,
};

const h2Selected = { ...idle, hasSelection: true, selectedRow: 6, selectedCol: 7 };
const h2Targets = [{ row: 5, col: 7 }, { row: 4, col: 7 }];

test('tap on an empty square with nothing selected does nothing (issue #27)', () => {
  assert.deepEqual(resolveBoardTap(idle, [], 4, 7), { kind: 'ignore' });
});

test('tap on a Black piece with nothing selected does nothing', () => {
  assert.deepEqual(resolveBoardTap(idle, [], 1, 0), { kind: 'ignore' });
});

test('tap on an own piece selects it', () => {
  assert.deepEqual(resolveBoardTap(idle, [], 6, 7), { kind: 'select', row: 6, col: 7 });
});

test('the repro from issue #27: empty h4, then the h2 pawn, selects h2', () => {
  // First tap is ignored, so the state stays idle and the second tap selects.
  assert.deepEqual(resolveBoardTap(idle, [], 4, 7), { kind: 'ignore' });
  assert.deepEqual(resolveBoardTap(idle, [], 6, 7), { kind: 'select', row: 6, col: 7 });
});

test('tap on another own piece moves the selection', () => {
  assert.deepEqual(resolveBoardTap(h2Selected, h2Targets, 6, 4), { kind: 'select', row: 6, col: 4 });
});

test('tap on a legal target moves', () => {
  assert.deepEqual(resolveBoardTap(h2Selected, h2Targets, 4, 7), { kind: 'move', row: 4, col: 7 });
});

test('tap on a legal capture of a Black piece moves', () => {
  const state = { ...idle, hasSelection: true, selectedRow: 4, selectedCol: 4 };
  assert.deepEqual(resolveBoardTap(state, [{ row: 3, col: 3 }], 3, 3), { kind: 'move', row: 3, col: 3 });
});

test('tap on a square that is not a legal target clears the selection', () => {
  assert.deepEqual(resolveBoardTap(h2Selected, h2Targets, 3, 7), { kind: 'clearSelection' });
});

test('tap on the selected piece keeps the selection', () => {
  assert.deepEqual(resolveBoardTap(h2Selected, h2Targets, 6, 7), { kind: 'ignore' });
});

test('taps are ignored while a move animates or on Black\'s turn', () => {
  assert.deepEqual(resolveBoardTap({ ...h2Selected, animating: true }, h2Targets, 4, 7), { kind: 'ignore' });
  assert.deepEqual(resolveBoardTap({ ...idle, turn: 'BLACK' }, [], 6, 7), { kind: 'ignore' });
});
