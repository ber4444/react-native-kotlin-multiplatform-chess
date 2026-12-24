// Identifies one move's animation, so the boards can tell two back-to-back moves apart.
//
// `animating` alone isn't enough: when the opponent replies in the same React batch in which
// the player's animation ends, it goes true -> true. Without a new key nothing restarts, the
// second animation never reports its end, and the game waits for it forever.

import type { ChessSnapshot } from '@/chess-core';

type MoveAnimation = Pick<
  ChessSnapshot,
  'animating' | 'animColor' | 'animFromRow' | 'animFromCol' | 'animToRow' | 'animToCol'
>;

/** Null while nothing is animating. Consecutive moves alternate colour, so their keys differ. */
export function moveAnimationKey(s: MoveAnimation): string | null {
  if (!s.animating) return null;
  return `${s.animColor}:${s.animFromRow},${s.animFromCol}-${s.animToRow},${s.animToCol}`;
}
