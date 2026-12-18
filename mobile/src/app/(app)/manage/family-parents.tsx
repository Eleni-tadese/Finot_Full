import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { AdminFamily, AssignParentsResult, ParentCandidate, ParentCandidates } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Picks = Record<number, number>; // person id -> family id
type Side = 'father' | 'mother';

const byName = (a: AdminFamily, b: AdminFamily) => a.name.localeCompare(b.name, undefined, { numeric: true });

// Phase 6d (Family Admin and Super Admin): name the fathers and mothers quickly.
// The TRAINED, free people are listed; each gets a "Put in family" choice. "Fill automatically" only proposes.
// Save sends every choice in ONE request; the server checks each row and tells which ones it refused.
export default function FamilyParents() {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const [families, setFamilies] = useState<AdminFamily[] | null>(null);
  const [cand, setCand] = useState<ParentCandidates | null>(null);
  const [loadError, setLoadError] = useState('');
  const [fatherPick, setFatherPick] = useState<Picks>({});
  const [motherPick, setMotherPick] = useState<Picks>({});
  const [search, setSearch] = useState('');
  const [asking, setAsking] = useState<{ side: Side; person: ParentCandidate } | null>(null); // whose family list is open
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [failed, setFailed] = useState<string[]>([]);

  const load = useCallback(async () => {
    try {
      const [list, people] = await Promise.all([
        apiRequest<{ results: AdminFamily[] }>('/api/admin-console/families/', { token: accessToken }),
        apiRequest<ParentCandidates>('/api/admin-console/families/parents/candidates/', { token: accessToken }),
      ]);
      setFamilies(list.results);
      setCand(people);
      setLoadError('');
    } catch (e) {
      setLoadError(friendlyError(e, t('att_err_generic')));
    }
  }, [accessToken, t]);

  useEffect(() => {
    load();
  }, [load]);

  const needFather = useMemo(() => (families ?? []).filter((f) => !f.father).sort(byName), [families]);
  const needMother = useMemo(() => (families ?? []).filter((f) => !f.mother).sort(byName), [families]);

  if (!families || !cand) {
    return <Screen title={t('fp_title')}>{loadError ? <ErrorView message={loadError} onRetry={load} /> : <LoadingView />}</Screen>;
  }
  if (needFather.length === 0 && needMother.length === 0) {
    return (
      <Screen title={t('fp_title')}>
        <Card>
          <AppText color={brand.muted}>{families.length === 0 ? t('fad_none') : t('fad_parents_done')}</AppText>
        </Card>
      </Screen>
    );
  }

  const term = search.trim().toLowerCase();
  const matches = (p: ParentCandidate) => !term || p.full_name.toLowerCase().includes(term) || p.email.toLowerCase().includes(term);
  const chosen = Object.keys(fatherPick).length + Object.keys(motherPick).length;
  const familyName = (id: number) => families.find((f) => f.id === id)?.name ?? '';

  // Propose everything at once: the first free man for the first family without a father, and so on.
  function fill() {
    const fathers: Picks = {};
    const mothers: Picks = {};
    needFather.forEach((fam, i) => {
      if (cand!.fathers[i]) fathers[cand!.fathers[i].id] = fam.id;
    });
    needMother.forEach((fam, i) => {
      if (cand!.mothers[i]) mothers[cand!.mothers[i].id] = fam.id;
    });
    setFatherPick(fathers);
    setMotherPick(mothers);
  }

  async function save() {
    // one row per family: {family_id, father_id?, mother_id?}
    const byFamily = new Map<number, { family_id: number; father_id?: number; mother_id?: number }>();
    const rowFor = (id: number) => {
      if (!byFamily.has(id)) byFamily.set(id, { family_id: id });
      return byFamily.get(id)!;
    };
    Object.entries(fatherPick).forEach(([person, fam]) => {
      rowFor(fam).father_id = Number(person);
    });
    Object.entries(motherPick).forEach(([person, fam]) => {
      rowFor(fam).mother_id = Number(person);
    });
    setBusy(true);
    setNote(null);
    setFailed([]);
    try {
      const res = await apiRequest<AssignParentsResult>('/api/admin-console/families/parents/assign/', {
        method: 'POST',
        body: { assignments: [...byFamily.values()] },
        token: accessToken,
      });
      if (res.applied > 0) setNote({ ok: true, text: t('fp_saved', { n: res.applied }) });
      setFailed(res.results.filter((r) => !r.ok).map((r) => `${r.family_name}: ${Object.values(r.errors).join(' ')}`));
      setFatherPick({});
      setMotherPick({});
      await load();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  function column(side: Side, title: string, people: ParentCandidate[], need: AdminFamily[], picks: Picks) {
    const shown = people.filter(matches);
    return (
      <>
        <AppText variant="heading" style={styles.section}>
          {title}
        </AppText>
        <Chip text={t('fp_counts', { f: need.length, p: people.length })} tone={side === 'father' ? 'blue' : 'rose'} />
        {people.length < need.length ? (
          <AppText variant="caption" color={brand.warning}>
            {t('fp_short', { n: need.length - people.length })}
          </AppText>
        ) : null}
        {shown.length === 0 ? (
          <Card>
            <AppText color={brand.muted}>{t('adm_no_users')}</AppText>
          </Card>
        ) : (
          shown.map((p) => (
            <Card key={p.id} style={styles.row}>
              <View style={styles.grow}>
                <AppText variant="bodyStrong">{p.full_name}</AppText>
                <AppText variant="caption" color={brand.muted}>
                  {[t('fam_year_n', { n: p.year }), p.department].filter(Boolean).join(' · ')}
                </AppText>
              </View>
              <AppButton
                small
                kind={picks[p.id] ? 'primary' : 'outline'}
                text={picks[p.id] ? familyName(picks[p.id]) : t('fp_put_in')}
                disabled={busy || need.length === 0}
                onPress={() => setAsking({ side, person: p })}
              />
            </Card>
          ))
        )}
      </>
    );
  }

  // The list that opens for one person: the families of that side that nobody else was put in yet.
  const sheetPicks = asking?.side === 'father' ? fatherPick : motherPick;
  const sheetNeed = asking?.side === 'father' ? needFather : needMother;
  const taken = new Set(Object.values(sheetPicks));
  const current = asking ? (sheetPicks[asking.person.id] ?? null) : null;
  const sheetChoices = [
    ...(current !== null ? [{ value: 0, label: t('fad_no_choice') }] : []),
    ...sheetNeed.filter((f) => !taken.has(f.id) || f.id === current).map((f) => ({ value: f.id, label: f.name })),
  ];

  function pick(familyId: number) {
    if (!asking) return;
    const next = { ...sheetPicks };
    if (familyId) next[asking.person.id] = familyId;
    else delete next[asking.person.id];
    if (asking.side === 'father') setFatherPick(next);
    else setMotherPick(next);
    setAsking(null);
  }

  return (
    <Screen title={t('fp_title')} subtitle={t('fp_hint')}>
      <AppButton kind="outline" text={t('fp_fill')} disabled={busy} onPress={fill} />
      <AppButton kind="outline" text={t('fp_clear')} disabled={busy || chosen === 0} onPress={() => { setFatherPick({}); setMotherPick({}); }} />
      <AppButton text={busy ? t('adm_working') : t('fp_save', { n: chosen })} disabled={busy || chosen === 0} onPress={save} />

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}
      {failed.length > 0 ? (
        <Card style={styles.failed}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {t('fp_failed')}
          </AppText>
          {failed.map((m) => (
            <AppText key={m} variant="caption" color={brand.danger}>
              {m}
            </AppText>
          ))}
        </Card>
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

      {column('father', t('fp_fathers'), cand.fathers, needFather, fatherPick)}
      {column('mother', t('fp_mothers'), cand.mothers, needMother, motherPick)}

      <ChoiceSheet
        visible={asking !== null}
        title={asking ? `${t('fp_put_in')}: ${asking.person.full_name}` : ''}
        choices={sheetChoices}
        selected={current}
        emptyText={t('fad_none_free')}
        onPick={pick}
        onClose={() => setAsking(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  section: { marginTop: 8 },
  failed: { gap: 4, borderColor: brand.danger, borderWidth: 1.5 },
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
