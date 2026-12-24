import { useEffect, useState } from 'react';
import { FlatList, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ChoiceSheet, type Choice } from '@/components/ui/choice-sheet';
import { DateField } from '@/components/ui/date-field';
import { ExportButton } from '@/components/ui/export-button';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { usePaginated } from '@/hooks/use-paginated';
import { apiRequest, friendlyError } from '@/lib/api';
import { etDate, etToday } from '@/lib/ethiopia-time';
import { useSession } from '@/lib/session';
import type { DonationRow, DonationsSummary } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/donations/';
const FUNDS = ['support', 'weekly', 'building', 'charity', 'special', 'other'];
type Filters = Record<string, string>;
type Field = { key: string; label: string; options: Choice<string>[] };

const money = (v: number | string) => `${Number(v).toLocaleString()} ETB`;

// Phase 5f (Super Admin): every donation, from students and from visitors without an account.
// "Collected" counts only payments the payment company (Chapa) confirmed. "Check pending payments" asks Chapa
// now about every payment that is still waiting. The server searches and filters; 20 rows at a time.
export default function DonationsAdmin() {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState<Filters>({});
  const [sheet, setSheet] = useState<Field | null>(null);
  const [checking, setChecking] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const params = Object.entries({ search: query, ...filters })
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('&');
  const rows = usePaginated<DonationRow>(`${BASE}?${params}`);
  // the totals come with the first page; they are read on their own so the list hook stays simple
  const totals = useApi<{ summary: DonationsSummary }>(`${BASE}?${params}`);
  const s = totals.data?.summary;

  const setFilter = (key: string, value: string) =>
    setFilters((prev) => {
      const next = { ...prev };
      if (value) next[key] = value;
      else delete next[key];
      return next;
    });

  async function checkPending() {
    setChecking(true);
    setNote(null);
    try {
      const r = await apiRequest<{ checked: number; completed: number; failed: number }>(`${BASE}recheck/`, { method: 'POST', body: {}, token: accessToken });
      setNote({ ok: true, text: t('don_checked', { n: r.checked, c: r.completed, f: r.failed }) });
      rows.reload();
      totals.reload();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setChecking(false);
    }
  }

  const fields: Field[] = [
    { key: 'status', label: t('don_all_status'), options: [{ value: 'COMPLETED', label: t('don_completed') }, { value: 'PENDING', label: t('don_pending') }, { value: 'FAILED', label: t('don_failed') }] },
    { key: 'kind', label: t('don_all_donors'), options: [{ value: 'student', label: t('don_students') }, { value: 'guest', label: t('don_guests') }] },
    { key: 'fund', label: t('don_all_funds'), options: FUNDS.map((f) => ({ value: f, label: t(`don_fund_${f}`) })) },
  ];
  const hasFilter = Object.keys(filters).length > 0 || query !== '';
  const firstLoad = rows.loading && rows.items.length === 0;
  const tone = (status: string) => (status === 'COMPLETED' ? 'green' : status === 'FAILED' ? 'red' : 'amber');
  const statusText = (status: string) => (status === 'COMPLETED' ? t('don_completed') : status === 'FAILED' ? t('don_failed') : t('don_pending'));
  const funds = (s?.by_fund ?? []).filter((f) => Number(f.amount) > 0);

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
      <FlatList
        data={firstLoad ? [] : rows.items}
        keyExtractor={(d) => String(d.id)}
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
            <AppText color={brand.muted}>{t('don_desc')}</AppText>
            {s ? (
              <>
                <View style={styles.stats}>
                  <Stat n={money(s.collected)} label={t('don_collected')} />
                  <Stat n={String(s.pending)} label={t('don_pending')} warn={s.pending > 0} />
                  <Stat n={String(s.failed)} label={t('don_failed')} bad={s.failed > 0} />
                </View>
                {funds.length > 0 ? (
                  <Card style={styles.card}>
                    <AppText variant="bodyStrong">{t('don_by_fund')}</AppText>
                    {funds.map((f) => (
                      <View key={f.key} style={styles.line}>
                        <AppText color={brand.muted} style={styles.grow}>
                          {t(`don_fund_${f.key}`, f.label)}
                        </AppText>
                        <AppText variant="bodyStrong">{money(f.amount)}</AppText>
                      </View>
                    ))}
                  </Card>
                ) : null}
              </>
            ) : null}

            <AppButton kind="outline" text={checking ? t('don_checking') : t('don_check_pending')} disabled={checking} onPress={checkPending} />
            <ExportButton path={`donations/${params ? `?${params}` : ''}`} fileName="donations.xlsx" />
            {note ? (
              <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
                <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
                  {note.text}
                </AppText>
              </Card>
            ) : null}

            <TextInput value={search} onChangeText={setSearch} placeholder={t('don_search')} placeholderTextColor={brand.muted} autoCapitalize="none" autoCorrect={false} style={styles.input} />
            <View style={styles.pills}>
              {fields.map((f) => {
                const chosen = f.options.find((o) => o.value === filters[f.key]);
                return <AppButton key={f.key} small kind={chosen ? 'primary' : 'outline'} text={chosen ? chosen.label : f.label} onPress={() => setSheet(f)} />;
              })}
              {/* the dates: a tap adds the filter (starting today), the date field then lets it be changed */}
              {filters.date_from ? null : <AppButton small kind="outline" text={t('don_from')} onPress={() => setFilter('date_from', etToday())} />}
              {filters.date_to ? null : <AppButton small kind="outline" text={t('don_to')} onPress={() => setFilter('date_to', etToday())} />}
              {hasFilter ? (
                <AppButton
                  small
                  kind="danger"
                  text={t('flt_clear')}
                  onPress={() => {
                    setFilters({});
                    setSearch('');
                  }}
                />
              ) : null}
            </View>
            {filters.date_from ? <DateField label={t('don_from')} value={filters.date_from} onChange={(v) => setFilter('date_from', v)} /> : null}
            {filters.date_to ? <DateField label={t('don_to')} value={filters.date_to} onChange={(v) => setFilter('date_to', v)} /> : null}

            {rows.count !== null ? (
              <AppText variant="bodyStrong">{t('don_n_rows', { n: rows.count })}</AppText>
            ) : null}
            {firstLoad ? <LoadingView /> : null}
            {rows.error && rows.items.length === 0 ? <ErrorView message={rows.error.message} onRetry={rows.retry} /> : null}
          </View>
        }
        ListEmptyComponent={firstLoad || rows.error ? undefined : <EmptyView icon="volunteer-activism" message={hasFilter ? t('don_none_match') : t('don_none')} />}
        renderItem={({ item: d }) => (
          <Card style={styles.card}>
            <View style={styles.line}>
              <AppText variant="bodyStrong" style={styles.grow}>
                {d.donor}
              </AppText>
              <AppText variant="heading" color={brand.primary}>
                {Number(d.amount).toLocaleString()} {d.currency}
              </AppText>
            </View>
            <AppText variant="caption" color={brand.muted}>
              {[d.email, etDate(d.date)].filter(Boolean).join(' · ')}
            </AppText>
            <View style={styles.pills}>
              <Chip text={statusText(d.status)} tone={tone(d.status)} />
              <Chip text={d.kind === 'guest' ? t('don_guests') : t('don_students')} tone="grey" />
              <Chip text={t(`don_fund_${d.fund}`, d.fund_label)} tone="blue" />
            </View>
            <AppText variant="caption" color={brand.muted} selectable>
              {d.reference}
            </AppText>
          </Card>
        )}
      />

      <ChoiceSheet
        visible={sheet !== null}
        title={sheet?.label ?? ''}
        choices={sheet ? [{ value: '', label: sheet.label }, ...sheet.options] : []}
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

function Stat({ n, label, warn = false, bad = false }: { n: string; label: string; warn?: boolean; bad?: boolean }) {
  return (
    <View style={styles.stat}>
      <AppText variant="heading" color={bad ? brand.danger : warn ? brand.warning : brand.primary} style={styles.center}>
        {n}
      </AppText>
      <AppText variant="caption" color={brand.muted} style={styles.center}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.background },
  list: { padding: 20, gap: 12, flexGrow: 1 },
  header: { gap: 10, marginBottom: 4 },
  card: { gap: 6 },
  center: { textAlign: 'center' },
  grow: { flex: 1 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: brand.card, borderWidth: 1, borderColor: brand.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6 },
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
