import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ChoiceSheet, type Choice } from '@/components/ui/choice-sheet';
import { ExportButton } from '@/components/ui/export-button';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { usePaginated } from '@/hooks/use-paginated';
import { put } from '@/lib/handoff';
import type { AdminUser, RoleOption, UserFilterOptions } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/users/';
type Filters = Record<string, string>;
type Field = { key: string; label: string; options: Choice<string>[] };

// Turn { role: 'X', batch: '2' } into "role=X&batch=2" (empty values are left out).
function toQuery(parts: Filters): string {
  return Object.entries(parts)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&');
}

// Phase 5 (Super Admin): the website's "Users & roles" list. The SERVER searches and filters (there may be a
// thousand people), 20 at a time; scrolling to the end brings the next 20. The numbers beside each filter choice
// are head counts that follow the search and the other filters. A tap on a person opens their page.
export default function ManageUsers() {
  const { t } = useTranslation();
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState(''); // the search after the person stopped typing
  // the list opens on real accounts: students still on a slip are followed in Register students
  const [filters, setFilters] = useState<Filters>({ account: 'real' });
  const [sheet, setSheet] = useState<Field | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const params = toQuery({ search: query, ...filters });
  const users = usePaginated<AdminUser>(`${BASE}?${params}`);
  const roles = useApi<RoleOption[]>('/api/admin-console/roles/');
  const options = useApi<UserFilterOptions>(`${BASE}filters/?${params}`);

  // Coming back from a person's page: their roles or status may have changed.
  const { reload } = users;
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  const o = options.data;
  // the head count of one choice ("" while the counts are still loading)
  const n = (key: string, value: string) => (o?.counts ? ` (${o.counts[key]?.[value] ?? 0})` : '');
  const roleLabel = (name: string) => t(`role_${name}`, roles.data?.find((r) => r.name === name)?.label ?? name);

  const fields: Field[] = [
    { key: 'role', label: t('adm_all_roles'), options: (roles.data ?? []).map((r) => ({ value: r.name, label: roleLabel(r.name) })) },
    { key: 'account', label: t('flt_account'), options: [{ value: 'real', label: t('flt_acc_real') + n('account', 'real') }, { value: 'slip', label: t('flt_acc_slip') + n('account', 'slip') }] },
    { key: 'gender', label: t('flt_gender'), options: [{ value: 'M', label: t('flt_male') + n('gender', 'M') }, { value: 'F', label: t('flt_female') + n('gender', 'F') }] },
    { key: 'batch', label: t('flt_batch'), options: (o?.batches ?? []).map((b) => ({ value: String(b), label: t('flt_batch_n', { n: b }) + n('batch', String(b)) })) },
    { key: 'department', label: t('flt_department'), options: (o?.departments ?? []).map((d) => ({ value: d, label: d + n('department', d.toLowerCase()) })) },
    {
      key: 'group',
      label: t('flt_group'),
      options: [{ value: 'none', label: t('flt_no_group') + n('group', 'none') }, ...(o?.groups ?? []).map((g) => ({ value: String(g.id), label: g.name + n('group', String(g.id)) }))],
    },
    { key: 'family', label: t('flt_family'), options: [{ value: 'has', label: t('flt_has_family') + n('family', 'has') }, { value: 'none', label: t('flt_no_family') + n('family', 'none') }] },
    { key: 'dorm_block', label: t('flt_dorm'), options: (o?.dorm_blocks ?? []).map((b) => ({ value: String(b), label: t('adm_block_n', { n: b }) + n('dorm_block', String(b)) })) },
    { key: 'section', label: t('flt_section'), options: (o?.sections ?? []).map((s) => ({ value: String(s), label: t('adm_section_n', { n: s }) + n('section', String(s)) })) },
    { key: 'stage', label: t('usr_stage'), options: [{ value: 'student', label: t('usr_stage_student') + n('stage', 'student') }, { value: 'graduated', label: t('usr_stage_graduated') + n('stage', 'graduated') }] },
    { key: 'status', label: t('flt_status'), options: [{ value: 'active', label: t('adm_active') + n('status', 'active') }, { value: 'inactive', label: t('adm_inactive') + n('status', 'inactive') }] },
  ];

  const setFilter = (key: string, value: string) =>
    setFilters((prev) => {
      const next = { ...prev };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });
  // "changed" = anything other than the opening state (real accounts, no search)
  const changed = query !== '' || Object.keys(filters).length !== 1 || filters.account !== 'real';

  function open(user: AdminUser) {
    put('user', user.id, user); // the person's page takes the whole person from the shelf: no second request
    router.push(`/manage/user?id=${user.id}` as never);
  }

  const firstLoad = users.loading && users.items.length === 0;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
      <FlatList
        data={firstLoad ? [] : users.items}
        keyExtractor={(u) => String(u.id)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshing={users.refreshing}
        onRefresh={users.reload}
        onEndReached={users.loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText color={brand.muted}>{t('adm_users_desc')}</AppText>
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t('adm_search_users')}
              placeholderTextColor={brand.muted}
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />
            <View style={styles.pills}>
              {fields.map((f) => {
                const chosen = f.options.find((x) => x.value === filters[f.key]);
                // the button shows the chosen value without its count ("Year 2", not "Year 2 (140)")
                return <AppButton key={f.key} small kind={chosen ? 'primary' : 'outline'} text={chosen ? chosen.label.replace(/ \(\d+\)$/, '') : f.label} onPress={() => setSheet(f)} />;
              })}
              {changed ? (
                <AppButton
                  small
                  kind="danger"
                  text={t('flt_clear')}
                  onPress={() => {
                    setFilters({ account: 'real' });
                    setSearch('');
                  }}
                />
              ) : null}
            </View>
            {users.count !== null ? <AppText variant="bodyStrong">{t('adm_n_users', { n: users.count })}</AppText> : null}
            <ExportButton path={`${BASE}export/?${params}`} fileName="users.xlsx" label={t('usr_export')} disabled={users.count === 0} />
            {firstLoad ? <LoadingView /> : null}
            {users.error && users.items.length === 0 ? <ErrorView message={users.error.message} onRetry={users.retry} /> : null}
          </View>
        }
        ListEmptyComponent={firstLoad || users.error ? undefined : <EmptyView icon="person-search" message={t('adm_no_users')} />}
        renderItem={({ item: u }) => (
          <Card style={[styles.card, !u.is_active && styles.off]} onPress={() => open(u)}>
            <AppText variant="bodyStrong">{u.full_name || u.email}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {u.email}
            </AppText>
            <View style={styles.pills}>
              {u.gender ? <Chip text={u.gender === 'M' ? t('flt_male') : t('flt_female')} tone="grey" /> : null}
              {u.batch_year ? <Chip text={t('flt_batch_n', { n: u.batch_year })} tone="grey" /> : null}
              {u.department ? <Chip text={u.department} tone="grey" /> : null}
              {u.student_status === 'GRADUATED' ? <Chip text={t('usr_stage_graduated')} tone="green" /> : null}
              {u.service_group ? <Chip text={u.service_group} tone="blue" /> : null}
            </View>
            <View style={styles.pills}>
              {u.roles.length === 0 ? <Chip text={t('adm_no_roles')} tone="grey" /> : u.roles.map((r) => <Chip key={r} text={roleLabel(r)} tone="amber" />)}
              <Chip text={u.is_active ? t('adm_active') : t('adm_inactive')} tone={u.is_active ? 'green' : 'red'} />
              {u.setup?.pending ? (
                <Chip
                  text={u.setup.expired ? t('slip_expired') : u.setup.needs_name ? t('slip_no_name') : t('slip_days', { n: u.setup.days_left })}
                  tone={u.setup.expired ? 'red' : 'amber'}
                />
              ) : null}
            </View>
          </Card>
        )}
      />

      <ChoiceSheet
        visible={sheet !== null}
        title={sheet?.label ?? ''}
        choices={sheet ? [{ value: '', label: t('all') }, ...sheet.options] : []}
        selected={sheet ? (filters[sheet.key] ?? '') : ''}
        onPick={(value) => {
          if (sheet) setFilter(sheet.key, value);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.background },
  list: { padding: 20, gap: 12, flexGrow: 1 },
  header: { gap: 10, marginBottom: 4 },
  card: { gap: 6 },
  off: { opacity: 0.6 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  input: {
    fontFamily: font.regular,
    color: brand.text,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: brand.card,
  },
});
