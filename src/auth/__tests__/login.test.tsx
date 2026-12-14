import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { router } from 'expo-router';

import { initI18n } from '@/i18n';
import LoginScreen from '@/app/(auth)/login';
import { supabase } from '@/lib/supabase';

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithPassword: jest.fn(),
      resend: jest.fn().mockResolvedValue({ error: null }),
      signInWithOAuth: jest.fn(),
    },
  },
}));
let mockParams: Record<string, string> = {};
jest.mock('@/lib/env', () => ({ env: { siteUrl: 'https://club.example' } }));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text } = require('react-native');
    return <Text testID={`link:${href}`}>{children}</Text>;
  },
}));

const signIn = supabase.auth.signInWithPassword as jest.Mock;

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
});

it('signs in with the typed email and password', async () => {
  signIn.mockResolvedValue({ data: {}, error: null });
  await render(<LoginScreen />);
  await fireEvent.changeText(screen.getByLabelText('Correu electrònic'), 'ada@b.cat');
  await fireEvent.changeText(screen.getByLabelText('Contrasenya'), 'abc12345');
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({ email: 'ada@b.cat', password: 'abc12345' }),
  );
});

it('offers to resend the email when it is not confirmed', async () => {
  signIn.mockResolvedValue({ data: {}, error: { code: 'email_not_confirmed', message: 'Email not confirmed' } });
  await render(<LoginScreen />);
  await fireEvent.changeText(screen.getByLabelText('Correu electrònic'), 'ada@b.cat');
  await fireEvent.changeText(screen.getByLabelText('Contrasenya'), 'abc12345');
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
  expect(await screen.findByText('Encara no has confirmat el correu.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Reenviar el correu' }));
  await waitFor(() =>
    expect(supabase.auth.resend).toHaveBeenCalledWith(expect.objectContaining({ type: 'signup', email: 'ada@b.cat' })),
  );
});

it('shows a generic error for wrong credentials', async () => {
  signIn.mockResolvedValue({ data: {}, error: { code: 'invalid_credentials', message: 'Invalid login credentials' } });
  await render(<LoginScreen />);
  await fireEvent.changeText(screen.getByLabelText('Correu electrònic'), 'ada@b.cat');
  await fireEvent.changeText(screen.getByLabelText('Contrasenya'), 'wrongpass');
  await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
  expect(await screen.findByText('Correu o contrasenya incorrectes.')).toBeTruthy();
});

describe('next', () => {
  it('returns to a safe next after logging in', async () => {
    mockParams = { next: '/membership' };
    signIn.mockResolvedValue({ data: {}, error: null });
    await render(<LoginScreen />);
    await fireEvent.changeText(screen.getByLabelText('Correu electrònic'), 'ada@b.cat');
    await fireEvent.changeText(screen.getByLabelText('Contrasenya'), 'abc12345');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/membership'));
  });

  it('ignores an external next', async () => {
    mockParams = { next: '//evil.example' };
    signIn.mockResolvedValue({ data: {}, error: null });
    await render(<LoginScreen />);
    await fireEvent.changeText(screen.getByLabelText('Correu electrònic'), 'ada@b.cat');
    await fireEvent.changeText(screen.getByLabelText('Contrasenya'), 'abc12345');
    await fireEvent.press(screen.getByRole('button', { name: 'Entrar' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/'));
  });

  it('sends people without an account to the one-step join form when they came to join', async () => {
    mockParams = { next: '/membership' };
    await render(<LoginScreen />);
    expect(screen.getByTestId('link:/register?join=1')).toBeTruthy();
  });

  it('keeps next through Google sign-in', async () => {
    mockParams = { next: '/membership' };
    (supabase.auth.signInWithOAuth as jest.Mock).mockResolvedValue({ data: {}, error: null });
    await render(<LoginScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Continua amb Google' }));
    await waitFor(() =>
      expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith(
        expect.objectContaining({ options: expect.objectContaining({ redirectTo: expect.stringContaining('auth/callback?next=%2Fmembership') }) }),
      ),
    );
  });
});
