import type { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { DateField } from '@/components/ui/date-field';
import { TimeField } from '@/components/ui/time-field';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { ApiError, apiRequest, friendlyError } from '@/lib/api';
import { etParts } from '@/lib/ethiopia-time';
import { useSession } from '@/lib/session';
import type { ServiceEvent } from '@/lib/types';
import { pickFile, uploadFile } from '@/lib/upload';
import { useTranslation } from 'react-i18next';

const BASE = '/api/service/events/';
const YEARS = [1, 2, 3, 4, 5];
type Gender = '' | 'M' | 'F';

// A small round choice that is on or off (years, gender, departments).
function Toggle({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.toggle, on && styles.toggleOn]}>
      <AppText variant="caption" color={on ? '#ffffff' : brand.text} style={styles.toggleText}>
        {text}
      </AppText>
    </Pressable>
  );
}

// Phase 2 (Event Manager, Super Admin): create a general event, or change one (?id=<event id>).
// The times are Ethiopian clock times: the app sends "2026-10-14T14:30" without a zone and the server reads it
// as Ethiopian time, exactly like the website's form. With ?group=<id> the event belongs to that service group.
export default function EventForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const { id, group } = useLocalSearchParams<{ id?: string; group?: string }>();
  const editing = !!id;
  const departments = useApi<{ id: number; name: string }[]>('/api/student/departments/');

  const now = etParts();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(now.date);
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState(now.date);
  const [endTime, setEndTime] = useState('11:00');
  const [placeName, setPlaceName] = useState('');
  const [placeUrl, setPlaceUrl] = useState('');
  const [years, setYears] = useState<number[]>([]);
  const [gender, setGender] = useState<Gender>('');
  const [depts, setDepts] = useState<string[]>([]);
  const [photo, setPhoto] = useState<File | null>(null); // a NEW picture chosen now
  const [oldPhoto, setOldPhoto] = useState<string | null>(null); // the picture the event already has
  const [loading, setLoading] = useState(editing);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!id) return;
    apiRequest<ServiceEvent>(`${BASE}${id}/`, { token: accessToken })
      .then((e) => {
        const start = etParts(e.start_date);
        const end = etParts(e.end_date || e.start_date);
        setTitle(e.title ?? '');
        setDescription(e.description ?? '');
        setStartDate(start.date);
        setStartTime(start.time);
        setEndDate(end.date);
        setEndTime(end.time);
        setPlaceName(e.place_name ?? '');
        setPlaceUrl(e.place_url ?? '');
        setYears(e.audience_years ?? []);
        setGender((e.audience_gender ?? '') as Gender);
        setDepts(e.audience_departments ?? []);
        setOldPhoto(e.photo);
      })
      .catch((e) => setError(friendlyError(e, t('failed_fetch_events'))))
      .finally(() => setLoading(false));
  }, [id, accessToken, t]);

  // Moving the start past the end pulls the end along, so the end is never before the start by accident.
  function changeStartDate(value: string) {
    setStartDate(value);
    if (endDate < value) setEndDate(value);
  }

  const flip = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((v) => v !== item) : [...list, item]);

  // "Year 1, 2 · Women · Software Engineering", or "" when the event is for everyone.
  const who = [
    years.length ? t('ev_aud_year_n', { n: [...years].sort().join(', ') }) : '',
    gender === 'F' ? t('ev_aud_women') : gender === 'M' ? t('ev_aud_men') : '',
    depts.join(', '),
  ]
    .filter(Boolean)
    .join(' · ');

  async function choosePhoto() {
    try {
      const picked = await pickFile('image/*');
      if (picked) setPhoto(picked);
    } catch {
      setError(t('failed_save_event'));
    }
  }

  async function save() {
    if (!title.trim()) return setError(t('title_required'));
    if (!description.trim()) return setError(t('evm_desc_required')); // the server refuses an event without a description
    const start = `${startDate}T${startTime}`;
    const end = `${endDate}T${endTime}`;
    if (end < start) return setError(t('evm_end_before_start'));

    setBusy(true);
    setError('');
    const path = editing ? `${BASE}${id}/` : BASE;
    const method = editing ? 'PATCH' : 'POST';
    const sortedYears = [...years].sort();
    try {
      if (photo) {
        // with a picture: a web form (multipart). Lists travel as JSON text, as the website sends them.
        const fields: Record<string, string> = {
          title: title.trim(),
          description: description.trim(),
          start_date: start,
          end_date: end,
          audience_years: JSON.stringify(sortedYears),
          audience_gender: gender,
          audience_departments: JSON.stringify(depts),
        };
        // an empty text is not a valid link in a web form, so empty place fields are left out
        if (placeName.trim()) fields.place_name = placeName.trim();
        if (placeUrl.trim()) fields.place_url = placeUrl.trim();
        if (!editing && group) fields.service_group = group;
        await uploadFile(photo, path, method, fields, accessToken, undefined, 'photo');
      } else {
        const body: Record<string, unknown> = {
          title: title.trim(),
          description: description.trim(),
          start_date: start,
          end_date: end,
          place_name: placeName.trim() || null,
          place_url: placeUrl.trim() || null,
          audience_years: sortedYears,
          audience_gender: gender,
          audience_departments: depts,
        };
        if (!editing && group) body.service_group = Number(group);
        await apiRequest(path, { method, body, token: accessToken });
      }
      router.back();
    } catch (e) {
      const forbidden = e instanceof ApiError && e.status === 403;
      setError(forbidden ? t('no_permission_to_modify_event') : friendlyError(e, t('failed_save_event')) || t('failed_save_event'));
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingView />;

  const preview = photo ? photo.uri : oldPhoto;

  return (
    <Screen title={editing ? t('edit_event') : group ? t('new_group_event') : t('new_global_event')}>
      {!editing ? (
        <Card>
          <AppText color={brand.primary}>{group ? t('group_event_info') : t('global_event_info')}</AppText>
        </Card>
      ) : null}

      <Card style={styles.card}>
        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('title')} *
          </AppText>
          <TextInput value={title} onChangeText={setTitle} placeholder={t('ev_title_ph')} placeholderTextColor={brand.muted} maxLength={200} style={styles.input} />
        </View>

        <AppText variant="caption" color={brand.warning}>
          {t('ev_time_hint', { now: `${now.date} ${now.time}` })}
        </AppText>
        <View style={styles.row}>
          <View style={styles.grow}>
            <DateField label={`${t('start_date_time')} *`} value={startDate} onChange={changeStartDate} />
          </View>
          <View style={styles.clock}>
            <TimeField label={t('time')} value={startTime} onChange={setStartTime} />
          </View>
        </View>
        <View style={styles.row}>
          <View style={styles.grow}>
            <DateField label={t('end_date_time')} value={endDate} onChange={setEndDate} />
          </View>
          <View style={styles.clock}>
            <TimeField label={t('time')} value={endTime} onChange={setEndTime} />
          </View>
        </View>

        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('place_name_opt')}
          </AppText>
          <TextInput value={placeName} onChangeText={setPlaceName} placeholder={t('ui_place_example')} placeholderTextColor={brand.muted} style={styles.input} />
        </View>
        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('maps_url_opt')}
          </AppText>
          <TextInput
            value={placeUrl}
            onChangeText={setPlaceUrl}
            placeholder="https://maps.google.com/..."
            placeholderTextColor={brand.muted}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="url"
            style={styles.input}
          />
        </View>
        <View style={styles.field}>
          <AppText variant="label" color={brand.muted}>
            {t('description')} *
          </AppText>
          <TextInput
            value={description}
            onChangeText={setDescription}
            placeholder={t('ev_desc_ph')}
            placeholderTextColor={brand.muted}
            multiline
            style={[styles.input, styles.tall]}
          />
        </View>
      </Card>

      {/* Who is it for? Everything empty = everyone. */}
      <Card style={styles.card}>
        <AppText variant="heading">{t('ev_audience')}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {t('ev_audience_hint')}
        </AppText>
        <AppText variant="label" color={brand.muted}>
          {t('ev_aud_years')}
        </AppText>
        <View style={styles.toggles}>
          {YEARS.map((y) => (
            <Toggle key={y} text={String(y)} on={years.includes(y)} onPress={() => setYears(flip(years, y))} />
          ))}
        </View>
        <AppText variant="label" color={brand.muted}>
          {t('ev_aud_gender')}
        </AppText>
        <View style={styles.toggles}>
          <Toggle text={t('ev_aud_everyone')} on={gender === ''} onPress={() => setGender('')} />
          <Toggle text={t('ev_aud_women')} on={gender === 'F'} onPress={() => setGender('F')} />
          <Toggle text={t('ev_aud_men')} on={gender === 'M'} onPress={() => setGender('M')} />
        </View>
        <AppText variant="label" color={brand.muted}>
          {t('ev_aud_departments')}
        </AppText>
        {(departments.data ?? []).length === 0 ? (
          <AppText variant="caption" color={brand.muted}>
            {departments.loading ? t('loading') : t('ev_aud_no_departments')}
          </AppText>
        ) : (
          <View style={styles.toggles}>
            {(departments.data ?? []).map((d) => (
              <Toggle key={d.id} text={d.name} on={depts.includes(d.name)} onPress={() => setDepts(flip(depts, d.name))} />
            ))}
          </View>
        )}
        {who ? <AppText variant="bodyStrong">{t('ev_aud_summary', { who })}</AppText> : null}
      </Card>

      <Card style={styles.card}>
        <AppText variant="label" color={brand.muted}>
          {t('event_image_opt')}
        </AppText>
        {preview ? <Image source={{ uri: preview }} style={styles.photo} contentFit="cover" /> : null}
        <AppButton kind="outline" text={photo ? photo.name : t('choose_image')} disabled={busy} onPress={choosePhoto} />
      </Card>

      {error ? (
        <Card style={styles.errorCard}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {error}
          </AppText>
        </Card>
      ) : null}

      <AppButton text={busy ? t('adm_working') : editing ? t('update_event') : t('save_event')} disabled={busy} onPress={save} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  field: { gap: 6 },
  row: { flexDirection: 'row', gap: 10, alignItems: 'flex-end' },
  grow: { flex: 1 },
  clock: { width: 120 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
  toggles: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  toggle: { paddingVertical: 7, paddingHorizontal: 14, borderRadius: 999, borderWidth: 1, borderColor: brand.border, backgroundColor: brand.background },
  toggleOn: { backgroundColor: brand.primary, borderColor: brand.primary },
  toggleText: { fontWeight: '600' },
  photo: { width: '100%', height: 160, borderRadius: 12 },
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
  tall: { minHeight: 110, textAlignVertical: 'top' },
});
