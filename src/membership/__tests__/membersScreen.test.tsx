import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import MembersScreen from '@/app/admin/members';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { listMembersWithFees, type MemberWithFee } from '@/membership/fees';
import { setRole } from '@/membership/adminMember';
import { previewImport, runImport } from '@/membership/importUsers';
import { confirm } from '@/ui/confirm';
import { listMembersForExport, saveCsv, type ExportMember } from '@/admin/memberExport';
import { shareReportPdf } from '@/treasury/report';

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
  // Tresoreria has opened 2028: the export lists each soci's licence for that year.
  getOpenFeeYear: jest.fn().mockResolvedValue(2028),
  getNewestPricedYear: jest.fn().mockResolvedValue(2028),
  getCatalogue: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/membership/adminMember', () => ({ ...jest.requireActual('@/membership/adminMember'), setRole: jest.fn() }));
jest.mock('@/membership/importUsers', () => ({ previewImport: jest.fn(), runImport: jest.fn() }));
jest.mock('@/ui/confirm', () => ({ confirm: jest.fn() }));
jest.mock('@/admin/memberExport', () => ({
  ...jest.requireActual('@/admin/memberExport'),
  listMembersForExport: jest.fn(),
  saveCsv: jest.fn(),
}));
jest.mock('@/treasury/report', () => ({ ...jest.requireActual('@/treasury/report'), shareReportPdf: jest.fn() }));

const mockedList = listMembersWithFees as jest.Mock;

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
const uri = member({ id: 'u3', full_name: 'Uri Usuari', email: 'uri@test.cat', role: 'user', is_federated: false });
const ada = member({ id: 'admin', full_name: 'Ada Admin', email: 'ada@test.cat', role: 'admin', is_federated: false });
const tab = (name: RegExp) => screen.getByRole('tab', { name });

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ profile: { id: 'admin' }, refreshProfile: jest.fn() });
  mockedList.mockResolvedValue([anna, bernat, uri, ada]);
  (setRole as jest.Mock).mockResolvedValue(undefined);
  (confirm as jest.Mock).mockResolvedValue(true);
});

it('splits the accounts in Usuaris, Socis (admins are socis too) and Admins, with counts; Socis first', async () => {
  await render(<MembersScreen />);
  expect(await screen.findByText('Anna Sòcia')).toBeTruthy();
  expect(tab(/^Usuaris/).props.accessibilityLabel ?? '').toBeDefined();
  expect(screen.getByText('Usuaris (1)')).toBeTruthy();
  expect(screen.getByText('Socis (3)')).toBeTruthy();
  expect(screen.getByText('Admins (1)')).toBeTruthy();
  expect(screen.getByText('Bernat Soci')).toBeTruthy();
  expect(screen.getByText('Ada Admin')).toBeTruthy();
  expect(screen.queryByText('Uri Usuari')).toBeNull();
  await fireEvent.press(tab(/^Usuaris/));
  expect(screen.getByText('Uri Usuari')).toBeTruthy();
  expect(screen.queryByText('Anna Sòcia')).toBeNull();
  // A plain user has no fee.
  expect(screen.queryByTestId('fee-chip-u3')).toBeNull();
  await fireEvent.press(tab(/^Admins/));
  expect(screen.getByText('Ada Admin')).toBeTruthy();
  expect(mockedList).toHaveBeenCalledWith(2026);
});

it('shows each member as a small profile card with role and licence, and nothing about fees (that is Tresoreria)', async () => {
  await render(<MembersScreen />);
  expect(await screen.findByText('Anna Sòcia')).toBeTruthy();
  expect(screen.getByTestId('member-subtitle-u1').props.children).toBe('Soci · Federat/da');
  expect(screen.getByTestId('member-subtitle-u2').props.children).toBe('Soci');
  expect(screen.queryByTestId('fee-chip-u1')).toBeNull();
  expect(screen.queryByTestId('fee-chip-u2')).toBeNull();
  expect(screen.queryByText(/pagada|pendent|Quota|Quotes/)).toBeNull();
  expect(screen.queryByText('anna@test.cat')).toBeNull();
});

it('changes no role from the list: that is done on each person\'s page', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  expect(screen.queryByRole('button', { name: /^(Fes admin|Treu de soci|Fes soci|Treu admin)/ })).toBeNull();
  await fireEvent.press(tab(/^Usuaris/));
  expect(screen.queryByRole('button', { name: /^Fes soci/ })).toBeNull();
});

it('links each card to the member page', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  expect(screen.getByLabelText('Veure el perfil de Anna Sòcia')).toBeTruthy();
  expect(screen.getByHintText('/admin/members/u1')).toBeTruthy();
});

it('searches the tab by name or email, ignoring accents and case', async () => {
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  await fireEvent.changeText(screen.getByLabelText('Cerca'), 'socia');
  expect(screen.getByText('Anna Sòcia')).toBeTruthy();
  expect(screen.queryByText('Bernat Soci')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Cerca'), 'BERNAT@');
  expect(screen.getByText('Bernat Soci')).toBeTruthy();
  await fireEvent.changeText(screen.getByLabelText('Cerca'), 'ningú');
  expect(screen.getByText('No hi ha ningú per mostrar.')).toBeTruthy();
});

it("shows each member's profile photo, or their initials without one", async () => {
  mockedList.mockResolvedValue([member({ avatar_path: 'u1/avatar.jpg' }), bernat]);
  await render(<MembersScreen />);
  await screen.findByText('Anna Sòcia');
  const photo = screen.getByTestId('member-avatar-photo-u1', { includeHiddenElements: true });
  expect(photo.props.source).toEqual({ uri: expect.stringMatching(/\/storage\/v1\/object\/public\/avatars\/u1\/avatar\.jpg$/) });
  expect(screen.getByText('BS', { includeHiddenElements: true })).toBeTruthy();
});

describe('Alta en bloc (CSV)', () => {
  const CSV = 'email,nom,rol\nnew@x.cat,Nova,soci\nanna@test.cat,Anna,soci\nbad,Bad,soci';
  const preview = [
    { line: 2, email: 'new@x.cat', fullName: 'Nova', status: 'new', role: 'member' },
    { line: 3, email: 'anna@test.cat', fullName: 'Anna', status: 'exists', role: 'member' },
    { line: 4, email: 'bad', fullName: 'Bad', status: 'invalid', problem: 'email' },
  ];

  it('previews the CSV, then signs up the new lines and shows what happened to each', async () => {
    (previewImport as jest.Mock).mockResolvedValue({ results: preview });
    (runImport as jest.Mock).mockResolvedValue({ results: [{ ...preview[0], status: 'created', emailSent: true }, preview[1], preview[2]] });
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.press(screen.getByRole('button', { name: 'Alta en bloc (CSV)' }));
    await fireEvent.changeText(screen.getByLabelText('Contingut del CSV'), CSV);
    await fireEvent.press(screen.getByRole('button', { name: 'Revisa' }));
    expect(previewImport).toHaveBeenCalledWith(CSV);
    expect(await screen.findByText('new@x.cat · Nova · Soci/a — Nou')).toBeTruthy();
    expect(screen.getByText('anna@test.cat · Anna · Soci/a — Ja té compte (no es toca)')).toBeTruthy();
    expect(screen.getByText('Línia 4: bad — Email no vàlid')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: "Dona d'alta 1 persona" }));
    await waitFor(() => expect(runImport).toHaveBeenCalledWith(CSV));
    expect(await screen.findByText('new@x.cat · Nova · Soci/a — Creat, email enviat')).toBeTruthy();
    // The list reloads with the new accounts.
    expect(mockedList.mock.calls.length).toBeGreaterThan(1);
  });

  it('explains a CSV without the required columns', async () => {
    (previewImport as jest.Mock).mockResolvedValue({ headerError: 'columns', results: [] });
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.press(screen.getByRole('button', { name: 'Alta en bloc (CSV)' }));
    await fireEvent.changeText(screen.getByLabelText('Contingut del CSV'), 'email,nom\na@x.cat,A');
    await fireEvent.press(screen.getByRole('button', { name: 'Revisa' }));
    expect(await screen.findByText('Falten columnes: cal email, nom i rol (la resta són opcionals).')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /^Dona d'alta/ })).toBeNull();
  });
});

describe('Exporta (CSV / PDF)', () => {
  const full = (m: MemberWithFee): ExportMember => ({
    id: m.id,
    fullName: m.full_name ?? '',
    email: m.email,
    role: m.role,
    phone: m.phone,
    language: 'ca',
    isFederated: m.is_federated,
    licenceNumber: null,
    licenceExpiresOn: m.licence_expires_on,
    createdAt: '2026-12-01T10:00:00Z',
  });
  beforeEach(() => {
    (listMembersForExport as jest.Mock).mockResolvedValue([anna, bernat, uri, ada].map(full));
    (saveCsv as jest.Mock).mockResolvedValue(undefined);
    (shareReportPdf as jest.Mock).mockResolvedValue(undefined);
  });

  const check = (name: RegExp) => screen.getByRole('checkbox', { name });

  it('starts with the current tab ticked (Socis = socis and admins) and exports those roles, whatever the search', async () => {
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.changeText(screen.getByLabelText('Cerca'), 'bernat');
    await fireEvent.press(screen.getByRole('button', { name: 'Exporta' }));
    expect(check(/^Usuaris/).props.accessibilityState.checked).toBe(false);
    expect(check(/^Socis/).props.accessibilityState.checked).toBe(true);
    expect(check(/^Admins/).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(screen.getByRole('button', { name: 'CSV (Excel)' }));
    await waitFor(() => expect(saveCsv).toHaveBeenCalled());
    expect(listMembersForExport).toHaveBeenCalledWith(2028);
    const [csv, fileName] = (saveCsv as jest.Mock).mock.calls[0];
    expect(csv).toContain('Anna Sòcia;anna@test.cat;soci');
    expect(csv).toContain('Bernat Soci;bernat@test.cat;soci');
    expect(csv).toContain('Ada Admin;ada@test.cat;admin');
    expect(csv).not.toContain('Uri');
    expect(fileName).toMatch(/^cam-9b-socis-i-admins-\d{4}-\d{2}-\d{2}\.csv$/);
  });

  it('exports several groups at once (multi-choice)', async () => {
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.press(screen.getByRole('button', { name: 'Exporta' }));
    await fireEvent.press(check(/^Usuaris/));
    await fireEvent.press(check(/^Admins/));
    await fireEvent.press(screen.getByRole('button', { name: 'CSV (Excel)' }));
    await waitFor(() => expect(saveCsv).toHaveBeenCalled());
    const [csv, fileName] = (saveCsv as jest.Mock).mock.calls[0];
    expect(csv).toContain('Uri Usuari;uri@test.cat;usuari');
    expect(csv).toContain('Anna Sòcia');
    expect(csv).not.toContain('Ada Admin');
    expect(fileName).toMatch(/^cam-9b-usuaris-i-socis-/);
  });

  it('shows how many each group has', async () => {
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.press(screen.getByRole('button', { name: 'Exporta' }));
    expect(check(/^Usuaris \(1\)/)).toBeTruthy();
    expect(check(/^Socis \(2\)/)).toBeTruthy();
    expect(check(/^Admins \(1\)/)).toBeTruthy();
  });

  it('asks to tick someone before exporting', async () => {
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.press(screen.getByRole('button', { name: 'Exporta' }));
    await fireEvent.press(check(/^Socis/));
    await fireEvent.press(check(/^Admins/));
    expect(screen.getByText('Tria qui vols exportar.')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'CSV (Excel)' }));
    expect(saveCsv).not.toHaveBeenCalled();
  });

  it('exports the Usuaris tab on its own when you are on it', async () => {
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.press(tab(/^Usuaris/));
    await fireEvent.press(screen.getByRole('button', { name: 'Exporta' }));
    await fireEvent.press(screen.getByRole('button', { name: 'CSV (Excel)' }));
    await waitFor(() => expect(saveCsv).toHaveBeenCalled());
    const csv = (saveCsv as jest.Mock).mock.calls[0][0] as string;
    expect(csv).toContain('Uri Usuari;uri@test.cat;usuari');
    expect(csv.trim().split('\r\n')).toHaveLength(2);
  });

  it('makes a landscape PDF of the list on the phone', async () => {
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.press(screen.getByRole('button', { name: 'Exporta' }));
    await fireEvent.press(screen.getByRole('button', { name: 'PDF' }));
    await waitFor(() => expect(shareReportPdf).toHaveBeenCalled());
    const [html, title, opts] = (shareReportPdf as jest.Mock).mock.calls[0];
    expect(title).toBe('Socis i admins');
    expect(opts).toEqual(expect.objectContaining({ landscape: true }));
    expect(html).toContain('Anna Sòcia');
    expect(html).toContain('Ada Admin');
    expect(html).not.toContain('Uri Usuari');
  });

  it('has one Exporta button that lets you choose the format, and closes again', async () => {
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    expect(screen.queryByRole('button', { name: 'CSV (Excel)' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Exporta CSV' })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Exporta' }));
    expect(screen.getByRole('button', { name: 'CSV (Excel)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'PDF' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: "Tanca l'exportació" }));
    expect(screen.queryByRole('button', { name: 'PDF' })).toBeNull();
  });

  it('says so when the export fails', async () => {
    (listMembersForExport as jest.Mock).mockRejectedValue(new Error('x'));
    await render(<MembersScreen />);
    await screen.findByText('Anna Sòcia');
    await fireEvent.press(screen.getByRole('button', { name: 'Exporta' }));
    await fireEvent.press(screen.getByRole('button', { name: 'CSV (Excel)' }));
    expect(await screen.findByText("No s'ha pogut exportar. Torna-ho a provar.")).toBeTruthy();
  });
});
