import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { etDate } from '@/lib/ethiopia-time';
import { useSession } from '@/lib/session';
import type { AcademicYearData } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/academic-year/';

function Stat({ value, label, warn = false, good = false, hint }: { value: number; label: string; warn?: boolean; good?: boolean; hint?: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="title" color={warn ? brand.warning : good ? brand.success : brand.primary}>
        {value}
      </AppText>
      <AppText variant="caption" style={styles.center}>
        {label}
      </AppText>
      {hint ? (
        <AppText variant="caption" color={brand.muted} style={styles.center}>
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

// Phase 5b (Super Admin): once a year every student moves up one year; a student finishing the last year of
// the program becomes a graduate. Reading this page changes nothing: it shows what "Start new year" WOULD do.
// Starting is asked twice (and a third time when a year was started recently), and it can be undone.
// The switch "Students choose their own year" (the website shows it on Register students) is here too.
export default function AcademicYear() {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const year = useApi<AcademicYearData>(BASE);
  const choice = useApi<{ allow_year_choice: boolean }>('/api/admin-console/registration/settings/');
  const [label, setLabel] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [force, setForce] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  if (year.loading && !year.data) {
    return (
      <Screen title={t('ay_title')}>
        <LoadingView />
      </Screen>
    );
  }
  if (!year.data) {
    return <Screen title={t('ay_title')}>{year.error ? <ErrorView message={year.error.message} onRetry={year.retry} /> : null}</Screen>;
  }
  const p = year.data.preview;

  async function run<T>(action: () => Promise<T>, okText: (res: T) => string, after?: () => void) {
    setBusy(true);
    setNote(null);
    try {
      const res = await action();
      setNote({ ok: true, text: okText(res) });
      after?.();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(
      () => apiRequest(`${BASE}rollover/`, { method: 'POST', body: { label: label.trim(), force }, token: accessToken }),
      () => t('ay_started'),
      () => {
        setConfirming(false);
        setForce(false);
        setLabel('');
        year.reload();
      },
    );

  function askUndo(id: number) {
    Alert.alert(t('ay_undo'), t('ay_confirm_undo'), [
      { text: t('mng_cancel'), style: 'cancel' },
      {
        text: t('ay_undo'),
        style: 'destructive',
        onPress: () =>
          run(
            () => apiRequest<{ restored: number; skipped: number }>(`${BASE}rollover/${id}/undo/`, { method: 'POST', body: {}, token: accessToken }),
            (r) => t('ay_undo_done', { n: r.restored, skipped: r.skipped }),
            year.reload,
          ),
      },
    ]);
  }

  const setChoice = (on: boolean) =>
    run(
      () => apiRequest('/api/admin-console/registration/settings/', { method: 'PATCH', body: { allow_year_choice: on }, token: accessToken }),
      () => t('adm_saved'),
      choice.reload,
    );

  return (
    <Screen title={t('ay_title')} subtitle={t('ay_desc')} onRefresh={year.reload} refreshing={year.refreshing}>
      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      <View style={styles.stats}>
        <Stat value={p.promote} label={t('ay_promote')} />
        <Stat value={p.graduate} label={t('ay_graduate')} good />
      </View>
      <View style={styles.stats}>
        <Stat value={p.unknown_year} label={t('ay_unknown_year')} warn={p.unknown_year > 0} hint={p.unknown_year ? t('ay_unknown_year_hint') : undefined} />
        <Stat
          value={p.unknown_department}
          label={t('ay_unknown_dept')}
          warn={p.unknown_department > 0}
          hint={p.unknown_department ? t('ay_unknown_dept_hint', { n: p.default_years }) : undefined}
        />
      </View>

      <Card style={styles.card}>
        <AppText variant="heading">{t('ay_by_year')}</AppText>
        {p.by_year.length === 0 ? (
          <AppText color={brand.muted}>{t('ay_nothing')}</AppText>
        ) : (
          p.by_year.map((row) => (
            <View key={row.year} style={styles.yearRow}>
              <AppText variant="bodyStrong">
                {t('ay_year_n', { n: row.year })} · <AppText color={brand.muted}>{t('ay_students_n', { n: row.count })}</AppText>
              </AppText>
              <View style={styles.chips}>
                {row.count - row.graduating > 0 ? <Chip text={t('ay_becomes', { n: row.count - row.graduating, y: row.year + 1 })} tone="blue" /> : null}
                {row.graduating > 0 ? <Chip text={t('ay_graduates_n', { n: row.graduating })} tone="green" /> : null}
              </View>
            </View>
          ))
        )}
        {p.graduating_by_department.length > 0 ? (
          <>
            <AppText variant="bodyStrong">{t('ay_grad_by_dept')}</AppText>
            <View style={styles.chips}>
              {p.graduating_by_department.map((g) => (
                <Chip key={g.department} text={`${g.department}: ${g.count}`} tone="grey" />
              ))}
            </View>
          </>
        ) : null}
        {p.graduating_with_roles.length > 0 ? (
          <>
            <AppText variant="bodyStrong">{t('ay_roles_keep')}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {p.graduating_with_roles.map((r) => r.name).join(', ')}
            </AppText>
          </>
        ) : null}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('ay_start_title')}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {t('ay_order_hint')}
        </AppText>
        <AppText variant="label" color={brand.muted}>
          {t('ay_label')}
        </AppText>
        <TextInput value={label} onChangeText={setLabel} maxLength={40} placeholder={t('ay_label_ph')} placeholderTextColor={brand.muted} style={styles.input} />

        {!confirming ? (
          <AppButton text={t('ay_start_btn')} disabled={busy || p.promote + p.graduate === 0} onPress={() => setConfirming(true)} />
        ) : (
          // the second question, here on the page so the numbers stay in view
          <View style={styles.confirm}>
            <AppText variant="bodyStrong">{t('ay_confirm_title')}</AppText>
            <AppText>{t('ay_confirm_text', { up: p.promote, grad: p.graduate })}</AppText>
            {p.too_soon && p.last_run_at ? (
              <>
                <AppText color={brand.warning}>{t('ay_too_soon', { date: etDate(p.last_run_at) })}</AppText>
                <Pressable style={styles.tick} onPress={() => setForce(!force)}>
                  <MaterialIcons name={force ? 'check-box' : 'check-box-outline-blank'} size={22} color={force ? brand.primary : brand.muted} />
                  <AppText style={styles.grow}>{t('ay_force')}</AppText>
                </Pressable>
              </>
            ) : null}
            <AppButton text={busy ? t('adm_working') : t('ay_start_btn')} disabled={busy || (p.too_soon && !force)} onPress={start} />
            <AppButton
              kind="outline"
              text={t('mng_cancel')}
              disabled={busy}
              onPress={() => {
                setConfirming(false);
                setForce(false);
              }}
            />
          </View>
        )}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('ay_history')}</AppText>
        {year.data.history.length === 0 ? (
          <AppText color={brand.muted}>{t('ay_no_history')}</AppText>
        ) : (
          year.data.history.map((r) => (
            <View key={r.id} style={styles.yearRow}>
              <AppText variant="bodyStrong">
                {r.label || etDate(r.performed_at)}
                {r.performed_by ? <AppText color={brand.muted}> · {r.performed_by}</AppText> : null}
              </AppText>
              <AppText variant="caption" color={brand.muted}>
                {etDate(r.performed_at)} · {t('ay_run_summary', { up: r.promoted, grad: r.graduated, skip: r.skipped })}
              </AppText>
              {r.undone_at ? <Chip text={t('ay_undone')} tone="grey" /> : r.can_undo ? <AppButton small kind="danger" text={t('ay_undo')} disabled={busy} onPress={() => askUndo(r.id)} /> : null}
            </View>
          ))
        )}
      </Card>

      {choice.data ? (
        <Card style={styles.switchRow}>
          <View style={styles.grow}>
            <AppText variant="bodyStrong">{t('adm_year_choice')}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {choice.data.allow_year_choice ? t('adm_year_choice_on') : t('adm_year_choice_off')}
            </AppText>
          </View>
          <Switch value={choice.data.allow_year_choice} disabled={busy} onValueChange={setChoice} trackColor={{ true: brand.primary }} />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  center: { textAlign: 'center' },
  grow: { flex: 1 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', gap: 2, backgroundColor: brand.card, borderWidth: 1, borderColor: brand.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 8 },
  yearRow: { gap: 4, borderTopWidth: 1, borderTopColor: brand.border, paddingTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  confirm: { gap: 10, borderWidth: 1.5, borderColor: brand.warning, borderRadius: 12, padding: 12 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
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
