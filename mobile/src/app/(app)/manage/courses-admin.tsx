import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { UserSearch } from '@/components/user-search';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { fetchAll } from '@/lib/fetch-all';
import { useSession } from '@/lib/session';
import type { Curriculum, SemesterCourseRow } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const YEARS = [1, 2, 3, 4, 5];
const THIS_YEAR = new Date().getFullYear();
type Tab = 'curriculums' | 'offerings';
type Person = { id: number; name: string };
type CurForm = { title: string; description: string; batch_year: number; is_active: boolean };
type OffForm = { course: string; academic_year: string; semester: number };

const personName = (p: { first_name: string; middle_name?: string; last_name: string; email: string }) => [p.first_name, p.middle_name, p.last_name].filter(Boolean).join(' ') || p.email;

// Phase 5d (Super Admin): the website's Courses page, two tabs.
//   Curriculums      a course as it is taught every year to one batch (year of study)
//   Semester courses a curriculum opened for one year and semester, with its student coordinators;
//                    start / complete / reopen it, enrol a whole batch, delete it
// A coordinator then adds class days and takes attendance from "Class attendance".
export default function CoursesAdmin() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const [tab, setTab] = useState<Tab>('curriculums');
  const [curriculums, setCurriculums] = useState<Curriculum[] | null>(null);
  const [offerings, setOfferings] = useState<SemesterCourseRow[]>([]);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const [editingCur, setEditingCur] = useState<Curriculum | 'new' | null>(null);
  const [curForm, setCurForm] = useState<CurForm>({ title: '', description: '', batch_year: 1, is_active: true });
  const [editingOff, setEditingOff] = useState<SemesterCourseRow | 'new' | null>(null);
  const [offForm, setOffForm] = useState<OffForm>({ course: '', academic_year: String(THIS_YEAR), semester: 1 });
  const [coordinators, setCoordinators] = useState<Person[]>([]);
  const [enrolling, setEnrolling] = useState<SemesterCourseRow | null>(null);
  const [enrolBatch, setEnrolBatch] = useState(1);
  const [sheet, setSheet] = useState(false);

  const load = useCallback(async () => {
    try {
      const [c, o] = await Promise.all([
        fetchAll<Curriculum>('/api/course/curriculums/', accessToken),
        fetchAll<SemesterCourseRow>('/api/course/semester-courses/', accessToken),
      ]);
      setCurriculums(c);
      setOfferings(o);
      setLoadError('');
    } catch (e) {
      setLoadError(friendlyError(e, t('adm_load_failed')));
    }
  }, [accessToken, t]);

  useEffect(() => {
    load();
  }, [load]);

  if (!curriculums) {
    return <Screen title={t('crs_title')}>{loadError ? <ErrorView message={loadError} onRetry={load} /> : <LoadingView />}</Screen>;
  }

  async function run(action: () => Promise<unknown>, okText: string | ((res: unknown) => string)): Promise<boolean> {
    setBusy(true);
    setNote(null);
    try {
      const res = await action();
      setNote({ ok: true, text: typeof okText === 'string' ? okText : okText(res) });
      await load();
      return true;
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  function ask(title: string, message: string, action: () => void, danger = false) {
    Alert.alert(title, message, [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: title, style: danger ? 'destructive' : 'default', onPress: action },
    ]);
  }

  // ---------- curriculums ----------
  function openCurriculum(c: Curriculum | 'new') {
    setCurForm(c === 'new' ? { title: '', description: '', batch_year: 1, is_active: true } : { title: c.title, description: c.description ?? '', batch_year: c.batch_year, is_active: c.is_active });
    setEditingOff(null);
    setEnrolling(null);
    setNote(null);
    setEditingCur(c);
  }

  async function saveCurriculum() {
    if (!curForm.title.trim()) return setNote({ ok: false, text: t('crs_title_required') });
    const body = { ...curForm, title: curForm.title.trim(), description: curForm.description.trim() || null };
    const id = editingCur === 'new' || !editingCur ? null : editingCur.id;
    const saved = await run(
      () => (id ? apiRequest(`/api/course/curriculums/${id}/`, { method: 'PATCH', body, token: accessToken }) : apiRequest('/api/course/curriculums/', { method: 'POST', body, token: accessToken })),
      t('adm_saved'),
    );
    if (saved) setEditingCur(null);
  }

  // ---------- semester courses ----------
  function openOffering(o: SemesterCourseRow | 'new', courseId?: string) {
    if (o === 'new') {
      setOffForm({ course: courseId ?? curriculums?.find((c) => c.is_active)?.id ?? '', academic_year: String(THIS_YEAR), semester: 1 });
      setCoordinators([]);
    } else {
      setOffForm({ course: o.course, academic_year: String(o.academic_year), semester: o.semester });
      setCoordinators(o.coordinators_details.map((p) => ({ id: p.id, name: personName(p) })));
    }
    setEditingCur(null);
    setEnrolling(null);
    setNote(null);
    setEditingOff(o);
    setTab('offerings');
  }

  async function saveOffering() {
    if (!offForm.course) return setNote({ ok: false, text: t('crs_pick_curriculum') });
    const body = { course: offForm.course, academic_year: Number(offForm.academic_year) || THIS_YEAR, semester: offForm.semester, coordinators: coordinators.map((c) => c.id) };
    const id = editingOff === 'new' || !editingOff ? null : editingOff.id;
    const saved = await run(
      () => (id ? apiRequest(`/api/course/semester-courses/${id}/`, { method: 'PATCH', body, token: accessToken }) : apiRequest('/api/course/semester-courses/', { method: 'POST', body, token: accessToken })),
      t('adm_saved'),
    );
    if (saved) setEditingOff(null);
  }

  const setStatus = (o: SemesterCourseRow, status: 'OPEN' | 'COMPLETED') =>
    run(() => apiRequest(`/api/course/semester-courses/${o.id}/set-status/`, { method: 'POST', body: { status }, token: accessToken }), t('crs_status_saved'));

  async function enrol() {
    if (!enrolling) return;
    const done = await run(
      () => apiRequest(`/api/course/enrollments/bulk-enroll/${enrolling.id}/`, { method: 'POST', body: { batch_year: enrolBatch }, token: accessToken }),
      (res) => t('crs_enrolled', { n: (res as { new_enrollments: number }).new_enrollments }),
    );
    if (done) setEnrolling(null);
  }

  const semesterLabel = (n: number) => (n === 1 ? t('crs_sem_1') : t('crs_sem_2'));
  const formOpen = editingCur !== null || editingOff !== null || enrolling !== null;
  const input = (value: string, onChange: (v: string) => void, opts: { tall?: boolean; number?: boolean; max?: number } = {}) => (
    <TextInput value={value} onChangeText={onChange} multiline={opts.tall} keyboardType={opts.number ? 'number-pad' : 'default'} maxLength={opts.max} style={[styles.input, opts.tall && styles.tall]} />
  );
  const label = (text: string) => (
    <AppText variant="label" color={brand.muted}>
      {text}
    </AppText>
  );
  const yearButtons = (value: number, onChange: (y: number) => void) => (
    <View style={styles.row}>
      {YEARS.map((y) => (
        <AppButton key={y} style={styles.grow} kind={value === y ? 'primary' : 'outline'} text={String(y)} onPress={() => onChange(y)} />
      ))}
    </View>
  );

  return (
    <Screen title={t('crs_title')} subtitle={t('crs_desc')} onRefresh={load}>
      <View style={styles.row}>
        {(['curriculums', 'offerings'] as Tab[]).map((k) => (
          <Pressable key={k} onPress={() => setTab(k)} style={[styles.tab, tab === k && styles.tabOn]}>
            <AppText variant="caption" color={tab === k ? '#ffffff' : brand.primary} style={styles.center}>
              {k === 'curriculums' ? t('crs_tab_curriculums') : t('crs_tab_offerings')}
            </AppText>
          </Pressable>
        ))}
      </View>

      {!formOpen ? (
        tab === 'curriculums' ? (
          <AppButton text={t('crs_new_curriculum')} disabled={busy} onPress={() => openCurriculum('new')} />
        ) : (
          <AppButton text={t('crs_new_offering')} disabled={busy || curriculums.length === 0} onPress={() => openOffering('new')} />
        )
      ) : null}

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {/* ---- form: a curriculum ---- */}
      {editingCur !== null ? (
        <Card style={styles.card}>
          <AppText variant="heading">{editingCur === 'new' ? t('crs_new_curriculum') : t('crs_edit_curriculum')}</AppText>
          {label(t('crs_field_title'))}
          {input(curForm.title, (v) => setCurForm({ ...curForm, title: v }), { max: 200 })}
          {label(t('crs_field_desc'))}
          {input(curForm.description, (v) => setCurForm({ ...curForm, description: v }), { tall: true })}
          {label(t('crs_field_batch'))}
          {yearButtons(curForm.batch_year, (y) => setCurForm({ ...curForm, batch_year: y }))}
          <View style={styles.switchRow}>
            <AppText style={styles.grow}>{t('crs_field_active')}</AppText>
            <Switch value={curForm.is_active} onValueChange={(v) => setCurForm({ ...curForm, is_active: v })} trackColor={{ true: brand.primary }} />
          </View>
          <AppButton text={busy ? t('adm_working') : t('save')} disabled={busy} onPress={saveCurriculum} />
          <AppButton kind="outline" text={t('mng_cancel')} disabled={busy} onPress={() => setEditingCur(null)} />
        </Card>
      ) : null}

      {/* ---- form: a semester course ---- */}
      {editingOff !== null ? (
        <Card style={styles.card}>
          <AppText variant="heading">{editingOff === 'new' ? t('crs_new_offering') : t('crs_edit_offering')}</AppText>
          {label(t('crs_field_curriculum'))}
          <Pressable onPress={() => setSheet(true)} style={styles.input}>
            <AppText variant="bodyStrong" color={offForm.course ? brand.text : brand.muted}>
              {curriculums.find((c) => c.id === offForm.course)?.title ?? t('crs_pick_curriculum')}
            </AppText>
          </Pressable>
          {label(t('crs_field_year'))}
          {input(offForm.academic_year, (v) => setOffForm({ ...offForm, academic_year: v.replace(/\D/g, '').slice(0, 4) }), { number: true })}
          {label(t('crs_field_semester'))}
          <View style={styles.row}>
            {[1, 2].map((s) => (
              <AppButton key={s} style={styles.grow} kind={offForm.semester === s ? 'primary' : 'outline'} text={semesterLabel(s)} onPress={() => setOffForm({ ...offForm, semester: s })} />
            ))}
          </View>
          {label(t('crs_coordinators'))}
          {coordinators.length === 0 ? <AppText color={brand.warning}>{t('crs_none_yet')}</AppText> : null}
          {coordinators.map((c) => (
            <View key={c.id} style={styles.switchRow}>
              <AppText variant="bodyStrong" style={styles.grow}>
                {c.name}
              </AppText>
              <AppButton small kind="danger" text={t('adm_remove')} onPress={() => setCoordinators(coordinators.filter((x) => x.id !== c.id))} />
            </View>
          ))}
          {/* only people who already hold the Course Coordinator role are offered */}
          <UserSearch
            label={t('crs_add_coordinator')}
            hint={t('crs_pick_hint')}
            role="CourseCoordinator"
            exclude={coordinators.map((c) => c.id)}
            onPick={(u) => setCoordinators([...coordinators, { id: u.id, name: u.full_name || u.email }])}
          />
          <AppButton text={busy ? t('adm_working') : t('save')} disabled={busy} onPress={saveOffering} />
          <AppButton kind="outline" text={t('mng_cancel')} disabled={busy} onPress={() => setEditingOff(null)} />
        </Card>
      ) : null}

      {/* ---- form: enrol a whole batch ---- */}
      {enrolling !== null ? (
        <Card style={styles.card}>
          <AppText variant="heading">{t('crs_enrol_batch')}</AppText>
          <AppText color={brand.muted}>{t('crs_enrol_desc', { title: enrolling.course_details.title })}</AppText>
          {label(t('crs_field_batch'))}
          {yearButtons(enrolBatch, setEnrolBatch)}
          <AppButton text={busy ? t('adm_working') : t('crs_enrol')} disabled={busy} onPress={enrol} />
          <AppButton kind="outline" text={t('mng_cancel')} disabled={busy} onPress={() => setEnrolling(null)} />
        </Card>
      ) : null}

      {/* ---- the two lists ---- */}
      {tab === 'curriculums' ? (
        curriculums.length === 0 ? (
          <Card>
            <AppText color={brand.muted}>{t('crs_no_curriculums')}</AppText>
          </Card>
        ) : (
          curriculums.map((c) => {
            const opened = offerings.some((o) => o.course === c.id);
            return (
              <Card key={c.id} style={[styles.card, !c.is_active && styles.off]}>
                <AppText variant="heading">{c.title}</AppText>
                <View style={styles.chips}>
                  <Chip text={t('crs_batch', { n: c.batch_year })} tone="blue" />
                  <Chip text={c.is_active ? t('crs_active') : t('crs_inactive')} tone={c.is_active ? 'green' : 'grey'} />
                </View>
                {c.description ? (
                  <AppText variant="caption" color={brand.muted} numberOfLines={3}>
                    {c.description}
                  </AppText>
                ) : null}
                {!opened ? <AppText color={brand.warning}>{t('crs_not_opened')}</AppText> : null}
                <View style={styles.chips}>
                  <AppButton small text={t('crs_new_offering')} disabled={busy} onPress={() => openOffering('new', c.id)} />
                  <AppButton small kind="outline" text={t('materials')} disabled={busy} onPress={() => router.push({ pathname: '/manage/materials', params: { curriculum: c.id, title: c.title } } as never)} />
                  <AppButton small kind="outline" text={t('edit')} disabled={busy} onPress={() => openCurriculum(c)} />
                  <AppButton
                    small
                    kind="danger"
                    text={t('delete')}
                    disabled={busy}
                    onPress={() => ask(t('delete'), t('crs_confirm_delete_cur', { title: c.title }), () => run(() => apiRequest(`/api/course/curriculums/${c.id}/`, { method: 'DELETE', token: accessToken }), t('adm_deleted')), true)}
                  />
                </View>
              </Card>
            );
          })
        )
      ) : offerings.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{curriculums.length === 0 ? t('crs_need_curriculum') : t('crs_no_offerings')}</AppText>
        </Card>
      ) : (
        offerings.map((o) => (
          <Card key={o.id} style={styles.card}>
            <AppText variant="heading">{o.course_details.title}</AppText>
            <View style={styles.chips}>
              <Chip text={t('crs_batch', { n: o.course_details.batch_year })} tone="blue" />
              <Chip text={o.status === 'OPEN' ? t('m_in_progress') : o.status === 'COMPLETED' ? t('event_completed') : t('crs_status_planned')} tone={o.status === 'OPEN' ? 'green' : o.status === 'COMPLETED' ? 'grey' : 'amber'} />
            </View>
            <AppText variant="caption" color={brand.muted}>
              {o.academic_year} · {semesterLabel(o.semester)} · {t('crs_students_n', { n: o.enrollment_count ?? 0 })}
            </AppText>
            <AppText variant="caption">
              {t('crs_coordinators')}:{' '}
              {o.coordinators_details.length === 0 ? <AppText variant="caption" color={brand.warning}>{t('crs_none_yet')}</AppText> : o.coordinators_details.map(personName).join(', ')}
            </AppText>
            <View style={styles.chips}>
              {o.status === 'PLANNED' ? <AppButton small text={t('crs_start')} disabled={busy} onPress={() => ask(t('crs_start'), t('crs_confirm_start'), () => setStatus(o, 'OPEN'))} /> : null}
              {o.status === 'OPEN' ? <AppButton small kind="outline" text={t('crs_complete')} disabled={busy} onPress={() => ask(t('crs_complete'), t('crs_confirm_complete'), () => setStatus(o, 'COMPLETED'))} /> : null}
              {o.status === 'COMPLETED' ? <AppButton small kind="outline" text={t('crs_reopen')} disabled={busy} onPress={() => setStatus(o, 'OPEN')} /> : null}
              <AppButton small kind="outline" text={t('mc_class_days')} disabled={busy} onPress={() => router.push({ pathname: '/manage/days', params: { course: o.id, title: o.course_details.title } } as never)} />
              <AppButton small kind="outline" text={t('edit')} disabled={busy} onPress={() => openOffering(o)} />
              <AppButton
                small
                kind="outline"
                text={t('crs_enrol_batch')}
                disabled={busy}
                onPress={() => {
                  setEnrolBatch(o.course_details.batch_year);
                  setEditingCur(null);
                  setEditingOff(null);
                  setEnrolling(o);
                }}
              />
              <AppButton
                small
                kind="danger"
                text={t('delete')}
                disabled={busy}
                onPress={() => ask(t('delete'), t('crs_confirm_delete_off'), () => run(() => apiRequest(`/api/course/semester-courses/${o.id}/`, { method: 'DELETE', token: accessToken }), t('adm_deleted')), true)}
              />
            </View>
          </Card>
        ))
      )}

      <ChoiceSheet
        visible={sheet}
        title={t('crs_field_curriculum')}
        choices={curriculums.map((c) => ({ value: c.id, label: c.title, hint: t('crs_batch', { n: c.batch_year }) }))}
        selected={offForm.course}
        onPick={(value) => {
          setOffForm({ ...offForm, course: value });
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  off: { opacity: 0.6 },
  center: { textAlign: 'center' },
  row: { flexDirection: 'row', gap: 8 },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tab: { flex: 1, paddingVertical: 10, paddingHorizontal: 6, borderRadius: 12, borderWidth: 1, borderColor: brand.primary, justifyContent: 'center' },
  tabOn: { backgroundColor: brand.primary },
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
  tall: { minHeight: 80, textAlignVertical: 'top' },
});
