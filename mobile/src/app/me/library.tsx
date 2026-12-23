import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { EmptyView, ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { IconBadge } from '@/components/ui/icon-badge';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { asList } from '@/lib/list';
import type { Material, Paginated } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type Kind = 'ALL' | 'COURSE' | 'SERVICE' | 'GENERAL';
const KINDS: Kind[] = ['ALL', 'COURSE', 'SERVICE', 'GENERAL'];

// The website's "Resources" page: every material THIS student may see (the server chooses: the courses of my
// year, my service groups, and the general ones). The filter works on the phone.
export default function Library() {
  const { t } = useTranslation();
  const { data, error, loading, refreshing, reload, retry } = useApi<Material[] | Paginated<Material>>('/api/resources/materials/');
  const [kind, setKind] = useState<Kind>('ALL');

  if (loading && !data) {
    return (
      <Screen title={t('resources')}>
        <LoadingView />
      </Screen>
    );
  }
  if (error && !data) {
    return (
      <Screen title={t('resources')}>
        <ErrorView message={error.message} onRetry={retry} />
      </Screen>
    );
  }

  const all = asList(data);
  const shown = kind === 'ALL' ? all : all.filter((m) => m.material_type === kind);
  const kindLabel = (k: string) => (k === 'COURSE' ? t('type_course') : k === 'SERVICE' ? t('type_service') : k === 'GENERAL' ? t('type_general') : t('all_materials'));

  return (
    <Screen title={t('resources')} subtitle={t('resources_description_auto')} onRefresh={reload} refreshing={refreshing}>
      <View style={styles.pills}>
        {KINDS.map((k) => (
          <Pressable key={k} onPress={() => setKind(k)} style={[styles.pill, kind === k && styles.pillOn]}>
            <AppText variant="caption" color={kind === k ? '#ffffff' : brand.text} style={styles.pillText}>
              {kindLabel(k)}
            </AppText>
          </Pressable>
        ))}
      </View>

      {shown.length === 0 ? (
        <>
          <EmptyView icon="folder-open" message={t('no_resources_found')} />
          <AppText color={brand.muted} style={styles.center}>
            {t('resources_will_appear_here')}
          </AppText>
        </>
      ) : (
        shown.map((m) => {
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
              <View style={styles.row}>
                <Chip text={kindLabel(m.material_type)} tone={m.material_type === 'COURSE' ? 'blue' : m.material_type === 'SERVICE' ? 'amber' : 'green'} />
                <View style={styles.grow} />
                {address ? <AppButton small text={t('view')} onPress={() => Linking.openURL(address)} /> : null}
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
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  center: { textAlign: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: brand.border, backgroundColor: brand.card },
  pillOn: { backgroundColor: brand.primary, borderColor: brand.primary },
  pillText: { fontWeight: '600' },
});
