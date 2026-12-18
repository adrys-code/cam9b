import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import TreasuryScreen from '@/app/admin/treasury';
import { initI18n } from '@/i18n';
import { confirm } from '@/ui/confirm';

import {
  addMovement,
  deleteMovement,
  getTreasuryStart,
  listFeeIncome,
  listShopIncome,
  listMovements,
  setTreasuryStart,
  updateMovement,
} from '../api';
import type { Movement } from '../ledger';
import {
  getCatalogue,
  getHandlingFee,
  getLicencePrices,
  listFeeYears,
  listMembersWithFees,
  setFee,
  setFeeYear,
  setHandlingFee,
  setLicencePrices,
} from '@/membership/fees';
import { printToFileAsync } from 'expo-print';
import { shareAsync } from 'expo-sharing';

let mockParams: { s?: string; y?: string } = {};
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/profile/avatarUrl', () => ({
  ...jest.requireActual('@/profile/avatarUrl'),
  avatarUrl: (path: string | null) => (path ? `https://img.test/${path}` : null),
}));
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    router: { setParams: jest.fn() },
    useLocalSearchParams: () => mockParams,
    usePathname: () => '/admin/treasury',
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
      <Text {...rest} accessibilityHint={href}>
        {children}
      </Text>
    ),
  };
});
jest.mock('@/events/useNowYear', () => ({ useNowYear: () => 2026 }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 15, 12) }));
jest.mock('@/membership/api', () => ({
  ...jest.requireActual('@/membership/api'),
  listPendingRequests: jest.fn(() => Promise.resolve([])),
}));
jest.mock('@/ui/confirm', () => ({ confirm: jest.fn() }));
jest.mock('expo-print', () => ({ printToFileAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => {
  class File {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    async move(dest: { uri: string }) {
      await Promise.resolve();
      mockMoved.push([this.uri, dest.uri]);
      this.uri = dest.uri;
    }
  }
  return { File, Paths: { cache: { uri: 'file:///cache' } } };
});
const mockMoved: [string, string][] = [];
jest.mock('@/membership/fees', () => ({
  ...jest.requireActual('@/membership/fees'),
  listFeeYears: jest.fn(),
  setFeeYear: jest.fn(),
  listMembersWithFees: jest.fn(),
  setFee: jest.fn(),
  getHandlingFee: jest.fn(),
  setHandlingFee: jest.fn(),
  getCatalogue: jest.fn(),
  getLicencePrices: jest.fn(),
  setLicencePrices: jest.fn(),
}));
jest.mock('@/membership/memberForm', () => ({
  ...jest.requireActual('@/membership/memberForm'),
  listLicences: jest.fn(() => Promise.resolve([])),
}));
jest.mock('../api', () => ({
  ...jest.requireActual('../api'),
  listMovements: jest.fn(),
  listFeeIncome: jest.fn(),
  listShopIncome: jest.fn(),
  getTreasuryStart: jest.fn(),
  setTreasuryStart: jest.fn(),
  addMovement: jest.fn(),
  updateMovement: jest.fn(),
  deleteMovement: jest.fn(),
  listLinkableEvents: jest.fn(() => Promise.resolve([{ id: 'e1', title: 'Rocobloc', date: '2026-06-14' }])),
}));

const base = { eventId: null, eventTitle: null, notes: '', receiptPath: null, updatedAt: '2026-06-20T10:00:00Z', updatedBy: 'Admin Prova' };
const roco: Movement = { ...base, id: 'm1', date: '2026-06-14', kind: 'income', amountCents: 50000, concept: 'Rocobloc', category: 'events', eventId: 'e1', eventTitle: 'Rocobloc' };
const ropes: Movement = { ...base, id: 'm2', date: '2026-03-02', kind: 'expense', amountCents: 12050, concept: 'Cordes', category: 'material' };
const person = (id: string, full_name: string, role: 'user' | 'member' | 'admin', fee_paid_on: string | null) => ({
  id, full_name, email: `${id}@test.cat`, phone: null, avatar_path: null, is_federated: false, licence_expires_on: null, role, fee_paid_on, fee_note: null,
});
const people = [
  person('u1', 'Anna Sòcia', 'member', '2026-01-10'),
  person('u2', 'Bernat Soci', 'member', null),
  person('u3', 'Uri Usuari', 'user', null),
  person('u4', 'Ada Admin', 'admin', null),
];
const PRICES = {
  feec: { A: 6605, B: 8090, C: 13520, D: 20320, E: 118815 },
  fedme: { A: 8155, B: 9640, C: 15070, D: 21870, E: 120365 },
};
const old: Movement = { ...base, id: 'm0', date: '2025-05-01', kind: 'expense', amountCents: 10000, concept: 'Farmaciola', category: 'other' };

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  (listMovements as jest.Mock).mockResolvedValue([old, ropes, roco]);
  (listFeeIncome as jest.Mock).mockResolvedValue([
    { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u1', name: 'Adrian Rebollo', avatarPath: null } },
    { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u2', name: 'Bet Soler', avatarPath: null } },
    { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u3', name: 'Carla Puig', avatarPath: null } },
  ]);
  (listShopIncome as jest.Mock).mockResolvedValue([]);
  (getTreasuryStart as jest.Mock).mockResolvedValue({ year: 2025, openingCents: 100000 });
  (addMovement as jest.Mock).mockResolvedValue(undefined);
  (updateMovement as jest.Mock).mockResolvedValue(undefined);
  (deleteMovement as jest.Mock).mockResolvedValue(undefined);
  (setTreasuryStart as jest.Mock).mockResolvedValue(undefined);
  (listFeeYears as jest.Mock).mockResolvedValue([{ year: 2026, amountCents: 4000 }, { year: 2027, amountCents: 4500 }]);
  (setFeeYear as jest.Mock).mockResolvedValue(undefined);
  (listMembersWithFees as jest.Mock).mockResolvedValue(people);
  (setFee as jest.Mock).mockResolvedValue(undefined);
  (getHandlingFee as jest.Mock).mockResolvedValue(0);
  (setHandlingFee as jest.Mock).mockResolvedValue(undefined);
  (getCatalogue as jest.Mock).mockResolvedValue(null);
  (getLicencePrices as jest.Mock).mockResolvedValue(PRICES);
  (setLicencePrices as jest.Mock).mockResolvedValue(undefined);
});

const stat = (label: string) => {
  const cell = screen.getAllByTestId('stats-cell').find((c) => within(c).queryByText(label));
  if (!cell) throw new Error(`no stat ${label}`);
  return cell;
};

describe('summary', () => {
  it('shows the year with the balance carried over from the previous year', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo actual');
    // 2025: 1.000 € − 100 € = 900 €, carried into 2026.
    expect(within(stat('Saldo inicial')).getByText('900,00 €')).toBeTruthy();
    expect(within(stat('Ingressos')).getByText('620,00 €')).toBeTruthy();
    expect(within(stat('Despeses')).getByText('120,50 €')).toBeTruthy();
    expect(within(stat('Saldo actual')).getByText('1.399,50 €')).toBeTruthy();
    expect(screen.getByText('Ve del saldo final del 2025.')).toBeTruthy();
  });

  it('breaks the year down by category and month', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Per categoria');
    expect(screen.getByTestId('category-fees')).toBeTruthy();
    expect(screen.getByTestId('category-events')).toBeTruthy();
    expect(screen.getByTestId('category-material')).toBeTruthy();
    expect(screen.queryByTestId('category-outings')).toBeNull();
    expect(screen.getAllByTestId(/^month-/)).toHaveLength(12);
    expect(within(screen.getByTestId('month-6')).getByText('+500,00 €')).toBeTruthy();
  });

  it('moves between years through the URL', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo actual');
    await fireEvent.press(screen.getByRole('button', { name: 'Exercici anterior (2025)' }));
    expect(router.setParams).toHaveBeenCalledWith({ y: '2025' });
  });

  it('lets the admin edit the opening balance on the first year only', async () => {
    mockParams = { y: '2025' };
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo final');
    expect(within(stat('Saldo inicial')).getByText('1.000,00 €')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Editar saldo inicial' }));
    await fireEvent.changeText(screen.getByLabelText('Saldo inicial (€)'), '1.250,50');
    await fireEvent.press(screen.getByRole('button', { name: 'Desar saldo inicial' }));
    await waitFor(() => expect(setTreasuryStart).toHaveBeenCalledWith({ year: 2025, openingCents: 125050 }));
  });

  it('warns when a fee year has no amount yet', async () => {
    (listFeeIncome as jest.Mock).mockResolvedValue([{ date: '2026-01-20', feeYear: 2026, amountCents: null, member: { id: 'u1', name: 'Adrian Rebollo', avatarPath: null } }]);
    await render(<TreasuryScreen />);
    expect(await screen.findByText(/La quota de 2026 encara no té import/)).toBeTruthy();
  });
});

describe('movements', () => {
  beforeEach(() => {
    mockParams = { s: 'moviments' };
  });

  it('lists the year\'s movements; each fee is a line of its own with who paid and their photo, that cannot be edited', async () => {
    await render(<TreasuryScreen />);
    expect(await screen.findByText('Cordes')).toBeTruthy();
    expect(screen.getByText('Rocobloc')).toBeTruthy();
    expect(screen.queryByText('Farmaciola')).toBeNull();
    expect(screen.getByText('Quota soci 2026 · Adrian Rebollo')).toBeTruthy();
    expect(screen.getByText('Quota soci 2026 · Bet Soler')).toBeTruthy();
    expect(within(screen.getByTestId('entry-f:2026-01-20:2026:u1')).getByText('AR', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText(/^Automàtic/)).toBeNull();
    expect(screen.getAllByRole('button', { name: /^Editar «/ })).toHaveLength(2);
    expect(screen.getAllByText('Últim canvi: Admin Prova, 20/06/2026')).toHaveLength(2);
  });

  it('adds an expense in cents', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Cordes');
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou moviment' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Despesa' }));
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '12,5');
    await fireEvent.changeText(screen.getByLabelText('Concepte'), '  Mosquetons ');
    await fireEvent.press(screen.getByRole('radio', { name: 'Material' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() =>
      expect(addMovement).toHaveBeenCalledWith({
        date: '2026-12-15',
        kind: 'expense',
        amountCents: 1250,
        concept: 'Mosquetons',
        category: 'material',
        eventId: null,
        notes: '',
        receiptPath: null,
      }),
    );
    expect(listMovements).toHaveBeenCalledTimes(2);
    expect(await screen.findByText('Moviment desat.')).toBeTruthy();
  });

  it('adds income linked to an event', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Cordes');
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou moviment' }));
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '500');
    await fireEvent.changeText(screen.getByLabelText('Concepte'), 'Barra Rocobloc');
    await fireEvent.press(screen.getByRole('radio', { name: 'Esdeveniments i festes' }));
    await fireEvent.changeText(screen.getByLabelText('Cerca un esdeveniment'), 'roco');
    await fireEvent.press(await screen.findByRole('radio', { name: 'Rocobloc · 14/06/2026' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() =>
      expect(addMovement).toHaveBeenCalledWith(expect.objectContaining({ kind: 'income', amountCents: 50000, category: 'events', eventId: 'e1' })),
    );
  });

  it('cuts long event titles so the pill fits a phone', async () => {
    const { listLinkableEvents } = jest.requireMock('../api');
    (listLinkableEvents as jest.Mock).mockResolvedValueOnce([{ id: 'e2', title: '7è Rocobloc · Blocada popular de 9 Barris', date: '2025-06-07' }]);
    await render(<TreasuryScreen />);
    await screen.findByText('Cordes');
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou moviment' }));
    await fireEvent.changeText(screen.getByLabelText('Cerca un esdeveniment'), 'blocada');
    expect(await screen.findByRole('radio', { name: '7è Rocobloc · Blocada… · 07/06/2025' })).toBeTruthy();
  });

  it('does not offer member fees as a category', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Cordes');
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou moviment' }));
    expect(screen.queryByRole('radio', { name: 'Quotes de socis' })).toBeNull();
  });

  it('refuses an invalid amount or an empty concept', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Cordes');
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou moviment' }));
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '0');
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    expect(await screen.findByText('Escriu un import positiu, p. ex. 25 o 12,50.')).toBeTruthy();
    expect(screen.getByText('Escriu un concepte.')).toBeTruthy();
    expect(addMovement).not.toHaveBeenCalled();
  });

  it('edits a movement', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Cordes');
    await fireEvent.press(screen.getByRole('button', { name: 'Editar «Cordes»' }));
    expect(screen.getByLabelText('Import (€)').props.value).toBe('120,50');
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '130');
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() =>
      expect(updateMovement).toHaveBeenCalledWith('m2', expect.objectContaining({ amountCents: 13000, concept: 'Cordes', kind: 'expense', category: 'material', date: '2026-03-02' })),
    );
  });

  it('asks before deleting', async () => {
    (confirm as jest.Mock).mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    await render(<TreasuryScreen />);
    await screen.findByText('Cordes');
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar «Cordes»' }));
    expect(confirm).toHaveBeenCalledWith('Segur que vols eliminar «Cordes» (120,50 €)? No es pot desfer.');
    expect(deleteMovement).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar «Cordes»' }));
    await waitFor(() => expect(deleteMovement).toHaveBeenCalledWith(expect.objectContaining({ id: 'm2' })));
  });

  it('filters income and expenses', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Cordes');
    await fireEvent.press(screen.getByRole('radio', { name: 'Despeses' }));
    expect(screen.getByText('Cordes')).toBeTruthy();
    expect(screen.queryByText('Rocobloc')).toBeNull();
  });
});

describe('fiscal years', () => {
  it('moves forward into a future fiscal year that is already initialised', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo actual');
    await fireEvent.press(screen.getByLabelText('Exercici següent (2027)'));
    expect(router.setParams).toHaveBeenCalledWith({ y: '2027' });
  });

  it('always lets you step one year past the last one, to initialise it with the members\' fee', async () => {
    mockParams = { y: '2028' };
    await render(<TreasuryScreen />);
    expect(await screen.findByText("L'exercici 2028 encara no està inicialitzat")).toBeTruthy();
    expect(screen.queryByText('Saldo actual')).toBeNull();
    expect(screen.getByText(/els preus de les llicències es copien del 2027/)).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Quota de socis 2028 (€)'), '45');
    await fireEvent.press(screen.getByRole('button', { name: "Inicialitzar l'exercici 2028" }));
    await waitFor(() => expect(setFeeYear).toHaveBeenCalledWith(2028, 4500));
    expect(await screen.findByText('Exercici 2028 inicialitzat. Ja surt a Socis; revisa els preus de les llicències a Quotes.')).toBeTruthy();
  });

  it('rejects an invalid fee when initialising', async () => {
    mockParams = { y: '2028' };
    await render(<TreasuryScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Quota de socis 2028 (€)'), 'molt');
    await fireEvent.press(screen.getByRole('button', { name: "Inicialitzar l'exercici 2028" }));
    expect(await screen.findByText('Escriu un import vàlid en euros.')).toBeTruthy();
    expect(setFeeYear).not.toHaveBeenCalled();
  });

  it('does not go further than one year past the last initialised one', async () => {
    mockParams = { y: '2029' };
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo actual');
    expect(screen.getByText('2026')).toBeTruthy();
  });

  it('no longer shows the print-dialog hint under the export button', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo actual');
    expect(screen.queryByText(/Desa com a PDF/)).toBeNull();
  });
});

describe('PDF report on the phone', () => {
  it('prints the report to an A4 PDF and opens the share sheet to save or send it', async () => {
    mockMoved.length = 0;
    (printToFileAsync as jest.Mock).mockResolvedValue({ uri: 'file:///cache/Print/abc.pdf' });
    (shareAsync as jest.Mock).mockResolvedValue(undefined);
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo actual');
    await fireEvent.press(screen.getByRole('button', { name: 'Exportar PDF' }));
    await waitFor(() => expect(shareAsync).toHaveBeenCalled());
    const opts = (printToFileAsync as jest.Mock).mock.calls[0][0];
    expect(opts).toMatchObject({ width: 595, height: 842 });
    expect(opts.html).toContain('<title>CAM 9B · Tresoreria 2026</title>');
    // No "Desa en PDF / Imprimeix" button inside the PDF itself.
    expect(opts.html).not.toContain('id="print"');
    expect(mockMoved).toEqual([['file:///cache/Print/abc.pdf', 'file:///cache/cam-9b-tresoreria-2026.pdf']]);
    expect(shareAsync).toHaveBeenCalledWith('file:///cache/cam-9b-tresoreria-2026.pdf', expect.objectContaining({ mimeType: 'application/pdf', UTI: 'com.adobe.pdf' }));
  });

  it('says so when the PDF cannot be made', async () => {
    (printToFileAsync as jest.Mock).mockRejectedValue(new Error('no webview'));
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo actual');
    await fireEvent.press(screen.getByRole('button', { name: 'Exportar PDF' }));
    expect(await screen.findByText("No s'ha pogut generar el PDF. Torna-ho a provar.")).toBeTruthy();
    expect(shareAsync).not.toHaveBeenCalled();
  });
});

describe('Quotes', () => {
  it('is a section next to Resum and Moviments', async () => {
    await render(<TreasuryScreen />);
    await screen.findByText('Saldo actual');
    expect(screen.getByRole('tab', { name: 'Quotes' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: 'Quotes' }));
    expect(router.setParams).toHaveBeenCalledWith({ s: 'quotes' });
  });

  it("lists the year's members and admins with a tick each; ticking marks the fee paid today, unticking clears it", async () => {
    mockParams = { s: 'quotes' };
    await render(<TreasuryScreen />);
    expect(await screen.findByText('1 de 3 pagades')).toBeTruthy();
    expect(screen.getByText('Quota 2026: 40 €')).toBeTruthy();
    expect(listMembersWithFees).toHaveBeenCalledWith(2026);
    // Plain users have no fee.
    expect(screen.queryByText('Uri Usuari')).toBeNull();
    const anna = screen.getByRole('checkbox', { name: 'Anna Sòcia' });
    expect(anna.props.accessibilityState).toMatchObject({ checked: true });
    expect(screen.getByText('Pagada el 10/01/2026')).toBeTruthy();
    // A card per person, with their photo (or initials).
    expect(within(anna).getByText('AS', { includeHiddenElements: true })).toBeTruthy();
    expect(within(screen.getByRole('checkbox', { name: 'Bernat Soci' })).getByText('Pendent')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Bernat Soci' }).props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Bernat Soci' }));
    await waitFor(() => expect(setFee).toHaveBeenCalledWith('u2', 2026, true, { paidOn: '2026-12-15' }));
    await fireEvent.press(anna);
    await waitFor(() => expect(setFee).toHaveBeenCalledWith('u1', 2026, false));
    // The list and the fee income reload.
    expect((listMembersWithFees as jest.Mock).mock.calls.length).toBeGreaterThan(1);
    expect((listFeeIncome as jest.Mock).mock.calls.length).toBeGreaterThan(1);
  });

  it('filters to the pending ones and searches by name', async () => {
    mockParams = { s: 'quotes' };
    await render(<TreasuryScreen />);
    await screen.findByText('1 de 3 pagades');
    await fireEvent(screen.getByLabelText('Només pendents'), 'valueChange', true);
    expect(screen.queryByRole('checkbox', { name: 'Anna Sòcia' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Ada Admin' })).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Cerca'), 'bernat');
    expect(screen.queryByRole('checkbox', { name: 'Ada Admin' })).toBeNull();
    expect(screen.getByRole('checkbox', { name: 'Bernat Soci' })).toBeTruthy();
  });

  it("edits the year's amount", async () => {
    mockParams = { s: 'quotes' };
    await render(<TreasuryScreen />);
    await screen.findByText('1 de 3 pagades');
    await fireEvent.press(screen.getByRole('button', { name: "Canvia l'import" }));
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '45');
    await fireEvent.press(screen.getByRole('button', { name: "Desa l'import" }));
    await waitFor(() => expect(setFeeYear).toHaveBeenCalledWith(2026, 4500));
  });

  it('says which fees were paid online (Stripe)', async () => {
    mockParams = { s: 'quotes' };
    (listMembersWithFees as jest.Mock).mockResolvedValue([
      { ...person('u1', 'Anna Sòcia', 'member', '2026-01-10'), fee_via_stripe: true },
      person('u2', 'Bernat Soci', 'member', '2026-01-11'),
    ]);
    await render(<TreasuryScreen />);
    expect(await screen.findByText('Pagada online el 10/01/2026')).toBeTruthy();
    expect(screen.getByText('Pagada el 11/01/2026')).toBeTruthy();
  });

  it('sets the handling fee for Botiga orders paid online (none by default)', async () => {
    mockParams = { s: 'quotes' };
    await render(<TreasuryScreen />);
    expect(await screen.findByText('Despeses de gestió de les comandes de la Botiga: Sense despeses')).toBeTruthy();
    expect(
      screen.getByText("Quan algú paga una comanda de la Botiga online, s'afegeixen com a línia a part («Despeses de gestió»). 0 € = sense despeses."),
    ).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Canvia les despeses' }));
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '200');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa les despeses' }));
    expect(await screen.findByText('Escriu un import vàlid (de 0 a 100 €).')).toBeTruthy();
    expect(setHandlingFee).not.toHaveBeenCalled();
    (getHandlingFee as jest.Mock).mockResolvedValue(150);
    await fireEvent.changeText(screen.getByLabelText('Import (€)'), '1,50');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa les despeses' }));
    await waitFor(() => expect(setHandlingFee).toHaveBeenCalledWith(150));
    expect(await screen.findByText('Despeses de gestió de les comandes de la Botiga: 1,50 €')).toBeTruthy();
    expect(screen.getByText('Despeses de gestió desades.')).toBeTruthy();
  });
});

describe('licence prices', () => {
  it('shows the year\'s licence prices (the federation part) and edits them all at once', async () => {
    mockParams = { s: 'quotes' };
    await render(<TreasuryScreen />);
    expect(await screen.findByText('Preus de les llicències 2026')).toBeTruthy();
    expect(getLicencePrices).toHaveBeenCalledWith(2026);
    expect(screen.getByText('FEEC: A 66,05 € · B 80,90 € · C 135,20 € · D 203,20 € · E 1.188,15 €')).toBeTruthy();
    expect(screen.getByText('FEDME: A 81,55 € · B 96,40 € · C 150,70 € · D 218,70 € · E 1.203,65 €')).toBeTruthy();

    await fireEvent.press(screen.getByRole('button', { name: 'Canvia els preus' }));
    expect(screen.getByLabelText('FEEC E (€)').props.value).toBe('1188,15');
    await fireEvent.changeText(screen.getByLabelText('FEEC B (€)'), 'vuitanta');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa els preus' }));
    expect(await screen.findByText('Escriu un import vàlid.')).toBeTruthy();
    expect(setLicencePrices).not.toHaveBeenCalled();

    const next = { ...PRICES, feec: { ...PRICES.feec, B: 8500 } };
    (getLicencePrices as jest.Mock).mockResolvedValue(next);
    await fireEvent.changeText(screen.getByLabelText('FEEC B (€)'), '85');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa els preus' }));
    await waitFor(() => expect(setLicencePrices).toHaveBeenCalledWith(2026, next));
    expect(await screen.findByText('FEEC: A 66,05 € · B 85,00 € · C 135,20 € · D 203,20 € · E 1.188,15 €')).toBeTruthy();
    expect(screen.getByText('Preus de les llicències desats.')).toBeTruthy();
  });

  it('a year without prices asks for them (empty fields)', async () => {
    mockParams = { s: 'quotes' };
    (getLicencePrices as jest.Mock).mockResolvedValue(null);
    await render(<TreasuryScreen />);
    expect(await screen.findByText(/Encara no hi ha preus de les llicències del 2026/)).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Posa els preus' }));
    expect(screen.getByLabelText('FEDME A (€)').props.value).toBe('');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa els preus' }));
    expect(setLicencePrices).not.toHaveBeenCalled();
    expect(screen.getAllByText('Escriu un import vàlid.').length).toBe(10);
  });

  it('tells the admin the year\'s fee is the club quota charged online', async () => {
    mockParams = { s: 'quotes' };
    await render(<TreasuryScreen />);
    expect(await screen.findByText(/És la quota CAM 9B del 2026/)).toBeTruthy();
  });
});

describe('Botiga', () => {
  it('lists each paid shop order as income in «Botiga», with no edit actions', async () => {
    mockParams = { s: 'moviments' };
    (listShopIncome as jest.Mock).mockResolvedValue([{ date: '2026-12-17', orderId: 'o7', orderNumber: 7, buyerName: 'Anna Sòcia', amountCents: 5100 }]);
    await render(<TreasuryScreen />);
    const line = await screen.findByTestId('entry-s:o7');
    expect(within(line).getByText('Botiga · comanda B-0007 · Anna Sòcia')).toBeTruthy();
    expect(within(line).getByText('+51,00 €')).toBeTruthy();
    expect(within(line).getByText('17/12/2026 · Botiga')).toBeTruthy();
    expect(within(line).queryByRole('button')).toBeNull();
  });

  it('shows the buyer\'s photo next to a shop sale, as for a fee', async () => {
    mockParams = { s: 'moviments' };
    (listShopIncome as jest.Mock).mockResolvedValue([
      { date: '2026-12-17', orderId: 'o7', orderNumber: 7, buyerName: 'Anna Sòcia', buyerAvatarPath: 'u7/a.jpg', amountCents: 5100 },
    ]);
    await render(<TreasuryScreen />);
    const line = await screen.findByTestId('entry-s:o7');
    expect(within(line).getByTestId('shop-buyer-avatar', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('fees paid online', () => {
  it('marks a fee line in Moviments as paid via Stripe', async () => {
    mockParams = { s: 'moviments' };
    (listFeeIncome as jest.Mock).mockResolvedValue([
      { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u1', name: 'Adrian Rebollo', avatarPath: null }, viaStripe: true },
      { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u2', name: 'Bet Soler', avatarPath: null }, viaStripe: false },
    ]);
    await render(<TreasuryScreen />);
    await screen.findByText('Quota soci 2026 · Adrian Rebollo');
    expect(within(screen.getByTestId('entry-f:2026-01-20:2026:u1')).getByText('Pagada online')).toBeTruthy();
    expect(within(screen.getByTestId('entry-f:2026-01-20:2026:u2')).queryByText('Pagada online')).toBeNull();
  });

  it('counts only the club quota (+ handling fee) as income; the licence part is shown as collected for the federation', async () => {
    mockParams = { s: 'moviments' };
    (listFeeIncome as jest.Mock).mockResolvedValue([
      {
        date: '2026-01-20',
        feeYear: 2026,
        amountCents: 4150,
        member: { id: 'u1', name: 'Adrian Rebollo', avatarPath: null },
        viaStripe: true,
        handlingCents: 150,
        licence: { federation: 'fedme', code: 'A', cents: 8155 },
      },
    ]);
    await render(<TreasuryScreen />);
    const line = await screen.findByTestId('entry-f:2026-01-20:2026:u1');
    expect(within(line).getByText('+41,50 €')).toBeTruthy();
    expect(within(line).getByText('Llicència FEDME A cobrada per a la federació: 81,55 € (no és ingrés del club)')).toBeTruthy();
  });

  it('Llicències: what was collected online per licence, and what is owed to FEEC and FEDME', async () => {
    mockParams = { s: 'llicencies' };
    (listFeeIncome as jest.Mock).mockResolvedValue([
      { date: '2026-01-20', feeYear: 2026, amountCents: 4000, member: { id: 'u1', name: 'A', avatarPath: null }, viaStripe: true, licence: { federation: 'feec', code: 'B', cents: 8090 } },
      { date: '2026-01-21', feeYear: 2026, amountCents: 4000, member: { id: 'u2', name: 'B', avatarPath: null }, viaStripe: true, licence: { federation: 'feec', code: 'B', cents: 8090 } },
      { date: '2026-01-22', feeYear: 2026, amountCents: 4000, member: { id: 'u4', name: 'C', avatarPath: null }, viaStripe: true, licence: { federation: 'fedme', code: 'A', cents: 8155 } },
      { date: '2026-01-22', feeYear: 2026, amountCents: 4000, member: { id: 'u5', name: 'D', avatarPath: null }, viaStripe: false },
    ]);
    await render(<TreasuryScreen />);
    const card = await screen.findByTestId('licence-collections');
    expect(within(card).getByText('Llicències cobrades online 2026')).toBeTruthy();
    expect(within(card).getByText('FEEC B · 2')).toBeTruthy();
    expect(within(card).getByText('FEDME A · 1')).toBeTruthy();
    // One line per licence, then the totals owed: FEEC 161,80 € (2 × B), FEDME 81,55 €.
    expect(within(card).getAllByText('161,80 €')).toHaveLength(2);
    expect(within(card).getByText('A pagar a la FEEC')).toBeTruthy();
    expect(within(card).getByText('A pagar a la FEDME')).toBeTruthy();
    expect(within(card).getAllByText('81,55 €')).toHaveLength(2);
  });
});
