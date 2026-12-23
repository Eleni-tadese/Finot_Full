import type { File } from 'expo-file-system';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Switch, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { ChoiceSheet, type Choice } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Department, StudentProfile } from '@/lib/types';
import { pickFile, uploadFile } from '@/lib/upload';
import { useTranslation } from 'react-i18next';

const PATH = '/api/student/profiles/me/';

// The text boxes of the form. The server's field names are used as they are, so saving is one object.
type TextKey =
  | 'personal_phone'
  | 'telegram_username'
  | 'dorm_block'
  | 'dorm_room'
  | 'emergency_name'
  | 'emergency_phone'
  | 'emergency_relation'
  | 'home_address'
  | 'previous_church'
  | 'activity_serving'
  | 'confession_father';
const TEXT_KEYS: TextKey[] = [
  'personal_phone',
  'telegram_username',
  'dorm_block',
  'dorm_room',
  'emergency_name',
  'emergency_phone',
  'emergency_relation',
  'home_address',
  'previous_church',
  'activity_serving',
  'confession_father',
];
const NUMBER_KEYS: TextKey[] = ['dorm_block', 'dorm_room'];

// The website's Edit profile page. Name, email and gender are fixed. The year and the department are chosen ONCE
// (the server locks them afterwards; a "stage" such as Pre-Engineering can still move on to a department).
export default function ProfileEdit() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const profileApi = useApi<StudentProfile>(PATH);
  const departments = useApi<Department[]>('/api/student/departments/');

  const [values, setValues] = useState<Record<TextKey, string> | null>(null);
  const [year, setYear] = useState('');
  const [department, setDepartment] = useState('');
  const [sms, setSms] = useState(false);
  const [photo, setPhoto] = useState<File | null>(null);
  const [sheet, setSheet] = useState<'year' | 'department' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // Fill the form once, when the profile arrives.
  const profile = profileApi.data;
  useEffect(() => {
    if (!profile || values) return;
    const start = {} as Record<TextKey, string>;
    for (const key of TEXT_KEYS) start[key] = profile[key] === null || profile[key] === undefined ? '' : String(profile[key]);
    setValues(start);
    setYear(profile.batch_year ? String(profile.batch_year) : '');
    setDepartment(profile.department ?? '');
    setSms(!!profile.sms_opt_in);
  }, [profile, values]);

  if (!profile || !values) {
    return (
      <Screen title={t('edit_profile')}>
        {profileApi.error ? <ErrorView message={profileApi.error.message} onRetry={profileApi.retry} /> : <LoadingView />}
      </Screen>
    );
  }

  const list = departments.data ?? [];
  const lockedYear = !!profile.batch_year && !profile.can_choose_year;
  const current = list.find((d) => d.name === (profile.department ?? ''));
  const onStage = !!current?.is_stage;
  const lockedDepartment = !!profile.department && !onStage;
  // from a stage, only the stage itself and what it leads to can be chosen
  const departmentChoices = onStage && current && current.leads_to.length > 0 ? list.filter((d) => d.id === current.id || current.leads_to.includes(d.id)) : list;
  const maxYear = list.find((d) => d.name === department)?.years ?? 5;
  const yearNames = [t('freshman'), t('2nd_year'), t('3rd_year'), t('4th_year'), t('5th_gc')];
  const yearChoices: Choice<string>[] = yearNames.map((label, i) => ({ value: String(i + 1), label })).filter((c) => Number(c.value) <= maxYear);
  const fixedHint = t('prof_fixed_hint');
  const fullName = [profile.first_name, profile.middle_name, profile.last_name].filter(Boolean).join(' ');
  const genderText = profile.gender === 'M' ? t('gender_m') : profile.gender === 'F' ? t('gender_f') : '';

  async function choosePhoto() {
    try {
      const picked = await pickFile('image/*');
      if (picked) setPhoto(picked);
    } catch {
      setError(t('update_failed'));
    }
  }

  async function save() {
    if (!values || !profile) return;
    for (const key of NUMBER_KEYS) {
      if (values[key] && !/^\d+$/.test(values[key])) return setError(`${t(key)}: 0-9`);
    }
    setBusy(true);
    setError('');
    try {
      // 1. the text: a normal request. Empty boxes are sent too, so a value can be cleared.
      const body: Record<string, unknown> = { sms_opt_in: sms };
      for (const key of TEXT_KEYS) {
        const text = values[key].trim();
        body[key] = NUMBER_KEYS.includes(key) ? (text ? Number(text) : null) : text;
      }
      // The year and the department are sent ONLY when they were changed here: sending them uses up the
      // one-time choice, and a student who only corrects a phone number must not lose it.
      if (!lockedYear && year && Number(year) !== profile.batch_year) body.batch_year = Number(year);
      if (!lockedDepartment && department && department !== (profile.department ?? '')) body.department = department;
      await apiRequest(PATH, { method: 'PATCH', body, token: accessToken });
      // 2. the photo, when a new one was chosen: a web form with only the picture
      if (photo) await uploadFile(photo, PATH, 'PATCH', {}, accessToken, undefined, 'profile_image');
      router.back();
    } catch (e) {
      setError(friendlyError(e, t('update_failed')) || t('update_failed'));
    } finally {
      setBusy(false);
    }
  }

  const set = (key: TextKey) => (text: string) => setValues((v) => (v ? { ...v, [key]: text } : v));

  const box = (key: TextKey, label: string, placeholder: string, opts: { optional?: boolean; hint?: string; phone?: boolean; number?: boolean } = {}) => (
    <View style={styles.field}>
      <AppText variant="label" color={brand.muted}>
        {label}
        {opts.optional ? ` ${t('prof_optional')}` : ''}
      </AppText>
      <TextInput
        value={values[key]}
        onChangeText={set(key)}
        placeholder={placeholder}
        placeholderTextColor={brand.muted}
        keyboardType={opts.phone ? 'phone-pad' : opts.number ? 'number-pad' : 'default'}
        style={styles.input}
      />
      {opts.hint ? (
        <AppText variant="caption" color={brand.muted}>
          {opts.hint}
        </AppText>
      ) : null}
    </View>
  );

  // A value that cannot be changed here.
  const fixed = (label: string, value: string) => (
    <View style={styles.field}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <AppText variant="bodyStrong">{value || '-'}</AppText>
    </View>
  );

  // A value chosen from a list (opens the sheet), or shown as fixed when it is locked.
  const pick = (which: 'year' | 'department', label: string, value: string, empty: string, locked: boolean, hint: string) => (
    <View style={styles.field}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <Pressable disabled={locked} onPress={() => setSheet(which)} style={[styles.input, locked && styles.locked]}>
        <AppText variant="bodyStrong" color={value ? brand.text : brand.muted}>
          {value || empty}
        </AppText>
      </Pressable>
      <AppText variant="caption" color={brand.muted}>
        {locked ? fixedHint : hint}
      </AppText>
    </View>
  );

  return (
    <Screen title={t('edit_profile')} subtitle={t('prof_intro')}>
      <Card style={styles.photoRow}>
        <Avatar name={fullName || profile.user_email} photo={photo ? photo.uri : profile.profile_image} size={72} />
        <View style={styles.grow}>
          <AppButton kind="outline" text={photo ? photo.name : t('change_photo')} disabled={busy} onPress={choosePhoto} />
          <AppText variant="caption" color={brand.muted}>
            {t('prof_photo_hint')}
          </AppText>
        </View>
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('prof_sec_about')}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {t('prof_sec_about_hint')}
        </AppText>
        {fixed(t('full_name_label'), fullName)}
        {fixed(t('email_address'), profile.user_email)}
        {fixed(t('gender_label'), genderText)}
        {fixed(t('status'), profile.status === 'GRADUATED' ? t('graduated_status') : t('in_campus'))}
        {pick('year', t('batch_year'), year ? yearNames[Number(year) - 1] : '', t('prof_pick_year'), lockedYear, t('prof_year_hint'))}
        {list.length > 0 ? (
          pick(
            'department',
            t('department'),
            department,
            onStage ? t('prof_stage_pick') : t('prof_pick_department'),
            lockedDepartment,
            onStage ? t('prof_stage_hint', { stage: current?.name }) : t('prof_department_hint'),
          )
        ) : (
          // no list from the Super Admin yet: the department is typed
          <View style={styles.field}>
            <AppText variant="label" color={brand.muted}>
              {t('department')}
            </AppText>
            <TextInput
              value={department}
              onChangeText={setDepartment}
              editable={!lockedDepartment}
              placeholder={t('prof_department_ph')}
              placeholderTextColor={brand.muted}
              style={[styles.input, lockedDepartment && styles.locked]}
            />
            <AppText variant="caption" color={brand.muted}>
              {lockedDepartment ? fixedHint : t('prof_department_hint')}
            </AppText>
          </View>
        )}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('prof_sec_contact')}</AppText>
        {box('personal_phone', t('prof_phone'), t('prof_phone_ph'), { hint: t('prof_phone_hint'), phone: true })}
        {box('telegram_username', t('telegram'), t('telegram_placeholder'), { optional: true })}
        <View style={styles.switchRow}>
          <View style={styles.grow}>
            <AppText variant="bodyStrong">{t('sms_opt_in_label')}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {t('sms_opt_in_help')}
            </AppText>
          </View>
          <Switch value={sms} onValueChange={setSms} trackColor={{ true: brand.primary }} />
        </View>
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('prof_sec_campus')}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {t('prof_sec_campus_hint')}
        </AppText>
        {box('dorm_block', t('dorm_block'), t('prof_dorm_block_ph'), { optional: true, number: true })}
        {box('dorm_room', t('dorm_room'), t('prof_dorm_room_ph'), { optional: true, number: true })}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('prof_sec_emergency')}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {t('prof_sec_emergency_hint')}
        </AppText>
        {box('emergency_name', t('prof_em_name'), t('prof_em_name_ph'), { optional: true })}
        {box('emergency_phone', t('prof_em_phone'), t('prof_phone_ph'), { optional: true, phone: true })}
        {box('emergency_relation', t('relationship'), t('prof_em_rel_ph'), { optional: true })}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('prof_sec_more')}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {t('prof_sec_more_hint')}
        </AppText>
        {box('home_address', t('home_address'), t('prof_address_ph'), { optional: true })}
        {box('previous_church', t('previous_church'), t('prof_church_ph'), { optional: true })}
        {box('activity_serving', t('activities_serving'), t('prof_activity_ph'), { optional: true })}
        {box('confession_father', t('confession_father'), t('prof_confession_ph'), { optional: true })}
      </Card>

      {error ? (
        <Card style={styles.errorCard}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {error}
          </AppText>
        </Card>
      ) : null}

      <AppButton text={busy ? t('adm_working') : t('save_changes')} disabled={busy} onPress={save} />

      <ChoiceSheet
        visible={sheet !== null}
        title={sheet === 'year' ? t('batch_year') : t('department')}
        choices={sheet === 'year' ? yearChoices : departmentChoices.map((d) => ({ value: d.name, label: d.name }))}
        selected={sheet === 'year' ? year : department}
        onPick={(value) => {
          if (sheet === 'year') setYear(value);
          else setDepartment(value);
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  field: { gap: 6 },
  grow: { flex: 1, gap: 6 },
  photoRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
  locked: { opacity: 0.55 },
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
