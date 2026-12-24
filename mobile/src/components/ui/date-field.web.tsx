import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { brand, font } from '@/constants/brand';

type Props = { label: string; value: string; onChange: (ymdText: string) => void };

// The BROWSER version of date-field.tsx: the browser's own date box. Its value is already "YYYY-MM-DD" text,
// the same text the phone version gives, so the screens do not know the difference.
export function DateField({ label, value, onChange }: Props) {
  return (
    <View style={styles.wrap}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <input
        type="date"
        value={value}
        // an emptied box gives "": keep the old date, a screen always needs one
        onChange={(event) => event.target.value && onChange(event.target.value)}
        style={box}
      />
    </View>
  );
}

const box = {
  fontFamily: font.semibold,
  fontSize: 15,
  color: brand.text,
  border: `1px solid ${brand.border}`,
  borderRadius: 12,
  padding: '11px 14px',
  backgroundColor: brand.background,
} as const;

const styles = StyleSheet.create({ wrap: { gap: 6 } });
