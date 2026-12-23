import { useLocalSearchParams } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppText } from '@/components/ui/app-text';
import { Avatar } from '@/components/ui/avatar';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { etDate } from '@/lib/ethiopia-time';
import type { StudentCard } from '@/lib/types';
import { useTranslation } from 'react-i18next';

// A label with its value; nothing is drawn when the value is empty.
function Row({ label, value, onPress }: { label: string; value?: string | number | null; onPress?: () => void }) {
  if (value === null || value === undefined || value === '') return null;
  return (
    <View style={styles.row}>
      <AppText color={brand.muted} style={styles.label}>
        {label}
      </AppText>
      <AppText variant="bodyStrong" color={onPress ? brand.primary : brand.text} onPress={onPress} style={styles.value}>
        {value}
      </AppText>
    </View>
  );
}

// Phase 3: what a group's admin may know about ONE student who chose the group or is a member of it.
// The server leaves the private details out (emergency contact, home address, confession father).
export default function GroupStudent() {
  const { t } = useTranslation();
  const { group, student } = useLocalSearchParams<{ group: string; student: string }>();
  const { data: card, error, loading, retry } = useApi<StudentCard>(`/api/service/groups/${group}/students/${student}/`);

  if (loading && !card) {
    return (
      <Screen title={t('sp_title')}>
        <LoadingView />
      </Screen>
    );
  }
  if (!card) {
    return <Screen title={t('sp_title')}>{error ? <ErrorView message={error.message} onRetry={retry} /> : null}</Screen>;
  }

  const telegram = card.telegram_username.replace(/^@/, '');

  return (
    <Screen title={t('sp_title')}>
      <Card style={styles.head}>
        <Avatar name={card.full_name} size={56} />
        <View style={styles.grow}>
          <AppText variant="heading">{card.full_name}</AppText>
          <AppText variant="caption" color={brand.muted}>
            {[card.batch_year ? t('flt_batch_n', { n: card.batch_year }) : '', card.department].filter(Boolean).join(' · ')}
          </AppText>
          <View style={styles.chips}>
            <Chip text={card.student_status === 'GRADUATED' ? t('usr_stage_graduated') : t('usr_stage_student')} tone="blue" />
            {!card.is_active ? <Chip text={t('adm_inactive')} tone="red" /> : null}
          </View>
        </View>
      </Card>

      {card.choice ? (
        <Card style={styles.card}>
          <AppText variant="heading">{t('sp_choice')}</AppText>
          <View style={styles.chips}>
            <Chip text={t('mem_priority', { n: card.choice.priority })} tone="blue" />
          </View>
          <AppText variant="caption" color={brand.muted}>
            {t('sp_priority_hint')}
          </AppText>
          <Row label={t('mem_skills')} value={card.choice.skills} />
          <Row label={t('mem_reason')} value={card.choice.reason} />
        </Card>
      ) : null}

      <Card style={styles.card}>
        <AppText variant="heading">{t('sp_contact')}</AppText>
        <Row label={t('email')} value={card.email} onPress={() => Linking.openURL(`mailto:${card.email}`)} />
        <Row label={t('sp_phone')} value={card.personal_phone} onPress={() => Linking.openURL(`tel:${card.personal_phone}`)} />
        <Row label={t('sp_telegram')} value={card.telegram_username} onPress={() => Linking.openURL(`https://t.me/${telegram}`)} />
        <Row label={t('sp_gender')} value={card.gender === 'M' ? t('flt_male') : card.gender === 'F' ? t('flt_female') : ''} />
        <Row label={t('flt_dorm')} value={card.dorm_block} />
        <Row label={t('sp_room')} value={card.dorm_room} />
        <Row label={t('flt_section')} value={card.section} />
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('sp_serving')}</AppText>
        <Row label={t('flt_group')} value={card.service_groups.join(', ')} />
        <Row label={t('flt_family')} value={card.family} />
        <Row label={t('sp_church')} value={card.previous_church} />
        <Row label={t('sp_activity')} value={card.activity_serving} />
        <Row label={t('sp_joined')} value={etDate(card.date_joined)} />
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  grow: { flex: 1, gap: 2 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  row: { flexDirection: 'row', gap: 12 },
  label: { width: 120 },
  value: { flex: 1 },
});
