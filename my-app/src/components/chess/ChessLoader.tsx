// Port of ChessLoader.kt — a centered spinner with a label, shown while the 3D
// engine loads/tears down. Uses ActivityIndicator (cross-platform).

import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import { useChessTheme } from '@/constants/chessTheme';

export function ChessLoader({ text = 'Loading 3D Board' }: { text?: string }) {
  const color = useChessTheme().isDark ? '#fff' : '#000';
  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={color} />
      <Text style={[styles.text, { color }]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  text: { marginTop: 8 },
});
