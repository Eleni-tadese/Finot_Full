import { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ExportButton } from '@/components/ui/export-button';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { usePaginated } from '@/hooks/use-paginated';
import { etDate } from '@/lib/ethiopia-time';
import type { SlipRow, SlipStep, SlipSummary } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/accounts/import/progress/';
type Filter = SlipStep | 'expired' | 'not_done' | '';
type Tone = 'amber' | 'blue' | 'green' | 'red';
const TILES: { key: Exclude<Filter, 'not_done' | ''>; tone: Tone }[] = [
  { key: 'never', tone: 'amber' },
  { key: 'no_name', tone: 'amber' },
  { key: 'on_slip', tone: 'blue' },
  { key: 'needs_password', tone: 'blue' },
  { key: 'done', tone: 'green' },
  { key: 'expired', tone: 'red' },
];

// Phase 5g (Super Admin): where every login slip stands. Each student is in ONE step:
// has not signed in -> name not written -> still on the slip email -> real email, password not changed -> finished.
// Tap a number to see those students. The server filters and searches; 20 rows at a time.
export default function SlipProgress() {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<Filter>('not_done');
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const params = [filter ? `state=${filter}` : '', query ? `q=${encodeURIComponent(query)}` : ''].filter(Boolean).join('&');
  const rows = usePaginated<SlipRow>(`${BASE}?${params}`);
  // the six numbers come with the first page; read on their own so the list hook stays simple
  const totals = useApi<{ summary: SlipSummary }>(`${BASE}?${params}`);
  const s = totals.data?.summary;

  const stepLabel = (step: SlipStep | 'expired') =>
    step === 'never'
      ? t('slip_never')
      : step === 'no_name'
        ? t('slp_no_name')
        : step === 'on_slip'
          ? t('slip_on_slip')
          : step === 'needs_password'
            ? t('slip_needs_password')
            : step === 'done'
              ? t('slip_done')
              : t('slp_expired');
  const firstLoad = rows.loading && rows.items.length === 0;
  const pct = s && s.total > 0 ? Math.round((s.done * 100) / s.total) : 0;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
      <FlatList
        data={firstLoad ? [] : rows.items}
        keyExtractor={(r) => String(r.id)}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        refreshing={rows.refreshing}
        onRefresh={() => {
          rows.reload();
          totals.reload();
        }}
        onEndReached={rows.loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppText color={brand.muted}>{t('slip_hint')}</AppText>
            {s ? (
              <>
                <AppText variant="bodyStrong">
                  {t('slip_total', { n: s.total })} · {t('slip_pct', { n: pct })}
                </AppText>
                <View style={styles.tiles}>
                  {TILES.map(({ key, tone }) => (
                    // a second tap on the chosen number goes back to "not finished"
                    <Pressable key={key} onPress={() => setFilter(filter === key ? 'not_done' : key)} style={[styles.tile, filter === key && styles.tileOn]}>
                      <AppText variant="title" color={tone === 'red' ? brand.danger : tone === 'green' ? brand.success : tone === 'amber' ? brand.warning : brand.primary}>
                        {s[key]}
                      </AppText>
                      <AppText variant="caption" color={brand.muted} style={styles.center}>
                        {stepLabel(key)}
                      </AppText>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}
            <View style={styles.pills}>
              {(
                [
                  ['not_done', t('slip_f_open')],
                  ['', t('slip_f_all')],
                ] as [Filter, string][]
              ).map(([key, label]) => (
                <Pressable key={key || 'all'} onPress={() => setFilter(key)} style={[styles.pill, filter === key && styles.pillOn]}>
                  <AppText variant="caption" color={filter === key ? '#ffffff' : brand.text} style={styles.pillText}>
                    {label}
                  </AppText>
                </Pressable>
              ))}
            </View>
            <TextInput value={search} onChangeText={setSearch} placeholder={t('slip_search')} placeholderTextColor={brand.muted} autoCapitalize="none" autoCorrect={false} style={styles.input} />
            <ExportButton path={`${BASE}export/?${params}`} fileName="slip-progress.xlsx" label={t('slip_download')} />
            {firstLoad ? <LoadingView /> : null}
            {rows.error && rows.items.length === 0 ? <ErrorView message={rows.error.message} onRetry={rows.retry} /> : null}
          </View>
        }
        ListEmptyComponent={firstLoad || rows.error ? undefined : <EmptyView icon="badge" message={t('slip_empty')} />}
        renderItem={({ item: r }) => (
          <Card style={styles.card}>
            <AppText variant="bodyStrong">{r.name || t('slip_no_name_yet')}</AppText>
            <AppText variant="caption" color={brand.muted} selectable>
              {r.email}
            </AppText>
            <View style={styles.pills}>
              <Chip text={stepLabel(r.step)} tone={r.step === 'done' ? 'green' : r.step === 'never' || r.step === 'no_name' ? 'amber' : 'blue'} />
              {r.step === 'done' ? null : r.expired ? <Chip text={t('slip_locked')} tone="red" /> : <Chip text={t('slip_days_left', { n: r.days_left })} tone="grey" />}
            </View>
            <AppText variant="caption" color={brand.muted}>
              {t('slip_deadline')}: {etDate(r.deadline)}
            </AppText>
          </Card>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.background },
  list: { padding: 20, gap: 12, flexGrow: 1 },
  header: { gap: 10, marginBottom: 4 },
  card: { gap: 6 },
  center: { textAlign: 'center' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tile: { flexGrow: 1, flexBasis: '30%', alignItems: 'center', gap: 2, backgroundColor: brand.card, borderWidth: 1, borderColor: brand.border, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 6 },
  tileOn: { borderColor: brand.primary, borderWidth: 2, backgroundColor: brand.primarySoft },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: brand.border, backgroundColor: brand.card },
  pillOn: { backgroundColor: brand.primary, borderColor: brand.primary },
  pillText: { fontWeight: '600' },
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
