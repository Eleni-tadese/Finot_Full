import { useLocalSearchParams, useRouter } from 'expo-router';

import { GroupDetail } from '@/components/group-detail';
import { AppButton } from '@/components/ui/app-button';
import { useTranslation } from 'react-i18next';

// One service group, as a student reads it, with the way to put it among my choices.
export default function MyGroupDetail() {
  const { t } = useTranslation();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GroupDetail id={id} footer={<AppButton text={t('select_this_group')} onPress={() => router.push(`/me/group-choices?pick=${id}` as never)} />} />;
}
