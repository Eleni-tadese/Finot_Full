import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand } from '@/constants/brand';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { ConfirmResult, LatePreview } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const BASE = '/api/admin-console/families/distribution';

// Phase 6b: "Place them now" for late students. The server proposes a place for every waiting first-year student
// (families with room first, a new family only if needed). It is a PREVIEW: nothing is saved until Confirm.
export default function FamilyLate() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const [preview, setPreview] = useState<LatePreview | null>(null);
  const [loadError, setLoadError] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoadError('');
    try {
      setPreview(await apiRequest<LatePreview>(`${BASE}/auto-preview/`, { method: 'POST', body: {}, token: accessToken }));
    } catch (e) {
      setLoadError(friendlyError(e, t('att_err_generic')));
    }
  }, [accessToken, t]);

  useEffect(() => {
    load();
  }, [load]);

  if (!preview) {
    return <Screen title={t('fam_place_late')}>{loadError ? <ErrorView message={loadError} onRetry={load} /> : <LoadingView />}</Screen>;
  }

  async function confirm() {
    if (!preview) return;
    setBusy(true);
    setError('');
    try {
      const body = { pairs: preview.pairs, new_families: preview.new_families ?? [] };
      const res = await apiRequest<ConfirmResult>(`${BASE}/confirm/`, { method: 'POST', body, token: accessToken });
      const lines = [t('adm_assigned_n', { n: res.applied }), ...res.skipped.slice(0, 3)];
      Alert.alert(t('fam_place_late'), lines.join('\n'), [{ text: 'OK', onPress: () => router.back() }]);
    } catch (e) {
      setError(friendlyError(e, t('adm_save_failed')));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen title={t('fam_place_late')}>
      <Card style={styles.card}>
        <AppText variant="bodyStrong">{t('adm_preview_summary', { n: preview.total_added })}</AppText>
        <AppButton
          text={busy ? t('adm_working') : t('adm_confirm_n', { n: preview.total_added })}
          disabled={busy || preview.total_added === 0}
          onPress={confirm}
        />
        <AppButton kind="outline" text={t('adm_back')} disabled={busy} onPress={() => router.back()} />
      </Card>

      {error ? (
        <Card style={styles.errorCard}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {error}
          </AppText>
        </Card>
      ) : null}

      {preview.unplaced.length > 0 ? (
        <Card style={[styles.card, styles.warnCard]}>
          <AppText variant="bodyStrong" color={brand.warning}>
            {t('adm_unplaced_n', { n: preview.unplaced.length })}
          </AppText>
          {preview.unplaced.map((u) => (
            <AppText key={u.id} variant="caption">
              {u.name} - {u.reason}
            </AppText>
          ))}
        </Card>
      ) : null}

      {preview.rows.map((row) => (
        <Card key={row.family_id} style={styles.card}>
          <View style={styles.line}>
            <AppText variant="bodyStrong" style={styles.grow}>
              {row.family_name}
            </AppText>
            <AppText variant="caption" color={brand.muted}>
              {row.current} → {row.after} (+{row.added.length})
            </AppText>
          </View>
          <View style={styles.chips}>
            {row.is_new ? <Chip text={t('adm_new_family')} tone="green" /> : null}
            {row.female !== undefined && row.male !== undefined ? <Chip text={t('adm_gender_mix', { f: row.female, m: row.male })} tone="grey" /> : null}
          </View>
          {row.added.length === 0 ? (
            <AppText variant="caption" color={brand.muted}>
              {t('adm_no_new')}
            </AppText>
          ) : (
            <View style={styles.chips}>
              {row.added.map((s) => (
                <Chip key={s.id} text={s.name} tone="blue" />
              ))}
            </View>
          )}
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
  warnCard: { borderColor: brand.warning, borderWidth: 1.5 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
