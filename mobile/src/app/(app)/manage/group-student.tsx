import { useLocalSearchParams } from 'expo-router';

import { PersonCard } from '@/components/person-card';
import { Screen } from '@/components/screen';
import { useTranslation } from 'react-i18next';

// Phase 3: what a group's admin may know about ONE student who chose the group or is a member of it.
// The server leaves the private details out (emergency contact, home address, confession father).
export default function GroupStudent() {
  const { t } = useTranslation();
  const { group, student } = useLocalSearchParams<{ group: string; student: string }>();
  return (
    <Screen title={t('sp_title')}>
      <PersonCard path={`/api/service/groups/${group}/students/${student}/`} />
    </Screen>
  );
}
