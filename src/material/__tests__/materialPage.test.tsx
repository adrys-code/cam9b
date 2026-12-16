import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import MaterialPage from '@/app/material';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import * as api from '@/material/api';
import type { GearItem, GearReservation } from '@/material/types';
import { colors, fonts } from '@/theme/tokens';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Link: ({ children }: { children: unknown }) => <Text>{children}</Text>,
    router: { push: jest.fn(), setParams: jest.fn() },
    useLocalSearchParams: () => mockParams,
  };
});

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: jest.fn(),
  hasRole: jest.requireActual('@/auth/AuthProvider').hasRole,
}));

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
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
    reserveGear: jest.fn(),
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
  mocked.listItems.mockResolvedValue([rope]);
  // Today (14 Dec) one unit is free; for any chosen dates, two.
  mocked.getAvailability.mockImplementation(async (from: string) => (from === '2026-12-14' ? { i1: 1 } : { i1: 2 }));
  mocked.listMyReservations.mockResolvedValue([]);
  mocked.reserveGear.mockResolvedValue('r9');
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

it('shows the inventory to a member', async () => {
  auth('member');
  await render(<MaterialPage />);
  expect(await screen.findByText('Corda 60 m')).toBeTruthy();
  expect(screen.getByText('Dinàmica, 9,8 mm')).toBeTruthy();
  expect(screen.getAllByText('Cordes').length).toBeGreaterThan(0);
  expect(await screen.findByLabelText('Disponibles ara: 1 de 3')).toBeTruthy();
  expect(screen.queryByText('Total: 3')).toBeNull();
  expect(mocked.getAvailability).toHaveBeenCalledTimes(1);
  expect(mocked.getAvailability).toHaveBeenCalledWith('2026-12-14', '2026-12-14');
});

it('offers the club categories as filter pills, in order, and filters by them', async () => {
  auth('member');
  mocked.listItems.mockResolvedValue([rope, { ...rope, id: 'i2', name: 'Samarreta M', category: 'tshirts', notes: '' }]);
  await render(<MaterialPage />);
  await screen.findByText('Samarreta M');
  const group = screen.getByLabelText('Categoria');
  const pills = within(group).getAllByRole('radio').map((r) => r.props.accessibilityLabel);
  expect(pills).toEqual(['Tot', 'Escalada', 'Excursionisme', 'Neu', 'Samarretes', 'Material per equipar', 'Altres']);
  // Old categories are not offered, but their items still show the old label.
  expect(within(group).queryByRole('radio', { name: 'Cordes' })).toBeNull();
  expect(screen.getAllByText('Cordes').length).toBeGreaterThan(0);
  await fireEvent.press(within(group).getByRole('radio', { name: 'Samarretes' }));
  expect(screen.getByText('Samarreta M')).toBeTruthy();
  expect(screen.queryByText('Corda 60 m')).toBeNull();
});

it('shows each item as a card: placeholder photo, stock chip and a disabled pill until there are dates', async () => {
  auth('member');
  await render(<MaterialPage />);
  const chip = await screen.findByLabelText('Disponibles ara: 1 de 3');
  // A bold "Stock" line over a short chip (cards are ~165 px), green while some are free.
  expect(screen.getByText('Stock')).toHaveStyle({ fontFamily: fonts.bodySemiBold });
  expect(screen.queryByText('Ara')).toBeNull();
  expect(screen.getByText('1 de 3')).toBeTruthy();
  expect(chip).toHaveStyle({ backgroundColor: colors.success });
  expect(screen.getByTestId('item-photo-placeholder-i1')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Reservar' })).toBeDisabled();
  expect(screen.getByText('Tria les dates per reservar.')).toBeTruthy();
});

it('keeps the selected-dates line in place before any dates, so the cards do not move', async () => {
  auth('member');
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  expect(screen.getByText('Data seleccionada')).toBeTruthy();
  expect(screen.getByLabelText('Tria les dates per reservar.')).toHaveTextContent('—');
});

it('shows availability once both dates are valid', async () => {
  auth('member');
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  await setDates(SAT, MON);
  expect(await screen.findByLabelText('Del 19/12/2026 al 21/12/2026: 2 de 3 disponibles')).toBeTruthy();
  // A bold "Data seleccionada" line under Stock, with the chip for the chosen dates (no date text squeezed in).
  expect(screen.getByText('Data seleccionada')).toHaveStyle({ fontFamily: fonts.bodySemiBold });
  expect(screen.queryByText('19–21/12')).toBeNull();
  expect(screen.getByText('2 de 3')).toHaveStyle({ backgroundColor: colors.success });
  expect(mocked.getAvailability).toHaveBeenCalledWith('2026-12-19', '2026-12-21');
  expect(screen.getByRole('button', { name: 'Reservar' })).toBeEnabled();
  expect(screen.queryByText('Tria les dates per reservar.')).toBeNull();
  // The current stock stays visible above the stock for the chosen dates.
  expect(screen.getByLabelText('Disponibles ara: 1 de 3')).toBeTruthy();
});

it('shows none available now when every unit is out today', async () => {
  auth('member');
  mocked.getAvailability.mockResolvedValue({});
  await render(<MaterialPage />);
  expect(await screen.findByLabelText('Disponibles ara: 0 de 3')).toHaveStyle({ backgroundColor: colors.mustard });
});

it('marks dates with no free units in mustard and keeps the pill disabled', async () => {
  auth('member');
  mocked.getAvailability.mockImplementation(async (from: string): Promise<Record<string, number>> => (from === '2026-12-14' ? { i1: 1 } : {}));
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  await setDates(SAT, MON);
  expect(await screen.findByLabelText('Del 19/12/2026 al 21/12/2026: 0 de 3 disponibles')).toHaveStyle({
    backgroundColor: colors.mustard,
  });
  expect(screen.getByRole('button', { name: 'Reservar' })).toBeDisabled();
});

it('picks pickup and return in one calendar with two clicks', async () => {
  auth('member');
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  expect(screen.getByText('Tria les dates')).toBeTruthy();
  await openDates();
  // No past days.
  expect(screen.getByLabelText('diumenge, 13 de desembre del 2026').props.accessibilityState).toEqual(
    expect.objectContaining({ disabled: true }),
  );
  // A second click before the first one becomes the new pickup day.
  await fireEvent.press(day(MON));
  await fireEvent.press(day(SAT));
  expect(mocked.getAvailability).not.toHaveBeenCalledWith('2026-12-21', expect.anything());
  await fireEvent.press(day(MON));
  expect(screen.getByText('ds., 19 de des. – dl., 21 de des. 2026')).toBeTruthy();
  expect(await screen.findByLabelText('Del 19/12/2026 al 21/12/2026: 2 de 3 disponibles')).toBeTruthy();
  // A new selection replaces the range.
  await setDates('dimarts, 22 de desembre del 2026', 'dimarts, 22 de desembre del 2026');
  expect(screen.getByText('dt., 22 de des. 2026')).toBeTruthy();
  expect(await screen.findByLabelText('Del 22/12/2026 al 22/12/2026: 2 de 3 disponibles')).toBeTruthy();
});

it('opens with the dates and item from an outing link (/material?item=…&from=…&to=…)', async () => {
  auth('member');
  mockParams = { item: 'i1', from: '2099-07-01', to: '2099-07-03' };
  try {
    await render(<MaterialPage />);
    expect(await screen.findByLabelText('Del 01/07/2099 al 03/07/2099: 2 de 3 disponibles')).toBeTruthy();
    expect(mocked.getAvailability).toHaveBeenCalledWith('2099-07-01', '2099-07-03');
    expect(screen.getByText('dc., 1 de jul. – dv., 3 de jul. 2099')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Confirmar reserva' })).toBeTruthy();
  } finally {
    mockParams = {};
  }
});

it('reserves with the chosen quantity and dates', async () => {
  auth('member');
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  await setDates(SAT, MON);
  await screen.findByLabelText('Del 19/12/2026 al 21/12/2026: 2 de 3 disponibles');
  await fireEvent.press(screen.getByRole('button', { name: 'Reservar' }));
  await fireEvent.changeText(screen.getByLabelText('Quantitat'), '2');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar reserva' }));
  await waitFor(() => expect(mocked.reserveGear).toHaveBeenCalledWith('i1', 2, '2026-12-19', '2026-12-21'));
  expect(await screen.findByText(/Reserva feta/)).toBeTruthy();
  expect(mocked.listMyReservations).toHaveBeenCalledTimes(2);
  // Today's stock is fetched again after reserving.
  await waitFor(() =>
    expect(mocked.getAvailability.mock.calls.filter(([f, t]) => f === '2026-12-14' && t === '2026-12-14')).toHaveLength(2),
  );
});

it('shows the translated error when there are not enough units', async () => {
  auth('member');
  mocked.reserveGear.mockRejectedValue(new api.GearError('material.errors.notEnough'));
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  await setDates(SAT, MON);
  await screen.findByLabelText('Del 19/12/2026 al 21/12/2026: 2 de 3 disponibles');
  await fireEvent.press(screen.getByRole('button', { name: 'Reservar' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar reserva' }));
  expect(await screen.findByText('No hi ha prou unitats lliures per a aquestes dates.')).toBeTruthy();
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

it('groups the full inventory under one heading per category, in the club order', async () => {
  auth('member');
  mocked.listItems.mockResolvedValue([
    { ...rope, id: 'i2', name: 'Samarreta M', category: 'tshirts', notes: '' },
    { ...rope, id: 'i3', name: 'Arnès', category: 'climbing', notes: '' },
    { ...rope, id: 'i4', name: 'Grampons', category: 'snow', notes: '' },
  ]);
  await render(<MaterialPage />);
  await screen.findByText('Arnès');
  const headings = screen.getAllByRole('header').map((h) => h.props.children);
  const sections = headings.filter((h) => ['Escalada', 'Neu', 'Samarretes', 'Excursionisme'].includes(h));
  expect(sections).toEqual(['Escalada', 'Neu', 'Samarretes']);
  // One category picked: no section headings.
  await fireEvent.press(within(screen.getByLabelText('Categoria')).getByRole('radio', { name: 'Neu' }));
  expect(screen.getAllByRole('header').map((h) => h.props.children)).not.toContain('Neu');
});

describe('sub-menu', () => {
  it('opens on «Reservar material», like the admin sections, with my reservations one tab away', async () => {
    auth('member');
    mocked.listMyReservations.mockResolvedValue([reservation({ status: 'reserved' })]);
    await render(<MaterialPage />);
    expect((await screen.findByRole('tab', { name: 'Reservar material' })).props.accessibilityState).toMatchObject({ selected: true });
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
