import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { brand, font } from '@/constants/brand';
import { apiRequest } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { AdminUser, Paginated } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Props = {
  label: string;
  hint?: string;
  role?: string; // only people who already hold this role (then the list shows without typing)
  exclude?: number[]; // ids not to offer (already chosen)
  onPick: (user: AdminUser) => void;
};

// Find ONE person by name or email in the Super Admin's user list and hand them to the screen.
// The server searches (there may be a thousand people); the phone waits a moment after the last letter.
export function UserSearch({ label, hint, role, exclude = [], onPick }: Props) {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const [search, setSearch] = useState('');
  const [results, setResults] = useState<AdminUser[]>([]);
  const needsTyping = !role;
  const term = search.trim();
  const show = !needsTyping || term.length >= 2;

  useEffect(() => {
    if (needsTyping && term.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false; // a slow answer for an old search must not replace a newer one
    const timer = setTimeout(() => {
      const query = [term ? `search=${encodeURIComponent(term)}` : '', role ? `role=${encodeURIComponent(role)}` : ''].filter(Boolean).join('&');
      apiRequest<Paginated<AdminUser>>(`/api/admin-console/users/?${query}`, { token: accessToken })
        .then((page) => {
          if (!cancelled) setResults(page.results.filter((u) => u.is_active));
        })
        .catch(() => {
          if (!cancelled) setResults([]);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [term, role, needsTyping, accessToken]);

  const shown = results.filter((u) => !exclude.includes(u.id)).slice(0, 8);

  return (
    <View style={styles.wrap}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      {hint ? (
        <AppText variant="caption" color={brand.muted}>
          {hint}
        </AppText>
      ) : null}
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder={t('adm_search_users')}
        placeholderTextColor={brand.muted}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />
      {show && shown.length === 0 && (term.length >= 2 || !needsTyping) ? (
        <AppText variant="caption" color={brand.muted}>
          {t('adm_no_users')}
        </AppText>
      ) : null}
      {show
        ? shown.map((u) => (
            <Pressable
              key={u.id}
              style={styles.result}
              onPress={() => {
                onPick(u);
                setSearch('');
              }}>
              <AppText variant="bodyStrong">{u.full_name || u.email}</AppText>
              <AppText variant="caption" color={brand.muted}>
                {u.email}
              </AppText>
            </Pressable>
          ))
        : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  result: { borderWidth: 1, borderColor: brand.border, borderRadius: 12, paddingVertical: 8, paddingHorizontal: 12 },
  input: {
    fontFamily: font.regular,
    color: brand.text,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: brand.background,
  },
});
