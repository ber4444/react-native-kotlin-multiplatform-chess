// Port of PopupWindow (GameScreen.kt). Shown when winState != NONE. Renders the
// king icon (white/black) or the "no winner" graphic, the result message, and
// Play Again / Cancel buttons.

import { StyleSheet, Text, View } from 'react-native';

import type { ChessSnapshot } from '@/chess-core';
import { STRINGS } from '@/constants/chessStrings';

import { ActionButton } from './ActionButton';
import { ChessPieceSvg, NoWinnerIcon } from './ChessPieceSvg';
import { PopupCard } from './PopupCard';

interface GameOverPopupProps {
  winState: ChessSnapshot['winState'];
  onPlayAgain: () => void;
  onCancel: () => void;
}

function resultText(winState: ChessSnapshot['winState']): { icon: 'KING' | 'NONE'; body: string } {
  switch (winState) {
    case 'WHITE':
      return { icon: 'KING', body: STRINGS.game_end_message_winner('White') };
    case 'BLACK':
      return { icon: 'KING', body: STRINGS.game_end_message_winner('Black') };
    case 'DRAW':
    case 'STALEMATE':
      return { icon: 'NONE', body: STRINGS.game_end_message_no_winner(winState.toLowerCase()) };
    default:
      return { icon: 'NONE', body: '' };
  }
}

export function GameOverPopup({ winState, onPlayAgain, onCancel }: GameOverPopupProps) {
  const { icon, body } = resultText(winState);
  return (
    <PopupCard>
      {icon === 'KING' ? (
        <ChessPieceSvg kind="KING" color={winState === 'WHITE' ? 'WHITE' : 'BLACK'} size={50} />
      ) : (
        <NoWinnerIcon size={50} />
      )}
      <Text style={styles.message}>{body}</Text>
      <View style={styles.row}>
        <ActionButton label={STRINGS.play_again_button} onPress={onPlayAgain} testID="play_again" />
        <ActionButton label={STRINGS.cancel_button} onPress={onCancel} testID="cancel" />
      </View>
    </PopupCard>
  );
}

const styles = StyleSheet.create({
  message: { color: '#1c1b1f', fontSize: 18, marginVertical: 12, textAlign: 'center' },
  row: { flexDirection: 'row', gap: 10 },
});
