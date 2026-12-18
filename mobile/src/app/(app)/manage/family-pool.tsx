import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { ParentPool, PoolPerson } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/families/parents/pool/';

// Name, "father" or "mother" tag, year and department of one person.
function Who({ person }: { person: PoolPerson }) {
  const { t } = useTranslation();
  return (
    <View style={styles.grow}>
      <AppText variant="bodyStrong">{person.full_name}</AppText>
      <View style={styles.line}>
        <Chip text={person.gender === 'F' ? t('fp_mother_tag') : t('fp_father_tag')} tone={person.gender === 'F' ? 'rose' : 'blue'} />
        <AppText variant="caption" color={brand.muted} style={styles.grow}>
          {[person.year ? t('fam_year_n', { n: person.year }) : null, person.department].filter(Boolean).join(' · ')}
        </AppText>
      </View>
    </View>
  );
}

// Phase 6c (Family Admin and Super Admin): who may become a father or mother.
// 1. Choose a student (the server checks: year 2 or above, not a graduate).  2. After the training: Mark trained.
// 3. Only TRAINED people can be named father or mother (next screen).
export default function FamilyPool() {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const [pool, setPool] = useState<ParentPool | null>(null);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [note, setNote] = useState(''); // "who recommended?", saved with the next person chosen
  const [busy, setBusy] = useState<number | null>(null); // the person being saved
  const [error, setError] = useState('');

  const load = useCallback(
    async (term: string) => {
      try {
        const query = term.trim() ? `?search=${encodeURIComponent(term.trim())}` : '';
        setPool(await apiRequest<ParentPool>(`${BASE}${query}`, { token: accessToken }));
        setLoadError('');
      } catch (e) {
        setLoadError(friendlyError(e, t('att_err_generic')));
      }
    },
    [accessToken, t],
  );

  // Wait until the person stops typing for a moment, then ask the server (not one request per letter).
  useEffect(() => {
    const timer = setTimeout(() => load(search), 300);
    return () => clearTimeout(timer);
  }, [search, load]);

  async function run(id: number, method: 'POST' | 'PATCH' | 'DELETE', path: string, body?: unknown) {
    setBusy(id);
    setError('');
    try {
      await apiRequest(path, { method, body, token: accessToken });
      await load(search);
    } catch (e) {
      setError(friendlyError(e, t('adm_save_failed')));
    } finally {
      setBusy(null);
    }
  }

  const choose = async (p: PoolPerson) => {
    await run(p.id, 'POST', BASE, { user_id: p.id, note: note.trim() });
    setNote('');
  };
  const setStatus = (id: number, status: 'SELECTED' | 'TRAINED') => run(id, 'PATCH', `${BASE}${id}/`, { status });
  const remove = (id: number) => run(id, 'DELETE', `${BASE}${id}/`);

  if (!pool) {
    return <Screen title={t('pc_title')}>{loadError ? <ErrorView message={loadError} onRetry={() => load(search)} /> : <LoadingView />}</Screen>;
  }

  const selected = pool.chosen.filter((c) => c.status === 'SELECTED');
  const trained = pool.chosen.filter((c) => c.status === 'TRAINED');

  return (
    <Screen title={t('pc_title')} subtitle={t('pc_hint')}>
      {error || loadError ? (
        <Card style={styles.errorCard}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {error || loadError}
          </AppText>
        </Card>
      ) : null}

      <AppText variant="heading">
        {t('pc_selected')} ({selected.length})
      </AppText>
      {selected.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('pc_none_selected')}</AppText>
        </Card>
      ) : (
        selected.map((c) => (
          <Card key={c.id} style={styles.card}>
            <Who person={c} />
            {c.note ? (
              <AppText variant="caption" color={brand.muted}>
                {c.note}
              </AppText>
            ) : null}
            <View style={styles.actions}>
              <AppButton small text={t('pc_mark_trained')} disabled={busy !== null} onPress={() => setStatus(c.id, 'TRAINED')} />
              <AppButton small kind="danger" text={t('adm_remove')} disabled={busy !== null} onPress={() => remove(c.id)} />
            </View>
          </Card>
        ))
      )}

      <AppText variant="heading" style={styles.section}>
        {t('pc_trained')} ({trained.length})
      </AppText>
      {trained.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('pc_none_trained')}</AppText>
        </Card>
      ) : (
        trained.map((c) => (
          <Card key={c.id} style={styles.card}>
            <Who person={c} />
            {c.assigned ? (
              <Chip text={t('pc_leads')} tone="green" />
            ) : (
              <View style={styles.actions}>
                <AppButton small kind="outline" text={t('pc_not_trained')} disabled={busy !== null} onPress={() => setStatus(c.id, 'SELECTED')} />
                <AppButton small kind="danger" text={t('adm_remove')} disabled={busy !== null} onPress={() => remove(c.id)} />
              </View>
            )}
          </Card>
        ))
      )}

      <AppText variant="heading" style={styles.section}>
        {t('pc_suggestions')}
      </AppText>
      <TextInput
        value={search}
        onChangeText={setSearch}
        placeholder={t('adm_search_users')}
        placeholderTextColor={brand.muted}
        autoCapitalize="none"
        autoCorrect={false}
        style={styles.input}
      />
      <TextInput value={note} onChangeText={setNote} placeholder={t('pc_note')} placeholderTextColor={brand.muted} maxLength={200} style={styles.input} />
      {pool.suggestions.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('adm_no_users')}</AppText>
        </Card>
      ) : (
        pool.suggestions.map((p) => (
          <Card key={p.id} style={styles.row}>
            <Who person={p} />
            <AppButton small kind="outline" text={t('pc_choose')} disabled={busy !== null} onPress={() => choose(p)} />
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
  section: { marginTop: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1 },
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
