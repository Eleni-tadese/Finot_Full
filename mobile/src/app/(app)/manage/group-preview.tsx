import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import type { ManagedGroup } from '@/lib/types';
import { useTranslation } from 'react-i18next';

// Phase 3: "See what students see". The same group, read WITHOUT ?raw=1, so the texts come in the app's language
// exactly as a student gets them.
export default function GroupPreview() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data: group, error, loading, retry } = useApi<ManagedGroup>(`/api/service/groups/${id}/`);

  if (loading && !group) {
    return (
      <Screen title={t('grp_preview')}>
        <LoadingView />
      </Screen>
    );
  }
  if (!group) return <Screen title={t('grp_preview')}>{error ? <ErrorView message={error.message} onRetry={retry} /> : null}</Screen>;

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
      <AppText color={brand.muted}>{t('fam_members_n', { n: group.member_count })}</AppText>
      {part(t('grp_description'), group.description)}
      {part(t('grp_activities'), group.activities)}
      {part(t('grp_requirements'), group.requirements)}
      {part(t('grp_commitment'), group.commitment)}
      {part(t('grp_contact'), group.contact_info)}
      {group.video_url ? (
        <Card style={styles.card}>
          <AppText variant="label" color={brand.muted}>
            {t('grp_video')}
          </AppText>
          <AppText color={brand.primary} onPress={() => Linking.openURL(group.video_url!)}>
            {group.video_url}
          </AppText>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 6 },
  photo: { width: '100%', height: 170, borderRadius: 14 },
});
