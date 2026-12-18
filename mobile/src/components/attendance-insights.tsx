import { MaterialIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { brand } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { plainDate } from '@/lib/ethiopia-time';
import type { InsightRow, Insights } from '@/lib/types';
import { useTranslation } from 'react-i18next';

// The website's chart colours (finot .../AttendanceInsights.tsx): one blue for "present", a quiet gray for "absent".
// The gray is weak on purpose (it is the background story), so the numbers of the chosen bar are always written out.
const PRESENT = '#2a78d6';
const ABSENT = '#c3c7d1';
const PLOT = 130; // height of the drawing area
const COLUMN = 30; // width of one day: a thin bar with air around it

// "2026-10-14" or an ISO moment -> "14/10" (a short label under a bar)
const shortDay = (date: string) => {
  const [, month, day] = date.slice(0, 10).split('-').map(Number);
  return `${day}/${month}`;
};

// One bar per class day. `segments` are drawn from the bottom up with a 2px white gap between them.
// Tapping a bar chooses it; the chosen bar's numbers are written under the chart (the phone's "tooltip").
function BarChart({
  rows,
  chosen,
  onChoose,
  segments,
  max,
  axis,
}: {
  rows: InsightRow[];
  chosen: number;
  onChoose: (index: number) => void;
  segments: (row: InsightRow) => { value: number; color: string }[];
  max: number;
  axis: string[]; // labels from the top of the axis to the bottom
}) {
  return (
    <View style={styles.chart}>
      <View style={styles.axis}>
        {axis.map((label) => (
          <AppText key={label} variant="caption" color={brand.muted} style={styles.axisText}>
            {label}
          </AppText>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columns}>
        {rows.map((row, index) => {
          const parts = segments(row).filter((s) => s.value > 0);
          return (
            <Pressable key={String(row.id)} onPress={() => onChoose(index)} style={[styles.column, index === chosen && styles.columnOn]} hitSlop={4}>
              <View style={styles.plot}>
                {/* column-reverse: the first segment sits on the baseline */}
                {parts.map((s, i) => (
                  <View
                    key={s.color}
                    style={[
                      styles.segment,
                      { height: Math.max(2, (s.value / max) * PLOT), backgroundColor: s.color },
                      i === parts.length - 1 && styles.segmentTop,
                      i > 0 && styles.segmentGap,
                    ]}
                  />
                ))}
              </View>
              <AppText variant="caption" color={index === chosen ? brand.text : brand.muted} style={styles.dayText}>
                {shortDay(row.date)}
              </AppText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function Dot({ color, text }: { color: string; text: string }) {
  return (
    <View style={styles.legendItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <AppText variant="caption" color={brand.muted}>
        {text}
      </AppText>
    </View>
  );
}

// Charts and simple predictions for one course (later also for events): the website's "Attendance insights".
// `path` is the server address, for example /api/attendance/insights/courses/<id>/ ; `course` picks the wording.
export function AttendanceInsights({ path, course }: { path: string; course: boolean }) {
  const { t } = useTranslation();
  const { data, error, loading } = useApi<Insights>(path);
  const [picked, setPicked] = useState<number | null>(null); // null = the newest day

  if (loading && !data) {
    return (
      <Card style={styles.card}>
        <AppText variant="heading">{t('ins_title')}</AppText>
        <AppText color={brand.muted}>{t('loading')}</AppText>
      </Card>
    );
  }
  if (!data) {
    return (
      <Card style={styles.card}>
        <AppText variant="heading">{t('ins_title')}</AppText>
        <AppText color={brand.muted}>{error?.message ?? ''}</AppText>
      </Card>
    );
  }

  const counted = data.events.filter((r) => r.counted);
  const chosen = picked !== null && picked < counted.length ? picked : counted.length - 1;
  const row = counted[chosen];
  const biggest = Math.max(1, ...counted.map((r) => r.present + r.absent));
  const n = data.last_n;
  const next = data.next;

  return (
    <Card style={styles.card}>
      <AppText variant="heading">{t('ins_title')}</AppText>

      {counted.length === 0 ? (
        <AppText color={brand.muted}>{t('ins_no_data')}</AppText>
      ) : (
        <>
          <AppText variant="bodyStrong">{course ? t('ins_counts_course') : t('ins_counts')}</AppText>
          <BarChart
            rows={counted}
            chosen={chosen}
            onChoose={setPicked}
            max={biggest}
            axis={[String(biggest), String(Math.round(biggest / 2)), '0']}
            segments={(r) => [
              { value: r.present, color: PRESENT },
              { value: r.absent, color: ABSENT },
            ]}
          />
          <View style={styles.legend}>
            <Dot color={PRESENT} text={t('ins_present')} />
            <Dot color={ABSENT} text={t('ins_absent')} />
          </View>

          <AppText variant="bodyStrong">
            {t('ins_rate')}
            {data.average_rate !== null ? (
              <AppText variant="caption" color={brand.muted}>
                {'  '}
                {t('ins_average', { n: Math.min(n, counted.length), p: data.average_rate })}
              </AppText>
            ) : null}
          </AppText>
          <BarChart
            rows={counted}
            chosen={chosen}
            onChoose={setPicked}
            max={100}
            axis={['100%', '50%', '0%']}
            segments={(r) => [{ value: r.rate, color: PRESENT }]}
          />

          {/* the chosen day, in words: every number can be read without telling colours apart */}
          {row ? (
            <View style={styles.detail}>
              <AppText variant="bodyStrong">{[plainDate(row.date.slice(0, 10)), row.topic || (course ? '' : row.title)].filter(Boolean).join(' · ')}</AppText>
              <AppText variant="caption" color={brand.muted}>
                {t('ins_present')}: {row.present} · {t('ins_absent')}: {row.absent} · {t('ins_rate')}: {row.rate}%
              </AppText>
            </View>
          ) : null}
        </>
      )}

      {/* what to expect next */}
      <View style={styles.box}>
        <View style={styles.boxTitle}>
          <MaterialIcons name="trending-up" size={18} color={brand.primary} />
          <AppText variant="bodyStrong">{t('ins_next_title')}</AppText>
        </View>
        {!next ? (
          <AppText variant="caption" color={brand.muted}>
            {course ? t('ins_no_next_day') : t('ins_no_next')}
          </AppText>
        ) : (
          <>
            <AppText>
              {course ? t('ins_next_day', { date: plainDate(String(next.date).slice(0, 10)) }) : t('ins_next_event', { title: next.title, date: plainDate(String(next.date).slice(0, 10)) })}
            </AppText>
            {next.expected_present === null || next.expected_rate === null ? (
              <AppText variant="caption" color={brand.muted}>
                {t('ins_no_estimate')}
              </AppText>
            ) : (
              <>
                <AppText variant="title">
                  {t('ins_expected', { n: next.expected_present, m: next.roster })}{' '}
                  <AppText color={brand.muted}>({next.expected_rate}%)</AppText>
                </AppText>
                <AppText variant="caption" color={brand.muted}>
                  {course ? t('ins_expected_hint_course', { n: next.based_on }) : t('ins_expected_hint', { n: next.based_on })}
                </AppText>
              </>
            )}
          </>
        )}
      </View>

      {/* who missed the last n */}
      <View style={styles.box}>
        <View style={styles.boxTitle}>
          <MaterialIcons name="warning-amber" size={18} color={brand.warning} />
          <AppText variant="bodyStrong">{t('ins_at_risk', { n })}</AppText>
        </View>
        <AppText variant="caption" color={brand.muted}>
          {course ? t('ins_at_risk_desc_course', { n }) : t('ins_at_risk_desc', { n })}
        </AppText>
        {data.at_risk_total === 0 ? (
          <AppText color={brand.success}>{t('ins_at_risk_none')}</AppText>
        ) : (
          <>
            <AppText variant="title">{data.at_risk_total}</AppText>
            {data.at_risk.slice(0, 30).map((p) => (
              <AppText key={p.id} variant="caption" numberOfLines={1}>
                {p.name}
                {p.batch_year ? ` · ${t('fam_year_n', { n: p.batch_year })}` : ''}
              </AppText>
            ))}
            {data.at_risk_total > 30 ? (
              <AppText variant="caption" color={brand.muted}>
                {t('ins_at_risk_more', { n: data.at_risk_total - 30 })}
              </AppText>
            ) : null}
          </>
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  chart: { flexDirection: 'row', gap: 6 },
  axis: { height: PLOT, justifyContent: 'space-between', alignItems: 'flex-end' },
  axisText: { fontSize: 11, lineHeight: 13 },
  columns: { gap: 2, alignItems: 'flex-start' },
  column: { width: COLUMN, alignItems: 'center', borderRadius: 8, paddingBottom: 2 },
  columnOn: { backgroundColor: 'rgba(42,120,214,0.10)' },
  plot: { height: PLOT, width: 14, flexDirection: 'column-reverse', borderBottomWidth: 1, borderBottomColor: brand.border },
  segment: { width: 14 },
  segmentTop: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  segmentGap: { marginBottom: 2 }, // the white line between "present" and "absent"
  dayText: { fontSize: 10, lineHeight: 14 },
  legend: { flexDirection: 'row', gap: 16 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  detail: { backgroundColor: brand.background, borderRadius: 12, padding: 10, gap: 2 },
  box: { borderWidth: 1, borderColor: brand.border, borderRadius: 12, padding: 12, gap: 4 },
  boxTitle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
