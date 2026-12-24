import { MaterialIcons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, Share, StyleSheet, TextInput, View } from 'react-native';

import { PersonCard } from '@/components/person-card';
import { Screen } from '@/components/screen';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ChoiceSheet, type Choice } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { put, take } from '@/lib/handoff';
import { useSession } from '@/lib/session';
import type { AdminUser, Department, RoleOption, Specialization } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const SPECIALIZATIONS: Specialization[] = ['ACADEMIC', 'SOUL_TEACHER', 'FAMILY', 'PSYCHOTHERAPIST', 'OTHER'];
type Panel = 'details' | 'roles' | null;
type Slip = { name: string; email: string; password: string; grace_days: number };

// The same rule as the server (core/role_rules.py): a role may need a minimum year of study; a graduate always
// qualifies. Returned only to explain a greyed-out role; the server checks again when saving.
function yearProblem(person: AdminUser, minYear?: number | null): 'no_year' | 'too_young' | null {
  if (!minYear || person.student_status === 'GRADUATED') return null;
  if (person.batch_year == null) return 'no_year';
  return person.batch_year < minYear ? 'too_young' : null;
}

// A row that is ticked or not (roles, specializations).
function Tick({ label, hint, on, disabled = false, onPress }: { label: string; hint?: string; on: boolean; disabled?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={[styles.tick, on && styles.tickOn, disabled && styles.dim]}>
      <MaterialIcons name={on ? 'check-box' : 'check-box-outline-blank'} size={22} color={on ? brand.primary : brand.muted} />
      <View style={styles.grow}>
        <AppText variant={on ? 'bodyStrong' : 'body'}>{label}</AppText>
        {hint ? (
          <AppText variant="caption" color={brand.muted}>
            {hint}
          </AppText>
        ) : null}
      </View>
    </Pressable>
  );
}

// Phase 5 (Super Admin): ONE person, with everything the website's Users & roles row can do:
// view, edit details, edit roles (and what a counselor answers), a new slip, a new badge, switch the account on or off.
// The person comes from the list (lib/handoff); every save answers with the updated person.
export default function ManageUser() {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = `/api/admin-console/users/${id}/`;

  const [user, setUser] = useState<AdminUser | null>(() => take<AdminUser>('user', id));
  const roles = useApi<RoleOption[]>('/api/admin-console/roles/');
  const departments = useApi<Department[]>('/api/admin-console/departments/');
  const [panel, setPanel] = useState<Panel>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [cardVersion, setCardVersion] = useState(0); // changing it makes the card on top load again
  const [slip, setSlip] = useState<Slip | null>(null);

  // the details form
  const [form, setForm] = useState({ first: '', middle: '', last: '', gender: '', email: '', batch: '', department: '', stage: 'IN_CAMPUS' });
  const [sheet, setSheet] = useState<'gender' | 'batch' | 'department' | 'stage' | null>(null);
  // the roles form
  const [selected, setSelected] = useState<string[]>([]);
  const [specs, setSpecs] = useState<Specialization[]>([]);

  // an existing counselor: show what they already answer
  useEffect(() => {
    if (panel !== 'roles' || !user || !user.roles.includes('QACounselor')) return;
    apiRequest<{ id: number; specializations: Specialization[] }[]>('/api/admin-console/qa/counselors/', { token: accessToken })
      .then((all) => setSpecs(all.find((c) => c.id === user.id)?.specializations ?? []))
      .catch(() => {});
  }, [panel, user, accessToken]);

  if (!user) {
    // opened without the list (for example after the app restarted): the card can still be read
    return (
      <Screen title={t('sp_title')}>
        <PersonCard path={path} />
      </Screen>
    );
  }

  const roleLabel = (name: string) => t(`role_${name}`, roles.data?.find((r) => r.name === name)?.label ?? name);

  function accept(updated: AdminUser) {
    setUser(updated);
    put('user', updated.id, updated);
    setCardVersion((v) => v + 1);
  }

  async function patch(body: Record<string, unknown>, okText: string): Promise<boolean> {
    setBusy(true);
    setNote(null);
    try {
      accept(await apiRequest<AdminUser>(path, { method: 'PATCH', body, token: accessToken }));
      setNote({ ok: true, text: okText });
      return true;
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  function openDetails() {
    if (!user) return;
    setForm({
      first: user.first_name || '',
      middle: user.middle_name || '',
      last: user.last_name || '',
      gender: user.gender || '',
      email: user.email || '',
      batch: user.batch_year ? String(user.batch_year) : '',
      department: user.department || '',
      stage: user.student_status || 'IN_CAMPUS',
    });
    setPanel('details');
  }

  async function saveDetails() {
    if (!user) return;
    // only what changed is sent for the identity, so an untouched field can never fail a check
    const body: Record<string, unknown> = { batch_year: form.batch ? Number(form.batch) : null, department: form.department, student_status: form.stage };
    if (form.first !== user.first_name) body.first_name = form.first;
    if (form.middle !== user.middle_name) body.middle_name = form.middle;
    if (form.last !== user.last_name) body.last_name = form.last;
    if (form.gender && form.gender !== user.gender) body.gender = form.gender;
    if (form.email.trim().toLowerCase() !== user.email.toLowerCase()) body.email = form.email.trim();
    if (await patch(body, t('adm_saved'))) setPanel(null);
  }

  function openRoles() {
    if (!user) return;
    setSelected(user.roles);
    setSpecs([]);
    setPanel('roles');
  }

  async function saveRoles() {
    if (!user) return;
    if (!(await patch({ roles: selected }, t('adm_roles_saved')))) return;
    if (selected.includes('QACounselor')) {
      try {
        await apiRequest(`/api/admin-console/qa/counselors/${user.id}/specializations/`, { method: 'PUT', body: { specializations: specs }, token: accessToken });
      } catch (e) {
        setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
        return;
      }
    }
    setPanel(null);
  }

  // A dangerous or one-way action: always ask first.
  function ask(title: string, message: string, action: () => void, danger = false) {
    Alert.alert(title, message, [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: title, style: danger ? 'destructive' : 'default', onPress: action },
    ]);
  }

  async function post<T>(sub: string, onOk: (res: T) => void) {
    setBusy(true);
    setNote(null);
    try {
      onOk(await apiRequest<T>(`${path}${sub}/`, { method: 'POST', body: {}, token: accessToken }));
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  const toggle = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((v) => v !== item) : [...list, item]);
  const departmentList = (departments.data ?? []).filter((d) => (d as Department & { is_active?: boolean }).is_active !== false || d.name === form.department);

  const sheetChoices: Choice<string>[] =
    sheet === 'gender'
      ? [{ value: 'M', label: t('flt_male') }, { value: 'F', label: t('flt_female') }]
      : sheet === 'batch'
        ? [{ value: '', label: t('usr_not_set') }, ...[1, 2, 3, 4, 5].map((y) => ({ value: String(y), label: String(y) }))]
        : sheet === 'department'
          ? [{ value: '', label: t('usr_not_set') }, ...departmentList.map((d) => ({ value: d.name, label: d.name }))]
          : [{ value: 'IN_CAMPUS', label: t('usr_stage_student') }, { value: 'GRADUATED', label: t('usr_stage_graduated') }];
  const sheetValue = sheet === 'gender' ? form.gender : sheet === 'batch' ? form.batch : sheet === 'department' ? form.department : form.stage;

  const textBox = (key: 'first' | 'middle' | 'last' | 'email', label: string) => (
    <View style={styles.field}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <TextInput
        value={form[key]}
        onChangeText={(v) => setForm((f) => ({ ...f, [key]: v }))}
        autoCapitalize={key === 'email' ? 'none' : 'words'}
        keyboardType={key === 'email' ? 'email-address' : 'default'}
        autoCorrect={false}
        style={styles.input}
      />
    </View>
  );
  const pickBox = (key: 'gender' | 'batch' | 'department' | 'stage', label: string, shown: string) => (
    <View style={styles.field}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <Pressable onPress={() => setSheet(key)} style={styles.input}>
        <AppText variant="bodyStrong" color={shown ? brand.text : brand.muted}>
          {shown || t('usr_not_set')}
        </AppText>
      </Pressable>
    </View>
  );

  return (
    <Screen title={user.full_name || user.email}>
      <PersonCard key={cardVersion} path={path} />

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {/* the new slip: the password is shown ONLY now */}
      {slip ? (
        <Card style={[styles.card, styles.slip]}>
          <AppText variant="heading">{t('slip_title', { name: slip.name })}</AppText>
          <AppText variant="caption" color={brand.warning}>
            {t('slip_shown_once')}
          </AppText>
          <AppText selectable>
            {t('email')}: <AppText variant="bodyStrong">{slip.email}</AppText>
          </AppText>
          <AppText selectable>
            {t('password')}: <AppText variant="title">{slip.password}</AppText>
          </AppText>
          <AppText variant="caption" color={brand.muted}>
            {t('slip_valid_days', { n: slip.grace_days })}
          </AppText>
          {/* the phone's Share window: copy it, or send it to the student */}
          <AppButton text={t('adm_share_slip')} onPress={() => Share.share({ message: `Finot\n${t('email')}: ${slip.email}\n${t('password')}: ${slip.password}\n${t('slip_valid_days', { n: slip.grace_days })}` })} />
          <AppButton kind="outline" text={t('close')} onPress={() => setSlip(null)} />
        </Card>
      ) : null}

      {panel === null ? (
        <Card style={styles.card}>
          <AppButton kind="outline" text={t('usr_edit_details')} disabled={busy} onPress={openDetails} />
          <AppButton kind="outline" text={t('adm_edit_roles')} disabled={busy} onPress={openRoles} />
          {user.setup?.pending ? (
            <AppButton
              kind="outline"
              text={t('slip_reissue')}
              disabled={busy}
              onPress={() => ask(t('slip_reissue'), t('slip_reissue_confirm', { name: user.full_name }), () => post<Slip>('reissue', setSlip))}
            />
          ) : null}
          {user.student_status ? (
            <AppButton
              kind="outline"
              text={t('badge_reissue')}
              disabled={busy}
              onPress={() => ask(t('badge_reissue'), t('badge_reissue_confirm', { name: user.full_name }), () => post('badge', () => setNote({ ok: true, text: t('badge_reissued') })))}
            />
          ) : null}
          <AppButton
            kind={user.is_active ? 'danger' : 'primary'}
            text={user.is_active ? t('adm_deactivate') : t('adm_activate')}
            disabled={busy}
            onPress={() =>
              ask(
                user.is_active ? t('adm_deactivate') : t('adm_activate'),
                user.is_active ? t('adm_confirm_deactivate', { name: user.full_name }) : t('adm_confirm_activate', { name: user.full_name }),
                () => patch({ is_active: !user.is_active }, t('adm_saved')),
                user.is_active,
              )
            }
          />
        </Card>
      ) : null}

      {panel === 'details' ? (
        <Card style={styles.card}>
          <AppText variant="heading">{t('usr_details_title', { name: user.full_name })}</AppText>
          {textBox('first', t('usr_first_name'))}
          {textBox('middle', t('usr_father_name'))}
          {textBox('last', t('usr_grandfather_name'))}
          {pickBox('gender', t('usr_gender'), form.gender === 'M' ? t('flt_male') : form.gender === 'F' ? t('flt_female') : '')}
          {textBox('email', t('usr_login_email'))}
          <AppText variant="caption" color={brand.muted}>
            {t('usr_identity_hint')}
          </AppText>
          {pickBox('batch', t('usr_year'), form.batch)}
          {departmentList.length > 0 ? (
            pickBox('department', t('usr_department'), form.department)
          ) : (
            <View style={styles.field}>
              <AppText variant="label" color={brand.muted}>
                {t('usr_department')}
              </AppText>
              <TextInput value={form.department} onChangeText={(v) => setForm((f) => ({ ...f, department: v }))} style={styles.input} />
            </View>
          )}
          {pickBox('stage', t('usr_stage'), form.stage === 'GRADUATED' ? t('usr_stage_graduated') : t('usr_stage_student'))}
          <AppText variant="caption" color={brand.muted}>
            {t('usr_details_hint')}
          </AppText>
          <AppButton text={busy ? t('adm_working') : t('save')} disabled={busy} onPress={saveDetails} />
          <AppButton kind="outline" text={t('mng_cancel')} disabled={busy} onPress={() => setPanel(null)} />
        </Card>
      ) : null}

      {panel === 'roles' ? (
        <Card style={styles.card}>
          <AppText variant="heading">{t('adm_roles_of', { name: user.full_name })}</AppText>
          {(roles.data ?? []).map((r) => {
            const has = user.roles.includes(r.name);
            // a role that comes with running a service group is given on the Service groups page, not here
            const viaGroup = !!r.via_group && !has;
            const problem = has ? null : yearProblem(user, r.min_year);
            const hint = viaGroup ? t('usr_via_group') : r.min_year ? (problem === 'no_year' ? t('usr_no_year') : t('usr_need_year', { n: r.min_year })) : undefined;
            return (
              <Tick key={r.name} label={roleLabel(r.name)} hint={hint} on={selected.includes(r.name)} disabled={viaGroup || !!problem} onPress={() => setSelected(toggle(selected, r.name))} />
            );
          })}
          {selected.includes('QACounselor') ? (
            <View style={styles.specBox}>
              <AppText variant="bodyStrong">{t('usr_spec_title')}</AppText>
              <AppText variant="caption" color={brand.muted}>
                {t('usr_spec_hint')}
              </AppText>
              {SPECIALIZATIONS.map((s) => (
                <Tick key={s} label={t(`specialization_${s}`)} hint={t(`usr_spec_cat_${s}`)} on={specs.includes(s)} onPress={() => setSpecs(toggle(specs, s))} />
              ))}
              {specs.length === 0 ? (
                <AppText variant="caption" color={brand.warning}>
                  {t('usr_spec_none')}
                </AppText>
              ) : null}
            </View>
          ) : null}
          <AppText variant="caption" color={brand.muted}>
            {t('adm_roles_hint')}
          </AppText>
          <AppButton text={busy ? t('adm_working') : t('save')} disabled={busy} onPress={saveRoles} />
          <AppButton kind="outline" text={t('mng_cancel')} disabled={busy} onPress={() => setPanel(null)} />
        </Card>
      ) : null}

      <ChoiceSheet
        visible={sheet !== null}
        title={sheet === 'gender' ? t('usr_gender') : sheet === 'batch' ? t('usr_year') : sheet === 'department' ? t('usr_department') : t('usr_stage')}
        choices={sheetChoices}
        selected={sheetValue}
        onPick={(value) => {
          if (sheet) setForm((f) => ({ ...f, [sheet]: value }));
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  field: { gap: 6 },
  grow: { flex: 1 },
  slip: { borderColor: brand.warning, borderWidth: 1.5 },
  tick: { flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1, borderColor: brand.border, borderRadius: 12, paddingVertical: 10, paddingHorizontal: 12 },
  tickOn: { borderColor: brand.primary, backgroundColor: brand.primarySoft },
  dim: { opacity: 0.5 },
  specBox: { gap: 8, borderWidth: 1, borderColor: brand.primary, borderRadius: 12, padding: 12 },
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
