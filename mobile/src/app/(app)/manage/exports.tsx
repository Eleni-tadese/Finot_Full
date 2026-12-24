import { StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { AppText } from '@/components/ui/app-text';
import { Card } from '@/components/ui/card';
import { ExportButton } from '@/components/ui/export-button';
import { brand } from '@/constants/brand';
import { useTranslation } from 'react-i18next';

// The tables the server can write as an Excel file: the address under /api/analytics/export/ and the two text
// names (title, description) of each. The same list as the website's "Export to Excel" page.
const TABLES: { path: string; title: string; desc: string }[] = [
  { path: 'students/', title: 'adm_exp_students', desc: 'adm_exp_students_d' },
  { path: 'families/', title: 'adm_exp_families', desc: 'adm_exp_families_d' },
  { path: 'events/', title: 'adm_exp_events', desc: 'adm_exp_events_d' },
  { path: 'event-attendance/', title: 'adm_exp_att', desc: 'adm_exp_att_d' },
  { path: 'donations/', title: 'adm_exp_donations', desc: 'adm_exp_donations_d' },
  { path: 'users/', title: 'adm_exp_users', desc: 'adm_exp_users_d' },
  { path: 'service-groups/', title: 'adm_exp_groups', desc: 'adm_exp_groups_d' },
  { path: 'courses/', title: 'adm_exp_courses', desc: 'adm_exp_courses_d' },
  { path: 'public-qa/', title: 'adm_exp_pubqa', desc: 'adm_exp_pubqa_d' },
  { path: 'materials/', title: 'adm_exp_materials', desc: 'adm_exp_materials_d' },
  { path: 'setup/', title: 'adm_exp_setup', desc: 'adm_exp_setup_d' },
  { path: 'sms-log/', title: 'adm_exp_sms', desc: 'adm_exp_sms_d' },
  { path: 'private-qa/', title: 'adm_exp_qa', desc: 'adm_exp_qa_d' },
];

// Phase 5e (Super Admin): download any table as an Excel file and send it on with the phone's Share window.
// "Everything in one file" is the backup copy: every table, one sheet each.
export default function ManageExports() {
  const { t } = useTranslation();
  return (
    <Screen title={t('adm_exports_title')} subtitle={t('adm_exports_desc')}>
      <Card style={[styles.card, styles.all]}>
        <AppText variant="heading">{t('adm_exp_all')}</AppText>
        <AppText variant="caption" color={brand.muted}>
          {t('adm_exp_all_d')}
        </AppText>
        <ExportButton path="everything/" fileName="finot-everything.xlsx" />
      </Card>

      {TABLES.map((table) => (
        <Card key={table.path} style={styles.card}>
          <View>
            <AppText variant="bodyStrong">{t(table.title)}</AppText>
            <AppText variant="caption" color={brand.muted}>
              {t(table.desc)}
            </AppText>
          </View>
          <ExportButton path={table.path} fileName={`${table.path.replace('/', '')}.xlsx`} />
        </Card>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  card: { gap: 10 },
  all: { borderColor: brand.primary, borderWidth: 1.5 },
});
