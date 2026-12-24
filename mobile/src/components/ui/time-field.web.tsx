import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { brand, font } from '@/constants/brand';

type Props = { label: string; value: string; onChange: (hhmm: string) => void };

// The BROWSER version of time-field.tsx: the browser's own time box, which gives "HH:MM" text (24 hours).
export function TimeField({ label, value, onChange }: Props) {
  return (
    <View style={styles.wrap}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <input type="time" value={value} onChange={(event) => event.target.value && onChange(event.target.value.slice(0, 5))} style={box} />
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
