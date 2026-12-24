import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { ErrorView, LoadingView } from '@/components/status-views';
import { AppButton } from '@/components/ui/app-button';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ChoiceSheet } from '@/components/ui/choice-sheet';
import { brand, font } from '@/constants/brand';
import { useApi } from '@/hooks/use-api';
import { apiRequest, friendlyError } from '@/lib/api';
import { useSession } from '@/lib/session';
import type { Department, StudentProfile } from '@/lib/types';
import { useTranslation } from 'react-i18next';

const PATH = '/api/student/profiles/me/';

// The website's first step for a student who signed in with a login slip: choose the year of study and the
// department ONCE (afterwards only the Super Admin changes them). `year_confirmed: true` tells the server
// "this is my choice", so the one-time choice is used even when the year stays the same.
// In year 1 a student is on a stage (Pre-Engineering, Pre-Science...); the final department comes later.
export default function YearChoice() {
  const { t } = useTranslation();
  const router = useRouter();
  const { accessToken } = useSession();
  const profile = useApi<StudentProfile>(PATH);
  const departments = useApi<Department[]>('/api/student/departments/');
  const [year, setYear] = useState<string | null>(null); // null = not touched: show what the profile has
  const [department, setDepartment] = useState<string | null>(null);
  const [sheet, setSheet] = useState<'year' | 'department' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (profile.loading && !profile.data) {
    return (
      <Screen title={t('yc_title')}>
        <LoadingView />
      </Screen>
    );
  }
  if (!profile.data) {
    return <Screen title={t('yc_title')}>{profile.error ? <ErrorView message={profile.error.message} onRetry={profile.retry} /> : null}</Screen>;
  }

  const list = departments.data ?? [];
  const chosenYear = year ?? (profile.data.batch_year ? String(profile.data.batch_year) : '');
  const chosenDepartment = department ?? profile.data.department ?? '';
  const yearNames = [t('freshman'), t('2nd_year'), t('3rd_year'), t('4th_year'), t('5th_gc')];
  // year 1: only the stages (when the list has any); later years: programs that last at least that long
  const stagesExist = list.some((d) => d.is_stage);
  const choices = list.filter((d) => (chosenYear === '1' ? (stagesExist ? d.is_stage : true) : d.years >= Number(chosenYear || 0)));
  const departmentOk = chosenDepartment === '' || choices.some((d) => d.name === chosenDepartment);

  async function save() {
    if (!chosenYear) return setError(t('yc_need_year'));
    if (list.length > 0 && (!chosenDepartment || !departmentOk)) return setError(t('yc_need_department'));
    setBusy(true);
    setError('');
    try {
      const body = { batch_year: Number(chosenYear), ...(chosenDepartment ? { department: chosenDepartment } : {}), year_confirmed: true };
      await apiRequest(PATH, { method: 'PATCH', body, token: accessToken });
      router.back();
    } catch (e) {
      setError(friendlyError(e, t('adm_save_failed')));
    } finally {
      setBusy(false);
    }
  }

  const box = (label: string, value: string, empty: string, onPress: () => void, disabled = false) => (
    <View style={styles.field}>
      <AppText variant="label" color={brand.muted}>
        {label}
      </AppText>
      <Pressable disabled={disabled} onPress={onPress} style={[styles.input, disabled && styles.dim]}>
        <AppText variant="bodyStrong" color={value ? brand.text : brand.muted}>
          {value || empty}
        </AppText>
      </Pressable>
    </View>
  );

  return (
    <Screen title={t('yc_title')} subtitle={t('yc_intro')}>
      <Card style={styles.card}>
        {box(t('batch_year'), chosenYear ? yearNames[Number(chosenYear) - 1] : '', t('prof_pick_year'), () => setSheet('year'))}
        {list.length > 0 ? (
          <>
            {box(t('yc_department'), departmentOk ? chosenDepartment : '', t('yc_pick_department'), () => setSheet('department'), !chosenYear)}
            {chosenYear === '1' ? (
              <AppText variant="caption" color={brand.muted}>
                {t('yc_year1_hint')}
              </AppText>
            ) : null}
          </>
        ) : null}
      </Card>

      {error ? (
        <Card style={styles.errorCard}>
          <AppText variant="bodyStrong" color={brand.danger}>
            {error}
          </AppText>
        </Card>
      ) : null}

      <AppButton text={busy ? t('adm_working') : t('yc_continue')} disabled={busy} onPress={save} />

      <ChoiceSheet
        visible={sheet !== null}
        title={sheet === 'year' ? t('batch_year') : t('yc_department')}
        choices={sheet === 'year' ? yearNames.map((label, i) => ({ value: String(i + 1), label })) : choices.map((d) => ({ value: d.name, label: d.name }))}
        selected={sheet === 'year' ? chosenYear : chosenDepartment}
        onPick={(value) => {
          if (sheet === 'year') {
            setYear(value);
            setDepartment(''); // the departments on offer depend on the year
          } else {
            setDepartment(value);
          }
          setSheet(null);
        }}
        onClose={() => setSheet(null)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 12 },
  field: { gap: 6 },
  dim: { opacity: 0.5 },
  errorCard: { borderColor: brand.danger, borderWidth: 1.5 },
  input: {
    fontFamily: font.regular,
    color: brand.text,
    borderWidth: 1,
    borderColor: brand.border,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    backgroundColor: brand.background,
  },
});
