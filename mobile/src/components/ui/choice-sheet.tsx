import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppText } from '@/components/ui/app-text';
import { brand } from '@/constants/brand';

export type Choice<T> = { value: T; label: string; hint?: string };

type ChoiceSheetProps<T> = {
  visible: boolean;
  title: string;
  choices: Choice<T>[];
  selected?: T | null;
  emptyText?: string; // shown when there is nothing to choose
  onPick: (value: T) => void;
  onClose: () => void;
};

// A list that slides up from the bottom to choose ONE thing: the phone's answer to the website's drop-down list.
export function ChoiceSheet<T extends string | number | null>({ visible, title, choices, selected, emptyText, onPick, onClose }: ChoiceSheetProps<T>) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      {/* the dark area above the sheet: a tap on it closes the sheet */}
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <AppText variant="heading" style={styles.title}>
          {title}
        </AppText>
        <ScrollView keyboardShouldPersistTaps="handled">
          {choices.length === 0 && emptyText ? (
            <AppText color={brand.muted} style={styles.empty}>
              {emptyText}
            </AppText>
          ) : null}
          {choices.map((c) => (
            <Pressable key={String(c.value)} style={[styles.row, c.value === selected && styles.rowOn]} onPress={() => onPick(c.value)}>
              <AppText variant={c.value === selected ? 'bodyStrong' : 'body'}>{c.label}</AppText>
              {c.hint ? (
                <AppText variant="caption" color={brand.muted}>
                  {c.hint}
                </AppText>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.45)' },
  sheet: { maxHeight: '70%', backgroundColor: brand.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingTop: 16, paddingHorizontal: 16 },
  title: { marginBottom: 8 },
  empty: { paddingVertical: 16 },
  row: { paddingVertical: 12, paddingHorizontal: 12, borderRadius: 12 },
  rowOn: { backgroundColor: brand.primarySoft },
});
