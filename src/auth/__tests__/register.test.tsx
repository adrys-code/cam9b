import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { initI18n } from '@/i18n';
import RegisterScreen from '@/app/(auth)/register';
import { supabase } from '@/lib/supabase';

let mockParams: Record<string, string> = {};

jest.mock('@/lib/supabase', () => ({
  supabase: { auth: { signUp: jest.fn(), signInWithOAuth: jest.fn() } },
}));
jest.mock('@/lib/env', () => ({ env: { siteUrl: 'https://club.example' } }));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => mockParams,
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text } = require('react-native');
    return <Text testID={`link:${href}`}>{children}</Text>;
  },
}));

const signUp = supabase.auth.signUp as jest.Mock;

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
});

async function fillAccount() {
  await fireEvent.changeText(screen.getByLabelText('Nom i cognoms'), 'Ada Pujol');
  await fireEvent.changeText(screen.getByLabelText('Correu electrònic'), 'ada@b.cat');
  await fireEvent.changeText(screen.getByLabelText('Contrasenya'), 'abc12345');
}

describe('plain register', () => {
  it('creates an account without a membership request', async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
    await render(<RegisterScreen />);
    expect(screen.queryByLabelText('Telèfon')).toBeNull();
    await fillAccount();
    await fireEvent.press(screen.getByRole('button', { name: 'Crear compte' }));
    await waitFor(() => expect(signUp).toHaveBeenCalled());
    expect(signUp.mock.calls[0][0].options.data).not.toHaveProperty('join');
    expect(await screen.findByText(/T'hem enviat un correu/)).toBeTruthy();
  });
});

describe('join in one step (?join=1)', () => {
  beforeEach(() => {
    mockParams = { join: '1' };
  });

  async function fillJoin() {
    await fillAccount();
    await fireEvent.changeText(screen.getByLabelText('Telèfon'), ' 600 111 222 ');
    await fireEvent.changeText(screen.getByLabelText('Per què vols fer-te soci?'), ' Muntanya ');
  }

  it('sends the request fields with the sign-up and asks to confirm the email', async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: null }, error: null });
    await render(<RegisterScreen />);
    await fillJoin();
    await fireEvent.press(screen.getByRole('button', { name: 'Envia la sol·licitud' }));
    await waitFor(() => expect(signUp).toHaveBeenCalled());
    expect(signUp.mock.calls[0][0]).toMatchObject({
      email: 'ada@b.cat',
      password: 'abc12345',
      options: { data: { full_name: 'Ada Pujol', join: { phone: '600 111 222', motivation: 'Muntanya' } } },
    });
    // The club's form (ID, birth date, address) is personal data: never in the user metadata.
    expect(JSON.stringify(signUp.mock.calls[0][0].options.data)).not.toMatch(/id_document|birth|address|dni/i);
    expect(await screen.findByText(/Sol·licitud enviada/)).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('goes straight to the membership page when sign-up returns a session', async () => {
    signUp.mockResolvedValue({ data: { user: { identities: [{}] }, session: { user: {} } }, error: null });
    await render(<RegisterScreen />);
    await fillJoin();
    await fireEvent.press(screen.getByRole('button', { name: 'Envia la sol·licitud' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/membership'));
  });

  it('requires a valid phone', async () => {
    await render(<RegisterScreen />);
    await fillAccount();
    await fireEvent.changeText(screen.getByLabelText('Telèfon'), '12');
    await fireEvent.press(screen.getByRole('button', { name: 'Envia la sol·licitud' }));
    expect(await screen.findByText('Escriu un telèfon vàlid.')).toBeTruthy();
    expect(signUp).not.toHaveBeenCalled();
  });

  it('sends people who already have an account to log in and come back to the request', async () => {
    await render(<RegisterScreen />);
    expect(screen.getByTestId('link:/login?next=%2Fmembership')).toBeTruthy();
  });
});

describe('join with Google', () => {
  it('keeps the request fields for /membership before leaving for Google', async () => {
    mockParams = { join: '1' };
    const saved: Record<string, string> = {};
    (globalThis as { sessionStorage?: unknown }).sessionStorage = {
      getItem: (k: string) => saved[k] ?? null,
      setItem: (k: string, v: string) => void (saved[k] = v),
      removeItem: (k: string) => void delete saved[k],
    };
    (supabase.auth.signInWithOAuth as jest.Mock).mockResolvedValue({ data: {}, error: null });
    await render(<RegisterScreen />);
    await fireEvent.changeText(screen.getByLabelText('Telèfon'), '600111222');
    await fireEvent.press(screen.getByRole('button', { name: 'Continua amb Google' }));
    await waitFor(() =>
      expect(supabase.auth.signInWithOAuth).toHaveBeenCalledWith(
        expect.objectContaining({ options: expect.objectContaining({ redirectTo: expect.stringContaining('next=%2Fmembership') }) }),
      ),
    );
    expect(JSON.parse(saved['cam9b.joinDraft'])).toEqual({ phone: '600111222', motivation: '' });
    delete (globalThis as { sessionStorage?: unknown }).sessionStorage;
  });
});
