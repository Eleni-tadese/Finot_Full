import { MaterialIcons } from '@expo/vector-icons';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { brand } from '@/constants/brand';

type Props = { label: string; value: string; onChange: (hhmm: string) => void };

const two = (n: number) => String(n).padStart(2, '0');

// "14:30" -> a Date whose clock shows 14:30. Only the hour and the minute matter: the day is thrown away,
// so no time zone can move the time.
function toClock(value: string): Date {
  const [hour, minute] = value.split(':').map(Number);
  const d = new Date();
  d.setHours(hour || 0, minute || 0, 0, 0);
  return d;
}
const fromClock = (d: Date) => `${two(d.getHours())}:${two(d.getMinutes())}`;

// A time of day as "HH:MM" text (24 hours). Android opens its own clock; an iPhone shows a wheel under the field.
export function TimeField({ label, value, onChange }: Props) {
  const [showIos, setShowIos] = useState(false);

  function open() {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: toClock(value),
        mode: 'time',
        is24Hour: true,
        onChange: (_event, picked) => {
          if (picked) onChange(fromClock(picked));
        },
      });
    } else {
      setShowIos((s) => !s);
    }
  }

  return (
    <View style={styles.wrap}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <Pressable onPress={open} style={styles.field}>
        <MaterialIcons name="schedule" size={20} color={brand.primary} />
        <AppText variant="bodyStrong">{value}</AppText>
      </Pressable>
      {showIos ? (
        <DateTimePicker
          value={toClock(value)}
          mode="time"
          display="spinner"
          is24Hour
          onChange={(_event, picked) => {
            if (picked) onChange(fromClock(picked));
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: brand.background,
  },
});
