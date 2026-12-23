import type { File } from 'expo-file-system';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Linking, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { IconBadge } from '@/components/ui/icon-badge';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Material, Paginated } from '@/lib/types';
import { checkMaterialFile, pickFile, uploadFile } from '@/lib/upload';
import { useTranslation } from 'react-i18next';

const BASE = '/api/resources/materials/';
type Kind = 'file' | 'link';

// Phase 1c (Course Coordinator, Super Admin): the materials of one course, as on the website:
// add a file or a link, change the title / description / file / link, delete.
// ?curriculum=<id of the course in the curriculum> : materials belong to the course itself, not to one semester,
// so next year's students see them too.
// ?group=<service group id> (Phase 3, the Service Admin): the same screen for the materials of a service group.
export default function ManageMaterials() {
  const { t } = useTranslation();
  const { accessToken } = useSession();
  const { curriculum, group, title } = useLocalSearchParams<{ curriculum?: string; group?: string; title?: string }>();
  const list = useApi<Paginated<Material>>(group ? `${BASE}?type=SERVICE&service_group=${group}` : `${BASE}?type=COURSE&course=${curriculum}`);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Material | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<Kind>('file');
  const [file, setFile] = useState<File | null>(null);
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  function closeForm() {
    setFormOpen(false);
    setEditing(null);
    setName('');
    setDescription('');
    setKind('file');
    setFile(null);
    setLink('');
    setProgress(null);
  }

  function openNew() {
    closeForm();
    setNote(null);
    setFormOpen(true);
  }

  // The same form, filled with the material's details. A file stays a file and a link stays a link.
  function openEdit(m: Material) {
    setEditing(m);
    setName(m.title);
    setDescription(m.description ?? '');
    setKind(m.url ? 'link' : 'file');
    setLink(m.url ?? '');
    setFile(null);
    setNote(null);
    setFormOpen(true);
  }

  async function choose() {
    try {
      const picked = await pickFile();
      if (!picked) return;
      const problem = checkMaterialFile(picked);
      if (problem) {
        setNote({ ok: false, text: problem.key === 'file_too_large_limit' ? t(problem.key, { size: problem.size, limit: problem.limit }) : t(problem.key) });
        return;
      }
      setNote(null);
      setFile(picked);
    } catch {
      setNote({ ok: false, text: t('upload_failed') });
    }
  }

  async function save() {
    if (!name.trim()) return setNote({ ok: false, text: t('title_required') });
    if (kind === 'file' && !file && !editing) return setNote({ ok: false, text: t('file_required') });
    if (kind === 'link' && !link.trim()) return setNote({ ok: false, text: t('link_required') });

    setBusy(true);
    setNote(null);
    try {
      const fields: Record<string, string> = { title: name.trim(), description: description.trim() };
      if (!editing) {
        if (group) {
          fields.material_type = 'SERVICE';
          fields.service_group = group;
        } else {
          fields.material_type = 'COURSE';
          fields.course = curriculum ?? '';
        }
      }
      const path = editing ? `${BASE}${editing.id}/` : BASE;
      const method = editing ? 'PATCH' : 'POST';
      if (kind === 'file' && file) {
        // a file travels as a web form (multipart), with the text fields beside it
        setProgress(0);
        await uploadFile(file, path, method, fields, accessToken, setProgress);
      } else {
        // a link, or an edit without a new file: plain JSON is enough
        const body = kind === 'link' ? { ...fields, url: link.trim() } : fields;
        await apiRequest(path, { method, body, token: accessToken });
      }
      const done = editing ? t('material_updated_success') : t('material_uploaded_success');
      closeForm();
      setNote({ ok: true, text: done });
      list.reload();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('upload_failed')) || t('upload_failed') });
      setProgress(null);
    } finally {
      setBusy(false);
    }
  }

  function askDelete(m: Material) {
    Alert.alert(t('delete'), `${t('confirm_delete_material')}\n\n${m.title}`, [
      { text: t('mng_cancel'), style: 'cancel' },
      {
        text: t('delete'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await apiRequest(`${BASE}${m.id}/`, { method: 'DELETE', token: accessToken });
            setNote({ ok: true, text: t('material_deleted_success') });
            list.reload();
          } catch (e) {
            setNote({ ok: false, text: friendlyError(e, t('failed_to_delete_material')) });
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  if (list.loading && !list.data) {
    return (
      <Screen title={t('materials')} subtitle={title}>
        <LoadingView />
      </Screen>
    );
  }
  if (list.error && !list.data) {
    return (
      <Screen title={t('materials')} subtitle={title}>
        <ErrorView message={list.error.message} onRetry={list.retry} />
      </Screen>
    );
  }
  const materials = list.data?.results ?? [];

  return (
    <Screen title={t('materials')} subtitle={title ?? (group ? t('group_materials_description') : t('course_materials_description'))} onRefresh={list.reload} refreshing={list.refreshing}>
      {!formOpen ? <AppButton text={t('upload_material')} disabled={busy} onPress={openNew} /> : null}

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {formOpen ? (
        <Card style={styles.form}>
          <AppText variant="heading">{editing ? t('edit_material') : t('upload_new_material')}</AppText>
          <View style={styles.field}>
            <AppText variant="label" color={brand.muted}>
              {t('title')} *
            </AppText>
            <TextInput value={name} onChangeText={setName} placeholder={t('title_placeholder')} placeholderTextColor={brand.muted} maxLength={255} style={styles.input} />
          </View>
          <View style={styles.field}>
            <AppText variant="label" color={brand.muted}>
              {t('description')}
            </AppText>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder={t('description_placeholder')}
              placeholderTextColor={brand.muted}
              multiline
              style={[styles.input, styles.tall]}
            />
          </View>

          {!editing ? (
            <View style={styles.field}>
              <AppText variant="label" color={brand.muted}>
                {t('upload_type')} *
              </AppText>
              <View style={styles.row}>
                <AppButton style={styles.grow} kind={kind === 'file' ? 'primary' : 'outline'} text={t('upload_file')} onPress={() => setKind('file')} />
                <AppButton style={styles.grow} kind={kind === 'link' ? 'primary' : 'outline'} text={t('external_link')} onPress={() => setKind('link')} />
              </View>
            </View>
          ) : null}

          {kind === 'file' ? (
            <View style={styles.field}>
              <AppText variant="label" color={brand.muted}>
                {editing ? t('replace_file_optional') : `${t('file')} *`}
              </AppText>
              <AppButton kind="outline" text={file ? file.name : t('upload_file')} disabled={busy} onPress={choose} />
              <AppText variant="caption" color={brand.muted}>
                {t('supported_files')}
              </AppText>
            </View>
          ) : (
            <View style={styles.field}>
              <AppText variant="label" color={brand.muted}>
                {t('link_url')} *
              </AppText>
              <TextInput
                value={link}
                onChangeText={setLink}
                placeholder="https://example.com/resource"
                placeholderTextColor={brand.muted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="url"
                style={styles.input}
              />
            </View>
          )}

          <AppButton
            text={busy ? (progress !== null ? `${t('uploading')} ${progress}%` : t('adm_working')) : editing ? t('save') : t('upload')}
            disabled={busy}
            onPress={save}
          />
          <AppButton kind="outline" text={t('mng_cancel')} disabled={busy} onPress={closeForm} />
        </Card>
      ) : null}

      {materials.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('no_materials_yet')}</AppText>
        </Card>
      ) : (
        materials.map((m) => {
          const address = m.url ?? m.file;
          return (
            <Card key={m.id} style={styles.card}>
              <View style={styles.row}>
                <IconBadge name={m.url ? 'link' : 'description'} size={40} />
                <View style={styles.grow}>
                  <AppText variant="bodyStrong">{m.title}</AppText>
                  {m.description ? (
                    <AppText variant="caption" color={brand.muted}>
                      {m.description}
                    </AppText>
                  ) : null}
                </View>
              </View>
              <View style={styles.actions}>
                {address ? <AppButton small text={t('view')} onPress={() => Linking.openURL(address)} /> : null}
                <AppButton small kind="outline" text={t('edit')} disabled={busy} onPress={() => openEdit(m)} />
                <AppButton small kind="danger" text={t('delete')} disabled={busy} onPress={() => askDelete(m)} />
              </View>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  form: { gap: 14 },
  field: { gap: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  grow: { flex: 1 },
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
  tall: { minHeight: 70, textAlignVertical: 'top' },
});
