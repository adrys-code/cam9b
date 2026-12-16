import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { Pressable } from 'react-native';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { unregisterPush } from '@/push/registration';

const mockCalls: string[] = [];
jest.mock('@/push/registration', () => ({
  unregisterPush: jest.fn(async () => {
    mockCalls.push('unregisterPush');
  }),
}));
jest.mock('@/auth/passwordManager', () => ({
  forgetSavedSession: jest.fn(async () => {
    mockCalls.push('forgetSavedSession');
  }),
}));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: null } }),
      onAuthStateChange: () => ({ data: { subscription: { unsubscribe: jest.fn() } } }),
      signOut: jest.fn(async () => {
        mockCalls.push('signOut');
      }),
    },
  },
}));

function LogoutButton() {
  const { signOut } = useAuth();
  return <Pressable testID="logout" onPress={() => signOut()} />;
}

beforeEach(() => {
  mockCalls.length = 0;
});

it('removes the device push token before signing out (it needs the session)', async () => {
  await render(
    <AuthProvider>
      <LogoutButton />
    </AuthProvider>,
  );
  await act(async () => {
    await fireEvent.press(screen.getByTestId('logout'));
  });
  expect(mockCalls).toEqual(['unregisterPush', 'signOut', 'forgetSavedSession']);
});

it('still signs out when removing the token fails', async () => {
  (unregisterPush as jest.Mock).mockRejectedValueOnce(new Error('offline'));
  await render(
    <AuthProvider>
      <LogoutButton />
    </AuthProvider>,
  );
  await act(async () => {
    await fireEvent.press(screen.getByTestId('logout'));
  });
  expect(mockCalls).toContain('signOut');
});

it('clears the saved-password session so the next login does not pick an account by itself', async () => {
  await render(
    <AuthProvider>
      <LogoutButton />
    </AuthProvider>,
  );
  await act(async () => {
    await fireEvent.press(screen.getByTestId('logout'));
  });
  expect(mockCalls).toContain('forgetSavedSession');
});
