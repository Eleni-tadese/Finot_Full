import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { timeAgo } from '@/lib/time-ago';
import type { AdminFamily, DistributionOverview } from '@/lib/types';
import { useTranslation } from 'react-i18next';

// Phase 6, step a (Family Admin and Super Admin): the Families page of the website, READ ONLY for now.
// Two questions to the server: the overview (who waits, the last distributions) and the list of families.
// The server refuses everybody else (IsSuperAdminOrFamilyAdmin), so this screen only reads and shows.
// The next steps add the rules (preview, confirm, undo), the parent pool and the naming of fathers and mothers.
export default function ManageFamilies() {
  const { t } = useTranslation();
  const overview = useApi<DistributionOverview>('/api/admin-console/families/distribution/');
  const list = useApi<{ results: AdminFamily[] }>('/api/admin-console/families/');

  const error = overview.error ?? list.error;
  const data = overview.data;
  const families = list.data?.results;

  if (!data || !families) {
    return (
      <Screen title={t('mng_sec_families')}>
        {error ? (
          <ErrorView
            message={error.message}
            onRetry={() => {
              overview.retry();
              list.retry();
            }}
          />
        ) : (
          <LoadingView />
        )}
      </Screen>
    );
  }

  const reload = () => {
    overview.reload();
    list.reload();
  };

  return (
    <Screen title={t('mng_sec_families')} onRefresh={reload} refreshing={overview.refreshing || list.refreshing}>
      {/* Who is still waiting for a family */}
      <Card style={[styles.card, data.unassigned_count > 0 && styles.warn]}>
        <AppText variant="bodyStrong" color={data.unassigned_count > 0 ? brand.warning : brand.success}>
          {data.unassigned_count > 0 ? t('fad_waiting_n', { n: data.unassigned_count }) : t('fad_waiting_none')}
        </AppText>
      </Card>

      <AppText variant="heading" style={styles.section}>
        {t('fad_all')} ({families.length})
      </AppText>
      {families.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('fad_none')}</AppText>
        </Card>
      ) : (
        families.map((f) => (
          <Card key={f.id} style={styles.card}>
            <View style={styles.line}>
              <AppText variant="bodyStrong" style={styles.grow}>
                {f.name}
              </AppText>
              <AppText variant="caption" color={brand.muted}>
                {t('fad_size', { n: f.member_count, max: data.limit })}
              </AppText>
            </View>
            <View style={styles.chips}>
              <Chip text={`${t('fam_father')}: ${f.father ? f.father.full_name : t('fad_no_father')}`} tone={f.father ? 'blue' : 'amber'} />
              <Chip text={`${t('fam_mother')}: ${f.mother ? f.mother.full_name : t('fad_no_mother')}`} tone={f.mother ? 'blue' : 'amber'} />
            </View>
          </Card>
        ))
      )}

      <AppText variant="heading" style={styles.section}>
        {t('fad_recent')}
      </AppText>
      {data.batches.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('fad_no_dist')}</AppText>
        </Card>
      ) : (
        data.batches.map((b) => (
          <Card key={b.id} style={styles.card}>
            <View style={styles.line}>
              <AppText variant="bodyStrong" style={styles.grow}>
                {t('fad_students_n', { n: b.student_count })}
              </AppText>
              {b.undone_at ? <Chip text={t('fad_undone')} tone="grey" /> : null}
            </View>
            <AppText variant="caption" color={brand.muted}>
              {[b.created_by, timeAgo(b.created_at)].filter(Boolean).join(' · ')}
            </AppText>
          </Card>
        ))
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  warn: { borderColor: brand.warning, borderWidth: 1.5 },
  section: { marginTop: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
