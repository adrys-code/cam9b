import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import MaterialPage from '@/app/material';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import * as api from '@/material/api';
import type { GearItem, GearReservation } from '@/material/types';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    Link: ({ children }: { children: unknown }) => <Text>{children}</Text>,
    router: { push: jest.fn() },
    useLocalSearchParams: () => mockParams,
  };
});

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: jest.fn(),
  hasRole: jest.requireActual('@/auth/AuthProvider').hasRole,
}));

jest.mock('@/lib/supabase', () => ({ supabase: {} }));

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

async function setDates(from: string, to: string) {
  await fireEvent.changeText(screen.getByLabelText('Data de recollida'), from);
  await fireEvent.changeText(screen.getByLabelText('Data de retorn'), to);
}

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mocked.listItems.mockResolvedValue([rope]);
  mocked.getAvailability.mockResolvedValue({ i1: 2 });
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
  expect(screen.getByText('Total: 3')).toBeTruthy();
  expect(mocked.getAvailability).not.toHaveBeenCalled();
});

it('shows availability once both dates are valid', async () => {
  auth('member');
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  await setDates('2099-07-01', '2099-07-03');
  expect(await screen.findByText('2 disponibles')).toBeTruthy();
  expect(mocked.getAvailability).toHaveBeenCalledWith('2099-07-01', '2099-07-03');
});

it('opens with the dates and item from an outing link (/material?item=…&from=…&to=…)', async () => {
  auth('member');
  mockParams = { item: 'i1', from: '2099-07-01', to: '2099-07-03' };
  try {
    await render(<MaterialPage />);
    expect(await screen.findByText('2 disponibles')).toBeTruthy();
    expect(mocked.getAvailability).toHaveBeenCalledWith('2099-07-01', '2099-07-03');
    expect(screen.getByDisplayValue('2099-07-01')).toBeTruthy();
    expect(await screen.findByRole('button', { name: 'Confirmar reserva' })).toBeTruthy();
  } finally {
    mockParams = {};
  }
});

it('reserves with the chosen quantity and dates', async () => {
  auth('member');
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  await setDates('2099-07-01', '2099-07-03');
  await screen.findByText('2 disponibles');
  await fireEvent.press(screen.getByRole('button', { name: 'Reservar' }));
  await fireEvent.changeText(screen.getByLabelText('Quantitat'), '2');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar reserva' }));
  await waitFor(() => expect(mocked.reserveGear).toHaveBeenCalledWith('i1', 2, '2099-07-01', '2099-07-03'));
  expect(await screen.findByText(/Reserva feta/)).toBeTruthy();
  expect(mocked.listMyReservations).toHaveBeenCalledTimes(2);
});

it('shows the translated error when there are not enough units', async () => {
  auth('member');
  mocked.reserveGear.mockRejectedValue(new api.GearError('material.errors.notEnough'));
  await render(<MaterialPage />);
  await screen.findByText('Corda 60 m');
  await setDates('2099-07-01', '2099-07-03');
  await screen.findByText('2 disponibles');
  await fireEvent.press(screen.getByRole('button', { name: 'Reservar' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar reserva' }));
  expect(await screen.findByText('No hi ha prou unitats lliures per a aquestes dates.')).toBeTruthy();
});

it('returns picked-up gear with an incident', async () => {
  auth('member');
  mocked.listMyReservations.mockResolvedValue([reservation({ status: 'picked_up' })]);
  await render(<MaterialPage />);
  await fireEvent.press(await screen.findByRole('button', { name: 'Retornat' }));
  await fireEvent.changeText(screen.getByLabelText('Incidències (opcional)'), 'text');
  await fireEvent.press(screen.getByRole('button', { name: 'Confirmar retorn' }));
  await waitFor(() => expect(mocked.returnGear).toHaveBeenCalledWith('r1', 'text'));
});

it('offers pick-up and cancel for a reservation and flags overdue ones', async () => {
  auth('member');
  mocked.listMyReservations.mockResolvedValue([reservation({ pickup_date: '2000-01-01', return_date: '2000-01-02' })]);
  await render(<MaterialPage />);
  expect(await screen.findByText('Retorn endarrerit')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Cancel·lar' }));
  await waitFor(() => expect(mocked.cancelReservation).toHaveBeenCalledWith('r1'));
  await fireEvent.press(screen.getByRole('button', { name: 'Recollit' }));
  await waitFor(() => expect(mocked.pickUp).toHaveBeenCalledWith('r1'));
});
