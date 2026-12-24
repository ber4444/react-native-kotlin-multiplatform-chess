// The one text button used by the game controls and dialogs.

import { Pressable, StyleSheet, Text } from 'react-native';

interface ActionButtonProps {
  label: string;
  onPress: () => void;
  testID: string;
  /** `filled` on opaque surfaces, `outline` over the 3D scene, `text` for secondary actions. */
  variant?: 'filled' | 'outline' | 'text';
  disabled?: boolean;
}

export function ActionButton({
  label,
  onPress,
  testID,
  variant = 'filled',
  disabled = false,
}: ActionButtonProps) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        styles[variant],
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Text style={variant === 'text' ? styles.textLabel : styles.label}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { paddingHorizontal: 16, paddingVertical: 8, borderRadius: 20 },
  filled: { backgroundColor: '#6650a4' },
  outline: {
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  text: { backgroundColor: 'transparent' },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.4 },
  label: { color: '#fff', fontWeight: '600' },
  textLabel: { color: '#6650a4', fontWeight: '600' },
});
