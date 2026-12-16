import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import AdminMaterialScreen from '@/app/admin/material';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import {
  archiveItem,
  cancelReservation,
  countItemReservations,
  createItem,
  deleteItemForever,
  GearError,
  listItemReservations,
  listItems,
  listOpenReservations,
  listReservationHistory,
  listReturnedBetween,
  pickUp,
  returnGear,
  updateItem,
} from '@/material/api';
import type { GearItem, GearReservation } from '@/material/types';
import { confirm } from '@/ui/confirm';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/material/api', () => ({
  ...jest.requireActual('@/material/api'),
  listItems: jest.fn(),
  listItemReservations: jest.fn(),
  createItem: jest.fn(),
  updateItem: jest.fn(),
  archiveItem: jest.fn(),
  countItemReservations: jest.fn(),
  deleteItemForever: jest.fn(),
  uploadGearPhoto: jest.fn(),
  listOpenReservations: jest.fn(),
  listReservationHistory: jest.fn(),
  listReturnedBetween: jest.fn(),
  pickUp: jest.fn(),
  returnGear: jest.fn(),
  cancelReservation: jest.fn(),
}));
jest.mock('@/ui/confirm', () => ({ confirm: jest.fn() }));
jest.mock('@/sortides/photos', () => ({ pickPhotos: jest.fn().mockResolvedValue([]) }));
// AdminTabs counts the waiting membership requests.
jest.mock('@/membership/api', () => ({ listPendingRequests: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/lib/supabase', () => ({
  supabase: { storage: { from: (bucket: string) => ({ getPublicUrl: (path: string) => ({ data: { publicUrl: bucket === 'gear-photos' ? `https://x/${bucket}/${path}` : '' } }) }) } },
}));
// 2026-12-14 10:00 in Madrid.
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 9, 0) }));
// Search params live in a tiny store so router.setParams re-renders the page, as on web.
jest.mock('expo-router', () => {
  const React = require('react');
  let params: Record<string, string> = {};
  const listeners = new Set<() => void>();
  const store = {
    get: () => params,
    set: (next: Record<string, string>) => {
      params = next;
      listeners.forEach((l) => l());
    },
    subscribe: (l: () => void) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
  };
  return {
    __params: store,
    router: {
      push: jest.fn(),
      replace: jest.fn(),
      back: jest.fn(),
      setParams: jest.fn((p: Record<string, string | undefined>) => {
        const next: Record<string, string> = { ...params };
        for (const [k, v] of Object.entries(p)) {
          if (v === undefined) delete next[k];
          else next[k] = v;
        }
        store.set(next);
      }),
    },
    useLocalSearchParams: () => React.useSyncExternalStore(store.subscribe, store.get),
    usePathname: () => '/admin/material',
    Link: ({ children }: { children: React.ReactNode }) => {
      const { Text, View } = require('react-native');
      return typeof children === 'string' ? <Text>{children}</Text> : <View>{children}</View>;
    },
  };
});

const params = jest.requireMock('expo-router').__params as {
  set: (p: Record<string, string>) => void;
  get: () => Record<string, string>;
};
/** Opens the page as /admin/material?s=<section>[&item=<id>]. */
const openAt = (p: Record<string, string>) => params.set(p);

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
    item_photo_path: null,
    ...over,
  };
}

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  openAt({});
  (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: { id: 'admin1' }, session: {}, loading: false });
  (listItems as jest.Mock).mockResolvedValue([rope, oldTent]);
  (listOpenReservations as jest.Mock).mockResolvedValue([]);
  (listReservationHistory as jest.Mock).mockResolvedValue({ rows: [], hasMore: false });
  (listItemReservations as jest.Mock).mockResolvedValue({ rows: [], hasMore: false });
  (listReturnedBetween as jest.Mock).mockResolvedValue([]);
  (createItem as jest.Mock).mockResolvedValue('new-id');
  (updateItem as jest.Mock).mockResolvedValue(undefined);
  (archiveItem as jest.Mock).mockResolvedValue(undefined);
  (countItemReservations as jest.Mock).mockResolvedValue(3);
  (deleteItemForever as jest.Mock).mockResolvedValue(undefined);
  (confirm as jest.Mock).mockResolvedValue(true);
  (pickUp as jest.Mock).mockResolvedValue(undefined);
  (returnGear as jest.Mock).mockResolvedValue(undefined);
  (cancelReservation as jest.Mock).mockResolvedValue(undefined);
});

describe('/admin/material inventory', () => {
  beforeEach(() => openAt({ s: 'inventari' }));

  it('shows the items as small cards, archived ones hidden until asked for', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([reservation({ id: 'r1', status: 'picked_up' })]);
    await render(<AdminMaterialScreen />);
    const card = await screen.findByTestId('admin-item-card-i1');
    expect(listItems).toHaveBeenCalledWith(true);
    expect(within(card).getByText('Corda 60 m')).toBeTruthy();
    expect(within(card).getByText('Cordes')).toBeTruthy();
    expect(within(card).getByText('Stock')).toBeTruthy();
    // 2 units, 1 picked up: 1 at the Masia.
    expect(within(card).getByText('1 de 2')).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Editar Corda 60 m' })).toBeTruthy();
    expect(within(card).getByRole('button', { name: 'Veure les reserves de Corda 60 m' })).toBeTruthy();
    expect(screen.queryByTestId('admin-item-card-i2')).toBeNull();

    await fireEvent(screen.getByLabelText('Mostrar arxivats'), 'valueChange', true);
    const archived = await screen.findByTestId('admin-item-card-i2');
    expect(within(archived).getByText('Arxivat')).toBeTruthy();
  });

  it('groups the cards under one heading per category, in the club order', async () => {
    (listItems as jest.Mock).mockResolvedValue([
      { ...rope, id: 'i5', name: 'Samarreta M', category: 'tshirts' },
      { ...rope, id: 'i6', name: 'Arnès', category: 'climbing' },
      { ...rope, id: 'i7', name: 'Grampons', category: 'snow' },
    ]);
    await render(<AdminMaterialScreen />);
    await screen.findByTestId('admin-item-card-i6');
    const sections = screen
      .getAllByRole('header')
      .map((h) => [h.props.children].flat().join(''))
      .filter((h) => ['Escalada', 'Neu', 'Samarretes'].includes(h));
    expect(sections).toEqual(['Escalada', 'Neu', 'Samarretes']);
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

  it('archives and recovers items from their panel', async () => {
    await render(<AdminMaterialScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar Corda 60 m' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Arxivar Corda 60 m' }));
    await waitFor(() => expect(archiveItem).toHaveBeenCalledWith('i1', true));
    await fireEvent(screen.getByLabelText('Mostrar arxivats'), 'valueChange', true);
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar Tenda vella' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Recuperar Tenda vella' }));
    await waitFor(() => expect(archiveItem).toHaveBeenCalledWith('i2', false));
  });
});

describe('/admin/material delete forever', () => {
  beforeEach(() => openAt({ s: 'inventari' }));

  const openTent = async () => {
    await render(<AdminMaterialScreen />);
    await screen.findByRole('button', { name: 'Editar Corda 60 m' });
    await fireEvent(screen.getByLabelText('Mostrar arxivats'), 'valueChange', true);
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar Tenda vella' }));
  };

  it('offers it only for archived items', async () => {
    await render(<AdminMaterialScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar Corda 60 m' }));
    expect(screen.queryByText('Eliminar definitivament')).toBeNull();
    await fireEvent(screen.getByLabelText('Mostrar arxivats'), 'valueChange', true);
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar Tenda vella' }));
    expect(screen.getByRole('button', { name: 'Eliminar definitivament Tenda vella' })).toBeTruthy();
  });

  it('asks first, saying how many reservations go with it, then deletes and refreshes', async () => {
    await openTent();
    const loads = (listItems as jest.Mock).mock.calls.length;
    const openLoads = (listOpenReservations as jest.Mock).mock.calls.length;
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar definitivament Tenda vella' }));
    await waitFor(() => expect(deleteItemForever).toHaveBeenCalledWith('i2'));
    expect(countItemReservations).toHaveBeenCalledWith('i2');
    expect(confirm).toHaveBeenCalledWith(
      'S’eliminarà l’article i el seu historial de 3 reserves. No es pot desfer.',
    );
    await waitFor(() => expect((listItems as jest.Mock).mock.calls.length).toBeGreaterThan(loads));
    expect((listOpenReservations as jest.Mock).mock.calls.length).toBeGreaterThan(openLoads);
    expect(screen.queryByTestId('item-panel-i2')).toBeNull();
  });

  it('says it in the singular for one reservation', async () => {
    (countItemReservations as jest.Mock).mockResolvedValue(1);
    await openTent();
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar definitivament Tenda vella' }));
    await waitFor(() =>
      expect(confirm).toHaveBeenCalledWith(
        'S’eliminarà l’article i el seu historial d’1 reserva. No es pot desfer.',
      ),
    );
  });

  it('does nothing when the admin cancels', async () => {
    (confirm as jest.Mock).mockResolvedValue(false);
    await openTent();
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar definitivament Tenda vella' }));
    await waitFor(() => expect(confirm).toHaveBeenCalled());
    expect(deleteItemForever).not.toHaveBeenCalled();
    expect(screen.getByTestId('item-panel-i2')).toBeTruthy();
  });

  it('refuses without asking while the item has open reservations', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', item_id: 'i2', item_name: 'Tenda vella', status: 'picked_up' }),
    ]);
    await openTent();
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar definitivament Tenda vella' }));
    expect(
      await screen.findByText('No es pot eliminar: l’article té reserves obertes (reservades o recollides). Tanca-les primer.'),
    ).toBeTruthy();
    expect(confirm).not.toHaveBeenCalled();
    expect(deleteItemForever).not.toHaveBeenCalled();
    // The message belongs to that item: opening another panel clears it.
    await fireEvent.press(screen.getByRole('button', { name: 'Editar Corda 60 m' }));
    expect(screen.queryByText(/No es pot eliminar/)).toBeNull();
  });

  it('shows the refusal from the database too', async () => {
    (deleteItemForever as jest.Mock).mockRejectedValue(new GearError('material.errors.openReservations'));
    await openTent();
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar definitivament Tenda vella' }));
    expect(
      await screen.findByText('No es pot eliminar: l’article té reserves obertes (reservades o recollides). Tanca-les primer.'),
    ).toBeTruthy();
  });

  it('drops the deleted item from "Per material"', async () => {
    await openTent();
    await act(() => {
      params.set({ s: 'inventari', item: 'i2' });
    });
    await fireEvent.press(screen.getByRole('button', { name: 'Eliminar definitivament Tenda vella' }));
    await waitFor(() => expect(deleteItemForever).toHaveBeenCalledWith('i2'));
    await waitFor(() => expect(params.get().item).toBeUndefined());
  });
});

describe('/admin/material who has each item', () => {
  beforeEach(() => openAt({ s: 'inventari' }));

  it('lists who has the item now (overdue marked) and who has it reserved', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', member_name: 'Anna Sòcia', qty: 2, status: 'picked_up', return_date: '2026-12-20' }),
      reservation({ id: 'r2', member_name: 'Joan Vila', status: 'picked_up', pickup_date: '2026-12-05', return_date: '2026-12-12' }),
      reservation({ id: 'r3', member_name: 'Bernat', pickup_date: '2026-12-22', return_date: '2026-12-24' }),
      reservation({ id: 'r4', item_id: 'other', item_name: 'Piolet', member_name: 'Pere' }),
    ]);
    (listItems as jest.Mock).mockResolvedValue([{ ...rope, total_qty: 5 }]);
    await render(<AdminMaterialScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar Corda 60 m' }));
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
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar Corda 60 m' }));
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
  it("shows the material calendar in its section, with today's loans listed", async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', status: 'picked_up', qty: 2 }),
      reservation({ id: 'r2', member_name: 'Bernat', pickup_date: '2026-12-22', return_date: '2026-12-24' }),
    ]);
    openAt({ s: 'calendari' });
    await render(<AdminMaterialScreen />);
    expect(await screen.findByRole('header', { name: 'Calendari de material' })).toBeTruthy();
    expect(await screen.findByTestId('material-day-count-2026-12-14')).toHaveTextContent('2 u.');
    const list = screen.getByTestId('material-day-list');
    expect(within(list).getByText('Marta Puig · Corda 60 m ×2 · recollit (fins al 20 de des.)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('material-day-2026-12-22'));
    expect(within(screen.getByTestId('material-day-list')).getByText('Bernat · Corda 60 m ×1 · reservat (22–24 de des.)')).toBeTruthy();
  });
});

describe('/admin/material member photos', () => {
  it('shows the photo of the reserved item on each open reservation, or a placeholder without one', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', member_name: 'Anna Sòcia', item_photo_path: 'a1/corda.jpg' }),
      reservation({ id: 'r2', member_name: 'Bet Soler', item_name: 'Casc' }),
    ]);
    await render(<AdminMaterialScreen />);
    const [anna, bet] = await screen.findAllByTestId('open-reservation');
    const photo = within(anna).getByTestId('item-photo-open-r1', { includeHiddenElements: true });
    expect(photo.props.source).toEqual({ uri: expect.stringMatching(/\/gear-photos\/a1\/corda\.jpg$/) });
    expect(within(bet).queryByTestId('item-photo-open-r2', { includeHiddenElements: true })).toBeNull();
    expect(within(bet).getByTestId('item-photo-open-r2-none', { includeHiddenElements: true })).toBeTruthy();
  });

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

    await fireEvent.press(screen.getByRole('tab', { name: 'Inventari' }));
    await fireEvent.press(await screen.findByRole('button', { name: 'Editar Corda 60 m' }));
    const card = await screen.findByTestId('holders-i1');
    expect(within(card).getByTestId('avatar-holder-r1', { includeHiddenElements: true })).toBeTruthy();
    const betHolder = within(card).getByTestId('holder-r2');
    expect(within(betHolder).queryByTestId('avatar-holder-r2', { includeHiddenElements: true })).toBeNull();
    expect(within(betHolder).getByText('BS', { includeHiddenElements: true })).toBeTruthy();
  });
});

describe('/admin/material reservation history', () => {
  beforeEach(() => openAt({ s: 'historial' }));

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
    expect(listReservationHistory).toHaveBeenCalledWith({ offset: 0, limit: 20, search: '' });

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
    expect(listReservationHistory).toHaveBeenLastCalledWith({ offset: 20, limit: 20, search: '' });
    expect(within(history()).queryByRole('button', { name: 'Carregar més' })).toBeNull();
  });

  it('filters with one search box over item and member names, with no wall of pills', async () => {
    (listReservationHistory as jest.Mock).mockResolvedValue({ rows: [returned], hasMore: false });
    await render(<AdminMaterialScreen />);
    await within(history()).findAllByTestId(/^history-row-/);
    expect(within(history()).queryAllByRole('radio')).toHaveLength(0);
    (listReservationHistory as jest.Mock).mockResolvedValue({ rows: [], hasMore: false });
    await fireEvent.changeText(within(history()).getByLabelText('Cerca per material o persona'), ' anna ');
    await fireEvent.press(within(history()).getByRole('button', { name: 'Cercar' }));
    await waitFor(() => expect(listReservationHistory).toHaveBeenLastCalledWith({ offset: 0, limit: 20, search: 'anna' }));
    expect(await within(history()).findByText('Cap reserva coincideix amb el filtre.')).toBeTruthy();
  });

  it('feeds the calendar the returned reservations of the month on screen', async () => {
    const dani = reservation({ id: 'dani', status: 'returned', pickup_date: '2026-12-01', return_date: '2026-12-03', returned_at: '2026-12-03T10:00:00Z' });
    (listReturnedBetween as jest.Mock).mockResolvedValue([dani]);
    openAt({ s: 'calendari' });
    await render(<AdminMaterialScreen />);
    expect(await screen.findByTestId('material-day-past-2026-12-02')).toHaveTextContent('1 u.');
    expect(listReturnedBetween).toHaveBeenCalledWith('2026-12-01', '2026-12-31');
    await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
    await waitFor(() => expect(listReturnedBetween).toHaveBeenLastCalledWith('2026-11-01', '2026-11-30'));
  });

  it('refreshes the open list and the calendar after a return; history shows it when opened', async () => {
    openAt({ s: 'reserves' });
    (listOpenReservations as jest.Mock).mockResolvedValue([reservation({ id: 'o1', status: 'picked_up' })]);
    await render(<AdminMaterialScreen />);
    const open = await screen.findByTestId('open-reservation');
    const openCalls = (listOpenReservations as jest.Mock).mock.calls.length;
    const pastCalls = (listReturnedBetween as jest.Mock).mock.calls.length;
    await fireEvent.press(within(open).getByRole('button', { name: 'Retornat' }));
    await fireEvent.press(within(open).getByRole('button', { name: 'Confirma el retorn' }));
    await waitFor(() => expect((listReturnedBetween as jest.Mock).mock.calls.length).toBeGreaterThan(pastCalls));
    expect((listOpenReservations as jest.Mock).mock.calls.length).toBeGreaterThan(openCalls);
    const historyCalls = (listReservationHistory as jest.Mock).mock.calls.length;
    (listReservationHistory as jest.Mock).mockResolvedValue({ rows: [reservation({ id: 'o1', status: 'returned' })], hasMore: false });
    await fireEvent.press(screen.getByRole('tab', { name: 'Historial' }));
    expect(await within(history()).findByTestId('history-row-o1')).toBeTruthy();
    expect((listReservationHistory as jest.Mock).mock.calls.length).toBeGreaterThan(historyCalls);
  });
});

describe('/admin/material sub-menu', () => {
  it('offers the five sections and opens on Reserves by default', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([reservation({ id: 'r1', member_name: 'Bet Soler' })]);
    await render(<AdminMaterialScreen />);
    expect(await screen.findByRole('header', { name: 'Reserves obertes' })).toBeTruthy();
    const nav = screen.getByLabelText('Seccions de material');
    expect(within(nav).getAllByRole('tab').map((t) => t.props.accessibilityLabel)).toEqual([
      'Calendari',
      'Reserves',
      'Historial',
      'Per material',
      'Inventari',
    ]);
    expect(within(nav).getByRole('tab', { name: 'Reserves' })).toBeSelected();
    expect(await screen.findByTestId('open-reservation')).toBeTruthy();
    // Only the chosen section is on screen.
    expect(screen.queryByRole('header', { name: 'Calendari de material' })).toBeNull();
    expect(screen.queryByTestId('reservation-history')).toBeNull();
    expect(screen.queryByRole('button', { name: '+ Nou article' })).toBeNull();
  });

  it('switches sections and writes the choice to ?s= so reload and back keep it', async () => {
    const { router } = jest.requireMock('expo-router');
    await render(<AdminMaterialScreen />);
    await screen.findByRole('header', { name: 'Reserves obertes' });

    await fireEvent.press(screen.getByRole('tab', { name: 'Calendari' }));
    expect(router.setParams).toHaveBeenLastCalledWith({ s: 'calendari' });
    expect(params.get()).toEqual({ s: 'calendari' });
    expect(await screen.findByRole('header', { name: 'Calendari de material' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Calendari' })).toBeSelected();
    expect(screen.queryByRole('header', { name: 'Reserves obertes' })).toBeNull();

    await fireEvent.press(screen.getByRole('tab', { name: 'Historial' }));
    expect(await screen.findByTestId('reservation-history')).toBeTruthy();

    await fireEvent.press(screen.getByRole('tab', { name: 'Inventari' }));
    expect(await screen.findByRole('button', { name: 'Editar Corda 60 m' })).toBeTruthy();
    expect(params.get()).toEqual({ s: 'inventari' });
  });

  it('opens the section named in the URL', async () => {
    openAt({ s: 'historial' });
    await render(<AdminMaterialScreen />);
    expect(await screen.findByTestId('reservation-history')).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Historial' })).toBeSelected();
  });

  it('falls back to Reserves for an unknown section', async () => {
    openAt({ s: 'nope' });
    await render(<AdminMaterialScreen />);
    expect(await screen.findByRole('header', { name: 'Reserves obertes' })).toBeTruthy();
  });

  it('counts overdue returns on the Reserves tab', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([
      reservation({ id: 'r1', status: 'picked_up', return_date: '2026-12-12' }),
      reservation({ id: 'r2', return_date: '2026-12-13' }),
      reservation({ id: 'r3', return_date: '2026-12-20' }),
    ]);
    openAt({ s: 'inventari' });
    await render(<AdminMaterialScreen />);
    const tab = await screen.findByRole('tab', { name: 'Reserves, 2 vençudes' });
    expect(within(tab).getByText('2')).toBeTruthy();
  });

  it('shows no count on Reserves when nothing is overdue', async () => {
    (listOpenReservations as jest.Mock).mockResolvedValue([reservation({ id: 'r3', return_date: '2026-12-20' })]);
    await render(<AdminMaterialScreen />);
    await screen.findByTestId('open-reservation');
    expect(screen.getByRole('tab', { name: 'Reserves' })).toBeTruthy();
  });
});

describe('/admin/material per item', () => {
  const helmet: GearItem = { ...rope, id: 'i3', name: 'Casc', category: 'climbing' };
  const out = reservation({
    id: 'a1',
    item_id: 'i3',
    item_name: 'Casc',
    status: 'picked_up',
    pickup_date: '2026-12-12',
    return_date: '2026-12-13',
    member_name: 'Joan Vila',
  });
  const broke = reservation({
    id: 'a2',
    item_id: 'i3',
    item_name: 'Casc',
    status: 'returned',
    pickup_date: '2026-11-20',
    return_date: '2026-11-22',
    returned_at: '2026-11-22T17:00:00Z',
    incident: 'Casc esquerdat',
    member_name: 'Anna Sòcia',
    member_avatar_path: 'u3/avatar.jpg',
  });
  const cancelled = reservation({
    id: 'a3',
    item_id: 'i3',
    item_name: 'Casc',
    status: 'cancelled',
    pickup_date: '2026-11-02',
    return_date: '2026-11-02',
    member_name: 'Bernat',
  });
  const panel = () => screen.getByTestId('item-reservations');

  beforeEach(() => {
    (listItems as jest.Mock).mockResolvedValue([rope, oldTent, helmet]);
    (listItemReservations as jest.Mock).mockResolvedValue({ rows: [out, broke, cancelled], hasMore: false });
  });

  it('asks for an item first and suggests matches as the admin types, archived ones included', async () => {
    openAt({ s: 'material' });
    await render(<AdminMaterialScreen />);
    expect(await within(panel()).findByText('Escriu per cercar un article i tria’l.')).toBeTruthy();
    expect(within(panel()).queryAllByRole('radio')).toHaveLength(0);
    await fireEvent.changeText(within(panel()).getByLabelText('Cerca un article'), 'E');
    const picker = within(panel()).getByLabelText('Article');
    expect(within(picker).getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Tenda vella (arxivat)']);
    expect(listItemReservations).not.toHaveBeenCalled();
  });

  it('suggests at most seven items', async () => {
    const many = Array.from({ length: 12 }, (_, i) => ({ ...rope, id: `m${i}`, name: `Mosquetó ${i}` }));
    (listItems as jest.Mock).mockResolvedValue(many);
    openAt({ s: 'material' });
    await render(<AdminMaterialScreen />);
    await fireEvent.changeText(await within(panel()).findByLabelText('Cerca un article'), 'mosqueto');
    expect(within(panel()).getAllByRole('radio')).toHaveLength(7);
  });

  it('lists every reservation of the chosen item, open and past, with person, status, return day and incident', async () => {
    openAt({ s: 'material' });
    await render(<AdminMaterialScreen />);
    await fireEvent.changeText(await within(panel()).findByLabelText('Cerca un article'), 'casc');
    await fireEvent.press(within(panel()).getByRole('radio', { name: 'Casc' }));
    expect(params.get()).toEqual({ s: 'material', item: 'i3' });
    const rows = await within(panel()).findAllByTestId(/^item-reservation-/);
    expect(rows).toHaveLength(3);
    expect(listItemReservations).toHaveBeenCalledWith({ itemId: 'i3', offset: 0, limit: 20 });

    const first = within(rows[0]);
    expect(first.getByText('Joan Vila')).toBeTruthy();
    expect(first.getByText('Recollida')).toBeTruthy();
    expect(first.getByText('Vençuda')).toBeTruthy();
    expect(first.getByText('Casc · 1 u.')).toBeTruthy();

    const second = within(rows[1]);
    expect(second.getByText('Anna Sòcia')).toBeTruthy();
    expect(second.getByText('Retornat')).toBeTruthy();
    expect(second.getByText('20 de nov. → 22 de nov. del 2026')).toBeTruthy();
    expect(second.getByText('Retornat el 22 de nov. del 2026')).toBeTruthy();
    expect(second.getByText('Incidència: Casc esquerdat')).toBeTruthy();
    expect(second.queryByText('Vençuda')).toBeNull();
    expect(second.getByTestId('avatar-item-a2', { includeHiddenElements: true })).toBeTruthy();

    expect(within(rows[2]).getByText('Cancel·lada')).toBeTruthy();
  });

  it('opens with the item from the URL already chosen', async () => {
    openAt({ s: 'material', item: 'i3' });
    await render(<AdminMaterialScreen />);
    expect(await within(panel()).findAllByTestId(/^item-reservation-/)).toHaveLength(3);
    expect(within(panel()).getByRole('radio', { name: 'Casc' })).toBeChecked();
  });

  it('says so when the item was never reserved', async () => {
    (listItemReservations as jest.Mock).mockResolvedValue({ rows: [], hasMore: false });
    openAt({ s: 'material', item: 'i3' });
    await render(<AdminMaterialScreen />);
    expect(await within(panel()).findByText('Aquest article no s’ha reservat mai.')).toBeTruthy();
  });

  it('matches item names ignoring accents and case', async () => {
    openAt({ s: 'material' });
    await render(<AdminMaterialScreen />);
    await fireEvent.changeText(await within(panel()).findByLabelText('Cerca un article'), 'CÀS');
    const picker = within(panel()).getByLabelText('Article');
    expect(within(picker).getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual(['Casc']);
  });

  it('loads 20 more after the ones shown', async () => {
    const page1 = Array.from({ length: 20 }, (_, i) => reservation({ id: `p${i}`, item_id: 'i3', status: 'returned' }));
    (listItemReservations as jest.Mock)
      .mockResolvedValueOnce({ rows: page1, hasMore: true })
      .mockResolvedValueOnce({ rows: [cancelled], hasMore: false });
    openAt({ s: 'material', item: 'i3' });
    await render(<AdminMaterialScreen />);
    expect(await within(panel()).findAllByTestId(/^item-reservation-/)).toHaveLength(20);
    await fireEvent.press(within(panel()).getByRole('button', { name: 'Carregar més' }));
    await waitFor(() => expect(within(panel()).getAllByTestId(/^item-reservation-/)).toHaveLength(21));
    expect(listItemReservations).toHaveBeenLastCalledWith({ itemId: 'i3', offset: 20, limit: 20 });
    expect(within(panel()).queryByRole('button', { name: 'Carregar més' })).toBeNull();
  });

  it('jumps from an inventory item to its reservations', async () => {
    openAt({ s: 'inventari' });
    await render(<AdminMaterialScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Veure les reserves de Casc' }));
    expect(params.get()).toEqual({ s: 'material', item: 'i3' });
    expect(await within(panel()).findAllByTestId(/^item-reservation-/)).toHaveLength(3);
    expect(screen.getByRole('tab', { name: 'Per material' })).toBeSelected();
    expect(listItemReservations).toHaveBeenCalledWith({ itemId: 'i3', offset: 0, limit: 20 });
  });
});
