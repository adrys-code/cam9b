import { Stack } from 'expo-router';

import { useRequireRole } from '@/auth/useRequireRole';

export default function PrivateLayout() {
  const { allowed } = useRequireRole('user');
  if (!allowed) return null;
  return <Stack screenOptions={{ headerShown: false }} />;
}
