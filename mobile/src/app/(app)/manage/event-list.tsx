import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { Alert, FlatList, Linking, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AttendanceInsights } from '@/components/attendance-insights';
import { eventStatusChip } from '@/components/event-card';
import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ExportButton } from '@/components/ui/export-button';
import { brand } from '@/constants/brand';
import { usePaginated } from '@/hooks/use-paginated';
import { ApiError, apiRequest } from '@/lib/api';
import { etDateTime } from '@/lib/ethiopia-time';
import { hasRole, ROLES } from '@/lib/roles';
import { useSession } from '@/lib/session';
import type { ServiceEvent } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type StatusFilter = 'ALL' | 'UPCOMING' | 'ONGOING' | 'COMPLETED';
const FILTERS: StatusFilter[] = ['ALL', 'UPCOMING', 'ONGOING', 'COMPLETED'];

// Phase 2 (Event Manager, Super Admin): the website's "Global Events" page: every event with its details,
// create, edit, delete, the attendance and its Excel file, and the attendance insights.
// An Event Manager sees and changes only the events THEY created (the server enforces it; the app only hides buttons).
// With ?group=<id> (Phase 3, the Service Admin) the same screen is the group's "Events" tab: only that group's
// events, and new events belong to the group.
export default function ManageEventList() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user, accessToken } = useSession();
  const { group } = useLocalSearchParams<{ group?: string }>();
  const groupId = group ? Number(group) : null;
  const superAdmin = hasRole(user, ROLES.superAdmin);
  // somebody who is ONLY an Event Manager gets their own events; the others get everything they may see
  const ownOnly = !groupId && hasRole(user, ROLES.eventManager) && !superAdmin && !hasRole(user, ROLES.serviceAdmin);
  const events = usePaginated<ServiceEvent>(ownOnly ? '/api/service/events/my-events/' : '/api/service/events/');
  const [filter, setFilter] = useState<StatusFilter>('ALL');
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [showInsights, setShowInsights] = useState(false);

  // Coming back from the form: read the list again.
  const { reload } = events;
  useFocusEffect(
    useCallback(() => {
      reload();
    }, [reload]),
  );

  // The server sends general events too: for a group we keep only the group's own.
  const mine = useMemo(() => (groupId ? events.items.filter((e) => e.service_group === groupId) : events.items), [events.items, groupId]);
  const shown = useMemo(() => (filter === 'ALL' ? mine : mine.filter((e) => e.status === filter)), [mine, filter]);
  const count = (s: StatusFilter) => mine.filter((e) => e.status === s).length;

  const canEdit = (e: ServiceEvent) =>
    superAdmin ||
    (hasRole(user, ROLES.eventManager) && e.created_by === user?.id) ||
    // a Service Admin changes the events of the group they manage, never a general event
    (groupId !== null && hasRole(user, ROLES.serviceAdmin) && e.service_group === groupId);

  // "Year 1, 2 · Women · Software Engineering", or "" when the event is for everyone.
  const audience = (e: ServiceEvent) =>
    [
      e.audience_years?.length ? t('ev_aud_year_n', { n: [...e.audience_years].sort().join(', ') }) : '',
      e.audience_gender === 'F' ? t('ev_aud_women') : e.audience_gender === 'M' ? t('ev_aud_men') : '',
      (e.audience_departments ?? []).join(', '),
    ]
      .filter(Boolean)
      .join(' · ');

  function askDelete(e: ServiceEvent) {
    Alert.alert(t('delete_event'), `${t('evm_delete_q')}\n\n${e.title}`, [
      { text: t('mng_cancel'), style: 'cancel' },
      {
        text: t('delete_event'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await apiRequest(`/api/service/events/${e.id}/`, { method: 'DELETE', token: accessToken });
            setNote({ ok: true, text: t('event_deleted_success') });
            reload();
          } catch (err) {
            const forbidden = err instanceof ApiError && err.status === 403;
            setNote({ ok: false, text: forbidden ? t('no_permission_to_delete_event') : t('failed_delete_event') });
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  if (events.loading && events.items.length === 0) return <LoadingView />;
  if (events.error && events.items.length === 0) return <ErrorView message={events.error.message} onRetry={events.retry} />;

  return (
    <SafeAreaView style={styles.safe} edges={['left', 'right']}>
      <FlatList
        data={shown}
        keyExtractor={(e) => String(e.id)}
        contentContainerStyle={styles.list}
        refreshing={events.refreshing}
        onRefresh={events.reload}
        onEndReached={events.loadMore}
        onEndReachedThreshold={0.5}
        ListHeaderComponent={
          <View style={styles.header}>
            <AppButton
              text={groupId ? t('create_group_event') : t('create_global_event')}
              onPress={() => router.push((groupId ? `/manage/event-form?group=${groupId}` : '/manage/event-form') as never)}
            />
            {groupId ? null : <ExportButton path="events/" fileName="events.xlsx" />}
            <AppButton kind="outline" text={`${t('ins_title')} ${showInsights ? '▲' : '▼'}`} onPress={() => setShowInsights(!showInsights)} />
            {showInsights ? <AttendanceInsights path={`/api/attendance/insights/events/?scope=${groupId ? `group&group_id=${groupId}` : ownOnly ? 'mine' : 'all'}`} course={false} /> : null}
            {note ? (
              <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
                <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
                  {note.text}
                </AppText>
              </Card>
            ) : null}
            <View style={styles.pills}>
              {FILTERS.map((s) => (
                <Pressable key={s} onPress={() => setFilter(s)} style={[styles.pill, filter === s && styles.pillOn]}>
                  <AppText variant="caption" color={filter === s ? '#ffffff' : brand.text} style={styles.pillText}>
                    {s === 'ALL' ? t('all') : `${eventStatusChip(s, t).text} (${count(s)})`}
                  </AppText>
                </Pressable>
              ))}
            </View>
          </View>
        }
        ListEmptyComponent={<EmptyView icon="event-busy" message={mine.length === 0 ? t('no_events_created') : t('no_events_match')} />}
        renderItem={({ item }) => {
          const chip = eventStatusChip(item.status, t);
          const who = audience(item);
          return (
            <Card style={styles.card}>
              <View style={styles.line}>
                <AppText variant="heading" style={styles.grow}>
                  {item.title}
                </AppText>
                <Chip text={chip.text} tone={chip.tone} />
              </View>
              <AppText>{etDateTime(item.start_date)}</AppText>
              {item.service_group_name ? <Chip text={item.service_group_name} tone="amber" /> : null}
              {who ? (
                <AppText variant="caption" color={brand.muted}>
                  {t('ev_aud_for', { who })}
                </AppText>
              ) : null}
              {item.place_name ? <AppText variant="bodyStrong">{item.place_name}</AppText> : null}
              {item.place_url ? (
                <AppText variant="caption" color={brand.primary} onPress={() => Linking.openURL(item.place_url!)}>
                  {t('view_on_map')}
                </AppText>
              ) : null}
              {item.description ? (
                <AppText variant="caption" color={brand.muted} numberOfLines={3}>
                  {item.description}
                </AppText>
              ) : null}
              <View style={styles.actions}>
                {item.can_take_attendance ? (
                  <AppButton small text={t('evm_results')} onPress={() => router.push({ pathname: '/manage/room', params: { event: String(item.id) } } as never)} />
                ) : null}
                {canEdit(item) ? (
                  <>
                    <AppButton small kind="outline" text={t('edit')} disabled={busy} onPress={() => router.push(`/manage/event-form?id=${item.id}` as never)} />
                    <AppButton small kind="danger" text={t('delete')} disabled={busy} onPress={() => askDelete(item)} />
                  </>
                ) : null}
              </View>
              {item.can_take_attendance && item.status !== 'UPCOMING' ? (
                <ExportButton path={`event-attendance/?event=${item.id}`} fileName={`event-attendance-${item.id}.xlsx`} label={t('evm_attendance_excel')} />
              ) : null}
            </Card>
          );
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.background },
  list: { padding: 20, gap: 12, flexGrow: 1 },
  header: { gap: 10, marginBottom: 4 },
  card: { gap: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: brand.border, backgroundColor: brand.card },
  pillOn: { backgroundColor: brand.primary, borderColor: brand.primary },
  pillText: { fontWeight: '600' },
});
