import { Stack } from 'expo-router';

import { useRequireRole } from '@/auth/useRequireRole';

export default function AdminLayout() {
  const { allowed } = useRequireRole('admin');
  if (!allowed) return null;
  return <Stack screenOptions={{ headerShown: false }} />;
}
