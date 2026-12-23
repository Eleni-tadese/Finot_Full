import type { File } from 'expo-file-system';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { ManagedGroup } from '@/lib/types';
import { pickFile, uploadFile } from '@/lib/upload';
import { useTranslation } from 'react-i18next';

const MAX_PHOTO_MB = 5;
const PHOTO_ENDINGS = ['.jpg', '.jpeg', '.png', '.webp'];

type Values = { summary: string; description: string; activities: string; requirements: string; commitment: string; contact_info: string; video_url: string };
const EMPTY: Values = { summary: '', description: '', activities: '', requirements: '', commitment: '', contact_info: '', video_url: '' };

// Phase 3 (Service Admin): what students read when they choose a group. The name is not changed here
// (only the Super Admin renames a group). ?raw=1 asks the server for the text as it was written, not a translation.
export default function GroupInfo() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const { id } = useLocalSearchParams<{ id: string }>();
  const path = `/api/service/groups/${id}/`;

  const [values, setValues] = useState<Values>(EMPTY);
  const [oldPhoto, setOldPhoto] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    apiRequest<ManagedGroup>(`${path}?raw=1`, { token: accessToken })
      .then((g) => {
        setValues({
          summary: g.summary ?? '',
          description: g.description ?? '',
          activities: g.activities ?? '',
          requirements: g.requirements ?? '',
          commitment: g.commitment ?? '',
          contact_info: g.contact_info ?? '',
          video_url: g.video_url ?? '',
        });
        setOldPhoto(g.photo);
      })
      .catch((e) => setNote({ ok: false, text: friendlyError(e, t('adm_load_failed')) }))
      .finally(() => setLoading(false));
  }, [path, accessToken, t]);

  const set = (key: keyof Values) => (text: string) => setValues((v) => ({ ...v, [key]: text }));

  async function choosePhoto() {
    try {
      const picked = await pickFile(['image/jpeg', 'image/png', 'image/webp']);
      if (!picked) return;
      const name = picked.name.toLowerCase();
      if (!PHOTO_ENDINGS.some((ending) => name.endsWith(ending))) return setNote({ ok: false, text: t('grp_photo_type') });
      if (picked.size > MAX_PHOTO_MB * 1024 * 1024) return setNote({ ok: false, text: t('grp_photo_size', { n: MAX_PHOTO_MB }) });
      setNote(null);
      setPhoto(picked);
    } catch {
      setNote({ ok: false, text: t('adm_save_failed') });
    }
  }

  async function save() {
    const video = values.video_url.trim();
    if (video && !/^https?:\/\//i.test(video)) return setNote({ ok: false, text: t('grp_video_invalid') });
    setBusy(true);
    setNote(null);
    const fields = { ...values, video_url: video };
    try {
      if (photo) await uploadFile(photo, path, 'PATCH', fields, accessToken, undefined, 'photo');
      else await apiRequest(path, { method: 'PATCH', body: fields, token: accessToken });
      router.back();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) || t('adm_save_failed') });
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <LoadingView />;

  const preview = photo ? photo.uri : oldPhoto;
  const field = (key: keyof Values, label: string, placeholder: string, opts: { tall?: boolean; max?: number; url?: boolean } = {}) => (
    <View style={styles.field}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <TextInput
        value={values[key]}
        onChangeText={set(key)}
        placeholder={placeholder}
        placeholderTextColor={brand.muted}
        multiline={opts.tall}
        maxLength={opts.max}
        autoCapitalize={opts.url ? 'none' : undefined}
        keyboardType={opts.url ? 'url' : undefined}
        style={[styles.input, opts.tall && styles.tall]}
      />
    </View>
  );

  return (
    <Screen title={t('grp_info_title')} subtitle={t('grp_info_desc')}>
      <Card style={styles.card}>
        {preview ? <Image source={{ uri: preview }} style={styles.photo} contentFit="cover" /> : null}
        <AppButton kind="outline" text={photo ? photo.name : preview ? t('grp_change_photo') : t('grp_add_photo')} disabled={busy} onPress={choosePhoto} />
      </Card>

      <Card style={styles.card}>
        {field('summary', t('grp_summary'), t('grp_summary_ph'), { max: 200 })}
        {field('description', t('grp_description'), t('grp_description_ph'), { tall: true })}
        {field('activities', t('grp_activities'), t('grp_activities_ph'), { tall: true })}
        {field('requirements', t('grp_requirements'), t('grp_requirements_ph'), { tall: true })}
        {field('commitment', t('grp_commitment'), t('grp_commitment_ph'), { max: 255 })}
        {field('contact_info', t('grp_contact'), t('grp_contact_ph'), { max: 255 })}
        {field('video_url', t('grp_video'), 'https://youtube.com/watch?v=...', { max: 500, url: true })}
      </Card>

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      <AppButton text={busy ? t('adm_working') : t('save')} disabled={busy} onPress={save} />
      <AppButton kind="outline" text={t('grp_preview')} disabled={busy} onPress={() => router.push(`/manage/group-preview?id=${id}` as never)} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  field: { gap: 6 },
  photo: { width: '100%', height: 150, borderRadius: 12 },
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
  tall: { minHeight: 96, textAlignVertical: 'top' },
});
