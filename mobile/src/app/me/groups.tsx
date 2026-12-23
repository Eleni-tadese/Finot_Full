import { Image } from 'expo-image';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { asList } from '@/lib/list';
import type { GroupSelection, ManagedGroup, MyMembership, Paginated } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Status = 'member' | 'pending' | 'other' | undefined;

// The website's "Service groups" page for a student: every group, my three choices and where each one stands.
// Three small requests: the groups, my choices, my membership (404 = I am in no group yet, which is normal).
export default function MyGroups() {
  const { t } = useTranslation();
  const router = useRouter();
  const groups = useApi<ManagedGroup[] | Paginated<ManagedGroup>>('/api/service/groups/');
  const selections = useApi<GroupSelection[] | Paginated<GroupSelection>>('/api/service/selections/');
  const membership = useApi<MyMembership>('/api/service/groups/my-membership/');

  const reloadSelections = selections.reload;
  const reloadMembership = membership.reload;
  // Coming back from "Manage preferences": my choices may have changed.
  useFocusEffect(
    useCallback(() => {
      reloadSelections();
      reloadMembership();
    }, [reloadSelections, reloadMembership]),
  );

  if (groups.loading && !groups.data) {
    return (
      <Screen title={t('service_groups')}>
        <LoadingView />
      </Screen>
    );
  }
  if (groups.error && !groups.data) {
    return (
      <Screen title={t('service_groups')}>
        <ErrorView message={groups.error.message} onRetry={groups.retry} />
      </Screen>
    );
  }

  const all = asList(groups.data);
  const mine = asList(selections.data);
  // "ADMIN" means I run a group; that is not the same as being accepted into one
  const memberOf = membership.data && membership.data.role !== 'ADMIN' ? (membership.data.memberships ?? []) : [];
  const maxGroups = membership.data?.max_groups ?? 2;
  const memberIds = new Set(memberOf.map((m) => m.service_group_id));
  const chosenIds = new Set(mine.map((s) => s.service_group));
  const atLimit = memberOf.length >= maxGroups;
  // A group that accepted me is mine; once I hold the most groups allowed, my other choices are closed.
  const statusOf = (groupId: number): Status => (memberIds.has(groupId) ? 'member' : !chosenIds.has(groupId) ? undefined : atLimit ? 'other' : 'pending');
  const statusChip = (s: Status) =>
    s === 'member' ? <Chip text={t('svc_status_member')} tone="green" /> : s === 'other' ? <Chip text={t('svc_status_other')} tone="grey" /> : s === 'pending' ? <Chip text={t('svc_status_pending')} tone="amber" /> : null;
  const nameOf = (id: number) => all.find((g) => g.id === id)?.name ?? '';

  return (
    <Screen
      title={t('service_groups')}
      subtitle={t('join_ministry')}
      onRefresh={() => {
        groups.reload();
        reloadSelections();
        reloadMembership();
      }}
      refreshing={groups.refreshing}>
      <AppButton text={t('manage_preferences')} onPress={() => router.push('/me/group-choices' as never)} />

      {memberOf.length > 0 ? (
        <Card style={[styles.card, styles.good]}>
          <AppText variant="bodyStrong">{t('svc_my_group', { name: memberOf.map((g) => g.service_group_name).join(' + ') })}</AppText>
          <AppText variant="caption" color={brand.muted}>
            {atLimit ? t('svc_my_group_full', { n: memberOf.length }) : t('svc_my_group_more', { n: maxGroups })}
          </AppText>
        </Card>
      ) : mine.length > 0 ? (
        <Card style={[styles.card, styles.wait]}>
          <AppText color={brand.warning}>{t('svc_pending_note')}</AppText>
        </Card>
      ) : null}

      {mine.length > 0 ? (
        <Card style={styles.card}>
          <AppText variant="heading">{t('my_selected_groups')}</AppText>
          {[...mine]
            .sort((a, b) => a.priority - b.priority)
            .map((s) => (
              <View key={s.id} style={styles.line}>
                <AppText style={styles.grow}>
                  {s.priority}. {s.service_group_name ?? nameOf(s.service_group)}
                </AppText>
                {statusChip(statusOf(s.service_group))}
              </View>
            ))}
        </Card>
      ) : null}

      {all.length === 0 ? (
        <>
          <EmptyView icon="groups" message={t('no_service_groups')} />
          <AppText color={brand.muted} style={styles.center}>
            {t('ministry_opportunities')}
          </AppText>
        </>
      ) : (
        all.map((g) => (
          <Card key={g.id} style={styles.card} onPress={() => router.push(`/me/group?id=${g.id}` as never)}>
            {g.photo ? <Image source={{ uri: g.photo }} style={styles.photo} contentFit="cover" /> : null}
            <View style={styles.line}>
              <AppText variant="heading" style={styles.grow}>
                {g.name}
              </AppText>
              {statusChip(statusOf(g.id))}
            </View>
            {g.summary ? <AppText color={brand.muted}>{g.summary}</AppText> : null}
            <AppText variant="caption" color={brand.muted}>
              {t('group_members_n', { n: g.member_count })}
            </AppText>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  good: { borderLeftWidth: 4, borderLeftColor: brand.success },
  wait: { borderLeftWidth: 4, borderLeftColor: brand.warning },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  photo: { width: '100%', height: 120, borderRadius: 12 },
});
