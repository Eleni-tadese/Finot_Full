import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ExportButton } from '@/components/ui/export-button';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import { timeAgo } from '@/lib/time-ago';
import type { AdminFamily, DistributionOverview } from '@/lib/types';
import { useTranslation } from 'react-i18next';

// Phase 6 (Family Admin and Super Admin): the Families page of the website.
// This screen is the hub: it shows who waits, every family and the last distributions, and opens the tools
// (rules and preview, late students). The server refuses everybody else (IsSuperAdminOrFamilyAdmin).
export default function ManageFamilies() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const overview = useApi<DistributionOverview>('/api/admin-console/families/distribution/');
  const list = useApi<{ results: AdminFamily[] }>('/api/admin-console/families/');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const reloadOverview = overview.reload;
  const reloadList = list.reload;
  const reload = useCallback(() => {
    reloadOverview();
    reloadList();
  }, [reloadOverview, reloadList]);

  // Coming back from a tool (a confirmed distribution, a new parent...): read the numbers again.
  useFocusEffect(reload);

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

  // Undo one distribution: its students leave their families (the families stay).
  function askUndo(batchId: number) {
    Alert.alert(t('adm_undo'), t('adm_confirm_undo'), [
      { text: t('mng_cancel'), style: 'cancel' },
      {
        text: t('adm_undo'),
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          setNote(null);
          try {
            const res = await apiRequest<{ removed: number }>(`/api/admin-console/families/distribution/batches/${batchId}/undo/`, {
              method: 'POST',
              body: {},
              token: accessToken,
            });
            setNote({ ok: true, text: t('adm_undone_n', { n: res.removed }) });
            reload();
          } catch (e) {
            setNote({ ok: false, text: friendlyError(e, t('adm_save_failed')) });
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  }

  const waiting = data.unassigned_count;

  return (
    <Screen title={t('mng_sec_families')} onRefresh={reload} refreshing={overview.refreshing || list.refreshing}>
      {/* Who is still waiting for a family, and the two ways to place them */}
      <Card style={[styles.card, waiting > 0 && styles.warn]}>
        <AppText variant="bodyStrong" color={waiting > 0 ? brand.warning : brand.success}>
          {waiting > 0 ? t('fad_waiting_n', { n: waiting }) : t('fad_waiting_none')}
        </AppText>
        {waiting > 0 ? <AppButton text={t('fr_title')} onPress={() => router.push('/manage/family-rules' as never)} /> : null}
        {waiting > 0 && families.length > 0 ? (
          <>
            <AppText variant="caption" color={brand.muted}>
              {t('fam_late_banner', { n: waiting })}
            </AppText>
            <AppButton kind="outline" text={t('fam_place_late')} onPress={() => router.push('/manage/family-late' as never)} />
          </>
        ) : null}
      </Card>

      {note ? (
        <Card style={{ borderColor: note.ok ? brand.success : brand.danger, borderWidth: 1.5 }}>
          <AppText variant="bodyStrong" color={note.ok ? brand.success : brand.danger}>
            {note.text}
          </AppText>
        </Card>
      ) : null}

      {/* Fathers and mothers: first the pool (choose, mark trained), then the naming */}
      <Card style={styles.card}>
        <AppText variant="heading">{t('fad_parents')}</AppText>
        <AppButton kind="outline" text={t('pc_title')} onPress={() => router.push('/manage/family-pool' as never)} />
        <AppButton kind="outline" text={t('fp_title')} onPress={() => router.push('/manage/family-parents' as never)} />
      </Card>

      <AppText variant="heading" style={styles.section}>
        {t('fad_all')} ({families.length})
      </AppText>
      <AppText variant="caption" color={brand.muted}>
        {t('fam_all_hint')}
      </AppText>
      <AppButton kind="outline" text={t('fam_new')} onPress={() => router.push('/manage/family-form' as never)} />
      <ExportButton path="families/" fileName="families.xlsx" />
      {families.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('fad_none')}</AppText>
        </Card>
      ) : (
        families.map((f) => (
          <Card key={f.id} style={styles.card} onPress={() => router.push(`/manage/family-form?id=${f.id}` as never)}>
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
              <View style={styles.grow}>
                <AppText variant="bodyStrong">{t('fad_students_n', { n: b.student_count })}</AppText>
                <AppText variant="caption" color={brand.muted}>
                  {[b.created_by, timeAgo(b.created_at)].filter(Boolean).join(' · ')}
                </AppText>
              </View>
              {b.undone_at ? (
                <Chip text={t('fad_undone')} tone="grey" />
              ) : (
                <AppButton small kind="danger" text={t('adm_undo')} disabled={busy} onPress={() => askUndo(b.id)} />
              )}
            </View>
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
