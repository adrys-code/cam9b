import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';

import { initI18n } from '@/i18n';
import EditEventScreen from '@/app/events/[id]/edit';
import { noPlaces } from '@/test/eventFixtures';
import { deleteEvent, getEvent, getWhatsappLink, updateEvent } from '../api';
import { EventForm } from '../EventForm';
import { saveTrack } from '../trackApi';
import type { EventRow } from '../types';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/profile/avatar', () => ({ pickImage: jest.fn() }));
jest.mock('../trackApi', () => ({ saveTrack: jest.fn().mockResolvedValue(undefined) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
// Leaflet stays behind the adapter: a fake map that "taps" at a fixed point.
jest.mock('@/ui/map/MapView', () => {
  const { Pressable, Text } = jest.requireActual('react-native');
  return {
    MAP_SUPPORTED: true,
    MapView: ({ onPress }: { onPress?: (p: { lat: number; lng: number }) => void }) => (
      <Pressable accessibilityLabel="fake-map" onPress={() => onPress?.({ lat: 41.437, lng: 2.166 })}>
        <Text>map</Text>
      </Pressable>
    ),
  };
});
jest.mock('../api', () => ({
  EventError: class EventError extends Error {
    key = 'common.error';
  },
  getEvent: jest.fn(),
  getWhatsappLink: jest.fn(),
  updateEvent: jest.fn(),
  deleteEvent: jest.fn(),
  uploadEventCover: jest.fn(),
  coverUrl: (p: string | null) => p,
}));
jest.mock('expo-router', () => ({
  router: { replace: jest.fn(), push: jest.fn() },
  useLocalSearchParams: () => ({ id: 'e1' }),
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text } = require('react-native');
    return <Text>{children}</Text>;
  },
}));
const mockAuth = { role: 'admin', session: { user: { id: 'admin-1' } }, loading: false };
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => mockAuth,
  hasRole: () => true,
}));

beforeAll(() => initI18n('ca'));
beforeEach(() => jest.clearAllMocks());

const label = (name: string) => screen.getByLabelText(name);

describe('EventForm', () => {
  it('Sortida → Oficial shows the outing fields (destination, WhatsApp)', async () => {
    await render(<EventForm onSubmit={jest.fn()} />);
    expect(screen.queryByLabelText('Títol')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Sortida' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    expect(label('Destinació (zona, cim o ruta)')).toBeTruthy();
    expect(label("Enllaç del grup de WhatsApp")).toBeTruthy();
    expect(screen.queryByLabelText('Públic')).toBeNull();
  });

  it('Esdeveniment → Reunió shows "Públic" and hides destination', async () => {
    await render(<EventForm onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Esdeveniment' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Reunió' }));
    expect(label('Públic')).toBeTruthy();
    expect(screen.queryByLabelText('Destinació (zona, cim o ruta)')).toBeNull();
    expect(screen.queryByLabelText("Enllaç del grup de WhatsApp")).toBeNull();
  });

  it('a meeting or event has one "On es fa" place with its hint', async () => {
    await render(<EventForm initialKind="esdeveniment" onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Reunió' }));
    expect(label('On es fa')).toBeTruthy();
    expect(screen.getByText('Adreça o nom del lloc (p. ex. Masia de la Guineueta)')).toBeTruthy();
    expect(screen.queryByLabelText('Punt de trobada')).toBeNull();
    expect(screen.queryByLabelText('Track (Wikiloc o GPX)')).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Marcar al mapa' })).toHaveLength(1);
  });

  it('an outing has destination and meeting point, not "On es fa"', async () => {
    await render(<EventForm initialKind="sortida" onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Privada' }));
    expect(screen.queryByLabelText('On es fa')).toBeNull();
    expect(label('Destinació (zona, cim o ruta)')).toBeTruthy();
    expect(label('Punt de trobada')).toBeTruthy();
    expect(screen.getByText('On quedem per sortir (p. ex. Metro Llucmajor)')).toBeTruthy();
    expect(screen.getAllByRole('button', { name: 'Marcar al mapa' })).toHaveLength(2);
    expect(label('Enllaç de Wikiloc')).toBeTruthy();
  });

  it('submits the meeting point pin dropped on the map', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await fireEvent.changeText(label('Data (AAAA-MM-DD)'), '2027-03-14');
    await fireEvent.changeText(label('Hora (HH:MM)'), '08:00');
    await fireEvent.changeText(label('Punt de trobada'), 'Metro Llucmajor');
    await fireEvent.press(screen.getAllByRole('button', { name: 'Marcar al mapa' })[1]);
    await fireEvent.press(screen.getByLabelText('fake-map'));
    await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ meetingPoint: 'Metro Llucmajor', meetingLat: 41.437, meetingLng: 2.166, destinationLat: null }),
        null,
      ),
    );
  });

  it('rejects a track link that is not Wikiloc', async () => {
    const onSubmit = jest.fn();
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Enllaç de Wikiloc'), 'https://example.com/ruta');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('Ha de ser un enllaç https de Wikiloc.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('a hidden outing track never blocks a meeting submit', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Sortida' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Enllaç de Wikiloc'), 'https://example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Esdeveniment' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Reunió' }));
    await fireEvent.changeText(label('Títol'), 'Assemblea');
    await fireEvent.changeText(label('Data (AAAA-MM-DD)'), '2027-03-14');
    await fireEvent.changeText(label('Hora (HH:MM)'), '19:00');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ type: 'meeting', trackUrl: '', trackFile: null }), null));
  });

  it('?kind=sortida preselects the first step', async () => {
    await render(<EventForm initialKind="sortida" onSubmit={jest.fn()} />);
    expect(screen.getByRole('radio', { name: 'Oficial' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Privada' })).toBeTruthy();
  });

  it('submits a valid outing with title, date and time', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await fireEvent.changeText(label('Data (AAAA-MM-DD)'), '2027-03-14');
    await fireEvent.changeText(label('Hora (HH:MM)'), '08:00');
    await fireEvent.changeText(label('Places màximes'), '12');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'official_outing', title: 'Pedraforca', date: '2027-03-14', time: '08:00', maxPlaces: 12 }),
        null,
      ),
    );
  });

  it('picks the difficulty from Fàcil / Moderada / Difícil', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await fireEvent.changeText(label('Data (AAAA-MM-DD)'), '2027-03-14');
    await fireEvent.changeText(label('Hora (HH:MM)'), '08:00');
    expect(screen.getByRole('radio', { name: 'Fàcil' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Difícil' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Moderada' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ difficulty: 'moderate' }), null));
  });

  it('shows the translated error for a blank title', async () => {
    const onSubmit = jest.fn();
    await render(<EventForm initialKind="esdeveniment" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Reunió' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('Cal un títol.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('shows the translated error for an invalid WhatsApp link', async () => {
    const onSubmit = jest.fn();
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label("Enllaç del grup de WhatsApp"), 'https://example.com');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('Ha de ser un enllaç de grup de WhatsApp (https://chat.whatsapp.com/…).')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});

const seeded: EventRow = {
  id: 'e1',
  type: 'official_outing',
  title: 'Vallibierna',
  description: '',
  starts_at: '2026-12-12T07:00:00.000Z',
  ends_at: null,
  location: '',
  destination: 'Vall de Vallibierna',
  meeting_point: '',
  gear: '',
  difficulty: '',
  max_places: null,
  discipline: 'hiking',
  is_public: true,
  cover_path: '/seed/20261212_vallibierna.jpg',
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  minutes_path: null,
  minutes_text: null, ...noPlaces,
};

describe('edit event screen', () => {
  beforeEach(() => {
    (getEvent as jest.Mock).mockResolvedValue(seeded);
    (getWhatsappLink as jest.Mock).mockResolvedValue(null);
  });

  it('lets an admin edit a seeded event with created_by null', async () => {
    await render(<EditEventScreen />);
    expect(await screen.findByDisplayValue('Vallibierna')).toBeTruthy();
    expect(screen.getByDisplayValue('2026-12-12')).toBeTruthy();
    expect(screen.getByDisplayValue('08:00')).toBeTruthy();
    expect(screen.queryByText("No pots editar aquest esdeveniment.")).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ title: 'Vallibierna' })));
    expect(updateEvent).toHaveBeenCalledWith('e1', expect.not.objectContaining({ cover_path: expect.anything() }));
    expect(router.replace).toHaveBeenCalledWith('/events/e1');
  });

  it('loads the saved pins and the GPX, and saves them back (or clears them)', async () => {
    (getEvent as jest.Mock).mockResolvedValue({
      ...seeded,
      meeting_point: 'Metro Llucmajor',
      meeting_lat: 41.437,
      meeting_lng: 2.166,
      track_path: 'e1/vallibierna.gpx',
    });
    await render(<EditEventScreen />);
    expect(await screen.findByDisplayValue('Metro Llucmajor')).toBeTruthy();
    expect(screen.getByText(/Punt marcat · 41.43700, 2.16600/)).toBeTruthy();
    expect(screen.getByText('vallibierna.gpx')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() =>
      expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ meeting_lat: 41.437, meeting_lng: 2.166, track_path: 'e1/vallibierna.gpx' })),
    );
    expect(saveTrack).toHaveBeenCalledWith('e1', expect.objectContaining({ trackFile: null }), 'e1/vallibierna.gpx');

    (updateEvent as jest.Mock).mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Treure el punt' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Treure' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() =>
      expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ meeting_lat: null, meeting_lng: null, track_path: null })),
    );
  });

  it('deletes the event after confirming and goes to the calendar', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_t, _m, buttons?: AlertButton[]) => buttons?.[1]?.onPress?.());
    (deleteEvent as jest.Mock).mockResolvedValue(undefined);
    await render(<EditEventScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: "Eliminar l'esdeveniment" }));
    await waitFor(() => expect(deleteEvent).toHaveBeenCalledWith('e1'));
    expect(router.replace).toHaveBeenCalledWith('/calendari');
  });

  it('refuses a member who did not create the event', async () => {
    mockAuth.role = 'member';
    try {
      await render(<EditEventScreen />);
      expect(await screen.findByText('No pots editar aquest esdeveniment.')).toBeTruthy();
      expect(screen.queryByRole('button', { name: 'Desar' })).toBeNull();
    } finally {
      mockAuth.role = 'admin';
    }
  });
});
