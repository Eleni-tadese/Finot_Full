import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { brand } from '@/constants/brand';
import { API_URL, apiRequest, friendlyError } from '@/lib/api';
import { etDate } from '@/lib/ethiopia-time';
import { useSession } from '@/lib/session';
import type { DonationHistoryItem, Paginated } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MAX_PAGES = 10; // 200 gifts: more than enough to add up, and it stops a runaway loop

// The website's "My donation profile": what I gave in total, how many gifts, the average, what I gave in each
// month, and my last five gifts. The history comes in pages of 20, so every page is read before adding up.
export default function DonationProfile() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const [gifts, setGifts] = useState<DonationHistoryItem[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const all: DonationHistoryItem[] = [];
        let path: string | null = '/api/donations/my-history/';
        for (let page = 0; path && page < MAX_PAGES; page++) {
          const data: Paginated<DonationHistoryItem> | DonationHistoryItem[] = await apiRequest(path, { token: accessToken });
          if (Array.isArray(data)) {
            all.push(...data);
            break;
          }
          all.push(...data.results);
          // the server gives the next page as a full address; apiRequest wants the part after the host
          path = data.next ? (data.next.startsWith(API_URL) ? data.next.slice(API_URL.length) : data.next) : null;
        }
        if (alive) setGifts(all);
      } catch (e) {
        if (alive) setError(friendlyError(e, t('adm_load_failed')));
      }
    })();
    return () => {
      alive = false;
    };
  }, [accessToken, attempt, t]);

  if (!gifts) {
    return (
      <Screen title={t('my_donation_profile')}>
        {error ? (
          <ErrorView
            message={error}
            onRetry={() => {
              setError('');
              setAttempt((n) => n + 1);
            }}
          />
        ) : (
          <LoadingView />
        )}
      </Screen>
    );
  }

  if (gifts.length === 0) {
    return (
      <Screen title={t('my_donation_profile')}>
        <Card style={styles.card}>
          <AppText color={brand.muted}>{t('no_donations_yet_msg')}</AppText>
          <AppButton text={t('make_first_donation')} onPress={() => router.replace('/donate')} />
        </Card>
      </Screen>
    );
  }

  const amount = (g: DonationHistoryItem) => Number(g.payment?.amount ?? 0);
  // Only payments that really arrived are added up (the same rule as the "My donations" screen):
  // a payment that is still pending or that failed is not money given.
  const paid = gifts.filter((g) => g.payment?.status === 'COMPLETED');
  const total = paid.reduce((sum, g) => sum + amount(g), 0);
  const monthly = Array<number>(12).fill(0);
  // "2026-10-14T..." : characters 5-6 are the month, read as text so no time zone can move a gift to another month
  for (const g of paid) monthly[Number(g.donated_at.slice(5, 7)) - 1] += amount(g);
  const biggest = Math.max(1, ...monthly);
  const money = (n: number) => `${Math.round(n).toLocaleString()} ${t('etb')}`;

  return (
    <Screen title={t('my_donation_profile')}>
      <View style={styles.stats}>
        <Stat n={money(total)} label={t('total_given')} />
        <Stat n={String(paid.length)} label={t('number_of_gifts')} />
        <Stat n={money(paid.length ? total / paid.length : 0)} label={t('average_gift')} />
      </View>

      <Card style={styles.card}>
        <AppText variant="heading">{t('monthly_giving')}</AppText>
        {MONTHS.map((key, i) => (
          <View key={key} style={styles.monthRow}>
            <AppText variant="caption" color={brand.muted} style={styles.monthName}>
              {t(key)}
            </AppText>
            {/* one colour, the length says how much; the number is written beside it */}
            <View style={styles.track}>
              <View style={[styles.bar, { width: `${(monthly[i] / biggest) * 100}%` }]} />
            </View>
            <AppText variant="caption" style={styles.monthValue}>
              {monthly[i] > 0 ? Math.round(monthly[i]).toLocaleString() : '-'}
            </AppText>
          </View>
        ))}
      </Card>

      <Card style={styles.card}>
        <AppText variant="heading">{t('recent_donations')}</AppText>
        {gifts.slice(0, 5).map((g) => (
          <View key={g.id} style={styles.gift}>
            <View style={styles.grow}>
              <AppText variant="bodyStrong">{etDate(g.donated_at)}</AppText>
              <Chip text={g.payment?.status === 'COMPLETED' ? t('event_completed') : t('pending')} tone={g.payment?.status === 'COMPLETED' ? 'green' : 'amber'} />
            </View>
            <AppText variant="heading" color={brand.primary}>
              {money(amount(g))}
            </AppText>
          </View>
        ))}
        <AppButton kind="outline" text={t('m_my_donations')} onPress={() => router.push('/donate/history')} />
      </Card>

      <AppText color={brand.success} style={styles.quote}>
        {t('charity_quote')}
      </AppText>
    </Screen>
  );
}

function Stat({ n, label }: { n: string; label: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="heading" color={brand.primary} style={styles.center}>
        {n}
      </AppText>
      <AppText variant="caption" color={brand.muted} style={styles.center}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  grow: { flex: 1, gap: 4 },
  center: { textAlign: 'center' },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: brand.card, borderWidth: 1, borderColor: brand.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6 },
  monthRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  monthName: { width: 34 },
  monthValue: { width: 64, textAlign: 'right' },
  track: { flex: 1, height: 10, justifyContent: 'center' },
  bar: { height: 10, borderRadius: 4, backgroundColor: '#2a78d6', minWidth: 0 },
  gift: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  quote: { textAlign: 'center', fontStyle: 'italic' },
});
