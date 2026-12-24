import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { AdminDepartment } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/departments/';
const YEARS = [3, 4, 5];
type Form = { name: string; years: number; is_stage: boolean; leads_to: number[] };
const EMPTY: Form = { name: '', years: 5, is_stage: false, leads_to: [] };

// Phase 5b (Super Admin): the departments students choose from, and how long each program lasts (the yearly
// rollover uses the length to know who graduates). A "stage" (Pre-Engineering, a school) is not final: a student
// on it chooses again later, from the departments the stage leads to.
export default function ManageDepartments() {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const list = useApi<AdminDepartment[]>(BASE);
  const [editing, setEditing] = useState<AdminDepartment | 'new' | null>(null);
  const [form, setForm] = useState<Form>(EMPTY);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  if (list.loading && !list.data) {
    return (
      <Screen title={t('dep_title')}>
        <LoadingView />
      </Screen>
    );
  }
  if (list.error && !list.data) {
    return (
      <Screen title={t('dep_title')}>
        <ErrorView message={list.error.message} onRetry={list.retry} />
      </Screen>
    );
  }
  const items = list.data ?? [];

  function open(d: AdminDepartment | 'new') {
    setForm(d === 'new' ? EMPTY : { name: d.name, years: d.years, is_stage: d.is_stage, leads_to: d.leads_to });
    setNote(null);
    setEditing(d);
  }

  async function run(action: () => Promise<unknown>, okText: string): Promise<boolean> {
    setBusy(true);
    setNote(null);
    try {
      await action();
      setNote({ ok: true, text: okText });
      list.reload();
      return true;
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    if (!form.name.trim()) return setNote({ ok: false, text: t('dep_name_required') });
    // a stage has no "leads to" of its own when it is not a stage
    const body = { name: form.name.trim(), years: form.years, is_stage: form.is_stage, leads_to: form.is_stage ? form.leads_to : [] };
    const saved = await run(
      () => (editing === 'new' ? apiRequest(BASE, { method: 'POST', body, token: accessToken }) : apiRequest(`${BASE}${(editing as AdminDepartment).id}/`, { method: 'PATCH', body, token: accessToken })),
      t('adm_saved'),
    );
    if (saved) setEditing(null);
  }

  function askDelete(d: AdminDepartment) {
    Alert.alert(t('delete'), t('dep_confirm_delete', { name: d.name }), [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: t('delete'), style: 'destructive', onPress: () => run(() => apiRequest(`${BASE}${d.id}/`, { method: 'DELETE', token: accessToken }), t('adm_deleted')) },
    ]);
  }

  const others = items.filter((d) => editing === 'new' || (editing !== null && d.id !== editing.id));

  return (
    <Screen title={t('dep_title')} subtitle={t('dep_desc')} onRefresh={list.reload} refreshing={list.refreshing}>
      {editing === null ? <AppButton text={t('dep_add')} disabled={busy} onPress={() => open('new')} /> : null}

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {editing !== null ? (
        <Card style={styles.card}>
          <AppText variant="heading">{editing === 'new' ? t('dep_add') : t('dep_edit')}</AppText>
          <AppText variant="label" color={brand.muted}>
            {t('dep_name')}
          </AppText>
          <TextInput value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} maxLength={100} style={styles.input} />

          {!form.is_stage ? (
            <>
              <AppText variant="label" color={brand.muted}>
                {t('dep_years')}
              </AppText>
              <View style={styles.row}>
                {YEARS.map((y) => (
                  <AppButton key={y} style={styles.grow} kind={form.years === y ? 'primary' : 'outline'} text={String(y)} onPress={() => setForm({ ...form, years: y })} />
                ))}
              </View>
            </>
          ) : null}

          <Pressable style={styles.tick} onPress={() => setForm({ ...form, is_stage: !form.is_stage })}>
            <MaterialIcons name={form.is_stage ? 'check-box' : 'check-box-outline-blank'} size={22} color={form.is_stage ? brand.primary : brand.muted} />
            <View style={styles.grow}>
              <AppText variant="bodyStrong">{t('dep_stage')}</AppText>
              <AppText variant="caption" color={brand.muted}>
                {t('dep_stage_hint')}
              </AppText>
            </View>
          </Pressable>

          {form.is_stage ? (
            <>
              <AppText variant="bodyStrong">{t('dep_leads_to')}</AppText>
              <AppText variant="caption" color={brand.muted}>
                {t('dep_leads_to_hint')}
              </AppText>
              {others.map((d) => {
                const on = form.leads_to.includes(d.id);
                return (
                  <Pressable key={d.id} style={styles.tick} onPress={() => setForm({ ...form, leads_to: on ? form.leads_to.filter((i) => i !== d.id) : [...form.leads_to, d.id] })}>
                    <MaterialIcons name={on ? 'check-box' : 'check-box-outline-blank'} size={22} color={on ? brand.primary : brand.muted} />
                    <AppText style={styles.grow}>
                      {d.name}
                      {d.is_stage ? ` (${t('dep_stage_chip')})` : ''}
                    </AppText>
                  </Pressable>
                );
              })}
            </>
          ) : null}

          {editing !== 'new' ? (
            <AppText variant="caption" color={brand.muted}>
              {t('dep_rename_hint')}
            </AppText>
          ) : null}
          <AppButton text={busy ? t('adm_working') : t('save')} disabled={busy} onPress={save} />
          <AppButton kind="outline" text={t('mng_cancel')} disabled={busy} onPress={() => setEditing(null)} />
        </Card>
      ) : null}

      {items.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('dep_empty')}</AppText>
        </Card>
      ) : (
        items.map((d) => (
          <Card key={d.id} style={[styles.card, !d.is_active && styles.off]}>
            <View style={styles.row}>
              <AppText variant="heading" style={styles.grow}>
                {d.name}
              </AppText>
              {d.is_stage ? <Chip text={t('dep_stage_chip')} tone="amber" /> : <Chip text={t('dep_years_n', { n: d.years })} tone="blue" />}
              {!d.is_active ? <Chip text={t('dep_hidden')} tone="grey" /> : null}
            </View>
            <AppText variant="caption" color={brand.muted}>
              {t('dep_students_n', { n: d.student_count })}
            </AppText>
            {d.is_stage ? (
              <AppText variant="caption" color={brand.muted}>
                {d.leads_to_names.length ? t('dep_leads_to_n', { names: d.leads_to_names.join(', ') }) : t('dep_leads_to_any')}
              </AppText>
            ) : null}
            <View style={styles.actions}>
              <AppButton small kind="outline" text={t('edit')} disabled={busy} onPress={() => open(d)} />
              <AppButton
                small
                kind="outline"
                text={d.is_active ? t('dep_hide') : t('dep_show')}
                disabled={busy}
                onPress={() => run(() => apiRequest(`${BASE}${d.id}/`, { method: 'PATCH', body: { is_active: !d.is_active }, token: accessToken }), t('adm_saved'))}
              />
              {/* a department that students use cannot be deleted: hide it instead */}
              <AppButton small kind="danger" text={t('delete')} disabled={busy || d.student_count > 0} onPress={() => askDelete(d)} />
            </View>
            {d.student_count > 0 ? (
              <AppText variant="caption" color={brand.muted}>
                {t('dep_delete_blocked')}
              </AppText>
            ) : null}
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  off: { opacity: 0.6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: brand.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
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
