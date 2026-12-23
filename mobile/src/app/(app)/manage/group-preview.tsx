import { useLocalSearchParams } from 'expo-router';

import { GroupDetail } from '@/components/group-detail';

// Phase 3: "See what students see". The very same component as the student's page of a group, so the Service
// Admin sees exactly what a student sees, in the app's language.
export default function GroupPreview() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <GroupDetail id={id} />;
}
