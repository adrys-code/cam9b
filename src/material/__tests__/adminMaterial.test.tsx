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
    ...over,
  };
}

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: { id: 'admin1' }, session: {}, loading: false });
  (listItems as jest.Mock).mockResolvedValue([rope, oldTent]);
  (listOpenReservations as jest.Mock).mockResolvedValue([]);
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
    expect(await screen.findByText('Corda 60 m')).toBeTruthy();
    expect(screen.getByText('Tenda vella')).toBeTruthy();
    expect(listItems).toHaveBeenCalledWith(true);
    expect(screen.getAllByText('Arxivat')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Recuperar Tenda vella' })).toBeTruthy();
  });

  it('creates an item with the values entered', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByText('Corda 60 m');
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

  it('blocks submit with messages for an empty name and a zero quantity', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByText('Corda 60 m');
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou article' }));
    await fireEvent.changeText(screen.getByLabelText('Quantitat'), '0');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    expect(await screen.findByText('Posa un nom a l’article.')).toBeTruthy();
    expect(screen.getByText('La quantitat ha de ser un nombre enter, com a mínim 1.')).toBeTruthy();
    expect(createItem).not.toHaveBeenCalled();
  });

  it('edits an existing item with updateItem', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByText('Corda 60 m');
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

  it('links an item to an outing gear catalog entry ("Element del catàleg")', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByText('Corda 60 m');
    await fireEvent.press(screen.getByRole('button', { name: '+ Nou article' }));
    expect(screen.getByText('Element del catàleg')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('Nom'), 'Piolet');
    await fireEvent.changeText(screen.getByLabelText('Quantitat'), '10');
    await fireEvent.press(screen.getByRole('radio', { name: 'Piolet' }));
    expect(screen.getByRole('radio', { name: 'Piolet' }).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(createItem).toHaveBeenCalledWith(expect.objectContaining({ name: 'Piolet', total_qty: 10, catalog_key: 'iceAxe' })));
  });

  it('unlinks a linked item by pressing its catalog entry again', async () => {
    (listItems as jest.Mock).mockResolvedValue([{ ...rope, catalog_key: 'ropes' }, oldTent]);
    await render(<AdminMaterialScreen />);
    await screen.findByText('Corda 60 m');
    await fireEvent.press(screen.getByRole('button', { name: 'Editar Corda 60 m' }));
    // "Cordes" is also a category (rendered first): the catalog entry is the last one.
    const ropes = () => screen.getAllByRole('radio', { name: 'Cordes' }).at(-1)!;
    expect(ropes().props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(ropes());
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(updateItem).toHaveBeenCalledWith('i1', expect.objectContaining({ catalog_key: null })));
  });

  it('archives and recovers items', async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByText('Corda 60 m');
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
