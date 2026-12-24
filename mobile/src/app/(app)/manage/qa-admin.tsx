import { MaterialIcons } from '@expo/vector-icons';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { etDate } from '@/lib/ethiopia-time';
import { asList } from '@/lib/list';
import { useSession } from '@/lib/session';
import type { AdminPrivateQuestion, Counselor, Paginated, Specialization } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const SPECIALIZATIONS: Specialization[] = ['ACADEMIC', 'SOUL_TEACHER', 'FAMILY', 'PSYCHOTHERAPIST', 'OTHER'];
type Filter = 'needs' | 'unanswered' | 'all';

// Phase 5f (Super Admin): private questions and who may answer them.
// A counselor sees the private questions that match what they are ticked for. A PERSONAL question is sensitive:
// nobody sees it until the Super Admin assigns a counselor here. An assigned question is visible only to the
// assigned people. The second part ticks what each counselor answers.
export default function QaAdmin() {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const [questions, setQuestions] = useState<AdminPrivateQuestion[] | null>(null);
  const [counselors, setCounselors] = useState<Counselor[]>([]);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState<Filter>('needs');
  const [assigning, setAssigning] = useState<string | null>(null); // the question whose counselors are being chosen
  const [chosen, setChosen] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [q, c] = await Promise.all([
        apiRequest<AdminPrivateQuestion[] | Paginated<AdminPrivateQuestion>>('/api/qa/questions/counselor-queue/', { token: accessToken }),
        apiRequest<Counselor[]>('/api/admin-console/qa/counselors/', { token: accessToken }),
      ]);
      setQuestions(asList(q));
      setCounselors(c);
      setLoadError('');
    } catch (e) {
      setLoadError(friendlyError(e, t('adm_load_failed')));
    }
  }, [accessToken, t]);

  useEffect(() => {
    load();
  }, [load]);

  if (!questions) {
    return <Screen title={t('adm_qa_title')}>{loadError ? <ErrorView message={loadError} onRetry={load} /> : <LoadingView />}</Screen>;
  }

  const specLabel = (s: string | null | undefined) => (s && SPECIALIZATIONS.includes(s as Specialization) ? t(`specialization_${s}`) : '');
  const visible = filter === 'needs' ? questions.filter((q) => q.needs_assignment) : filter === 'unanswered' ? questions.filter((q) => q.answer_count === 0) : questions;
  const tabs: { key: Filter; label: string; n: number }[] = [
    { key: 'needs', label: t('adm_tab_needs'), n: questions.filter((q) => q.needs_assignment).length },
    { key: 'unanswered', label: t('adm_tab_unanswered'), n: questions.filter((q) => q.answer_count === 0).length },
    { key: 'all', label: t('adm_tab_all'), n: questions.length },
  ];

  function openAssign(q: AdminPrivateQuestion) {
    setAssigning(q.id);
    setChosen(q.assigned_to.map((a) => a.id));
    setNote(null);
  }

  async function saveAssignment(q: AdminPrivateQuestion) {
    setBusy(true);
    setNote(null);
    try {
      const updated = await apiRequest<AdminPrivateQuestion>(`/api/qa/questions/${q.id}/assign/`, { method: 'POST', body: { counselor_ids: chosen }, token: accessToken });
      setQuestions((prev) => (prev ?? []).map((x) => (x.id === q.id ? { ...x, assigned_to: updated.assigned_to, needs_assignment: updated.needs_assignment } : x)));
      setNote({ ok: true, text: t('adm_assignment_saved') });
      setAssigning(null);
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  // Tick or untick one thing a counselor answers. The tick moves at once; if the server refuses, it moves back.
  async function toggleSpec(c: Counselor, spec: Specialization) {
    const next = c.specializations.includes(spec) ? c.specializations.filter((s) => s !== spec) : [...c.specializations, spec];
    setCounselors((prev) => prev.map((x) => (x.id === c.id ? { ...x, specializations: next } : x)));
    try {
      await apiRequest(`/api/admin-console/qa/counselors/${c.id}/specializations/`, { method: 'PUT', body: { specializations: next }, token: accessToken });
    } catch (e) {
      setCounselors((prev) => prev.map((x) => (x.id === c.id ? c : x)));
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    }
  }

  // counselors ticked for the question's kind come first in the list to choose from
  const sorted = (q: AdminPrivateQuestion) =>
    [...counselors].sort((a, b) => Number(b.specializations.includes(q.specialization as Specialization)) - Number(a.specializations.includes(q.specialization as Specialization)));

  return (
    <Screen title={t('adm_qa_title')} subtitle={t('adm_qa_desc')} onRefresh={load}>
      <View style={styles.tabs}>
        {tabs.map((tab) => (
          <Pressable key={tab.key} onPress={() => setFilter(tab.key)} style={[styles.tab, filter === tab.key && styles.tabOn]}>
            <AppText variant="caption" color={filter === tab.key ? '#ffffff' : brand.primary} style={styles.center}>
              {tab.label} ({tab.n})
            </AppText>
          </Pressable>
        ))}
      </View>

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {visible.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{filter === 'needs' ? t('adm_nothing_to_assign') : t('adm_no_questions')}</AppText>
        </Card>
      ) : (
        visible.map((q) => (
          <Card key={q.id} style={[styles.card, q.needs_assignment && styles.needs]}>
            <View style={styles.chips}>
              <Chip text={q.category} tone="blue" />
              {specLabel(q.specialization) ? <Chip text={specLabel(q.specialization)} tone="amber" /> : null}
              {q.needs_assignment ? <Chip text={t('adm_needs_assign_chip')} tone="red" /> : null}
              <Chip text={q.answer_count > 0 ? t('adm_answered') : t('adm_unanswered')} tone={q.answer_count > 0 ? 'green' : 'grey'} />
            </View>
            <AppText variant="caption" color={brand.muted}>
              {[q.asker_name, etDate(q.created_at)].filter(Boolean).join(' · ')}
            </AppText>
            <AppText>{q.question_body}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('adm_assigned_to')} {q.assigned_to.length === 0 ? t('adm_nobody') : q.assigned_to.map((a) => a.name).join(', ')}
            </AppText>

            {assigning === q.id ? (
              <>
                {counselors.length === 0 ? <AppText color={brand.warning}>{t('adm_no_counselors')}</AppText> : null}
                {sorted(q).map((c) => {
                  const on = chosen.includes(c.id);
                  return (
                    <Pressable key={c.id} style={[styles.tick, on && styles.tickOn]} onPress={() => setChosen(on ? chosen.filter((x) => x !== c.id) : [...chosen, c.id])}>
                      <MaterialIcons name={on ? 'check-box' : 'check-box-outline-blank'} size={22} color={on ? brand.primary : brand.muted} />
                      <View style={styles.grow}>
                        <AppText variant={on ? 'bodyStrong' : 'body'}>{c.full_name}</AppText>
                        <AppText variant="caption" color={brand.muted}>
                          {c.specializations.map((s) => specLabel(s)).join(', ') || '-'}
                        </AppText>
                      </View>
                    </Pressable>
                  );
                })}
                <AppButton text={busy ? t('adm_working') : t('save')} disabled={busy} onPress={() => saveAssignment(q)} />
                <AppButton kind="outline" text={t('mng_cancel')} disabled={busy} onPress={() => setAssigning(null)} />
              </>
            ) : (
              <AppButton kind="outline" text={t('adm_assign')} disabled={busy} onPress={() => openAssign(q)} />
            )}
          </Card>
        ))
      )}

      <AppText variant="heading" style={styles.section}>
        {t('adm_counselors_title')}
      </AppText>
      <AppText variant="caption" color={brand.muted}>
        {t('adm_counselors_desc')}
      </AppText>
      {counselors.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('adm_no_counselors')}</AppText>
        </Card>
      ) : (
        counselors.map((c) => (
          <Card key={c.id} style={styles.card}>
            <AppText variant="bodyStrong">{c.full_name}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {c.email} · {t('adm_assigned')}: {c.assigned_count}
            </AppText>
            <View style={styles.chips}>
              {SPECIALIZATIONS.map((s) => {
                const on = c.specializations.includes(s);
                return (
                  <Pressable key={s} onPress={() => toggleSpec(c, s)} style={[styles.pill, on && styles.pillOn]}>
                    <AppText variant="caption" color={on ? '#ffffff' : brand.text} style={styles.pillText}>
                      {specLabel(s)}
                    </AppText>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  needs: { borderColor: brand.warning, borderWidth: 1.5 },
  section: { marginTop: 8 },
  center: { textAlign: 'center' },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tabs: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tab: { flexGrow: 1, flexBasis: '30%', paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, borderColor: brand.primary, justifyContent: 'center' },
  tabOn: { backgroundColor: brand.primary },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: brand.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  tickOn: { borderColor: brand.primary, backgroundColor: brand.primarySoft },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: brand.border, backgroundColor: brand.card },
  pillOn: { backgroundColor: brand.primary, borderColor: brand.primary },
  pillText: { fontWeight: '600' },
});
