import { MaterialIcons } from '@expo/vector-icons';
import { TabList, Tabs, TabSlot, TabTrigger, type TabTriggerSlotProps } from 'expo-router/ui';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { brand } from '@/constants/brand';
import { isStaff } from '@/lib/roles';
import { useSession } from '@/lib/session';
import { useTranslation } from 'react-i18next';

// The BROWSER version of app-tabs.tsx (Expo picks the ".web" file when the app runs as a web page).
// The phone's bottom bar is drawn by Android or iOS itself and does not exist in a browser, so here the bar is
// built from plain boxes: at the bottom on a narrow window (a phone's browser), down the left side on a wide one.
// The tabs, their names and the "Manage only for role holders" rule are the same as on the phone.
type Item = { name: string; href: string; label: string; icon: keyof typeof MaterialIcons.glyphMap; staffOnly?: boolean };

const ITEMS: Item[] = [
  { name: 'index', href: '/', label: 'm_home', icon: 'home' },
  { name: 'events', href: '/events', label: 'tab_events', icon: 'calendar-month' },
  { name: 'courses', href: '/courses', label: 'adm_nav_courses', icon: 'school' },
  { name: 'manage', href: '/manage', label: 'mng_tab', icon: 'admin-panel-settings', staffOnly: true },
  { name: 'notifications', href: '/notifications', label: 'm_alerts', icon: 'notifications' },
  { name: 'profile', href: '/profile', label: 'profile', icon: 'person' },
];

const WIDE = 700; // from this width the bar moves to the left side

export default function AppTabs() {
  const { t } = useTranslation();
  const { user } = useSession();
  const { width } = useWindowDimensions();
  const wide = width >= WIDE;
  // a tab that is not drawn is not in the bar, so students never see Manage
  const items = ITEMS.filter((item) => !item.staffOnly || isStaff(user));

  const bar = (
    <TabList style={wide ? styles.rail : styles.bottom}>
      {items.map((item) => (
        <TabTrigger key={item.name} name={item.name} href={item.href as never} asChild>
          <TabButton icon={item.icon} label={t(item.label)} />
        </TabTrigger>
      ))}
    </TabList>
  );

  return (
    <Tabs style={[styles.root, wide && styles.rootWide]}>
      {wide ? bar : null}
      <View style={styles.content}>
        <TabSlot style={styles.slot} />
      </View>
      {wide ? null : bar}
    </Tabs>
  );
}

// One button of the bar: an icon over a short label; the open one sits on a soft amber pill.
function TabButton({ icon, label, isFocused, ...props }: TabTriggerSlotProps & { icon: keyof typeof MaterialIcons.glyphMap; label: string }) {
  return (
    <Pressable {...(props as object)} accessibilityLabel={label} style={styles.button}>
      <View style={[styles.pill, isFocused && styles.pillActive]}>
        <MaterialIcons name={icon} size={24} color={brand.primary} />
      </View>
      <AppText variant="caption" color={isFocused ? brand.primary : brand.muted} style={isFocused ? styles.labelActive : undefined} numberOfLines={1}>
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: brand.background },
  rootWide: { flexDirection: 'row' },
  content: { flex: 1 },
  slot: { flex: 1 },
  bottom: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingVertical: 6,
    backgroundColor: brand.card,
    borderTopWidth: 1,
    borderTopColor: brand.border,
  },
  rail: {
    width: 96,
    flexDirection: 'column',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 20,
    backgroundColor: brand.card,
    borderRightWidth: 1,
    borderRightColor: brand.border,
  },
  button: { alignItems: 'center', gap: 2, minWidth: 56 },
  pill: { width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  pillActive: { backgroundColor: brand.accentSoft },
  labelActive: { fontWeight: '700' },
});
