import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { brand } from '@/constants/brand';

type Kind = 'primary' | 'outline' | 'danger';

type AppButtonProps = {
  text: string;
  onPress: () => void;
  kind?: Kind; // primary = filled blue, outline = blue border, danger = red border
  disabled?: boolean;
  small?: boolean; // a short button for use inside a row
  style?: StyleProp<ViewStyle>;
};

// One button for the whole app, so every screen does not draw its own.
export function AppButton({ text, onPress, kind = 'primary', disabled = false, small = false, style }: AppButtonProps) {
  const colour = kind === 'primary' ? '#ffffff' : kind === 'danger' ? brand.danger : brand.primary;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.base, small && styles.small, styles[kind], disabled && styles.disabled, pressed && styles.pressed, style]}>
      <AppText variant={small ? 'caption' : 'bodyStrong'} color={colour} style={styles.text}>
        {text}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', paddingVertical: 14, paddingHorizontal: 16, borderRadius: 14, borderWidth: 1.5 },
  small: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 10 },
  primary: { backgroundColor: brand.primary, borderColor: brand.primary },
  outline: { borderColor: brand.primary },
  danger: { borderColor: brand.danger },
  disabled: { opacity: 0.45 },
  pressed: { opacity: 0.8 },
  text: { textAlign: 'center', fontWeight: '600' },
});
