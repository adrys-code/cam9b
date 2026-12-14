import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { Alert, type AlertButton } from 'react-native';

import MembersScreen from '@/app/admin/members';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { removeMember, setAdmin } from '@/membership/api';
import { listFeeYears, listMembersWithFees, setFee, setFeeYear, type MemberWithFee } from '@/membership/fees';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
// members.tsx renders the admin tab bar (expo-router Link + usePathname).
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    usePathname: () => '/admin/members',
    Link: ({ href, children, asChild: _asChild, ...rest }: { href: string; children: React.ReactNode; asChild?: boolean }) => (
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
  removeMember: jest.fn(),
  setAdmin: jest.fn(),
  // AdminTabs counts the waiting requests.
  listPendingRequests: jest.fn(() => Promise.resolve([])),
}));
jest.mock('@/membership/fees', () => ({
  ...jest.requireActual('@/membership/fees'),
  listMembersWithFees: jest.fn(),
  listFeeYears: jest.fn(),
  setFee: jest.fn(),
  setFeeYear: jest.fn(),
}));

const mockedList = listMembersWithFees as jest.Mock;
const mockedYears = listFeeYears as jest.Mock;

function member(over: Partial<MemberWithFee>): MemberWithFee {
  return {
    id: 'u1',
    full_name: 'Anna Sòcia',
    email: 'anna@test.cat',
    phone: '600111222',
    avatar_path: null,
    is_federated: true,
    licence_expires_on: '2026-12-31',
    role: 'member',
    fee_paid_on: null,
    fee_note: null,
    ...over,
  };
}

const anna = member({ fee_paid_on: '2026-01-10', fee_note: 'Bizum' });
const bernat = member({ id: 'u2', full_name: 'Bernat Soci', email: 'bernat@test.cat', phone: null, is_federated: false, licence_expires_on: null });

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ profile: { id: 'admin' }, refreshProfile: jest.fn() });
  mockedList.mockResolvedValue([anna, bernat]);
  mockedYears.mockResolvedValue([{ year: 2026, amountCents: 4000 }]);
  (setFee as jest.Mock).mockResolvedValue(undefined);
  (setFeeYear as jest.Mock).mockResolvedValue(undefined);
  (setAdmin as jest.Mock).mockResolvedValue(undefined);
  (removeMember as jest.Mock).mockResolvedValue(undefined);
});

it('shows each member as a profile card with contact, licence and the fee of the current year', async () => {
  await render(<MembersScreen />);
  expect(await screen.findByText('anna@test.cat')).toBeTruthy();
  expect(screen.getByText('600111222')).toBeTruthy();
  expect(screen.getByText('bernat@test.cat')).toBeTruthy();
  expect(screen.getByText('Federat/da · llicència fins 2026-12-31')).toBeTruthy();
  expect(screen.getByText('No federat/da')).toBeTruthy();
  expect(screen.getByTestId('fee-chip-u1').props.children).toBe('Quota 2026: pagada');
  expect(screen.getByTestId('fee-chip-u2').props.children).toBe('Quota 2026: pendent');
  expect(screen.getByText('Pagada el 2026-01-10 · Bizum')).toBeTruthy();
  expect(screen.getByText('1 de 2 pagades')).toBeTruthy();
  expect(screen.getByText('Quota 2026: 40 €')).toBeTruthy();
  expect(mockedList).toHaveBeenCalledWith(2026);
});

it('badges each member with their role', async () => {
  mockedList.mockResolvedValue([member({ role: 'admin' }), bernat]);
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  expect(screen.getByTestId('role-badge-u1').props.children).toBe('Admin');
  expect(screen.getByTestId('role-badge-u2').props.children).toBe('Soci');
  expect(screen.getByRole('button', { name: 'Treure admin' })).toBeTruthy();
});

it('links each card to the member page to view and edit them', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  expect(screen.getAllByLabelText('Veure / editar')).toHaveLength(2);
  expect(screen.getAllByHintText('/admin/members/u1').length).toBeGreaterThan(0);
  expect(screen.getAllByHintText('/admin/members/u2').length).toBeGreaterThan(0);
});

it('searches members by name or email, ignoring accents and case', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent.changeText(screen.getByLabelText('Cerca'), 'socia');
  expect(screen.getByText('Anna Sòcia')).toBeTruthy();
  expect(screen.queryByText('Bernat Soci')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Cerca'), 'BERNAT@');
  expect(screen.queryByText('Anna Sòcia')).toBeNull();
  expect(screen.getByText('Bernat Soci')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Cerca'), 'ningú');
  expect(screen.getByText('No hi ha socis per mostrar.')).toBeTruthy();
  // The count is always over the whole year.
  expect(screen.getByText('1 de 2 pagades')).toBeTruthy();
});

it('asks before removing a member', async () => {
  let answer = 0;
  const spy = jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons?: AlertButton[]) => buttons?.[answer]?.onPress?.());
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Treure de soci' })[0]);
  expect(spy).toHaveBeenCalledWith('', 'Segur que vols treure Anna Sòcia de soci?', expect.any(Array));
  expect(removeMember).not.toHaveBeenCalled();
  answer = 1;
  await fireEvent.press(screen.getAllByRole('button', { name: 'Treure de soci' })[1]);
  await waitFor(() => expect(removeMember).toHaveBeenCalledWith('u2'));
  spy.mockRestore();
});

it('keeps the role actions', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent.press(screen.getAllByRole('button', { name: 'Fer admin' })[0]);
  await waitFor(() => expect(setAdmin).toHaveBeenCalledWith('u1', true));
});

it('queries the chosen year', async () => {
  mockedYears.mockResolvedValue([
    { year: 2025, amountCents: 3500 },
    { year: 2026, amountCents: 4000 },
  ]);
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent.press(screen.getByRole('radio', { name: '2025' }));
  await waitFor(() => expect(mockedList).toHaveBeenLastCalledWith(2025));
  expect(await screen.findByText('Quota 2025: 35 €')).toBeTruthy();
});

it('opens next year by setting its amount', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent.press(screen.getByRole('button', { name: 'Obrir 2027' }));
  await waitFor(() => expect(mockedList).toHaveBeenLastCalledWith(2027));
  await fireEvent.changeText(screen.getByLabelText('Import (€)'), '45');
  await fireEvent.press(screen.getByRole('button', { name: "Desa l'import" }));
  await waitFor(() => expect(setFeeYear).toHaveBeenCalledWith(2027, 4500));
});

it('rejects an invalid amount', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent.press(screen.getByRole('button', { name: "Canvia l'import" }));
  await fireEvent.changeText(screen.getByLabelText('Import (€)'), 'molt');
  await fireEvent.press(screen.getByRole('button', { name: "Desa l'import" }));
  expect(await screen.findByText('Escriu un import vàlid en euros.')).toBeTruthy();
  expect(setFeeYear).not.toHaveBeenCalled();
});

it('filters to pending members only', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent(screen.getByLabelText('Només pendents'), 'valueChange', true);
  expect(screen.queryByText('Anna Sòcia')).toBeNull();
  expect(screen.getByText('Bernat Soci')).toBeTruthy();
  expect(screen.getByText('1 de 2 pagades')).toBeTruthy();
});

it('says so when nobody is pending', async () => {
  mockedList.mockResolvedValue([anna]);
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent(screen.getByLabelText('Només pendents'), 'valueChange', true);
  expect(screen.getByText('No hi ha socis per mostrar.')).toBeTruthy();
});

it('marks a fee as paid with date and note', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Bernat Soci');
  await fireEvent.press(screen.getByRole('button', { name: 'Marcar pagada' }));
  // Defaults to today (pinned to 14 Dec 2026); pick another day in the calendar.
  expect(screen.getByText('dl., 14 de des. 2026')).toBeTruthy();
  await fireEvent.press(screen.getByLabelText('Data de pagament'));
  await fireEvent.press(screen.getByLabelText('dimecres, 2 de desembre del 2026'));
  await fireEvent.changeText(screen.getByLabelText('Nota (opcional)'), 'Efectiu');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa el pagament' }));
  await waitFor(() => expect(setFee).toHaveBeenCalledWith('u2', 2026, true, { paidOn: '2026-12-02', note: 'Efectiu' }));
  expect(mockedList).toHaveBeenCalledTimes(2);
});

it('unmarks a paid fee', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent.press(screen.getByRole('button', { name: 'Desmarcar' }));
  await waitFor(() => expect(setFee).toHaveBeenCalledWith('u1', 2026, false));
});

it("shows each member's profile photo, or their initials without one", async () => {
  mockedList.mockResolvedValue([member({ avatar_path: 'u1/avatar.jpg' }), bernat]);
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  const photo = screen.getByTestId('member-avatar-photo-u1', { includeHiddenElements: true });
  expect(photo.props.source).toEqual({ uri: expect.stringMatching(/\/storage\/v1\/object\/public\/avatars\/u1\/avatar\.jpg$/) });
  expect(screen.getByText('BS', { includeHiddenElements: true })).toBeTruthy();
});
