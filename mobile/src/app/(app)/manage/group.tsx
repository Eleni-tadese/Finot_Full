import { MaterialIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { IconBadge } from '@/components/ui/icon-badge';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import type { ManagedGroup } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Tool = { key: string; label: string; icon: keyof typeof MaterialIcons.glyphMap; href: string };

// Phase 3 (Service Admin): the group this person manages. The website shows five tabs; the phone shows five cards,
// each opening its own screen: information, members, events, attendance, materials.
export default function ManageGroup() {
  const { t } = useTranslation();
  const router = useRouter();
  const { data: group, error, loading, refreshing, reload, retry } = useApi<ManagedGroup>('/api/service/groups/my-group/');

  // Coming back from "Information" or "Members": the name, photo and member count may have changed.
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  if (loading && !group) {
    return (
      <Screen title={t('mng_sec_group')}>
        <LoadingView />
      </Screen>
    );
  }
  if (error && !group) {
    return (
      <Screen title={t('mng_sec_group')}>
        {/* 404 is not a fault: the Super Admin has not given this person a group yet */}
        {error.status === 404 ? (
          <>
            <EmptyView icon="groups" message={t('no_group_assigned')} />
            <AppText color={brand.muted} style={styles.center}>
              {t('no_group_assigned_msg')}
            </AppText>
          </>
        ) : (
          <ErrorView message={error.message} onRetry={retry} />
        )}
      </Screen>
    );
  }
  if (!group) return null;

  const tools: Tool[] = [
    { key: 'info', label: t('grp_tab_info'), icon: 'info', href: `/manage/group-info?id=${group.id}` },
    { key: 'members', label: t('grp_tab_members'), icon: 'people', href: `/manage/group-members?id=${group.id}` },
    { key: 'events', label: t('events'), icon: 'event', href: `/manage/event-list?group=${group.id}` },
    { key: 'attendance', label: t('attendance'), icon: 'qr-code-scanner', href: '/manage/events' },
    { key: 'materials', label: t('materials'), icon: 'folder', href: `/manage/materials?group=${group.id}` },
  ];

  return (
    <Screen title={t('manage_group', { name: group.name })} onRefresh={reload} refreshing={refreshing}>
      {group.photo ? <Image source={{ uri: group.photo }} style={styles.photo} contentFit="cover" /> : null}
      <AppText color={brand.muted}>
        {t('fam_members_n', { n: group.member_count })}
        {group.summary ? ` · ${group.summary}` : ''}
      </AppText>

      {tools.map((tool) => (
        <Card key={tool.key} style={styles.row} onPress={() => router.push(tool.href as never)}>
          <IconBadge name={tool.icon} />
          <View style={styles.grow}>
            <AppText variant="bodyStrong">{tool.label}</AppText>
          </View>
          <MaterialIcons name="chevron-right" size={24} color={brand.muted} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  photo: { width: '100%', height: 150, borderRadius: 14 },
});
