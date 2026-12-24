import assert from 'node:assert/strict';
import { test } from 'node:test';

import { moveAnimationKey } from '../src/components/chess/moveAnimationKey.ts';

const move = (animColor, animFromRow, animFromCol, animToRow, animToCol) =>
  ({ animating: true, animColor, animFromRow, animFromCol, animToRow, animToCol });

test('there is no key while nothing is animating', () => {
  assert.equal(moveAnimationKey({ ...move('WHITE', 6, 4, 4, 4), animating: false }), null);
});

test('a reply that starts as the previous animation ends gets its own key', () => {
  const white = moveAnimationKey(move('WHITE', 4, 4, 3, 3));
  assert.notEqual(white, moveAnimationKey(move('BLACK', 4, 4, 3, 3)));
  assert.equal(white, moveAnimationKey(move('WHITE', 4, 4, 3, 3)));
});
