import AsyncStorage from '@react-native-async-storage/async-storage';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import i18next from 'i18next';
import { Pressable, Text } from 'react-native';

import { AuthProvider, useAuth } from '@/auth/AuthProvider';
import { useRequireRole } from '@/auth/useRequireRole';
import { initI18n } from '@/i18n';

type AuthCallback = (event: string, session: unknown) => void;
let mockAuthCallback: AuthCallback = () => {};
let mockInitialSession: unknown = null;
let mockProfileResolvers: ((value: { data: unknown }) => void)[] = [];
let mockUpdates: { values: Record<string, unknown>; id: string }[] = [];

jest.mock('expo-router', () => ({ router: { replace: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: () => Promise.resolve({ data: { session: mockInitialSession } }),
      onAuthStateChange: (cb: AuthCallback) => {
        mockAuthCallback = cb;
        return { data: { subscription: { unsubscribe: jest.fn() } } };
      },
      signOut: jest.fn(),
    },
    from: () => ({
      update: (values: Record<string, unknown>) => ({
        eq: (_col: string, id: string) => {
          mockUpdates.push({ values, id });
          return Promise.resolve({ error: null });
        },
      }),
      select: () => ({
        eq: () => ({
          single: () => new Promise((resolve) => mockProfileResolvers.push(resolve)),
        }),
      }),
    }),
  },
}));

const session = (id: string) => ({ user: { id } });
const profile = (id: string, extra: Record<string, unknown> = {}) => ({ id, role: 'member', language: 'ca', ...extra });

function Probe() {
  const { role, loading } = useAuth();
  return <Text testID="probe">{`${role}:${loading ? 'loading' : 'ready'}`}</Text>;
}

function Gate() {
  const { allowed } = useRequireRole('user');
  return <Text testID="gate">{allowed ? 'open' : 'closed'}</Text>;
}

function Picker() {
  const { changeLanguage, profile } = useAuth();
  return (
    <>
      <Pressable testID="pick-es" onPress={() => changeLanguage('es')} />
      <Text testID="profile-lang">{String(profile?.language ?? '-')}</Text>
    </>
  );
}

const probe = () => screen.getByTestId('probe').props.children as string;

async function flushTimers() {
  await act(async () => {
    jest.runOnlyPendingTimers();
  });
}

beforeEach(async () => {
  jest.useFakeTimers();
  mockAuthCallback = () => {};
  mockInitialSession = null;
  mockProfileResolvers = [];
  mockUpdates = [];
  initI18n('ca');
  await AsyncStorage.clear();
});
afterEach(() => jest.useRealTimers());

describe('AuthProvider', () => {
  it('is anon and ready once a signed-out visitor has loaded', async () => {
    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(probe()).toBe('anon:ready');
  });

  it('keeps loading after a fresh sign-in until that user’s profile has arrived', async () => {
    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    expect(probe()).toBe('anon:ready');

    await act(async () => mockAuthCallback('SIGNED_IN', session('u1')));
    // Not "user" for a moment: private pages would flash "only for members".
    expect(probe()).toMatch(/:loading$/);
    await flushTimers();
    expect(probe()).toMatch(/:loading$/);

    await act(async () => mockProfileResolvers[mockProfileResolvers.length - 1]({ data: profile('u1') }));
    expect(probe()).toBe('member:ready');
  });

  it('does not go back to loading when the same user’s token is refreshed', async () => {
    mockInitialSession = session('u1');
    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await act(async () => mockProfileResolvers[0]({ data: profile('u1') }));
    expect(probe()).toBe('member:ready');

    await act(async () => mockAuthCallback('TOKEN_REFRESHED', session('u1')));
    expect(probe()).toBe('member:ready');
  });

  it('stops loading even when the profile cannot be read', async () => {
    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await act(async () => mockAuthCallback('SIGNED_IN', session('u2')));
    await flushTimers();
    await act(async () => mockProfileResolvers[mockProfileResolvers.length - 1]({ data: null }));
    expect(probe()).toBe('user:ready');
  });

  it('remembers the profile language so the next visit starts in it', async () => {
    mockInitialSession = session('u3');
    await render(
      <AuthProvider>
        <Probe />
      </AuthProvider>,
    );
    await act(async () => mockProfileResolvers[0]({ data: profile('u3', { language: 'es' }) }));
    expect(await AsyncStorage.getItem('cam9b.lang')).toBe('es');
    initI18n('ca');
  });

  it('keeps private pages closed until the new session’s profile has loaded', async () => {
    await render(
      <AuthProvider>
        <Gate />
      </AuthProvider>,
    );
    await act(async () => mockAuthCallback('SIGNED_IN', session('u4')));
    await flushTimers();
    // Rendered as a plain "user" now, a member would see the "become a member" form.
    expect(screen.getByTestId('gate').props.children).toBe('closed');
    await act(async () => mockProfileResolvers[mockProfileResolvers.length - 1]({ data: profile('u4') }));
    expect(screen.getByTestId('gate').props.children).toBe('open');
  });

  it('a signed-out language pick stays local (no profile update)', async () => {
    await render(
      <AuthProvider>
        <Picker />
      </AuthProvider>,
    );
    await fireEvent.press(screen.getByTestId('pick-es'));
    expect(i18next.language).toBe('es');
    expect(await AsyncStorage.getItem('cam9b.lang')).toBe('es');
    expect(mockUpdates).toEqual([]);
    initI18n('ca');
  });

  it('a signed-in language pick is saved to the profile, so a reload keeps it', async () => {
    mockInitialSession = session('u5');
    const first = await render(
      <AuthProvider>
        <Picker />
      </AuthProvider>,
    );
    await act(async () => mockProfileResolvers[0]({ data: profile('u5', { language: 'ca' }) }));
    expect(i18next.language).toBe('ca');

    await fireEvent.press(screen.getByTestId('pick-es'));
    expect(i18next.language).toBe('es');
    expect(mockUpdates).toEqual([{ values: { language: 'es' }, id: 'u5' }]);
    // The in-memory profile follows, so nothing flips it back before the next fetch.
    expect(screen.getByTestId('profile-lang').props.children).toBe('es');
    await act(async () => mockAuthCallback('TOKEN_REFRESHED', session('u5')));
    expect(screen.getByTestId('profile-lang').props.children).toBe('es');
    expect(i18next.language).toBe('es');
    await first.unmount();

    // Reload: the profile now comes back with the saved language.
    initI18n('ca');
    mockProfileResolvers = [];
    await render(
      <AuthProvider>
        <Picker />
      </AuthProvider>,
    );
    await act(async () => mockProfileResolvers[0]({ data: profile('u5', mockUpdates[0].values) }));
    expect(i18next.language).toBe('es');
    initI18n('ca');
  });

  it('keeps the picked language even if saving it to the profile fails', async () => {
    mockInitialSession = session('u6');
    const { supabase } = require('@/lib/supabase');
    const realFrom = supabase.from;
    await render(
      <AuthProvider>
        <Picker />
      </AuthProvider>,
    );
    await act(async () => mockProfileResolvers[0]({ data: profile('u6') }));
    supabase.from = () => ({ update: () => ({ eq: () => Promise.reject(new Error('offline')) }) });
    await fireEvent.press(screen.getByTestId('pick-es'));
    supabase.from = realFrom;
    expect(i18next.language).toBe('es');
    expect(screen.getByTestId('profile-lang').props.children).toBe('es');
    initI18n('ca');
  });
});
