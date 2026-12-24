import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Switch, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { put } from '@/lib/handoff';
import { useSession } from '@/lib/session';
import type { AdminGroup } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/service-groups/';

// What a group has not filled in yet, as the ends of the text names "grp_part_<end>".
function missingParts(g: AdminGroup): string[] {
  const missing: string[] = [];
  if (!g.photo) missing.push('photo');
  if (!g.summary) missing.push('summary');
  if (!g.description) missing.push('about');
  if (!g.activities) missing.push('activities');
  if (!g.requirements) missing.push('requirements');
  if (!g.commitment) missing.push('commitment');
  if (!g.contact_info) missing.push('contact');
  return missing;
}

// Phase 5c (Super Admin): every service group. Create one, change it, choose who runs it, look at its members,
// delete it, and open or close the time in which students may choose their groups.
// Edit and Members open the screens the Service Admin already has (group-info with ?admin=1, group-members).
export default function GroupsAdmin() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const groups = useApi<AdminGroup[]>(BASE);
  const selection = useApi<{ is_selection_open: boolean }>('/api/admin-console/service-config/');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  // Coming back from the form or the members: names, admins and counts may have changed.
  const { reload } = groups;
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (groups.loading && !groups.data) {
    return (
      <Screen title={t('grp_admin_title')}>
        <LoadingView />
      </Screen>
    );
  }
  if (groups.error && !groups.data) {
    return (
      <Screen title={t('grp_admin_title')}>
        <ErrorView message={groups.error.message} onRetry={groups.retry} />
      </Screen>
    );
  }
  const items = groups.data ?? [];

  async function run(action: () => Promise<unknown>, okText: string, after: () => void) {
    setBusy(true);
    setNote(null);
    try {
      await action();
      setNote({ ok: true, text: okText });
      after();
    } catch (e) {
      setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
    } finally {
      setBusy(false);
    }
  }

  function askDelete(g: AdminGroup) {
    Alert.alert(t('grp_delete'), t('grp_confirm_delete', { name: g.name }), [
      { text: t('mng_cancel'), style: 'cancel' },
      { text: t('grp_delete'), style: 'destructive', onPress: () => run(() => apiRequest(`${BASE}${g.id}/`, { method: 'DELETE', token: accessToken }), t('grp_deleted'), reload) },
    ]);
  }

  function edit(g: AdminGroup) {
    put('group', g.id, g); // the form takes the current admin from the shelf
    router.push(`/manage/group-info?id=${g.id}&admin=1` as never);
  }

  return (
    <Screen title={t('grp_admin_title')} subtitle={t('grp_admin_desc')} onRefresh={reload} refreshing={groups.refreshing}>
      <AppButton text={t('grp_new')} disabled={busy} onPress={() => router.push('/manage/group-info?admin=1' as never)} />

      {selection.data ? (
        <Card style={styles.switchRow}>
          <View style={styles.grow}>
            <AppText variant="bodyStrong">{t('grp_selection_label')}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {selection.data.is_selection_open ? t('grp_selection_on') : t('grp_selection_off')}
            </AppText>
          </View>
          <Switch
            value={selection.data.is_selection_open}
            disabled={busy}
            trackColor={{ true: brand.primary }}
            onValueChange={(open) =>
              run(() => apiRequest('/api/admin-console/service-config/', { method: 'PATCH', body: { is_selection_open: open }, token: accessToken }), t('adm_saved'), selection.reload)
            }
          />
        </Card>
      ) : null}

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {items.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('grp_none')}</AppText>
        </Card>
      ) : (
        items.map((g) => {
          const missing = missingParts(g);
          return (
            <Card key={g.id} style={styles.card}>
              <View style={styles.row}>
                {g.photo ? <Image source={{ uri: g.photo }} style={styles.photo} contentFit="cover" /> : null}
                <View style={styles.grow}>
                  <AppText variant="heading">{g.name}</AppText>
                  <AppText variant="caption" color={brand.muted} numberOfLines={2}>
                    {g.summary || g.description || t('grp_no_text')}
                  </AppText>
                </View>
              </View>
              <View style={styles.chips}>
                <Chip text={g.admin ? g.admin.full_name : t('grp_no_admin')} tone={g.admin ? 'blue' : 'amber'} />
                <Chip text={t('group_members_n', { n: g.member_count ?? 0 })} tone="grey" />
                {missing.length === 0 ? (
                  <Chip text={t('grp_complete')} tone="green" />
                ) : (
                  <Chip text={t('grp_missing', { list: missing.map((m) => t(`grp_part_${m}`)).join(', ') })} tone="amber" />
                )}
              </View>
              <View style={styles.chips}>
                <AppButton small kind="outline" text={t('grp_edit')} disabled={busy} onPress={() => edit(g)} />
                <AppButton small kind="outline" text={t('grp_members_btn')} disabled={busy} onPress={() => router.push(`/manage/group-members?id=${g.id}` as never)} />
                <AppButton small kind="outline" text={t('events')} disabled={busy} onPress={() => router.push(`/manage/event-list?group=${g.id}` as never)} />
                <AppButton small kind="outline" text={t('materials')} disabled={busy} onPress={() => router.push(`/manage/materials?group=${g.id}` as never)} />
                <AppButton small kind="danger" text={t('grp_delete')} disabled={busy} onPress={() => askDelete(g)} />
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  photo: { width: 64, height: 64, borderRadius: 12 },
});
