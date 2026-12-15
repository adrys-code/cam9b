import { Stack } from 'expo-router';

import { useRequireRole } from '@/auth/useRequireRole';

export default function AdminLayout() {
  const { allowed } = useRequireRole('admin');
  if (!allowed) return null;
  // The section tabs sit inside each screen, so a native slide would move the tabs too; sections
  // swap in place. A member's own page (members/[id]) is a real step forward and keeps the slide.
  return (
    <Stack screenOptions={{ headerShown: false, animation: 'none' }}>
      <Stack.Screen name="members/[id]" options={{ animation: 'default' }} />
    </Stack>
  );
}
