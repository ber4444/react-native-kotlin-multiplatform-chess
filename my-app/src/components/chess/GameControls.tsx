// Port of GameControls (GameScreen.kt). Reset + Offer Draw buttons, plus the
// "draw declined" / "3D unavailable" status lines.

import { StyleSheet, Text, View } from 'react-native';

import type { ChessSnapshot } from '@/chess-core';
import { STRINGS } from '@/constants/chessStrings';

import { ActionButton } from './ActionButton';

interface GameControlsProps {
  snapshot: ChessSnapshot;
  onReset: () => void;
  onOfferDraw: () => void;
  /** The controls sit on top of the 3D scene instead of a plain background. */
  overScene?: boolean;
}

function canOfferDraw(snapshot: ChessSnapshot): boolean {
  // Mirrors DrawAgreement.canOfferDraw: not during animation, not over, no pending
  // promotion, no outstanding draw offer, and the game is far enough along that a
  // draw offer makes sense (fullmove >= 1 here — the precise gating lives in core).
  return (
    !snapshot.animating &&
    snapshot.winState === 'NONE' &&
    !snapshot.pendingPromotion &&
    snapshot.drawOfferBy === null &&
    snapshot.turn === 'WHITE'
  );
}

export function GameControls({
  snapshot,
  onReset,
  onOfferDraw,
  overScene = false,
}: GameControlsProps) {
  const variant = overScene ? 'outline' : 'filled';
  return (
    <View style={styles.container}>
      {snapshot.board3DUnavailable && (
        <Text style={styles.unavailable}>{STRINGS.board_3d_unavailable}</Text>
      )}
      <View style={styles.row}>
        <ActionButton
          label={STRINGS.reset_button}
          onPress={onReset}
          testID="reset_button"
          variant={variant}
        />
        <ActionButton
          label={STRINGS.offer_draw_button}
          onPress={onOfferDraw}
          testID="offer_draw_button"
          variant={variant}
          disabled={!canOfferDraw(snapshot)}
        />
      </View>
      {snapshot.drawOfferDeclinedBy === 'BLACK' && (
        <Text style={[styles.declined, overScene && styles.declinedOverScene]}>{STRINGS.draw_offer_declined}</Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: 8 },
  row: { flexDirection: 'row', gap: 12 },
  declined: { color: '#767676', fontStyle: 'italic' },
  declinedOverScene: { color: '#fff' },
  unavailable: { color: '#d32f2f' },
});
