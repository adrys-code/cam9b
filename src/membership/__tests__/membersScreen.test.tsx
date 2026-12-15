import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import MembersScreen from '@/app/admin/members';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { MemberCard } from '@/membership/MemberCard';
import { listFeeYears, listMembersWithFees, setFeeYear, type MemberWithFee } from '@/membership/fees';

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
jest.mock('@/membership/api', () => ({
  ...jest.requireActual('@/membership/api'),
  // AdminTabs counts the waiting requests.
  listPendingRequests: jest.fn(() => Promise.resolve([])),
}));
jest.mock('@/membership/fees', () => ({
  ...jest.requireActual('@/membership/fees'),
  listMembersWithFees: jest.fn(),
  listFeeYears: jest.fn(),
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
  (setFeeYear as jest.Mock).mockResolvedValue(undefined);
});

it('shows each member as a small profile card with role, licence and the fee of the current year', async () => {
  await render(<MembersScreen />);
  expect(await screen.findByText('Anna Sòcia')).toBeTruthy();
  expect(screen.getByTestId('member-subtitle-u1').props.children).toBe('Soci · Federat/da');
  expect(screen.getByTestId('member-subtitle-u2').props.children).toBe('Soci');
  // Four ~170 px cards per row in the 720 px admin column: the short chip.
  expect(screen.getByTestId('fee-chip-u1').props.children).toBe('2026 ✓ pagada');
  expect(screen.getByTestId('fee-chip-u2').props.children).toBe('2026 · pendent');
  // Contact details and the actions live on the member page, not on the card.
  expect(screen.queryByText('anna@test.cat')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Marcar pagada' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Treure de soci' })).toBeNull();
  expect(screen.getAllByText('Veure perfil')).toHaveLength(2);
  expect(screen.getByText('1 de 2 pagades')).toBeTruthy();
  expect(screen.getByText('Quota 2026: 40 €')).toBeTruthy();
  expect(mockedList).toHaveBeenCalledWith(2026);
});

it('says when a member is an admin', async () => {
  mockedList.mockResolvedValue([member({ role: 'admin', is_federated: false }), bernat]);
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  expect(screen.getByTestId('member-subtitle-u1').props.children).toBe('Admin');
});

it('links each card to the member page', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  expect(screen.getByLabelText('Veure el perfil de Anna Sòcia')).toBeTruthy();
  expect(screen.getByHintText('/admin/members/u1')).toBeTruthy();
  expect(screen.getByHintText('/admin/members/u2')).toBeTruthy();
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

it('shows every fiscal year initialised in Tresoreria; new years are not opened here', async () => {
  mockedYears.mockResolvedValue([
    { year: 2026, amountCents: 4000 },
    { year: 2027, amountCents: 4500 },
    { year: 2028, amountCents: 4500 },
  ]);
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  expect(screen.getByRole('radio', { name: '2028' })).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Obrir/ })).toBeNull();
  expect(screen.getByText("Els exercicis nous s'inicialitzen a Tresoreria.")).toBeTruthy();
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

it("shows each member's profile photo, or their initials without one", async () => {
  mockedList.mockResolvedValue([member({ avatar_path: 'u1/avatar.jpg' }), bernat]);
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  const photo = screen.getByTestId('member-avatar-photo-u1', { includeHiddenElements: true });
  expect(photo.props.source).toEqual({ uri: expect.stringMatching(/\/storage\/v1\/object\/public\/avatars\/u1\/avatar\.jpg$/) });
  expect(screen.getByText('BS', { includeHiddenElements: true })).toBeTruthy();
});

it('shows the full fee chip on wider cards and the short one on narrow cards', async () => {
  await render(<MemberCard member={bernat} year={2026} />);
  expect(screen.getByTestId('fee-chip-u2').props.children).toBe('Quota 2026 · pendent');
  await render(<MemberCard member={anna} year={2026} narrow />);
  expect(screen.getByTestId('fee-chip-u1').props.children).toBe('2026 ✓ pagada');
});
