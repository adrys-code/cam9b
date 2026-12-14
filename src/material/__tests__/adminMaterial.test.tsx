import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import AdminMaterialScreen from '@/app/admin/material';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import {
  archiveItem,
  cancelReservation,
  createItem,
  listItems,
  listOpenReservations,
  listReservationHistory,
  listReturnedBetween,
  pickUp,
  returnGear,
  updateItem,
} from '@/material/api';
import type { GearItem, GearReservation } from '@/material/types';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/material/api', () => ({
  ...jest.requireActual('@/material/api'),
  listItems: jest.fn(),
  createItem: jest.fn(),
  updateItem: jest.fn(),
  archiveItem: jest.fn(),
  uploadGearPhoto: jest.fn(),
  listOpenReservations: jest.fn(),
  listReservationHistory: jest.fn(),
  listReturnedBetween: jest.fn(),
  pickUp: jest.fn(),
  returnGear: jest.fn(),
  cancelReservation: jest.fn(),
}));
jest.mock('@/sortides/photos', () => ({ pickPhotos: jest.fn().mockResolvedValue([]) }));
// AdminTabs counts the waiting membership requests.
jest.mock('@/membership/api', () => ({ listPendingRequests: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } },
}));
// 2026-12-14 10:00 in Madrid.
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 9, 0) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  usePathname: () => '/admin/material',
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text, View } = require('react-native');
    return typeof children === 'string' ? <Text>{children}</Text> : <View>{children}</View>;
  },
}));

const rope: GearItem = {
  id: 'i1',
  name: 'Corda 60 m',
  category: 'rope',
  photo_path: null,
  total_qty: 2,
  notes: '',
  archived: false,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  catalog_key: null,
};
const oldTent: GearItem = { ...rope, id: 'i2', name: 'Tenda vella', category: 'camping', archived: true };

function reservation(over: Partial<GearReservation>): GearReservation {
  return {
    id: 'r',
    item_id: 'i1',
    user_id: 'u2',
    qty: 1,
    pickup_date: '2026-12-10',
    return_date: '2026-12-20',
    status: 'reserved',
    incident: null,
    picked_up_at: null,
    returned_at: null,
    created_at: '2026-12-01T00:00:00Z',
    item_name: 'Corda 60 m',
    member_name: 'Marta Puig',
    member_avatar_path: null,
    ...over,
  };
}

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: { id: 'admin1' }, session: {}, loading: false });
  (listItems as jest.Mock).mockResolvedValue([rope, oldTent]);
  (listOpenReservations as jest.Mock).mockResolvedValue([]);
  (listReservationHistory as jest.Mock).mockResolvedValue({ rows: [], hasMore: false });
  (listReturnedBetween as jest.Mock).mockResolvedValue([]);
  (createItem as jest.Mock).mockResolvedValue('new-id');
  (updateItem as jest.Mock).mockResolvedValue(undefined);
  (archiveItem as jest.Mock).mockResolvedValue(undefined);
  (pickUp as jest.Mock).mockResolvedValue(undefined);
  (returnGear as jest.Mock).mockResolvedValue(undefined);
  (cancelReservation as jest.Mock).mockResolvedValue(undefined);
});

describe('/admin/material inventory', () => {
  it('lists every item, archived ones marked, asking the API for archived too', async () => {
    await render(<AdminMaterialScreen />);
    // Item names also label the history filter pills: find the inventory cards by their actions.
    expect(await screen.findByRole('button', { name: 'Editar Corda 60 m' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Editar Tenda vella' })).toBeTruthy();
    expect(listItems).toHaveBeenCalledWith(true);
    expect(screen.getAllByText('Arxivat')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Recuperar Tenda vella' })).toBeTruthy();
  });

  it('creates an item with the values entered', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou article' }));
    await fireEvent.changeText(screen.getByLabelText('Nom'), '  Piolet  ');
    await fireEvent.press(screen.getByRole('radio', { name: 'Neu' }));
    await fireEvent.changeText(screen.getByLabelText('Quantitat'), '3');
    await fireEvent.changeText(screen.getByLabelText('Notes'), 'Armari 2');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() =>
      expect(createItem).toHaveBeenCalledWith({
        name: 'Piolet',
        category: 'snow',
        total_qty: 3,
        notes: 'Armari 2',
        photo_path: null,
        catalog_key: null,
      }),
    );
    expect(listItems).toHaveBeenCalledTimes(2);
  });

  it('offers only the club categories when creating an item', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou article' }));
    const group = screen.getByLabelText('Categoria');
    expect(within(group).getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual([
      'Escalada',
      'Excursionisme',
      'Neu',
      'Samarretes',
      'Material per equipar',
      'Altres',
    ]);
  });

  it('keeps a legacy category selectable (with its old label) when editing an item that has it', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent.press(screen.getByRole('button', { name: 'Editar Corda 60 m' }));
    const group = screen.getByLabelText('Categoria');
    expect(within(group).getAllByRole('radio')).toHaveLength(7);
    expect(within(group).getByRole('radio', { name: 'Cordes' })).toBeChecked();
    expect(within(group).queryByRole('radio', { name: 'Acampada' })).toBeNull();
    await fireEvent.press(within(group).getByRole('radio', { name: 'Escalada' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(updateItem).toHaveBeenCalledWith('i1', expect.objectContaining({ category: 'climbing' })));
  });

  it('blocks submit with messages for an empty name and a zero quantity', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou article' }));
    await fireEvent.changeText(screen.getByLabelText('Quantitat'), '0');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    expect(await screen.findByText('Posa un nom a l’article.')).toBeTruthy();
    expect(screen.getByText('La quantitat ha de ser un nombre enter, com a mínim 1.')).toBeTruthy();
    expect(createItem).not.toHaveBeenCalled();
  });

  it('edits an existing item with updateItem', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent.press(screen.getByRole('button', { name: 'Editar Corda 60 m' }));
    const qty = screen.getByLabelText('Quantitat');
    expect(qty.props.value).toBe('2');
    await fireEvent.changeText(qty, '4');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() =>
      expect(updateItem).toHaveBeenCalledWith('i1', {
        name: 'Corda 60 m',
        category: 'rope',
        total_qty: 4,
        notes: '',
        photo_path: null,
        catalog_key: null,
      }),
    );
    expect(createItem).not.toHaveBeenCalled();
  });

  it('has no gear catalog section in the item form', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou article' }));
    expect(screen.getByLabelText('Nom')).toBeTruthy();
    expect(screen.queryByText('Element del catàleg')).toBeNull();
    expect(screen.queryByText('Roba i calçat')).toBeNull();
  });

  it('keeps an existing catalog link when the item is edited', async () => {
    (listItems as jest.Mock).mockResolvedValue([{ ...rope, catalog_key: 'ropes' }, oldTent]);
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent.press(screen.getByRole('button', { name: 'Editar Corda 60 m' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(updateItem).toHaveBeenCalledWith('i1', expect.objectContaining({ catalog_key: 'ropes' })));
  });

  it('archives and recovers items', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent.press(screen.getByRole('button', { name: 'Arxivar Corda 60 m' }));
    await waitFor(() => expect(archiveItem).toHaveBeenCalledWith('i1', true));
    await fireEvent.press(screen.getByRole('button', { name: 'Recuperar Tenda vella' }));
    await waitFor(() => expect(archiveItem).toHaveBeenCalledWith('i2', false));
  });
});

describe('/admin/material who has each item', () => {
  it('lists who has the item now (overdue marked) and who has it reserved', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', member_name: 'Anna Sòcia', qty: 2, status: 'picked_up', return_date: '2026-12-20' }),
      reservation({ id: 'r2', member_name: 'Joan Vila', status: 'picked_up', pickup_date: '2026-12-05', return_date: '2026-12-12' }),
      reservation({ id: 'r3', member_name: 'Bernat', pickup_date: '2026-12-22', return_date: '2026-12-24' }),
      reservation({ id: 'r4', item_id: 'other', item_name: 'Piolet', member_name: 'Pere' }),
    ]);
    (listItems as jest.Mock).mockResolvedValue([{ ...rope, total_qty: 5 }]);
    await render(<AdminMaterialScreen />);
    const card = await screen.findByTestId('holders-i1');
    expect(within(card).getByText('Ara el tenen')).toBeTruthy();
    expect(within(card).getByText('Anna Sòcia ×2 (fins al 20 de des.)')).toBeTruthy();
    expect(within(card).getByText('Joan Vila ×1 (fins al 12 de des.)')).toBeTruthy();
    expect(within(card).getByText('Reservat')).toBeTruthy();
    expect(within(card).getByText('Bernat ×1 (22 de des. – 24 de des.)')).toBeTruthy();
    expect(within(card).queryByText(/Pere/)).toBeNull();
    // Only Joan's return date has passed.
    const late = within(card).getAllByText('Retorn endarrerit');
    expect(late).toHaveLength(1);
    expect(within(within(card).getByTestId('holder-r2')).getByText('Retorn endarrerit')).toBeTruthy();
    // Units out right now: 2 + 1 of 5.
    expect(within(card).getByText('Fora ara: 3 u. · A la Masia: 2 u.')).toBeTruthy();
  });

  it('says nobody has an item that is not out', async () => {
    await render(<AdminMaterialScreen />);
    const card = await screen.findByTestId('holders-i1');
    expect(within(card).getByText('Ningú el té ara i no hi ha reserves.')).toBeTruthy();
  });
});

describe('/admin/material open reservations', () => {
  it('lists overdue reservations first and marks them', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', member_name: 'Bet Soler', return_date: '2026-12-20' }),
      reservation({ id: 'r2', member_name: 'Joan Vila', status: 'picked_up', pickup_date: '2026-12-05', return_date: '2026-12-12' }),
    ]);
    await render(<AdminMaterialScreen />);
    // The name also shows in the inventory card ("Ara el tenen").
    await screen.findAllByText(/Joan Vila/);
    const members = screen.getAllByText(/Bet Soler|Joan Vila/).map((n) => String(n.props.children));
    expect(members[0]).toMatch(/Joan Vila/);
    expect(members[1]).toMatch(/Bet Soler/);
    const overdue = screen.getAllByText('Vençuda');
    expect(overdue).toHaveLength(1);
    const first = screen.getAllByTestId('open-reservation')[0];
    expect(within(first).getByText('Vençuda')).toBeTruthy();
    expect(within(first).getByText('Recollida')).toBeTruthy();
  });

  it('lets the admin pick up, return with an incident and cancel', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', member_name: 'Bet Soler' }),
      reservation({ id: 'r2', member_name: 'Joan Vila', status: 'picked_up' }),
    ]);
    await render(<AdminMaterialScreen />);
    await screen.findAllByText(/Bet Soler/);
    const [bet, joan] = screen.getAllByTestId('open-reservation');
    // Only reserved can be picked up or cancelled.
    expect(within(joan).queryByRole('button', { name: 'Recollit' })).toBeNull();
    expect(within(joan).queryByRole('button', { name: 'Cancel·lar' })).toBeNull();

    await fireEvent.press(within(bet).getByRole('button', { name: 'Recollit' }));
    await waitFor(() => expect(pickUp).toHaveBeenCalledWith('r1'));

    await fireEvent.press(within(bet).getByRole('button', { name: 'Cancel·lar' }));
    await waitFor(() => expect(cancelReservation).toHaveBeenCalledWith('r1'));

    await fireEvent.press(within(joan).getByRole('button', { name: 'Retornat' }));
    await fireEvent.changeText(screen.getByLabelText('Incidència (opcional)'), 'Corda pelada');
    await fireEvent.press(screen.getByRole('button', { name: 'Confirma el retorn' }));
    await waitFor(() => expect(returnGear).toHaveBeenCalledWith('r2', 'Corda pelada'));
  });
});

describe('/admin/material calendar', () => {
  it("shows the material calendar above the open reservations, with today's loans listed", async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', status: 'picked_up', qty: 2 }),
      reservation({ id: 'r2', member_name: 'Bernat', pickup_date: '2026-12-22', return_date: '2026-12-24' }),
    ]);
    await render(<AdminMaterialScreen />);
    const headers = (await screen.findAllByRole('header')).map((h) => h.props.children);
    expect(headers.indexOf('Calendari de material')).toBeGreaterThan(-1);
    expect(headers.indexOf('Calendari de material')).toBeLessThan(headers.indexOf('Reserves obertes'));
    expect(screen.getByTestId('material-day-count-2026-12-14')).toHaveTextContent('2 u.');
    const list = screen.getByTestId('material-day-list');
    expect(within(list).getByText('Marta Puig · Corda 60 m ×2 · recollit (fins al 20 de des.)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('material-day-2026-12-22'));
    expect(within(screen.getByTestId('material-day-list')).getByText('Bernat · Corda 60 m ×1 · reservat (22–24 de des.)')).toBeTruthy();
  });
});

describe('/admin/material member photos', () => {
  it('shows the member photo, or initials, next to the name in open reservations and holders', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', member_name: 'Anna Sòcia', member_avatar_path: 'u2/avatar.jpg', status: 'picked_up' }),
      reservation({ id: 'r2', member_name: 'Bet Soler', pickup_date: '2026-12-22', return_date: '2026-12-24' }),
    ]);
    await render(<AdminMaterialScreen />);
    const [anna, bet] = await screen.findAllByTestId('open-reservation');
    const photo = within(anna).getByTestId('avatar-open-r1', { includeHiddenElements: true });
    expect(photo.props.source).toEqual({ uri: expect.stringMatching(/\/avatars\/u2\/avatar\.jpg$/) });
    expect(within(anna).getByText('Anna Sòcia')).toBeTruthy();
    expect(within(bet).queryByTestId('avatar-open-r2', { includeHiddenElements: true })).toBeNull();
    expect(within(bet).getByText('BS', { includeHiddenElements: true })).toBeTruthy();

    const card = screen.getByTestId('holders-i1');
    expect(within(card).getByTestId('avatar-holder-r1', { includeHiddenElements: true })).toBeTruthy();
    const betHolder = within(card).getByTestId('holder-r2');
    expect(within(betHolder).queryByTestId('avatar-holder-r2', { includeHiddenElements: true })).toBeNull();
    expect(within(betHolder).getByText('BS', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('/admin/material reservation history', () => {
  const returned = reservation({
    id: 'h1',
    status: 'returned',
    qty: 2,
    pickup_date: '2026-12-25',
    return_date: '2026-12-27',
    returned_at: '2026-12-27T18:00:00Z',
    incident: 'Una baga tallada',
    member_name: 'Anna Sòcia',
    member_avatar_path: 'u3/avatar.jpg',
  });
  const cancelled = reservation({ id: 'h2', status: 'cancelled', pickup_date: '2026-11-02', return_date: '2026-11-02', member_name: 'Bernat' });
  const history = () => screen.getByTestId('reservation-history');

  it('lists returned and cancelled reservations with member, item, dates, status, return day and incident', async () => {
    (listReservationHistory as jest.Mock).mockResolvedValue({ rows: [returned, cancelled], hasMore: false });
    await render(<AdminMaterialScreen />);
    expect(await screen.findByRole('header', { name: 'Historial de reserves' })).toBeTruthy();
    const rows = await within(history()).findAllByTestId(/^history-row-/);
    expect(rows).toHaveLength(2);
    expect(listReservationHistory).toHaveBeenCalledWith({ offset: 0, limit: 20, itemId: null, name: '' });

    const first = within(rows[0]);
    expect(first.getByText('Anna Sòcia')).toBeTruthy();
    expect(first.getByText('Corda 60 m · 2 u.')).toBeTruthy();
    expect(first.getByText('25 de des. → 27 de des. del 2026')).toBeTruthy();
    expect(first.getByText('Retornat')).toBeTruthy();
    expect(first.getByText('Retornat el 27 de des. del 2026')).toBeTruthy();
    expect(first.getByText('Incidència: Una baga tallada')).toBeTruthy();
    expect(screen.getByTestId('avatar-history-h1', { includeHiddenElements: true })).toBeTruthy();

    const second = within(rows[1]);
    expect(second.getByText('Bernat')).toBeTruthy();
    expect(second.getByText('2 de nov. del 2026')).toBeTruthy();
    expect(second.getByText('Cancel·lada')).toBeTruthy();
    expect(second.queryByText(/^Retornat el/)).toBeNull();
    expect(second.queryByText(/^Incidència/)).toBeNull();
  });

  it('says so when there is no history yet', async () => {
    await render(<AdminMaterialScreen />);
    expect(await within(history()).findByText('Encara no hi ha cap reserva tancada.')).toBeTruthy();
    expect(within(history()).queryByRole('button', { name: 'Carregar més' })).toBeNull();
  });

  it('loads 20 more after the ones shown', async () => {
    const page1 = Array.from({ length: 20 }, (_, i) => reservation({ id: `p${i}`, status: 'returned', member_name: `Soci ${i}` }));
    (listReservationHistory as jest.Mock)
      .mockResolvedValueOnce({ rows: page1, hasMore: true })
      .mockResolvedValueOnce({ rows: [cancelled], hasMore: false });
    await render(<AdminMaterialScreen />);
    expect(await within(history()).findAllByTestId(/^history-row-/)).toHaveLength(20);
    await fireEvent.press(within(history()).getByRole('button', { name: 'Carregar més' }));
    await waitFor(() => expect(within(history()).getAllByTestId(/^history-row-/)).toHaveLength(21));
    expect(listReservationHistory).toHaveBeenLastCalledWith({ offset: 20, limit: 20, itemId: null, name: '' });
    expect(within(history()).queryByRole('button', { name: 'Carregar més' })).toBeNull();
  });

  it('filters by item and by member name', async () => {
    (listReservationHistory as jest.Mock).mockResolvedValue({ rows: [returned], hasMore: false });
    await render(<AdminMaterialScreen />);
    await within(history()).findAllByTestId(/^history-row-/);
    await fireEvent.press(within(history()).getByRole('radio', { name: 'Corda 60 m' }));
    await waitFor(() =>
      expect(listReservationHistory).toHaveBeenLastCalledWith({ offset: 0, limit: 20, itemId: 'i1', name: '' }),
    );
    (listReservationHistory as jest.Mock).mockResolvedValue({ rows: [], hasMore: false });
    await fireEvent.changeText(within(history()).getByLabelText('Cerca per nom'), 'anna');
    await fireEvent.press(within(history()).getByRole('button', { name: 'Cercar' }));
    await waitFor(() =>
      expect(listReservationHistory).toHaveBeenLastCalledWith({ offset: 0, limit: 20, itemId: 'i1', name: 'anna' }),
    );
    expect(await within(history()).findByText('Cap reserva coincideix amb el filtre.')).toBeTruthy();
  });

  it('feeds the calendar the returned reservations of the month on screen', async () => {
    const dani = reservation({ id: 'dani', status: 'returned', pickup_date: '2026-12-01', return_date: '2026-12-03', returned_at: '2026-12-03T10:00:00Z' });
    (listReturnedBetween as jest.Mock).mockResolvedValue([dani]);
    await render(<AdminMaterialScreen />);
    expect(await screen.findByTestId('material-day-past-2026-12-02')).toHaveTextContent('1 u.');
    expect(listReturnedBetween).toHaveBeenCalledWith('2026-12-01', '2026-12-31');
    await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
    await waitFor(() => expect(listReturnedBetween).toHaveBeenLastCalledWith('2026-11-01', '2026-11-30'));
  });

  it('refreshes history and calendar after a return', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([reservation({ id: 'o1', status: 'picked_up' })]);
    await render(<AdminMaterialScreen />);
    const open = await screen.findByTestId('open-reservation');
    const historyCalls = (listReservationHistory as jest.Mock).mock.calls.length;
    const pastCalls = (listReturnedBetween as jest.Mock).mock.calls.length;
    await fireEvent.press(within(open).getByRole('button', { name: 'Retornat' }));
    await fireEvent.press(within(open).getByRole('button', { name: 'Confirma el retorn' }));
    await waitFor(() => expect((listReservationHistory as jest.Mock).mock.calls.length).toBeGreaterThan(historyCalls));
    expect((listReturnedBetween as jest.Mock).mock.calls.length).toBeGreaterThan(pastCalls);
  });
});
