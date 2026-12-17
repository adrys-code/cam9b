import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import MaterialPage from '@/app/material';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import * as api from '@/material/api';
import type { GearItem, GearReservation } from '@/material/types';
import { TestEditProvider } from '@/sections/EditProvider';
import { replaceSections, resetSectionsStore } from '@/sections/store';
import { colors } from '@/theme/tokens';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Link: ({ children }: { children: unknown }) => <Text>{children}</Text>,
    router: { push: jest.fn(), setParams: jest.fn() },
    useLocalSearchParams: () => mockParams,
    usePathname: () => '/material',
  };
});

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: jest.fn(),
  hasRole: jest.requireActual('@/auth/AuthProvider').hasRole,
}));

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
// The page's width: 1440 (sidebar, catalogue and «La teva reserva») unless a test narrows it.
let mockWidth = 1440;
jest.mock('@/public/useWide', () => ({
  useViewportWidth: () => mockWidth,
  useWide: (bp = 768) => mockWidth >= bp,
  useHydrated: () => true,
}));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 10) }));

jest.mock('@/material/api', () => {
  class GearError extends Error {
    key: string;
    constructor(k: string) {
      super(k);
      this.key = k;
    }
  }
  return {
    GearError,
    listItems: jest.fn(),
    getAvailability: jest.fn(),
    reserveGearMany: jest.fn(),
    listMyReservations: jest.fn(),
    pickUp: jest.fn(),
    returnGear: jest.fn(),
    cancelReservation: jest.fn(),
    gearPhotoUrl: () => null,
    isOverdue: (r: { status: string; return_date: string }, today: string) =>
      (r.status === 'reserved' || r.status === 'picked_up') && r.return_date < today,
  };
});

let mockParams: Record<string, string> = {};
const mocked = api as jest.Mocked<typeof api>;
const useAuthMock = useAuth as jest.Mock;

const rope: GearItem = {
  id: 'i1',
  name: 'Corda 60 m',
  category: 'rope',
  photo_path: null,
  total_qty: 3,
  notes: 'Dinàmica, 9,8 mm',
  archived: false,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  catalog_key: null,
};

function reservation(over: Partial<GearReservation>): GearReservation {
  return {
    id: 'r1',
    item_id: 'i1',
    user_id: 'u1',
    qty: 1,
    pickup_date: '2099-07-01',
    return_date: '2099-07-03',
    status: 'reserved',
    incident: null,
    picked_up_at: null,
    returned_at: null,
    created_at: '2026-12-01T00:00:00Z',
    item_name: 'Corda 60 m',
    member_name: null,
    member_avatar_path: null,
    item_photo_path: null,
    ...over,
  };
}

function auth(role: 'anon' | 'user' | 'member' | 'admin') {
  useAuthMock.mockReturnValue({
    role,
    session: role === 'anon' ? null : { user: { id: 'u1' } },
    profile: role === 'anon' ? null : { id: 'u1' },
    loading: false,
  });
}

// Picks the range in the calendar (today is pinned to Monday 14 Dec 2026): first click = pickup, second = return.
// Days in the range get a suffix after the date ("…, inici del període"), so match the start of the label.
const day = (label: string) => screen.getByLabelText(new RegExp(`^${label}`));
const openDates = () => fireEvent.press(screen.getByLabelText('Recollida i retorn'));

async function setDates(from: string, to: string) {
  await openDates();
  await fireEvent.press(day(from));
  await fireEvent.press(day(to));
}

const SAT = 'dissabte, 19 de desembre del 2026';
const MON = 'dilluns, 21 de desembre del 2026';

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockParams = {};
  mockWidth = 1440;
  mocked.listItems.mockResolvedValue([rope]);
  // Today (14 Dec) one unit is free; for any chosen dates, two.
  mocked.getAvailability.mockImplementation(async (from: string) => (from === '2026-12-14' ? { i1: 1 } : { i1: 2 }));
  mocked.listMyReservations.mockResolvedValue([]);
  mocked.reserveGearMany.mockResolvedValue(['r9']);
  mocked.returnGear.mockResolvedValue();
  mocked.pickUp.mockResolvedValue();
  mocked.cancelReservation.mockResolvedValue();
});

it('invites a non-member user to join and does not load the inventory', async () => {
  auth('user');
  await render(<MaterialPage />);
  expect(screen.getByText('El material és per als socis.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Fer-me soci' }));
  expect(router.push).toHaveBeenCalledWith('/membership');
  expect(mocked.listItems).not.toHaveBeenCalled();
});

it('asks anon to log in', async () => {
  auth('anon');
  await render(<MaterialPage />);
  await fireEvent.press(screen.getByRole('button', { name: 'Entra' }));
  expect(router.push).toHaveBeenCalledWith('/login');
  expect(mocked.listItems).not.toHaveBeenCalled();
});

const helmet: GearItem = { ...rope, id: 'i2', name: 'Casc', category: 'climbing', notes: '', total_qty: 4 };
const card = (name: string) => screen.getByRole('button', { name: `Afegir ${name}` });
const remove = (name: string) => screen.getByRole('button', { name: `Treure ${name}` });
const tile = (id: string) => screen.getByTestId(`gear-tile-${id}`);
const panel = () => screen.getByLabelText('La teva reserva');

async function withDates() {
  await screen.findByText('Corda 60 m');
  await setDates(SAT, MON);
  await screen.findByText('2 lliures');
}

it('shows the inventory to a member with today\'s stock until there are dates', async () => {
  auth('member');
  await render(<MaterialPage />);
  expect(await screen.findByText('Corda 60 m')).toBeTruthy();
  expect(await screen.findByLabelText('Disponibles ara: 1 de 3')).toBeTruthy();
  expect(screen.getByTestId('item-photo-placeholder-i1')).toBeTruthy();
  expect(mocked.getAvailability).toHaveBeenCalledTimes(1);
  expect(mocked.getAvailability).toHaveBeenCalledWith('2026-12-14', '2026-12-14');
  // Nothing can be added before the dates.
  expect(card('Corda 60 m')).toBeDisabled();
  expect(screen.getAllByText('Tria les dates per reservar.').length).toBeGreaterThan(0);
  expect(within(panel()).getByRole('button', { name: 'Reservar' })).toBeDisabled();
});

it('opens with the club\'s page header, then the sub-menu: «Reservar» and «Les meves reserves»', async () => {
  auth('member');
  await render(<MaterialPage />);
  const header = screen.getByTestId('section:material/capcalera');
  expect(within(header).getByRole('header', { name: /^Material/ })).toBeTruthy();
  expect(within(header).getByText('del club')).toBeTruthy();
  expect((await screen.findByRole('tab', { name: 'Reservar' })).props.accessibilityState).toMatchObject({ selected: true });
  expect(within(header).queryByRole('tab')).toBeNull();
  // Plain members have nothing to edit.
  expect(screen.queryByText('Editar')).toBeNull();
});

it('gives admins in edit mode an «Editar» on the page header', async () => {
  auth('admin');
  await render(
    <TestEditProvider>
      <MaterialPage />
    </TestEditProvider>,
  );
  expect(within(screen.getByTestId('section:material/capcalera')).getByText('Editar')).toBeTruthy();
  expect(screen.getAllByText('Editar')).toHaveLength(1);
  expect(await screen.findByText('Corda 60 m')).toBeTruthy();
});

it('shows a saved title and intro in the page header', async () => {
  await act(async () =>
    replaceSections([{ address: 'material/capcalera', texts: { ca: { title: 'El nostre material', text: 'Cordes i cascs.' } }, cols: null, bg: null, photos: null }]),
  );
  try {
    auth('member');
    await render(<MaterialPage />);
    expect(screen.getByRole('header', { name: /^El nostre material/ })).toBeTruthy();
    expect(screen.getByText('Cordes i cascs.')).toBeTruthy();
  } finally {
    await act(async () => resetSectionsStore());
  }
});

it('shows the page header to non-members too', async () => {
  auth('user');
  await render(<MaterialPage />);
  expect(screen.getByTestId('section:material/capcalera')).toBeTruthy();
});

it('lists the categories that have items, with their counts, in the sidebar, and filters by them', async () => {
  auth('member');
  mocked.listItems.mockResolvedValue([rope, helmet, { ...rope, id: 'i3', name: 'Samarreta M', category: 'tshirts', notes: '' }]);
  await render(<MaterialPage />);
  await screen.findByText('Samarreta M');
  const group = screen.getByLabelText('Categoria');
  const pills = within(group).getAllByRole('radio').map((r) => r.props.accessibilityLabel);
  expect(pills).toEqual(['Tot, 3', 'Escalada, 1', 'Samarretes, 1', 'Cordes, 1']);
  await fireEvent.press(within(group).getByRole('radio', { name: 'Samarretes, 1' }));
  expect(screen.getByText('Samarreta M')).toBeTruthy();
  expect(screen.queryByText('Corda 60 m')).toBeNull();
});

it('lists the inventory flat, in the club order (legacy last), with each item\'s category under «Tot»', async () => {
  auth('member');
  mocked.listItems.mockResolvedValue([
    { ...rope, id: 'i2', name: 'Samarreta M', category: 'tshirts', notes: '' },
    { ...rope, id: 'i3', name: 'Arnès', category: 'climbing', notes: '' },
    rope,
  ]);
  await render(<MaterialPage />);
  await screen.findByText('Arnès');
  const names = screen.getAllByTestId(/^gear-tile-/).map((t) => t.props.testID);
  expect(names).toEqual(['gear-tile-i3', 'gear-tile-i2', 'gear-tile-i1']);
  expect(within(tile('i1')).getByText('Cordes')).toBeTruthy();
  expect(within(tile('i3')).getByText('Escalada')).toBeTruthy();
  // One category picked: no label on the items.
  await fireEvent.press(within(screen.getByLabelText('Categoria')).getByRole('radio', { name: 'Escalada, 1' }));
  expect(within(tile('i3')).queryByText('Escalada')).toBeNull();
});

it('searches by name, ignoring accents', async () => {
  auth('member');
  mocked.listItems.mockResolvedValue([rope, { ...helmet, name: 'Arnès' }]);
  await render(<MaterialPage />);
  await screen.findByText('Arnès');
  await fireEvent.changeText(screen.getByLabelText('Cerca'), 'arnes');
  expect(screen.getByText('Arnès')).toBeTruthy();
  expect(screen.queryByText('Corda 60 m')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('Cerca'), 'zzz');
  expect(screen.getByText('Cap article coincideix amb la cerca.')).toBeTruthy();
});

it('shows what is free for the dates, and "Ocupat" when nothing is', async () => {
  auth('member');
  mocked.listItems.mockResolvedValue([rope, helmet]);
  mocked.getAvailability.mockImplementation(async (from: string): Promise<Record<string, number>> => (from === '2026-12-14' ? { i1: 1 } : { i1: 2, i2: 0 }));
  await render(<MaterialPage />);
  await withDates();
  expect(screen.getByLabelText('Del 19/12/2026 al 21/12/2026: 2 de 3 disponibles')).toHaveStyle({ backgroundColor: colors.success });
  expect(screen.getByText('Ocupat')).toHaveStyle({ backgroundColor: colors.mustard });
  expect(card('Corda 60 m')).toBeEnabled();
  // Occupied: a disabled «Afegir».
  expect(card('Casc')).toBeDisabled();
  expect(mocked.getAvailability).toHaveBeenCalledWith('2026-12-19', '2026-12-21');
});

it('adds with «Afegir», sets how many with − N +, and takes it out with «Treure»', async () => {
  auth('member');
  await render(<MaterialPage />);
  await withDates();
  // The card itself is not a button: only «Afegir» adds.
  expect(tile('i1').props.accessibilityRole).toBeUndefined();
  expect(tile('i1').props.onPress).toBeUndefined();
  await fireEvent.press(card('Corda 60 m'));
  expect(screen.queryByRole('button', { name: 'Afegir Corda 60 m' })).toBeNull();
  expect(within(tile('i1')).getByRole('button', { name: 'Treure Corda 60 m' })).toBeTruthy();
  expect(within(panel()).getByText('Corda 60 m')).toBeTruthy();
  expect(within(panel()).getByRole('button', { name: 'Reservar 1 peça' })).toBeEnabled();
  // Two are free: a stepper next to «Treure», in sync with the panel.
  await fireEvent.press(within(tile('i1')).getByRole('button', { name: 'Afegeix-ne un: Corda 60 m' }));
  expect(within(tile('i1')).getByRole('button', { name: 'Afegeix-ne un: Corda 60 m' })).toBeDisabled();
  expect(within(panel()).getByRole('button', { name: 'Reservar 2 peces' })).toBeTruthy();
  await fireEvent.press(within(panel()).getByRole('button', { name: 'Treu-ne un: Corda 60 m' }));
  expect(within(panel()).getByRole('button', { name: 'Reservar 1 peça' })).toBeTruthy();
  await fireEvent.press(remove('Corda 60 m'));
  expect(within(panel()).queryByText('Corda 60 m')).toBeNull();
  expect(within(panel()).getByText('Afegeix el material que vols reservar.')).toBeTruthy();
  expect(card('Corda 60 m')).toBeEnabled();
});

it('the bin in «La teva reserva» takes the whole item out', async () => {
  auth('member');
  await render(<MaterialPage />);
  await withDates();
  await fireEvent.press(card('Corda 60 m'));
  await fireEvent.press(within(tile('i1')).getByRole('button', { name: 'Afegeix-ne un: Corda 60 m' }));
  expect(within(panel()).getByRole('button', { name: 'Reservar 2 peces' })).toBeTruthy();
  await fireEvent.press(within(panel()).getByRole('button', { name: 'Elimina Corda 60 m' }));
  expect(within(panel()).queryByText('Corda 60 m')).toBeNull();
  expect(within(panel()).getByText('Afegeix el material que vols reservar.')).toBeTruthy();
});

it('shows no stepper when only one unit is free', async () => {
  auth('member');
  mocked.getAvailability.mockImplementation(async (from: string): Promise<Record<string, number>> => ({ i1: 1 }));
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  await setDates(SAT, MON);
  await screen.findByText('1 lliure');
  await fireEvent.press(card('Corda 60 m'));
  expect(within(tile('i1')).getByRole('button', { name: 'Treure Corda 60 m' })).toBeTruthy();
  expect(within(tile('i1')).queryByRole('button', { name: 'Afegeix-ne un: Corda 60 m' })).toBeNull();
});

it('counts every tap, even several before the page re-renders', async () => {
  auth('member');
  mocked.listItems.mockResolvedValue([rope, helmet]);
  mocked.getAvailability.mockImplementation(async (from: string): Promise<Record<string, number>> => (from === '2026-12-14' ? { i1: 1 } : { i1: 2, i2: 3 }));
  await render(<MaterialPage />);
  await withDates();
  const casc = card('Casc');
  const corda = card('Corda 60 m');
  await act(() => {
    fireEvent.press(casc);
    fireEvent.press(corda);
  });
  expect(within(panel()).getByRole('button', { name: 'Reservar 2 peces' })).toBeTruthy();
});

it('offers a dense list with «Afegir», then − N + and «Treure»', async () => {
  auth('member');
  await render(<MaterialPage />);
  await withDates();
  await fireEvent.press(within(screen.getByLabelText('Vista')).getByRole('radio', { name: 'Llista' }));
  expect(screen.getByText('Cordes · 3 al club · Dinàmica, 9,8 mm')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Afegir Corda 60 m' }));
  const row = screen.getByTestId('gear-row-i1');
  expect(within(row).getByText('1')).toBeTruthy();
  await fireEvent.press(within(row).getByRole('button', { name: 'Afegeix-ne un: Corda 60 m' }));
  expect(within(row).getByText('2')).toBeTruthy();
  expect(within(row).getByRole('button', { name: 'Afegeix-ne un: Corda 60 m' })).toBeDisabled();
  await fireEvent.press(within(row).getByRole('button', { name: 'Treure Corda 60 m' }));
  expect(within(row).getByRole('button', { name: 'Afegir Corda 60 m' })).toBeTruthy();
});

describe('pages', () => {
  // 20 items of one category, «Item 01»…«Item 20»: 15 cards a page at 1440 px (5 columns), 15 rows in the list.
  const many = Array.from({ length: 20 }, (_, i) => ({ ...rope, id: `m${i + 1}`, name: `Item ${String(i + 1).padStart(2, '0')}`, category: 'climbing' as const, notes: '' }));

  it('pages the catalogue, with «‹ Anterior · 1 / 2 · Següent ›» under it', async () => {
    auth('member');
    mocked.listItems.mockResolvedValue([...many, { ...rope, category: 'snow' }]);
    await render(<MaterialPage />);
    await screen.findByText('Item 01');
    expect(screen.getAllByTestId(/^gear-tile-/)).toHaveLength(15);
    expect(within(screen.getByTestId('pager')).getByText('1 / 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: '‹ Anterior' })).toBeDisabled();
    await fireEvent.press(screen.getByRole('button', { name: 'Següent ›' }));
    expect(screen.getByText('Item 16')).toBeTruthy();
    expect(screen.queryByText('Item 01')).toBeNull();
    expect(screen.getAllByTestId(/^gear-tile-/)).toHaveLength(6);
    // The short last page is padded, so the catalogue keeps its height.
    expect(screen.getAllByTestId('gear-tile-filler', { includeHiddenElements: true })).toHaveLength(9);
    // A new category goes back to page 1.
    await fireEvent.press(within(screen.getByLabelText('Categoria')).getByRole('radio', { name: 'Escalada, 20' }));
    expect(within(screen.getByTestId('pager')).getByText('1 / 2')).toBeTruthy();
    expect(screen.getByText('Item 01')).toBeTruthy();
  });

  it('goes back to page 1 when the search or the dates change', async () => {
    auth('member');
    mocked.listItems.mockResolvedValue(many);
    await render(<MaterialPage />);
    await screen.findByText('Item 01');
    await fireEvent.press(screen.getByRole('button', { name: 'Següent ›' }));
    await setDates(SAT, MON);
    expect(await within(screen.getByTestId('pager')).findByText('1 / 2')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Següent ›' }));
    await fireEvent.changeText(screen.getByLabelText('Cerca'), 'item');
    expect(within(screen.getByTestId('pager')).getByText('1 / 2')).toBeTruthy();
  });

  it('shows 15 rows a page in the list', async () => {
    auth('member');
    mocked.listItems.mockResolvedValue(many);
    await render(<MaterialPage />);
    await screen.findByText('Item 01');
    await fireEvent.press(within(screen.getByLabelText('Vista')).getByRole('radio', { name: 'Llista' }));
    expect(screen.getAllByTestId(/^gear-row-m/)).toHaveLength(15);
    await fireEvent.press(screen.getByRole('button', { name: 'Següent ›' }));
    expect(screen.getAllByTestId(/^gear-row-m/)).toHaveLength(5);
    expect(screen.getAllByTestId('gear-row-filler', { includeHiddenElements: true })).toHaveLength(10);
  });
});

it('reserves everything picked in one go for the chosen dates', async () => {
  auth('member');
  mocked.listItems.mockResolvedValue([rope, helmet]);
  mocked.getAvailability.mockImplementation(async (from: string): Promise<Record<string, number>> => (from === '2026-12-14' ? { i1: 1 } : { i1: 2, i2: 3 }));
  mocked.reserveGearMany.mockResolvedValue(['r1', 'r2']);
  await render(<MaterialPage />);
  await withDates();
  await fireEvent.press(card('Casc'));
  await fireEvent.press(card('Corda 60 m'));
  await fireEvent.press(within(tile('i2')).getByRole('button', { name: 'Afegeix-ne un: Casc' }));
  await fireEvent.press(within(panel()).getByRole('button', { name: 'Reservar 3 peces' }));
  await waitFor(() =>
    expect(mocked.reserveGearMany).toHaveBeenCalledWith(
      [
        { itemId: 'i2', qty: 2 },
        { itemId: 'i1', qty: 1 },
      ],
      '2026-12-19',
      '2026-12-21',
    ),
  );
  expect(await screen.findByText(/Reserva feta/)).toBeTruthy();
  expect(within(panel()).getByText('Afegeix el material que vols reservar.')).toBeTruthy();
  expect(mocked.listMyReservations).toHaveBeenCalledTimes(2);
  await waitFor(() =>
    expect(mocked.getAvailability.mock.calls.filter(([f, t]) => f === '2026-12-14' && t === '2026-12-14')).toHaveLength(2),
  );
});

it('shows the translated error and keeps the selection when the booking fails', async () => {
  auth('member');
  mocked.reserveGearMany.mockRejectedValue(new api.GearError('material.errors.notEnough'));
  await render(<MaterialPage />);
  await withDates();
  await fireEvent.press(card('Corda 60 m'));
  await fireEvent.press(within(panel()).getByRole('button', { name: 'Reservar 1 peça' }));
  expect(await screen.findByText('No hi ha prou unitats lliures per a aquestes dates.')).toBeTruthy();
  expect(within(panel()).getByText('Corda 60 m')).toBeTruthy();
});

it('drops what is no longer free when the dates change', async () => {
  auth('member');
  mocked.getAvailability.mockImplementation(async (from: string): Promise<Record<string, number>> =>
    from === '2026-12-14' ? { i1: 1 } : from === '2026-12-19' ? { i1: 2 } : { i1: 0 },
  );
  await render(<MaterialPage />);
  await withDates();
  await fireEvent.press(card('Corda 60 m'));
  expect(within(panel()).getByText('Corda 60 m')).toBeTruthy();
  await setDates('dimarts, 22 de desembre del 2026', 'dimarts, 22 de desembre del 2026');
  await screen.findByText('Ocupat');
  expect(within(panel()).queryByText('Corda 60 m')).toBeNull();
});

it('opens with the dates and the item picked from an outing link (/material?item=…&from=…&to=…)', async () => {
  auth('member');
  mockParams = { item: 'i1', from: '2099-07-01', to: '2099-07-03' };
  await render(<MaterialPage />);
  expect(await within(panel()).findByText('Corda 60 m')).toBeTruthy();
  expect(mocked.getAvailability).toHaveBeenCalledWith('2099-07-01', '2099-07-03');
  expect(screen.getByText('dc., 1 de jul. – dv., 3 de jul. 2099')).toBeTruthy();
  // Picked: its card shows «Treure» and the stepper (two are free) in the chip's place.
  expect(within(tile('i1')).getByRole('button', { name: 'Treure Corda 60 m' })).toBeTruthy();
  expect(within(panel()).getByRole('button', { name: 'Reservar 1 peça' })).toBeTruthy();
});

it('picks pickup and return in one calendar with two clicks', async () => {
  auth('member');
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  expect(screen.getByText('Tria les dates')).toBeTruthy();
  await openDates();
  expect(screen.getByLabelText('diumenge, 13 de desembre del 2026').props.accessibilityState).toEqual(
    expect.objectContaining({ disabled: true }),
  );
  await fireEvent.press(day(MON));
  await fireEvent.press(day(SAT));
  expect(mocked.getAvailability).not.toHaveBeenCalledWith('2026-12-21', expect.anything());
  await fireEvent.press(day(MON));
  expect(screen.getByText('ds., 19 de des. – dl., 21 de des. 2026')).toBeTruthy();
  expect(await screen.findByLabelText('Del 19/12/2026 al 21/12/2026: 2 de 3 disponibles')).toBeTruthy();
});

describe('on a phone', () => {
  beforeEach(() => {
    mockWidth = 390;
  });

  it('puts dates and category chips on top and the booking in a bar at the bottom', async () => {
    auth('member');
    await render(<MaterialPage />);
    await withDates();
    expect(screen.queryByLabelText('La teva reserva')).toBeNull();
    expect(screen.queryByTestId('booking-dock')).toBeNull();
    expect(within(screen.getByLabelText('Categoria')).getByRole('radio', { name: 'Tot, 1' })).toBeTruthy();
    await fireEvent.press(card('Corda 60 m'));
    const dock = screen.getByTestId('booking-dock');
    expect(within(dock).getByText('1 peça · 19–21 des.')).toBeTruthy();
    // «Reservar» opens the booking to review it, then books.
    await fireEvent.press(within(dock).getByRole('button', { name: 'Reservar' }));
    await fireEvent.press(within(panel()).getByRole('button', { name: 'Reservar 1 peça' }));
    await waitFor(() => expect(mocked.reserveGearMany).toHaveBeenCalledWith([{ itemId: 'i1', qty: 1 }], '2026-12-19', '2026-12-21'));
    expect(await screen.findByText(/Reserva feta/)).toBeTruthy();
    expect(screen.queryByTestId('booking-dock')).toBeNull();
  });
});

it('returns picked-up gear with an incident', async () => {
  auth('member');
  mocked.listMyReservations.mockResolvedValue([reservation({ status: 'picked_up' })]);
  await render(<MaterialPage />);
  await fireEvent.press(await screen.findByRole('tab', { name: 'Les meves reserves (1)' }));
  await fireEvent.press(await screen.findByRole('button', { name: 'Retornat' }));
  await fireEvent.changeText(screen.getByLabelText('Incidències (opcional)'), 'text');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar retorn' }));
  await waitFor(() => expect(mocked.returnGear).toHaveBeenCalledWith('r1', 'text'));
});

it('offers pick-up and cancel for a reservation and flags overdue ones', async () => {
  auth('member');
  mocked.listMyReservations.mockResolvedValue([reservation({ pickup_date: '2000-01-01', return_date: '2000-01-02' })]);
  await render(<MaterialPage />);
  await fireEvent.press(await screen.findByRole('tab', { name: 'Les meves reserves (1)' }));
  expect(await screen.findByText('Retorn endarrerit')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel·lar' }));
  await waitFor(() => expect(mocked.cancelReservation).toHaveBeenCalledWith('r1'));
  await fireEvent.press(screen.getByRole('button', { name: 'Recollit' }));
  await waitFor(() => expect(mocked.pickUp).toHaveBeenCalledWith('r1'));
});

describe('sub-menu', () => {
  it('opens on «Reservar», like the admin sections, with my reservations one tab away', async () => {
    auth('member');
    mocked.listMyReservations.mockResolvedValue([reservation({ status: 'reserved' })]);
    await render(<MaterialPage />);
    expect((await screen.findByRole('tab', { name: 'Reservar' })).props.accessibilityState).toMatchObject({ selected: true });
    expect(await screen.findByText('Corda 60 m')).toBeTruthy();
    expect(screen.queryByText('Encara no tens cap reserva.')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Cancel·lar' })).toBeNull();

    await fireEvent.press(await screen.findByRole('tab', { name: 'Les meves reserves (1)' }));
    expect(await screen.findByRole('button', { name: 'Cancel·lar' })).toBeTruthy();
    expect(jest.requireMock('expo-router').router.setParams).toHaveBeenLastCalledWith({ s: 'reserves' });
    expect(screen.queryByText('Corda 60 m')).toBeNull();
  });

  it('counts only open reservations on the tab', async () => {
    auth('member');
    mocked.listMyReservations.mockResolvedValue([reservation({ id: 'a', status: 'reserved' }), reservation({ id: 'b', status: 'returned' })]);
    await render(<MaterialPage />);
    expect(await screen.findByRole('tab', { name: 'Les meves reserves (1)' })).toBeTruthy();
  });

  it('opens on my reservations with ?s=reserves', async () => {
    auth('member');
    mockParams = { s: 'reserves' };
    await render(<MaterialPage />);
    expect(await screen.findByText('Encara no tens cap reserva.')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Les meves reserves' }).props.accessibilityState).toMatchObject({ selected: true });
  });
});
