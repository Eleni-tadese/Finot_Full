import { Image } from 'expo-image';
import { Linking, StyleSheet, View } from 'react-native';
import type { ReactNode } from 'react';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { etDateTime } from '@/lib/ethiopia-time';
import { asList } from '@/lib/list';
import type { ManagedGroup, Paginated, ServiceEvent } from '@/lib/types';
import { useTranslation } from 'react-i18next';

// What a student reads about ONE service group: photo, summary, what members do, who should join, when and where,
// who to ask, the video and the group's next events. Used by the student's page and by the Service Admin's
// "See what students see". `footer` is where the student's page puts its "Select this group" button.
export function GroupDetail({ id, footer }: { id: string; footer?: ReactNode }) {
  const { t } = useTranslation();
  const { data: group, error, loading, retry } = useApi<ManagedGroup>(`/api/service/groups/${id}/`);
  const eventsApi = useApi<ServiceEvent[] | Paginated<ServiceEvent>>('/api/service/events/');

  if (loading && !group) {
    return (
      <Screen>
        <LoadingView />
      </Screen>
    );
  }
  if (!group) return <Screen>{error ? <ErrorView message={error.status === 404 ? t('group_not_found') : error.message} onRetry={retry} /> : null}</Screen>;

  // the group's own events that are not over, the next three
  const events = asList(eventsApi.data)
    .filter((e) => String(e.service_group) === String(id) && e.status !== 'COMPLETED')
    .slice(0, 3);
  const nothingYet = !group.description && !group.activities && !group.requirements && !group.commitment;

  const part = (label: string, text: string | null) =>
    text ? (
      <Card style={styles.card}>
        <AppText variant="label" color={brand.muted}>
          {label}
        </AppText>
        <AppText>{text}</AppText>
      </Card>
    ) : null;

  return (
    <Screen title={group.name} subtitle={group.summary ?? undefined}>
      {group.photo ? <Image source={{ uri: group.photo }} style={styles.photo} contentFit="cover" /> : null}
      <AppText color={brand.muted}>{t('group_members_n', { n: group.member_count })}</AppText>

      {nothingYet ? (
        <Card>
          <AppText color={brand.muted}>{t('group_no_info_yet')}</AppText>
        </Card>
      ) : null}
      {part(t('group_about'), group.description)}
      {part(t('group_what_we_do'), group.activities)}
      {part(t('group_who_should_join'), group.requirements)}
      {part(t('grp_commitment'), group.commitment)}
      {part(t('group_contact'), group.contact_info)}
      {group.video_url ? (
        <Card style={styles.card}>
          <AppText variant="bodyStrong" color={brand.primary} onPress={() => Linking.openURL(group.video_url!)}>
            {t('group_watch_video')}
          </AppText>
        </Card>
      ) : null}

      {events.length > 0 ? (
        <Card style={styles.card}>
          <AppText variant="heading">{t('group_upcoming_events')}</AppText>
          {events.map((e) => (
            <View key={e.id}>
              <AppText variant="bodyStrong">{e.title}</AppText>
              <AppText variant="caption" color={brand.muted}>
                {[etDateTime(e.start_date), e.place_name].filter(Boolean).join(' · ')}
              </AppText>
            </View>
          ))}
        </Card>
      ) : null}

      {footer}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  photo: { width: '100%', height: 170, borderRadius: 14 },
});
