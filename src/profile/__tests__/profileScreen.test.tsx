import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import ProfileScreen from '@/app/(private)/profile';
import { useAuth } from '@/auth/AuthProvider';
import { getMyLatestRequest } from '@/membership/api';
import { initI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';
import { getMyFee, getOpenFeeYear } from '@/membership/fees';
import { getMemberForm, saveMemberDetails, saveMemberForm, saveMemberLicence, type StoredMemberForm } from '@/membership/memberForm';
import { createCheckout, getOnlinePayment, openCheckout, type FeeQuote } from '@/membership/onlinePayment';
import { pickImage, uploadAvatar } from '@/profile/avatar';

let mockParams: Record<string, string> = {};

jest.mock('@/lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/membership/api', () => ({ ...jest.requireActual('@/membership/api'), getMyLatestRequest: jest.fn(() => Promise.resolve(null)) }));
jest.mock('@/shop/MyOrders', () => ({ MyOrders: () => { const { Text } = require('react-native'); return <Text>my-orders-pane</Text>; } }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 17, 10) }));
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    usePathname: () => '/profile',
    useLocalSearchParams: () => mockParams,
    router: { push: jest.fn(), replace: jest.fn(), setParams: jest.fn() },
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
      <Text {...rest} accessibilityHint={href}>
        {children}
      </Text>
    ),
  };
});
jest.mock('@/membership/fees', () => ({
  ...jest.requireActual('@/membership/fees'),
  getMyFee: jest.fn(),
  getOpenFeeYear: jest.fn(),
  // 2027 as Tresoreria has it: club quota and licence prices.
  getCatalogue: jest.fn((year: number) =>
    Promise.resolve({
      year,
      clubFeeCents: 3000,
      licences: { feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 }, fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 } },
    }),
  ),
}));
jest.mock('@/membership/onlinePayment', () => ({ getOnlinePayment: jest.fn(), createCheckout: jest.fn(), openCheckout: jest.fn() }));
jest.mock('@/membership/memberForm', () => ({
  ...jest.requireActual('@/membership/memberForm'),
  getMemberForm: jest.fn(),
  saveMemberForm: jest.fn(),
  saveMemberDetails: jest.fn(),
  saveMemberLicence: jest.fn(),
  getFormYear: jest.fn(() => Promise.resolve(2027)),
}));
jest.mock('@/profile/avatar', () => ({
  avatarUrl: (path: string | null, v?: string) => (path ? `https://cdn.test/${path}${v ? `?v=${v}` : ''}` : null),
  pickImage: jest.fn(),
  uploadAvatar: jest.fn(),
  removeAvatar: jest.fn(),
}));

const baseProfile = {
  id: 'u1',
  full_name: 'Ada Prova',
  phone: '600111222',
  avatar_path: null,
  language: 'ca',
  is_federated: false,
  push_enabled: true,
  admin_push_enabled: true,
  admin_email_enabled: false,
  licence_number: null,
  licence_expires_on: null,
  role: 'member',
  created_at: '2026-12-14T00:00:00Z',
};

const form: StoredMemberForm = {
  details: {
    first_name: 'Ada',
    last_name: 'Prova',
    id_document: '00000001R',
    birth_date: '1990-05-04',
    address: 'Carrer Fals 1, 08000 Barcelona',
    whatsapp: true,
    consent_at: '2026-12-10T10:00:00Z',
    updated_at: '2026-12-10T10:00:00Z',
  },
  licence: { year: 2027, federation: 'feec', code: 'B' },
};

const payable: FeeQuote = {
  status: 'payable',
  year: 2027,
  lines: [
    { key: 'club', label: 'Quota CAM 9B 2027', cents: 3000 },
    { key: 'licence', label: 'Llicència FEEC B 2027', cents: 8090 },
  ],
  totalCents: 11090,
  breakdown: { clubCents: 3000, licenceCents: 8090, handlingCents: 0, federation: 'feec', code: 'B' },
};

const update = jest.fn();
const eq = jest.fn();
const refreshProfile = jest.fn();
const signOut = jest.fn();

function signIn(role: 'user' | 'member' | 'admin', profile: Partial<typeof baseProfile> = {}) {
  (useAuth as jest.Mock).mockReturnValue({
    profile: { ...baseProfile, role, ...profile },
    role,
    session: { user: { email: 'ada@test.cat' } },
    refreshProfile,
    signOut,
  });
}

const tabNames = () => screen.getAllByRole('tab').map((t) => t.props.accessibilityLabel);
const selectedTab = () => screen.getByRole('tab', { selected: true }).props.accessibilityLabel;

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  eq.mockResolvedValue({ error: null });
  update.mockReturnValue({ eq });
  (supabase.from as jest.Mock).mockReturnValue({ update });
  (getOpenFeeYear as jest.Mock).mockResolvedValue(2027);
  (getMyFee as jest.Mock).mockResolvedValue({ year: 2027, paidOn: null, amountCents: null });
  (getOnlinePayment as jest.Mock).mockResolvedValue(payable);
  (getMemberForm as jest.Mock).mockResolvedValue(form);
  (saveMemberForm as jest.Mock).mockResolvedValue(undefined);
  (saveMemberDetails as jest.Mock).mockResolvedValue(undefined);
  (saveMemberLicence as jest.Mock).mockResolvedValue(undefined);
  refreshProfile.mockResolvedValue(undefined);
  signOut.mockResolvedValue(undefined);
});

it('soci: name, role chip, fee summary with «Pagar <total>» at the top, and the club form in Fitxa', async () => {
  signIn('member');
  await render(<ProfileScreen />);
  expect(screen.getByRole('header', { name: 'Ada Prova' })).toBeTruthy();
  expect(screen.getByText('Soci')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Quota 2027 pendent')).toBeTruthy());
  await waitFor(() => expect(screen.getByRole('button', { name: 'Pagar 110,90 €' })).toBeTruthy());
  // jest-expo runs as iOS: no push switch there, so no Avisos tab for a soci.
  expect(tabNames()).toEqual(['Fitxa', 'Quota', 'Comandes', 'Compte']);
  expect(selectedTab()).toBe('Fitxa');
  // The form as a grid, with the phone and email (edited only here).
  await waitFor(() => expect(screen.getByText('00000001R')).toBeTruthy());
  expect(screen.getByText('600111222')).toBeTruthy();
  expect(screen.getByText('ada@test.cat')).toBeTruthy();
  // The Fitxa keeps «Edita la fitxa» but no licence: that lives in Quota.
  expect(screen.getByRole('button', { name: 'Edita la fitxa' })).toBeTruthy();
  expect(screen.queryByText('Llicència 2027')).toBeNull();
  // No second name/phone form, and no Admin button.
  expect(screen.queryByText('Nom i cognoms')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Admin' })).toBeNull();
  // The top pay button opens the payment page.
  (createCheckout as jest.Mock).mockResolvedValue('https://checkout.test/c');
  await fireEvent.press(screen.getByRole('button', { name: 'Pagar 110,90 €' }));
  await waitFor(() => expect(openCheckout).toHaveBeenCalledWith('https://checkout.test/c'));
});

it('soci: edits and saves the club form from the Fitxa tab (personal data only)', async () => {
  signIn('member');
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Edita la fitxa' }));
  // The full editor, filled from what is stored.
  expect(screen.getByDisplayValue('00000001R')).toBeTruthy();
  await fireEvent.changeText(screen.getByDisplayValue('600111222'), '600999888');
  // The licence is chosen in Quota, not here.
  expect(screen.queryByText(/Et vols federar/)).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Desa la fitxa' }));
  // Only the personal data: the licence is left as it is.
  await waitFor(() => expect(saveMemberDetails).toHaveBeenCalled());
  expect(saveMemberForm).not.toHaveBeenCalled();
  expect((saveMemberDetails as jest.Mock).mock.calls[0][0]).toBe('u1');
  expect((saveMemberDetails as jest.Mock).mock.calls[0][1]).toMatchObject({ phone: '600999888', idDocument: '00000001R' });
  await waitFor(() => expect(refreshProfile).toHaveBeenCalled());
  // Back to the summary.
  await waitFor(() => expect(screen.getByRole('button', { name: 'Edita la fitxa' })).toBeTruthy());
});

it('switches tabs, keeps the choice in the URL, and Quota shows the full fee card', async () => {
  signIn('member');
  await render(<ProfileScreen />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Quota' }));
  expect(router.setParams).toHaveBeenCalledWith({ tab: 'quota' });
  expect(selectedTab()).toBe('Quota');
  await waitFor(() => expect(screen.getByText('Llicència FEEC B 2027')).toBeTruthy());
  expect(screen.getByText('Pagar online')).toBeTruthy();
  // The year's licence is chosen here while unpaid.
  await waitFor(() => expect(screen.getByText('Llicència 2027')).toBeTruthy());
  expect(screen.getByRole('radio', { name: 'B · 110,90 €' }).props.accessibilityState).toMatchObject({ checked: true });
  await fireEvent.press(screen.getByRole('radio', { name: 'C · 165,20 €' }));
  await waitFor(() => expect(saveMemberLicence).toHaveBeenCalledWith('u1', 2027, { federation: 'feec', code: 'C' }));
  expect(screen.queryByText('00000001R')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Compte' }));
  expect(screen.getByRole('button', { name: 'Tancar sessió' })).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Castellano' })).toBeTruthy();
});

it('?tab= opens that tab', async () => {
  signIn('member');
  mockParams = { tab: 'compte' };
  await render(<ProfileScreen />);
  expect(selectedTab()).toBe('Compte');
});

it('?tab= with a tab this person does not have falls back to Fitxa', async () => {
  signIn('user');
  mockParams = { tab: 'quota' };
  await render(<ProfileScreen />);
  expect(selectedTab()).toBe('Fitxa');
});

it('back from the payment page (?pagament=ok) opens Quota with the confirming notice', async () => {
  signIn('member');
  mockParams = { pagament: 'ok' };
  await render(<ProfileScreen />);
  expect(selectedTab()).toBe('Quota');
  await waitFor(() => expect(screen.getByText(/Estem confirmant el pagament/)).toBeTruthy());
  // No second pay button, neither in the card nor at the top.
  expect(screen.queryByText('Pagar online')).toBeNull();
  expect(screen.queryByRole('button', { name: /^Pagar / })).toBeNull();
  // One load for both places.
  expect(getOnlinePayment).toHaveBeenCalledTimes(1);
});

it('back from a cancelled payment opens Quota with its notice', async () => {
  signIn('member');
  mockParams = { pagament: 'cancel' };
  await render(<ProfileScreen />);
  expect(selectedTab()).toBe('Quota');
  await waitFor(() => expect(screen.getByText("Has cancel·lat el pagament. No s'ha cobrat res.")).toBeTruthy());
});

it('paid: «Quota 2027 pagada» and no pay button at the top', async () => {
  signIn('member');
  (getMyFee as jest.Mock).mockResolvedValue({ year: 2027, paidOn: '2027-01-04', amountCents: null });
  (getOnlinePayment as jest.Mock).mockResolvedValue({ status: 'paid', year: 2027 });
  await render(<ProfileScreen />);
  await waitFor(() => expect(screen.getByText('Quota 2027 pagada')).toBeTruthy());
  expect(screen.queryByRole('button', { name: /^Pagar / })).toBeNull();
});

it('admin: Soci + Admin chips, the Avisos tab with the admin toggles, and no Admin button', async () => {
  signIn('admin');
  await render(<ProfileScreen />);
  expect(screen.getByText('Soci')).toBeTruthy();
  expect(screen.getByText('Admin')).toBeTruthy();
  expect(tabNames()).toEqual(['Fitxa', 'Quota', 'Comandes', 'Avisos', 'Compte']);
  await fireEvent.press(screen.getByRole('tab', { name: 'Avisos' }));
  const email = screen.getByLabelText("Correus d'administració");
  await fireEvent(email, 'valueChange', true);
  await waitFor(() => expect(update).toHaveBeenCalledWith({ admin_email_enabled: true }));
  expect(eq).toHaveBeenCalledWith('id', 'u1');
  expect(screen.queryByRole('button', { name: 'Admin' })).toBeNull();
});

it('user: «Usuari», «Fer-me soci», no fee, and the same club Fitxa as a soci', async () => {
  signIn('user');
  await render(<ProfileScreen />);
  expect(screen.getByText('Usuari')).toBeTruthy();
  expect(tabNames()).toEqual(['Fitxa', 'Comandes', 'Compte']);
  expect(getMyFee).not.toHaveBeenCalled();
  expect(getOnlinePayment).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByRole('button', { name: 'Fer-me soci' }));
  expect(router.push).toHaveBeenCalledWith('/membership');
  // The club's form, as for socis: the grid and «Edita la fitxa», not a separate name/phone form.
  await waitFor(() => expect(screen.getByText('00000001R')).toBeTruthy());
  expect(screen.getByRole('button', { name: 'Edita la fitxa' })).toBeTruthy();
  expect(screen.queryByText('Les teves dades')).toBeNull();
  expect(screen.queryByDisplayValue('Ada Prova')).toBeNull();
  // The federation card stays, as in a soci's Fitxa.
  expect(screen.getByText('Llicència federativa')).toBeTruthy();
});

it('user with a request sent: no «Fer-me soci», a «Sol·licitud enviada» chip instead', async () => {
  signIn('user');
  (getMyLatestRequest as jest.Mock).mockResolvedValueOnce({ id: 'r1', status: 'pending' });
  await render(<ProfileScreen />);
  expect(await screen.findByText('Sol·licitud enviada')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Fer-me soci' })).toBeNull();
});

it('user without a form yet: asked to fill it in, from the same Fitxa', async () => {
  signIn('user');
  (getMemberForm as jest.Mock).mockResolvedValue({ details: null, licence: null });
  await render(<ProfileScreen />);
  expect(await screen.findByRole('button', { name: 'Omple la fitxa' })).toBeTruthy();
});

it('Compte: changes the photo (also from the avatar at the top), the language, and signs out', async () => {
  signIn('member');
  (pickImage as jest.Mock).mockResolvedValue('file:///photo.jpg');
  (uploadAvatar as jest.Mock).mockResolvedValue('u1/new.jpg');
  await render(<ProfileScreen />);
  await fireEvent.press(screen.getByTestId('profile-avatar'));
  await waitFor(() => expect(update).toHaveBeenCalledWith({ avatar_path: 'u1/new.jpg' }));
  await fireEvent.press(screen.getByRole('tab', { name: 'Compte' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Castellano' }));
  await waitFor(() => expect(update).toHaveBeenCalledWith({ language: 'es' }));
  await initI18n('ca');
  await fireEvent.press(screen.getByRole('button', { name: /Tancar sessió|Cerrar sesión/ }));
  await waitFor(() => expect(signOut).toHaveBeenCalled());
  expect(router.replace).toHaveBeenCalledWith('/');
});


it('soci without a form yet: the Fitxa tab asks to fill it and opens the editor', async () => {
  signIn('member');
  (getMemberForm as jest.Mock).mockResolvedValue({ details: null, licence: null });
  await render(<ProfileScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Omple la fitxa' }));
  expect(screen.getByRole('button', { name: 'Desa la fitxa' })).toBeTruthy();
  // Name and phone come from the profile for a first fill.
  expect(screen.getByDisplayValue('600111222')).toBeTruthy();
});

it('no year open in Tresoreria: no fee at the top and no Quota tab', async () => {
  signIn('member');
  (getOpenFeeYear as jest.Mock).mockResolvedValue(null);
  await render(<ProfileScreen />);
  await waitFor(() => expect(getOpenFeeYear).toHaveBeenCalled());
  await waitFor(() => expect(tabNames()).toEqual(['Fitxa', 'Comandes', 'Compte']));
  expect(screen.queryByTestId('fee-summary')).toBeNull();
});

it.each(['member', 'user'] as const)('%s: edits the licence number and its expiry in Fitxa', async (role) => {
  signIn(role);
  await render(<ProfileScreen />);
  expect(await screen.findByText('Llicència federativa')).toBeTruthy();
  await fireEvent(screen.getByLabelText('Estic federat/da'), 'valueChange', true);
  await fireEvent.changeText(screen.getByLabelText('Número de llicència'), 'FEEC-77');
  await fireEvent.press(screen.getByLabelText('Caducitat de la llicència'));
  await fireEvent.press(screen.getByLabelText('dijous, 31 de desembre del 2026'));
  const saves = screen.getAllByRole('button', { name: 'Desa' });
  await fireEvent.press(saves[saves.length - 1]);
  await waitFor(() =>
    expect(update).toHaveBeenCalledWith({ is_federated: true, licence_number: 'FEEC-77', licence_expires_on: '2026-12-31' }),
  );
  expect(refreshProfile).toHaveBeenCalled();
});

it('«Comandes» shows the person\'s Botiga orders', async () => {
  signIn('user');
  await render(<ProfileScreen />);
  expect(screen.queryByText('my-orders-pane')).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name: 'Comandes' }));
  expect(screen.getByText('my-orders-pane')).toBeTruthy();
});
