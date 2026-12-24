import { Stack } from 'expo-router';

import { brand, font } from '@/constants/brand';
import { useTranslation } from 'react-i18next';

// The Manage tab is a pile of screens like Events: the home is the first one, the tools of R2-R5 go on top of it.
export default function ManageLayout() {
  const { t } = useTranslation();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: brand.card },
        headerTintColor: brand.primary,
        headerTitleStyle: { fontFamily: font.semibold, color: brand.primary },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: brand.background },
      }}>
      <Stack.Screen name="index" options={{ headerShown: false }} />
      <Stack.Screen name="events" options={{ title: t('mng_sec_event_attendance') }} />
      <Stack.Screen name="room" options={{ title: t('mng_room_title') }} />
      <Stack.Screen name="groups-admin" options={{ title: t('grp_admin_title') }} />
      <Stack.Screen name="group" options={{ title: t('mng_sec_group') }} />
      <Stack.Screen name="group-info" options={{ title: t('grp_tab_info') }} />
      <Stack.Screen name="group-preview" options={{ title: t('grp_preview') }} />
      <Stack.Screen name="group-members" options={{ title: t('grp_tab_members') }} />
      <Stack.Screen name="group-student" options={{ title: t('sp_title') }} />
      <Stack.Screen name="event-list" options={{ title: t('events') }} />
      <Stack.Screen name="event-form" options={{ title: t('mng_sec_events') }} />
      <Stack.Screen name="courses" options={{ title: t('mng_sec_class_attendance') }} />
      <Stack.Screen name="days" options={{ title: t('mng_days_title') }} />
      <Stack.Screen name="day-form" options={{ title: t('mng_day_form_title') }} />
      <Stack.Screen name="plan" options={{ title: t('mng_plan_title') }} />
      <Stack.Screen name="report" options={{ title: t('attendance_report') }} />
      <Stack.Screen name="materials" options={{ title: t('materials') }} />
      <Stack.Screen name="overview" options={{ title: t('mng_sec_overview') }} />
      <Stack.Screen name="courses-admin" options={{ title: t('crs_title') }} />
      <Stack.Screen name="register" options={{ title: t('mng_sec_register') }} />
      <Stack.Screen name="slip-progress" options={{ title: t('slp_title') }} />
      <Stack.Screen name="qa-admin" options={{ title: t('adm_qa_title') }} />
      <Stack.Screen name="donations-admin" options={{ title: t('don_title') }} />
      <Stack.Screen name="messages" options={{ title: t('adm_messages_title') }} />
      <Stack.Screen name="sub-admins" options={{ title: t('adm_sub_title') }} />
      <Stack.Screen name="exports" options={{ title: t('adm_exports_title') }} />
      <Stack.Screen name="departments" options={{ title: t('dep_title') }} />
      <Stack.Screen name="academic-year" options={{ title: t('ay_title') }} />
      <Stack.Screen name="users" options={{ title: t('adm_users_title') }} />
      <Stack.Screen name="user" options={{ title: t('adm_users_title') }} />
      <Stack.Screen name="email" options={{ title: t('mng_sec_email') }} />
      <Stack.Screen name="questions" options={{ title: t('mng_sec_questions') }} />
      <Stack.Screen name="families" options={{ title: t('mng_sec_families') }} />
      <Stack.Screen name="family-rules" options={{ title: t('fr_title') }} />
      <Stack.Screen name="family-late" options={{ title: t('fam_place_late') }} />
      <Stack.Screen name="family-pool" options={{ title: t('fad_parents') }} />
      <Stack.Screen name="family-parents" options={{ title: t('fad_parents') }} />
      <Stack.Screen name="family-form" options={{ title: t('mng_sec_families') }} />
    </Stack>
  );
}
