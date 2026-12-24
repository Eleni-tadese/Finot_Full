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
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { take } from '@/lib/handoff';
import { useSession } from '@/lib/session';
import type { AdminGroup, ManagedGroup } from '@/lib/types';
import { pickFile, uploadFile } from '@/lib/upload';
import { useTranslation } from 'react-i18next';

const MAX_PHOTO_MB = 5;
const PHOTO_ENDINGS = ['.jpg', '.jpeg', '.png', '.webp'];

type Values = { summary: string; description: string; activities: string; requirements: string; commitment: string; contact_info: string; video_url: string };
const EMPTY: Values = { summary: '', description: '', activities: '', requirements: '', commitment: '', contact_info: '', video_url: '' };

// Phase 3 (Service Admin): what students read when they choose a group. The name is not changed here
// (only the Super Admin renames a group). ?raw=1 asks the server for the text as it was written, not a translation.
//
// Phase 5c (Super Admin) uses the SAME form with ?admin=1: the name can be changed and the group's admin is chosen
// from its members; without an id it creates a new group (a new group has no members yet, so no admin).
export default function GroupInfo() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const { id, admin } = useLocalSearchParams<{ id?: string; admin?: string }>();
  const asAdmin = admin === '1';
  const isNew = !id;
  // the Super Admin saves through the admin console (it also takes the name and the admin)
  const path = asAdmin ? (isNew ? '/api/admin-console/service-groups/' : `/api/admin-console/service-groups/${id}/`) : `/api/service/groups/${id}/`;

  const [name, setName] = useState('');
  const [adminId, setAdminId] = useState<number | null>(() => take<AdminGroup>('group', id)?.admin?.id ?? null);
  const [adminName, setAdminName] = useState(() => take<AdminGroup>('group', id)?.admin?.full_name ?? '');
  const [members, setMembers] = useState<{ id: number; name: string; email?: string }[] | null>(null);
  const [sheet, setSheet] = useState(false);

  const [values, setValues] = useState<Values>(EMPTY);
  const [oldPhoto, setOldPhoto] = useState<string | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [loading, setLoading] = useState(!isNew);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (isNew) return;
    // only members of a group can run it: they are the choices for its admin
    if (asAdmin) {
      apiRequest<{ id: number; name: string; email?: string }[]>(`/api/service/groups/${id}/members/`, { token: accessToken })
        .then(setMembers)
        .catch(() => setMembers([]));
    }
    apiRequest<ManagedGroup>(`/api/service/groups/${id}/?raw=1`, { token: accessToken })
      .then((g) => {
        setName(g.name);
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
  }, [id, isNew, asAdmin, accessToken, t]);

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
    if (asAdmin && !name.trim()) return setNote({ ok: false, text: t('grp_name_required') });
    if (video && !/^https?:\/\//i.test(video)) return setNote({ ok: false, text: t('grp_video_invalid') });
    setBusy(true);
    setNote(null);
    const fields: Record<string, string> = { ...values, video_url: video };
    if (asAdmin) {
      fields.name = name.trim();
      if (!isNew) fields.admin_id = adminId ? String(adminId) : ''; // "" = no admin
    }
    const method = isNew ? 'POST' : 'PATCH';
    try {
      if (photo) await uploadFile(photo, path, method, fields, accessToken, undefined, 'photo');
      else await apiRequest(path, { method, body: fields, token: accessToken });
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
    <Screen title={asAdmin ? (isNew ? t('grp_new') : t('grp_edit_title', { name })) : t('grp_info_title')} subtitle={asAdmin ? undefined : t('grp_info_desc')}>
      <Card style={styles.card}>
        {preview ? <Image source={{ uri: preview }} style={styles.photo} contentFit="cover" /> : null}
        <AppButton kind="outline" text={photo ? photo.name : preview ? t('grp_change_photo') : t('grp_add_photo')} disabled={busy} onPress={choosePhoto} />
      </Card>

      {asAdmin ? (
        <Card style={styles.card}>
          <View style={styles.field}>
            <AppText variant="label" color={brand.muted}>
              {t('grp_name')} *
            </AppText>
            <TextInput value={name} onChangeText={setName} maxLength={100} style={styles.input} />
          </View>
          <View style={styles.field}>
            <AppText variant="label" color={brand.muted}>
              {t('grp_admin_label')}
            </AppText>
            {isNew ? (
              <AppText variant="caption" color={brand.muted}>
                {t('grp_admin_new_hint')}
              </AppText>
            ) : (
              <>
                <AppText variant="caption" color={brand.muted}>
                  {t('grp_admin_pick_hint')}
                </AppText>
                <Pressable onPress={() => setSheet(true)} style={styles.input}>
                  <AppText variant="bodyStrong" color={adminId ? brand.text : brand.muted}>
                    {adminId ? adminName : t('adm_no_admin')}
                  </AppText>
                </Pressable>
                {members !== null && members.length === 0 ? (
                  <AppText variant="caption" color={brand.warning}>
                    {t('grp_admin_no_members')}
                  </AppText>
                ) : null}
              </>
            )}
          </View>
        </Card>
      ) : null}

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

      <AppButton text={busy ? t('adm_working') : isNew ? t('grp_create') : t('save')} disabled={busy} onPress={save} />
      {isNew ? null : <AppButton kind="outline" text={t('grp_preview')} disabled={busy} onPress={() => router.push(`/manage/group-preview?id=${id}` as never)} />}

      <ChoiceSheet
        visible={sheet}
        title={t('grp_admin_label')}
        choices={[{ value: 0, label: t('adm_no_admin') }, ...(members ?? []).map((m) => ({ value: m.id, label: m.name, hint: m.email }))]}
        selected={adminId ?? 0}
        onPick={(value) => {
          setAdminId(value || null);
          setAdminName(members?.find((m) => m.id === value)?.name ?? '');
          setSheet(false);
        }}
        onClose={() => setSheet(false)}
      />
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
