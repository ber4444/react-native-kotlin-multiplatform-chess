// Port of PromotionDialog (GameScreen.kt). Blocks play until the user picks a
// promotion piece. The four PromotionType entries render in their declared
// order (QUEEN, ROOK, BISHOP, KNIGHT) — the ordinal is what the Kotlin core
// expects via ChessSession.promote(typeOrdinal).

import { Pressable, StyleSheet, Text, View } from 'react-native';

import { STRINGS } from '@/constants/chessStrings';

import { ActionButton } from './ActionButton';
import { ChessPieceSvg } from './ChessPieceSvg';
import { PopupCard } from './PopupCard';

const PROMOTIONS = [
  { ordinal: 0, kind: 'QUEEN', label: 'Queen' },
  { ordinal: 1, kind: 'ROOK', label: 'Rook' },
  { ordinal: 2, kind: 'BISHOP', label: 'Bishop' },
  { ordinal: 3, kind: 'KNIGHT', label: 'Knight' },
] as const;

interface PromotionDialogProps {
  // White's promotion is the only one surfaced to the UI.
  color: string;
  onSelect: (typeOrdinal: number) => void;
  onDismiss: () => void;
}

export function PromotionDialog({ color, onSelect, onDismiss }: PromotionDialogProps) {
  return (
    <PopupCard>
      <Text style={styles.title}>{STRINGS.promotion_prompt}</Text>
      <View style={styles.row}>
        {PROMOTIONS.map(p => (
          <Pressable
            key={p.ordinal}
            accessibilityRole="button"
            accessibilityLabel={p.label}
            onPress={() => onSelect(p.ordinal)}
            style={styles.choice}
            testID={`promotion_choice_${p.kind}`}
          >
            <ChessPieceSvg kind={p.kind} color={color} size={44} />
          </Pressable>
        ))}
      </View>
      <View style={styles.cancel}>
        <ActionButton
          label={STRINGS.cancel_button}
          onPress={onDismiss}
          testID="promotion_dismiss"
          variant="text"
        />
      </View>
    </PopupCard>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, marginBottom: 12, color: 'black', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12 },
  choice: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  cancel: { marginTop: 8 },
});
