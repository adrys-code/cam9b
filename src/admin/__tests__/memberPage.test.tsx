import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import MemberScreen from '@/app/admin/members/[id]';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { getMember, setMemberAvatar, setRole, updateMemberProfile, type AdminMember } from '@/membership/adminMember';
import { MembershipError, removeMember, setAdmin } from '@/membership/api';
import { setFee } from '@/membership/fees';
import { pickImage, removeAvatar, uploadAvatar } from '@/profile/avatar';
import { confirm } from '@/ui/confirm';

let mockParams: { id: string; year?: string } = { id: 'u1' };

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    usePathname: () => '/admin/members/u1',
    useLocalSearchParams: () => mockParams,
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
jest.mock('@/ui/confirm', () => ({ confirm: jest.fn() }));
jest.mock('@/membership/adminMember', () => ({
  getMember: jest.fn(),
  updateMemberProfile: jest.fn(),
  setMemberAvatar: jest.fn(),
  setRole: jest.fn(),
}));
jest.mock('@/membership/fees', () => ({ ...jest.requireActual('@/membership/fees'), setFee: jest.fn() }));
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
});

it('loads the member: photo, name, contact, licence, role, fee and the filled form', async () => {
  await render(<MemberScreen />);
  expect(await screen.findByText('anna@test.cat')).toBeTruthy();
  expect(mockedGet).toHaveBeenCalledWith('u1', 2026);
  expect(screen.getByRole('header', { name: 'Anna Sòcia' })).toBeTruthy();
  expect(screen.getByText("El correu d'accés no es pot canviar des d'aquí.")).toBeTruthy();
  expect(screen.getByText('600111222')).toBeTruthy();
  expect(screen.getByText('Federat/da · llicència fins 2026-12-31')).toBeTruthy();
  expect(screen.getByText('Quota 2026: pagada')).toBeTruthy();
  expect(screen.getByText('Pagada el 2026-01-10 · Bizum')).toBeTruthy();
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

it('changes the role', async () => {
  await render(<MemberScreen />);
  await screen.findByDisplayValue('Anna Sòcia');
  await fireEvent.press(screen.getByRole('radio', { name: 'Administrador/a' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(mockedUpdate).toHaveBeenCalledWith('u1', expect.objectContaining({ fullName: 'Anna Sòcia' }), 'admin'));
});

it('shows validation errors and does not save', async () => {
  await render(<MemberScreen />);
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
  await screen.findByDisplayValue('Anna Sòcia');
  await fireEvent.press(screen.getByRole('radio', { name: 'Soci/a' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  expect(await screen.findByText("No pots treure l'últim administrador.")).toBeTruthy();
});

it('refreshes the own profile when the admin edits themselves', async () => {
  mockedGet.mockResolvedValue({ ...anna, id: 'admin', role: 'admin' });
  await render(<MemberScreen />);
  await screen.findByDisplayValue('Anna Sòcia');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(refreshProfile).toHaveBeenCalled());
});

it('marks this year\'s fee as unpaid', async () => {
  await render(<MemberScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Desmarcar' }));
  await waitFor(() => expect(setFee).toHaveBeenCalledWith('u1', 2026, false));
});

it('hides the fee for plain users (only members pay)', async () => {
  mockedGet.mockResolvedValue({ ...anna, role: 'user', fee_paid_on: null, fee_note: null });
  await render(<MemberScreen />);
  await screen.findByDisplayValue('Anna Sòcia');
  expect(screen.queryByText(/Quota 2026/)).toBeNull();
});

it('makes a plain user a soci from their page, after confirming', async () => {
  mockedGet.mockResolvedValue({ ...anna, role: 'user', fee_paid_on: null, fee_note: null });
  (confirm as jest.Mock).mockResolvedValue(true);
  (setRole as jest.Mock).mockResolvedValue(undefined);
  await render(<MemberScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Fes soci' }));
  await waitFor(() => expect(setRole).toHaveBeenCalledWith('u1', 'member'));
  expect(confirm).toHaveBeenCalled();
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
  expect(await screen.findByTestId('member-photo')).toBeTruthy();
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

it('uses the fee year passed by the list', async () => {
  mockParams = { id: 'u1', year: '2027' };
  mockedGet.mockResolvedValue({ ...anna, fee_paid_on: null, fee_note: null });
  await render(<MemberScreen />);
  expect(await screen.findByText('Quota 2027: pendent')).toBeTruthy();
  expect(mockedGet).toHaveBeenCalledWith('u1', 2027);
});

it('marks the fee as paid with a date and a note', async () => {
  // The form defaults to today's date from the real clock: pin it so the test does not depend on the day it runs.
  const now = jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 14, 10));
  mockedGet.mockResolvedValue({ ...anna, fee_paid_on: null, fee_note: null });
  await render(<MemberScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Marcar pagada' }));
  await fireEvent.changeText(screen.getByLabelText('Nota (opcional)'), 'Bizum');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa el pagament' }));
  await waitFor(() => expect(setFee).toHaveBeenCalledWith('u1', 2026, true, { paidOn: '2026-12-14', note: 'Bizum' }));
  now.mockRestore();
});

it('makes a member admin and back', async () => {
  await render(<MemberScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Fer admin' }));
  await waitFor(() => expect(setAdmin).toHaveBeenCalledWith('u1', true));
});

it('explains the last-admin refusal of "remove admin"', async () => {
  mockedGet.mockResolvedValue({ ...anna, id: 'admin', role: 'admin' });
  (setAdmin as jest.Mock).mockRejectedValue(new MembershipError('admin.errors.lastAdmin'));
  await render(<MemberScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Treure admin' }));
  expect(await screen.findByText("No pots treure l'últim administrador.")).toBeTruthy();
  // An admin cannot remove themselves from the club here.
  expect(screen.queryByRole('button', { name: 'Treure de soci' })).toBeNull();
});

it('removes the member from the club after confirming', async () => {
  (confirm as jest.Mock).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  await render(<MemberScreen />);
  const remove = await screen.findByRole('button', { name: 'Treure de soci' });
  await fireEvent.press(remove);
  expect(confirm).toHaveBeenCalledWith('Segur que vols treure Anna Sòcia de soci?');
  expect(removeMember).not.toHaveBeenCalled();
  await fireEvent.press(remove);
  await waitFor(() => expect(removeMember).toHaveBeenCalledWith('u1'));
});
