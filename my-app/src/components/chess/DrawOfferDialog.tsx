// Port of DrawOfferDialog (GameScreen.kt). Black offered a draw — Accept/Decline.

import { StyleSheet, Text, View } from 'react-native';

import { STRINGS } from '@/constants/chessStrings';

import { ActionButton } from './ActionButton';
import { PopupCard } from './PopupCard';

interface DrawOfferDialogProps {
  onAccept: () => void;
  onDecline: () => void;
}

export function DrawOfferDialog({ onAccept, onDecline }: DrawOfferDialogProps) {
  return (
    <PopupCard>
      <Text style={styles.title}>{STRINGS.draw_offer_prompt}</Text>
      <View style={styles.row}>
        <ActionButton label={STRINGS.accept_button} onPress={onAccept} testID="draw_offer_accept" />
        <ActionButton label={STRINGS.decline_button} onPress={onDecline} testID="draw_offer_decline" />
      </View>
    </PopupCard>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 22, marginBottom: 12, color: 'black', textAlign: 'center' },
  row: { flexDirection: 'row', gap: 12 },
});
