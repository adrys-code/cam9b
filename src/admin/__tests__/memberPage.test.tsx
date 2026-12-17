import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import MemberScreen from '@/app/admin/members/[id]';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { getMember, setMemberAvatar, updateMemberProfile, type AdminMember } from '@/membership/adminMember';
import { MembershipError, removeMember, setAdmin } from '@/membership/api';
import { getCatalogue, getMyFee, setFee } from '@/membership/fees';
import { getMemberForm, saveMemberLicence } from '@/membership/memberForm';
import { pickImage, removeAvatar, uploadAvatar } from '@/profile/avatar';

let mockParams: { id: string; year?: string } = { id: 'u1' };

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    usePathname: () => '/admin/members/u1',
    useLocalSearchParams: () => mockParams,
    router: { setParams: jest.fn(), push: jest.fn() },
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
      <Text {...rest} accessibilityHint={href}>
        {children}
      </Text>
    ),
  };
});
jest.mock('@/events/useNowYear', () => ({ useNowYear: () => 2026 }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 10) }));
jest.mock('@/membership/api', () => ({
  ...jest.requireActual('@/membership/api'),
  listPendingRequests: jest.fn(() => Promise.resolve([])),
  setAdmin: jest.fn(),
  removeMember: jest.fn(),
}));
jest.mock('@/membership/adminMember', () => ({
  getMember: jest.fn(),
  updateMemberProfile: jest.fn(),
  setMemberAvatar: jest.fn(),
}));
jest.mock('@/membership/fees', () => ({ ...jest.requireActual('@/membership/fees'), setFee: jest.fn(), getMyFee: jest.fn(), getCatalogue: jest.fn() }));
jest.mock('@/membership/memberForm', () => ({
  ...jest.requireActual('@/membership/memberForm'),
  getFormYear: jest.fn(() => Promise.resolve(2027)),
  getMemberForm: jest.fn(),
  saveMemberLicence: jest.fn(),
}));
jest.mock('@/profile/avatar', () => ({
  avatarUrl: (path: string | null) => (path ? `https://cdn.test/${path}` : null),
  pickImage: jest.fn(),
  uploadAvatar: jest.fn(),
  removeAvatar: jest.fn(),
}));

const anna: AdminMember = {
  id: 'u1',
  full_name: 'Anna Sòcia',
  email: 'anna@test.cat',
  phone: '600111222',
  avatar_path: null,
  language: 'ca',
  is_federated: true,
  licence_number: 'FEEC-1',
  licence_expires_on: '2026-12-31',
  role: 'member',
  fee_paid_on: '2026-01-10',
  fee_note: 'Bizum',
};

const annaForm = {
  first_name: 'Anna',
  last_name: 'Sòcia',
  id_document: '00000004G',
  birth_date: '1993-04-04',
  address: 'Carrer de Prova 4',
  whatsapp: false,
  consent_at: '2026-12-17T10:00:00Z',
  updated_at: '2026-12-17T10:00:00Z',
};

const mockedGet = getMember as jest.Mock;
const mockedUpdate = updateMemberProfile as jest.Mock;
const refreshProfile = jest.fn();

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { id: 'u1' };
  (setAdmin as jest.Mock).mockResolvedValue(undefined);
  (removeMember as jest.Mock).mockResolvedValue(undefined);
  (useAuth as jest.Mock).mockReturnValue({ profile: { id: 'admin' }, refreshProfile });
  mockedGet.mockResolvedValue(anna);
  mockedUpdate.mockResolvedValue(undefined);
  (setMemberAvatar as jest.Mock).mockResolvedValue(undefined);
  (setFee as jest.Mock).mockResolvedValue(undefined);
  (getMyFee as jest.Mock).mockResolvedValue({ year: 2027, paidOn: '2026-12-17', amountCents: 3000 });
  (getCatalogue as jest.Mock).mockResolvedValue({
    year: 2027,
    clubFeeCents: 3000,
    licences: { feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 }, fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 } },
  });
  (getMemberForm as jest.Mock).mockResolvedValue({ details: annaForm, licence: { year: 2027, federation: 'feec', code: 'A' } });
  (saveMemberLicence as jest.Mock).mockResolvedValue(undefined);
});

const openTab = async (name: string) => fireEvent.press(await screen.findByRole('tab', { name }));

it('looks like the member\'s own profile: photo, name, role chip, then Fitxa · Quota · Compte', async () => {
  await render(<MemberScreen />);
  expect(await screen.findByRole('header', { name: 'Anna Sòcia' })).toBeTruthy();
  expect(screen.getByText('Soci')).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Fitxa' }).props.accessibilityState).toMatchObject({ selected: true });
  expect(screen.getByRole('tab', { name: 'Quota' })).toBeTruthy();
  expect(screen.getByRole('tab', { name: 'Compte' })).toBeTruthy();
  // Fitxa: the same grid as the profile, with email and phone, and «Edita la fitxa»; no licence choice.
  expect(await screen.findByText('00000004G')).toBeTruthy();
  expect(screen.getByText('anna@test.cat')).toBeTruthy();
  expect(screen.getByText('600111222')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Edita la fitxa' })).toBeTruthy();
  expect(screen.queryByText('Llicència 2027')).toBeNull();
  // The federation card, as in the profile's Fitxa.
  expect(screen.getByText('Federat/da · llicència fins 2026-12-31')).toBeTruthy();
});

it('Quota: the year\'s licence, editable by the junta even once paid', async () => {
  await render(<MemberScreen />);
  await openTab('Quota');
  expect(await screen.findByText('Llicència 2027')).toBeTruthy();
  expect(screen.getByText('Quota 2027 pagada')).toBeTruthy();
  await fireEvent.press(screen.getByRole('radio', { name: 'B · 110,90 €' }));
  await waitFor(() => expect(saveMemberLicence).toHaveBeenCalledWith('u1', 2027, { federation: 'feec', code: 'B' }));
});

it('Compte: the account data and the role, editable by the admin', async () => {
  await render(<MemberScreen />);
  expect(mockedGet).toHaveBeenCalledWith('u1', 2026);
  await openTab('Compte');
  expect(screen.getByText("El correu d'accés no es pot canviar des d'aquí.")).toBeTruthy();
  expect(screen.getByDisplayValue('Anna Sòcia')).toBeTruthy();
  expect(screen.getByDisplayValue('600111222')).toBeTruthy();
  expect(screen.getByDisplayValue('FEEC-1')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Soci/a' }).props.accessibilityState).toMatchObject({ checked: true });
  // The members tab stays selected on a member's page; the back link goes to the list.
  expect(screen.getByTestId('admin-tab-members').props['aria-selected']).toBe(true);
  expect(screen.getByText('← Usuaris i socis').props.href ?? screen.getByText('← Usuaris i socis').props.accessibilityHint).toBe('/admin/members');
});

it('saves the edited fields through the admin RPC', async () => {
  await render(<MemberScreen />);
  await openTab('Compte');
  await fireEvent.changeText(await screen.findByDisplayValue('Anna Sòcia'), 'Anna Puig');
  await fireEvent.changeText(screen.getByDisplayValue('600111222'), '+34 699 000 111');
  await fireEvent.press(screen.getByRole('radio', { name: 'Castellano' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() =>
    expect(mockedUpdate).toHaveBeenCalledWith(
      'u1',
      {
        fullName: 'Anna Puig',
        phone: '+34 699 000 111',
        language: 'es',
        isFederated: true,
        licenceNumber: 'FEEC-1',
        licenceExpiresOn: '2026-12-31',
      },
      'member',
    ),
  );
  expect(await screen.findByText('Desat')).toBeTruthy();
  // Reloaded from the database after saving.
  expect(mockedGet).toHaveBeenCalledTimes(2);
});

it.each(['user', 'member', 'admin'] as const)('has no role buttons for a %s: the role is the selector of the form, the same for everyone', async (role) => {
  mockedGet.mockResolvedValue({ ...anna, role });
  await render(<MemberScreen />);
  await openTab('Compte');
  await screen.findByDisplayValue('Anna Sòcia');
  expect(screen.queryByRole('button', { name: /^(Fes soci|Fer admin|Treure admin|Treure de soci)$/ })).toBeNull();
  expect(screen.getByRole('radio', { name: 'Usuari registrat' })).toBeTruthy();
});

it('changes the role', async () => {
  await render(<MemberScreen />);
  await openTab('Compte');
  await screen.findByDisplayValue('Anna Sòcia');
  await fireEvent.press(screen.getByRole('radio', { name: 'Administrador/a' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(mockedUpdate).toHaveBeenCalledWith('u1', expect.objectContaining({ fullName: 'Anna Sòcia' }), 'admin'));
});

it('shows validation errors and does not save', async () => {
  await render(<MemberScreen />);
  await openTab('Compte');
  await fireEvent.changeText(await screen.findByDisplayValue('Anna Sòcia'), '  ');
  await fireEvent.changeText(screen.getByDisplayValue('600111222'), 'abc');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  expect(await screen.findByText('Escriu el teu nom.')).toBeTruthy();
  expect(screen.getByText('Escriu un telèfon vàlid.')).toBeTruthy();
  expect(mockedUpdate).not.toHaveBeenCalled();
});

it('explains a refused change, e.g. the last admin', async () => {
  mockedGet.mockResolvedValue({ ...anna, id: 'admin', role: 'admin' });
  mockedUpdate.mockRejectedValue(new MembershipError('admin.errors.lastAdmin'));
  await render(<MemberScreen />);
  await openTab('Compte');
  await screen.findByDisplayValue('Anna Sòcia');
  await fireEvent.press(screen.getByRole('radio', { name: 'Soci/a' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  expect(await screen.findByText("No pots treure l'últim administrador.")).toBeTruthy();
});

it('refreshes the own profile when the admin edits themselves', async () => {
  mockedGet.mockResolvedValue({ ...anna, id: 'admin', role: 'admin' });
  await render(<MemberScreen />);
  await openTab('Compte');
  await screen.findByDisplayValue('Anna Sòcia');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(refreshProfile).toHaveBeenCalled());
});

it('uploads a new photo into the member\'s folder and stores it on their profile', async () => {
  (pickImage as jest.Mock).mockResolvedValue('file:///photo.jpg');
  (uploadAvatar as jest.Mock).mockResolvedValue('u1/avatar.jpg');
  await render(<MemberScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Canvia la foto' }));
  await waitFor(() => expect(setMemberAvatar).toHaveBeenCalledWith('u1', 'u1/avatar.jpg'));
  expect(uploadAvatar).toHaveBeenCalledWith('u1', 'file:///photo.jpg');
});

it('removes the member\'s photo', async () => {
  mockedGet.mockResolvedValue({ ...anna, avatar_path: 'u1/avatar.jpg' });
  await render(<MemberScreen />);
  expect(await screen.findByTestId('profile-avatar')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Treure la foto' }));
  await waitFor(() => expect(setMemberAvatar).toHaveBeenCalledWith('u1', null));
  expect(removeAvatar).toHaveBeenCalledWith('u1/avatar.jpg');
});

it('tells a non-admin they are not allowed (the RPC refuses)', async () => {
  mockedGet.mockRejectedValue(new MembershipError('admin.errors.notAuthorized'));
  await render(<MemberScreen />);
  expect(await screen.findByText('No tens permís per fer això.')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Desa' })).toBeNull();
});

it('says so when the member does not exist', async () => {
  mockedGet.mockResolvedValue(null);
  await render(<MemberScreen />);
  expect(await screen.findByText('No hem trobat aquest soci.')).toBeTruthy();
});

