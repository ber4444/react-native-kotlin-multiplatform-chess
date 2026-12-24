import assert from 'node:assert/strict';
import { test } from 'node:test';

import { squareLabel, squareName } from '../src/components/chess/squareLabel.ts';

test('rows and columns map to algebraic squares', () => {
  assert.equal(squareName(0, 0), 'a8');
  assert.equal(squareName(7, 7), 'h1');
  assert.equal(squareName(6, 4), 'e2');
});

test('labels name the piece and what a tap would do', () => {
  assert.equal(squareLabel(6, 4, { kind: 'PAWN', color: 'WHITE' }), 'e2, white pawn');
  assert.equal(squareLabel(4, 4, undefined, true), 'e4, can move here');
  assert.equal(squareLabel(3, 3, { kind: 'PAWN', color: 'BLACK' }, true), 'd5, black pawn, can capture');
});
