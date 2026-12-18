import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';

import { AttendanceInsights } from '@/components/attendance-insights';
import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { Chip } from '@/components/ui/chip';
import { ExportButton } from '@/components/ui/export-button';
import { ProgressBar } from '@/components/ui/progress-bar';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import type { CourseAttendanceReport, ReportStudent, Standing } from '@/lib/types';
import { useTranslation } from 'react-i18next';

type View2 = 'summary' | 'days';
type Filter = '' | Exclude<Standing, 'no_data'>;

// "2026-10-14" -> "14/10": short enough for a narrow column.
const shortDay = (date: string) => {
  const [, month, day] = date.split('-').map(Number);
  return `${day}/${month}`;
};

// A big number with a small caption.
function Stat({ n, label }: { n: string | number; label: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="title">{n}</AppText>
      <AppText variant="caption" color={brand.muted} style={styles.center}>
        {label}
      </AppText>
    </View>
  );
}

// One choice in a row of choices (tabs, filters).
function Pill({ text, on, onPress }: { text: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.pill, on && styles.pillOn]}>
      <AppText variant="caption" color={on ? '#ffffff' : brand.text} style={styles.pillText}>
        {text}
      </AppText>
    </Pressable>
  );
}

// Phase 1b (Course Coordinator, Super Admin): the website's Attendance Report of one course.
// ONE request brings everything (totals, every student, every class day); searching, filtering and sorting
// happen on the phone, so they are instant. "Export to Excel" downloads the server's file and opens Share.
export default function ManageReport() {
  const { t } = useTranslation();
  const { course, title } = useLocalSearchParams<{ course: string; title?: string }>();
  const { data: report, error, loading, refreshing, reload, retry } = useApi<CourseAttendanceReport>(
    `/api/course/semester-courses/${course}/attendance-report/`,
  );
  const [view, setView] = useState<View2>('summary');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('');
  const [lowestFirst, setLowestFirst] = useState(false);

  const students = useMemo(() => {
    if (!report) return [];
    const q = search.trim().toLowerCase();
    const rows = report.students.filter(
      (s) =>
        (!q || [s.display_name, s.first_name, s.middle_name, s.last_name, s.username, s.email, s.phone].filter(Boolean).join(' ').toLowerCase().includes(q)) &&
        (!filter || s.standing === filter),
    );
    return lowestFirst ? [...rows].sort((a, b) => a.percentage - b.percentage) : rows;
  }, [report, search, filter, lowestFirst]);

  if (loading && !report) {
    return (
      <Screen title={t('attendance_report')} subtitle={title}>
        <LoadingView />
      </Screen>
    );
  }
  if (error && !report) {
    return (
      <Screen title={t('attendance_report')} subtitle={title}>
        <ErrorView message={error.message} onRetry={retry} />
      </Screen>
    );
  }
  if (!report) return null;

  const from = report.regular_from ?? 50;
  const markedDays = report.sessions.filter((d) => d.marked);
  const semester = report.semester === 1 ? t('crs_sem_1') : t('crs_sem_2');
  const counts = report.standing_counts;

  const standingChip = (s: ReportStudent) =>
    s.standing === 'never' ? (
      <Chip text={t('rep_never')} tone="red" />
    ) : s.standing === 'at_risk' ? (
      <Chip text={t('rep_at_risk', { n: from })} tone="amber" />
    ) : null;

  return (
    <Screen
      title={t('attendance_report')}
      subtitle={`${report.course_title} · ${t('flt_batch_n', { n: report.batch_year })} · ${report.academic_year} · ${semester}`}
      onRefresh={reload}
      refreshing={refreshing}>
      <View style={styles.stats}>
        <Stat n={`${report.sessions_held} / ${report.sessions_total}`} label={t('sessions_held')} />
        <Stat n={report.student_count} label={t('enrolled_students')} />
        <Stat n={`${report.average_percentage}%`} label={t('average_attendance')} />
      </View>
      {counts ? (
        <AppText variant="caption" color={brand.muted} style={styles.center}>
          {t('rep_standing_summary', { r: counts.regular, a: counts.at_risk, n: counts.never })}
        </AppText>
      ) : null}

      <ExportButton path={`course-attendance/${report.semester_course}/`} fileName="course-attendance.xlsx" />

      <AttendanceInsights path={`/api/attendance/insights/courses/${report.semester_course}/`} course />

      {report.students.length === 0 ? (
        <Card>
          <AppText color={brand.muted}>{t('no_report_data')}</AppText>
        </Card>
      ) : (
        <>
          <View style={styles.pills}>
            <Pill text={t('rep_summary')} on={view === 'summary'} onPress={() => setView('summary')} />
            <Pill text={t('rep_by_day')} on={view === 'days'} onPress={() => setView('days')} />
          </View>
          <View style={styles.pills}>
            <Pill text={t('rep_standing_all')} on={filter === ''} onPress={() => setFilter('')} />
            <Pill text={t('rep_regular', { n: from })} on={filter === 'regular'} onPress={() => setFilter('regular')} />
            <Pill text={t('rep_at_risk', { n: from })} on={filter === 'at_risk'} onPress={() => setFilter('at_risk')} />
            <Pill text={t('rep_never')} on={filter === 'never'} onPress={() => setFilter('never')} />
          </View>
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('rep_search')}
            placeholderTextColor={brand.muted}
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />
          <View style={styles.pills}>
            <Pill text={t('rep_lowest_first')} on={lowestFirst} onPress={() => setLowestFirst(!lowestFirst)} />
          </View>

          {students.length === 0 ? (
            <Card>
              <AppText color={brand.muted}>{t('rep_no_match')}</AppText>
            </Card>
          ) : view === 'summary' ? (
            students.map((s) => (
              <Card key={s.student_id} style={styles.card}>
                <View style={styles.line}>
                  <AppText variant="bodyStrong" style={styles.grow}>
                    {s.display_name}
                  </AppText>
                  <AppText variant="bodyStrong">{s.percentage}%</AppText>
                </View>
                {s.email || s.phone ? (
                  <AppText variant="caption" color={brand.muted}>
                    {[s.email, s.phone].filter(Boolean).join(' · ')}
                  </AppText>
                ) : null}
                <ProgressBar percent={s.percentage} />
                <View style={styles.chips}>
                  <Chip text={`${t('present')}: ${s.present}`} tone="green" />
                  <Chip text={`${t('absent')}: ${s.absent}`} tone="grey" />
                  <Chip text={`${t('unmarked')}: ${s.unmarked}`} tone="grey" />
                  {s.is_slip ? <Chip text={s.name_missing ? t('rep_slip_no_name') : t('rep_slip')} tone="amber" /> : null}
                  {standingChip(s)}
                </View>
              </Card>
            ))
          ) : markedDays.length === 0 ? (
            <Card>
              <AppText color={brand.muted}>{t('mc_no_attendance')}</AppText>
            </Card>
          ) : (
            <Card style={styles.card}>
              {/* a wide table: slide it sideways to see every class day */}
              <ScrollView horizontal showsHorizontalScrollIndicator>
                <View>
                  <View style={styles.tr}>
                    <AppText variant="label" color={brand.muted} style={styles.nameCell}>
                      {t('student')}
                    </AppText>
                    {markedDays.map((d) => (
                      <AppText key={d.id} variant="caption" color={brand.muted} style={styles.dayCell}>
                        {shortDay(d.date)}
                      </AppText>
                    ))}
                    <AppText variant="caption" color={brand.muted} style={styles.pctCell}>
                      %
                    </AppText>
                  </View>
                  {students.map((s) => (
                    <View key={s.student_id} style={[styles.tr, styles.trLine]}>
                      <AppText variant="caption" numberOfLines={1} style={styles.nameCell}>
                        {s.display_name}
                      </AppText>
                      {markedDays.map((d) => {
                        const mark = s.days[d.id];
                        return (
                          <View key={d.id} style={styles.dayCell}>
                            {mark === 'PRESENT' ? (
                              <AppText variant="caption" color={brand.success} style={[styles.mark, { backgroundColor: brand.successSoft }]}>
                                {t('rep_p')}
                              </AppText>
                            ) : mark === 'ABSENT' ? (
                              <AppText variant="caption" color={brand.danger} style={[styles.mark, { backgroundColor: brand.dangerSoft }]}>
                                {t('rep_a')}
                              </AppText>
                            ) : (
                              <AppText variant="caption" color={brand.muted} style={styles.center}>
                                –
                              </AppText>
                            )}
                          </View>
                        );
                      })}
                      <AppText variant="caption" style={styles.pctCell}>
                        {s.percentage}%
                      </AppText>
                    </View>
                  ))}
                </View>
              </ScrollView>
              <AppText variant="caption" color={brand.muted}>
                {t('rep_legend')}
                {report.sessions_total > markedDays.length ? ` ${t('rep_days_left', { n: report.sessions_total - markedDays.length })}` : ''}
              </AppText>
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 8 },
  stats: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, alignItems: 'center', backgroundColor: brand.card, borderWidth: 1, borderColor: brand.border, borderRadius: 14, paddingVertical: 12, paddingHorizontal: 6 },
  center: { textAlign: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingVertical: 7, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: brand.border, backgroundColor: brand.card },
  pillOn: { backgroundColor: brand.primary, borderColor: brand.primary },
  pillText: { fontWeight: '600' },
  input: {
    fontFamily: font.regular,
    color: brand.text,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: brand.card,
  },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 6 },
  trLine: { borderTopWidth: 1, borderTopColor: brand.border },
  nameCell: { width: 140, paddingRight: 8 },
  dayCell: { width: 44, alignItems: 'center', textAlign: 'center' },
  pctCell: { width: 52, textAlign: 'center', fontWeight: '600' },
  mark: { width: 26, textAlign: 'center', borderRadius: 6, overflow: 'hidden', fontWeight: '700' },
});
