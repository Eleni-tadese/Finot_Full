import { Stack } from 'expo-router';

import { brand, font } from '@/constants/brand';
import { useTranslation } from 'react-i18next';

// "me" = the student's own pages that are not a tab: account, edit profile, service groups, questions, library.
// They open on top of the tabs, each with a back arrow (the same look as the Manage screens).
export default function MeLayout() {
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
      <Stack.Screen name="account" options={{ title: t('acc_title') }} />
      <Stack.Screen name="profile-edit" options={{ title: t('edit_profile') }} />
      <Stack.Screen name="year-choice" options={{ title: t('batch_year') }} />
      <Stack.Screen name="questions" options={{ title: t('community_questions') }} />
      <Stack.Screen name="ask" options={{ title: t('ask_question') }} />
      <Stack.Screen name="library" options={{ title: t('resources') }} />
      <Stack.Screen name="groups" options={{ title: t('service_groups') }} />
      <Stack.Screen name="group" options={{ title: t('service_groups') }} />
      <Stack.Screen name="group-choices" options={{ title: t('select_preferences') }} />
    </Stack>
  );
}
