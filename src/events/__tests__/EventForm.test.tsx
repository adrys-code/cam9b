import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

import { initI18n } from '@/i18n';
import EditEventScreen from '@/app/events/[id]/edit';
import NewEventScreen from '@/app/events/new';
import { createEvent, deleteEvent, getEvent, getWhatsappLink, updateEvent } from '../api';
import { EventForm } from '../EventForm';
import { eventPhotoUrl, pickEventPhoto, saveEventPhoto } from '../photo';
import { listTracks, saveTracks } from '../trackApi';
import type { EventRow } from '../types';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/profile/avatar', () => ({ pickImage: jest.fn() }));
jest.mock('../trackApi', () => ({ saveTracks: jest.fn().mockResolvedValue(undefined), listTracks: jest.fn().mockResolvedValue([]) }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
// The body photo: the real KEEP_PHOTO, a fake picker, upload and signed URL.
jest.mock('../photo', () => ({
  ...jest.requireActual('../photo'),
  pickEventPhoto: jest.fn(),
  saveEventPhoto: jest.fn().mockResolvedValue(undefined),
  eventPhotoUrl: jest.fn((path: string | null) => Promise.resolve(path ? `https://signed.test/${path}` : null)),
}));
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
  createEvent: jest.fn(),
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

// "Today" for the date pickers: Monday 14 Dec 2026.
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 10) }));

beforeAll(() => initI18n('ca'));
beforeEach(() => jest.clearAllMocks());

const label = (name: string) => screen.getByLabelText(name);
const MEMBERS = 'Només socis';
const EVERYONE = 'Obert a tothom';
/** The "Qui ho pot veure?" pills: true when "Obert a tothom" is the checked one. */
const isOpenToAll = () => {
  const all = screen.getByRole('radio', { name: EVERYONE }).props.accessibilityState.checked;
  const members = screen.getByRole('radio', { name: MEMBERS }).props.accessibilityState.checked;
  expect(all).toBe(!members);
  return all;
};

/** Opens a date field's calendar and presses the day (its full-date label). */
async function pickDate(field: string, day: string) {
  await fireEvent.press(label(field));
  await fireEvent.press(label(day));
}

/** Opens a time field and presses the hour, then the minute. */
async function pickTime(field: string, hh: string, mm: string) {
  await fireEvent.press(label(field));
  await fireEvent.press(screen.getByRole('button', { name: `${hh} h` }));
  await fireEvent.press(screen.getByRole('button', { name: `${mm} min` }));
}

describe('EventForm', () => {
  it('Sortida → Oficial shows the outing fields (destination, WhatsApp)', async () => {
    await render(<EventForm onSubmit={jest.fn()} />);
    expect(screen.queryByLabelText('Títol')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Sortida' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    expect(label('Destinació (zona, cim o ruta)')).toBeTruthy();
    expect(label("Enllaç del grup de WhatsApp")).toBeTruthy();
    expect(screen.getByText('Qui ho pot veure?')).toBeTruthy();
    expect(screen.getByRole('radio', { name: EVERYONE })).toBeTruthy();
  });

  it('asks who can see it right under the type, before the title', async () => {
    await render(<EventForm initialKind="esdeveniment" onSubmit={jest.fn()} />);
    expect(screen.queryByText('Qui ho pot veure?')).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Altres' }));
    const json = JSON.stringify(screen.toJSON());
    const who = json.indexOf('Qui ho pot veure?');
    expect(who).toBeGreaterThan(json.indexOf('Reunió'));
    expect(who).toBeLessThan(json.indexOf('Títol'));
  });

  it('Sortida → Privada hides the choice: a private outing is always members-only', async () => {
    await render(<EventForm initialKind="sortida" onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Privada' }));
    expect(screen.queryByRole('radio', { name: EVERYONE })).toBeNull();
  });

  it.each([
    ['sortida', 'Oficial'],
    ['esdeveniment', 'Altres'],
    ['esdeveniment', 'Reunió'],
  ] as const)('a new %s → %s starts members-only', async (kind, choice) => {
    await render(<EventForm initialKind={kind} onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('radio', { name: choice }));
    expect(isOpenToAll()).toBe(false);
    await fireEvent.press(screen.getByRole('radio', { name: EVERYONE }));
    expect(isOpenToAll()).toBe(true);
  });

  it('Esdeveniment → Reunió shows the choice and hides destination', async () => {
    await render(<EventForm onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Esdeveniment' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Reunió' }));
    expect(screen.getByRole('radio', { name: MEMBERS })).toBeTruthy();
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
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '08', '00');
    await fireEvent.changeText(label('Punt de trobada'), 'Metro Llucmajor');
    await fireEvent.press(screen.getAllByRole('button', { name: 'Marcar al mapa' })[1]);
    await fireEvent.press(screen.getByLabelText('fake-map'));
    await fireEvent.press(screen.getByRole('button', { name: 'Fet' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ meetingPoint: 'Metro Llucmajor', meetingLat: 41.437, meetingLng: 2.166, destinationLat: null }),
        null,
        null,
        { kind: 'keep' },
      ),
    );
  });

  it('a new outing keeps the picked GPX files, to upload once the event exists', async () => {
    const { getDocumentAsync } = jest.requireMock('expo-document-picker');
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    getDocumentAsync.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'blob:a', name: 'Pujada.gpx', size: 1000 }] });
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un GPX' }));
    getDocumentAsync.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'blob:b', name: 'Baixada.gpx', size: 1000 }] });
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un GPX' }));
    expect(await screen.findByDisplayValue('Baixada')).toBeTruthy();
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '08', '00');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].tracks).toEqual([
      expect.objectContaining({ name: 'Pujada', file: { uri: 'blob:a', name: 'Pujada.gpx' } }),
      expect.objectContaining({ name: 'Baixada', file: { uri: 'blob:b', name: 'Baixada.gpx' } }),
    ]);
  });

  it('takes several Wikiloc links, one field at a time', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Enllaç de Wikiloc'), 'https://ca.wikiloc.com/rutes/pujada-1');
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un altre enllaç de Wikiloc' }));
    await fireEvent.changeText(label('Enllaç de Wikiloc 2'), 'https://ca.wikiloc.com/rutes/baixada-2');
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un altre enllaç de Wikiloc' }));
    await fireEvent.press(screen.getByRole('button', { name: "Treu l'enllaç de Wikiloc 3" }));
    expect(screen.queryByLabelText('Enllaç de Wikiloc 3')).toBeNull();
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '08', '00');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit.mock.calls[0][0].trackUrls).toEqual(['https://ca.wikiloc.com/rutes/pujada-1', 'https://ca.wikiloc.com/rutes/baixada-2']);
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
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '19', '00');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ type: 'meeting', trackUrls: [], tracks: [] }), null, null, { kind: 'keep' }));
  });

  it('?kind=sortida preselects the first step', async () => {
    await render(<EventForm initialKind="sortida" onSubmit={jest.fn()} />);
    expect(screen.getByRole('radio', { name: 'Oficial' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Privada' })).toBeTruthy();
  });

  it('has no places field (attendance is handled in WhatsApp)', async () => {
    await render(<EventForm initialKind="sortida" onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    expect(screen.queryByText('Places màximes')).toBeNull();
  });

  it('submits a valid outing with title, date and time', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '08', '00');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'official_outing', title: 'Pedraforca', date: '2026-12-20', time: '08:00' }),
        null,
        null,
        { kind: 'keep' },
      ),
    );
  });

  it('picks the difficulty from Fàcil / Moderada / Difícil', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '08', '00');
    expect(screen.getByRole('radio', { name: 'Fàcil' })).toBeTruthy();
    expect(screen.getByRole('radio', { name: 'Difícil' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: 'Moderada' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ difficulty: 'moderate' }), null, null, { kind: 'keep' }));
  });

  it('end date cannot be before the start, and a later start clears it', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="esdeveniment" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Reunió' }));
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await fireEvent.press(label('Data de finalització (opcional)'));
    expect(label('dissabte, 19 de desembre del 2026').props.accessibilityState).toEqual(expect.objectContaining({ disabled: true }));
    await fireEvent.press(label('dilluns, 21 de desembre del 2026'));
    expect(screen.getByText('dl., 21 de des. 2026')).toBeTruthy();
    await pickDate('Data', 'dimarts, 22 de desembre del 2026');
    expect(screen.queryByText('dl., 21 de des. 2026')).toBeNull();
  });

  it('outings get a "Detalls de la sortida" section; meetings do not', async () => {
    await render(<EventForm initialKind="sortida" onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    expect(screen.getByText('Detalls de la sortida')).toBeTruthy();
    for (const l of ['Distància (km)', 'Desnivell positiu (m)', 'Durada', 'Nivell físic i tècnic', 'Preu socis (€)', 'Preu no socis (€)', 'Transport', 'Guia']) {
      expect(label(l)).toBeTruthy();
    }
    expect(screen.getByText('Què cal portar')).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Frontal' })).toBeTruthy();
  });

  it('hides the outing details for a meeting', async () => {
    await render(<EventForm initialKind="esdeveniment" onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Reunió' }));
    expect(screen.queryByText('Detalls de la sortida')).toBeNull();
    expect(screen.queryByLabelText('Distància (km)')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Afegeix un pas' })).toBeNull();
  });

  it('submits the outing details with itinerary rows added and removed', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '08', '00');
    await fireEvent.changeText(label('Distància (km)'), '12,5');
    await fireEvent.changeText(label('Desnivell positiu (m)'), '1100');
    await fireEvent.changeText(label('Durada'), '6 h');
    await fireEvent.changeText(label('Guia'), 'Anna');
    await fireEvent.changeText(label('Preu socis (€)'), 'Gratuït');
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un pas' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un pas' }));
    await fireEvent.changeText(label('Hora del pas 1'), '07:00');
    await fireEvent.changeText(label('Pas 1'), 'Esmorzar');
    await fireEvent.changeText(label('Hora del pas 2'), '10:00');
    await fireEvent.changeText(label('Pas 2'), 'Cim');
    await fireEvent.press(screen.getByRole('button', { name: 'Treu el pas 1' }));
    expect(screen.queryByLabelText('Pas 2')).toBeNull();
    expect(screen.getByDisplayValue('Cim')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({
          distanceKm: '12,5', elevationGainM: '1100', durationText: '6 h', guide: 'Anna', priceMember: 'Gratuït',
          itinerary: [{ time: '10:00', text: 'Cim' }],
        }),
        null,
        null,
        { kind: 'keep' },
      ),
    );
  });

  it('"Què cal portar": picks from the catalog in pick order, with custom items', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Títol'), 'Pedraforca');
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '08', '00');
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Frontal' }));
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Casc' }));
    expect(screen.getByRole('checkbox', { name: 'Frontal' }).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Frontal' }));
    expect(screen.getByRole('checkbox', { name: 'Frontal' }).props.accessibilityState).toMatchObject({ checked: false });
    await fireEvent.changeText(label('Afegeix un altre'), '  Corda pròpia ');
    await fireEvent.press(screen.getByRole('button', { name: 'Afegir' }));
    expect(label('Afegeix un altre').props.value).toBe('');
    await fireEvent.changeText(label('Afegeix un altre'), 'Mapa');
    await fireEvent.press(screen.getByRole('button', { name: 'Afegir' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Treu Corda pròpia' }));
    expect(screen.queryByRole('button', { name: 'Treu Corda pròpia' })).toBeNull();
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Crampons' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ gear: '@helmet\nMapa\n@crampons' }), null, null, { kind: 'keep' }));
  });

  it('shows errors for a negative distance and an itinerary time without text', async () => {
    const onSubmit = jest.fn();
    await render(<EventForm initialKind="sortida" onSubmit={onSubmit} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Oficial' }));
    await fireEvent.changeText(label('Distància (km)'), '-3');
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un pas' }));
    await fireEvent.changeText(label('Hora del pas 1'), '07:00');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    expect(await screen.findByText('Ha de ser un nombre de quilòmetres, 0 o més.')).toBeTruthy();
    expect(screen.getByText('Cada pas amb hora necessita un text.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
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
  discipline: 'hiking',
  is_public: true,
  cover_path: '/seed/20261212_vallibierna.jpg',
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  minutes_path: null,
  minutes_text: null, minutes_updated_at: null,
  ...NO_OUTING_DETAILS, ...NO_PLACES,
};

describe('edit event screen', () => {
  beforeEach(() => {
    (getEvent as jest.Mock).mockResolvedValue(seeded);
    (getWhatsappLink as jest.Mock).mockResolvedValue(null);
  });

  it('sets the important point of the existing cover and saves it with that photo', async () => {
    await render(<EditEventScreen />);
    await screen.findByDisplayValue('Vallibierna');
    const picker = screen.getByLabelText('Punt important de la foto');
    await fireEvent(picker, 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 400, height: 300 } } });
    await fireEvent(picker, 'responderGrant', { nativeEvent: { locationX: 120, locationY: 60 } });
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() =>
      expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ cover_focus: { path: '/seed/20261212_vallibierna.jpg', x: 30, y: 20 } })),
    );
  });

  it('opens with the saved point, and a new cover starts from the centre', async () => {
    (getEvent as jest.Mock).mockResolvedValue({ ...seeded, cover_focus: { path: '/seed/20261212_vallibierna.jpg', x: 30, y: 20 } });
    const { pickImage } = jest.requireMock('@/profile/avatar');
    pickImage.mockResolvedValue('file:///new.jpg');
    (jest.requireMock('../api').uploadEventCover as jest.Mock).mockResolvedValue('u/new.jpg');
    await render(<EditEventScreen />);
    await screen.findByDisplayValue('Vallibierna');
    expect(screen.getByLabelText('Punt important de la foto').props.accessibilityValue).toEqual({ text: '30 %, 20 %' });
    await fireEvent.press(screen.getByRole('button', { name: 'Canvia la portada' }));
    await waitFor(() => expect(screen.getByLabelText('Punt important de la foto').props.accessibilityValue).toEqual({ text: '50 %, 50 %' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ cover_path: 'u/new.jpg', cover_focus: null })));
  });

  it('lets an admin edit a seeded event with created_by null', async () => {
    await render(<EditEventScreen />);
    expect(await screen.findByDisplayValue('Vallibierna')).toBeTruthy();
    expect(screen.getByText('ds., 12 de des. 2026')).toBeTruthy();
    expect(screen.getByText('08:00')).toBeTruthy();
    expect(screen.queryByText("No pots editar aquest esdeveniment.")).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ title: 'Vallibierna' })));
    expect(updateEvent).toHaveBeenCalledWith('e1', expect.not.objectContaining({ cover_path: expect.anything() }));
    expect(router.replace).toHaveBeenCalledWith('/events/e1');
  });

  it.each([true, false])('editing an official outing keeps its stored visibility (is_public %s)', async (isPublic) => {
    (getEvent as jest.Mock).mockResolvedValue({ ...seeded, is_public: isPublic });
    await render(<EditEventScreen />);
    expect(await screen.findByDisplayValue('Vallibierna')).toBeTruthy();
    expect(isOpenToAll()).toBe(isPublic);
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ is_public: isPublic })));
  });

  it('editing a public event to "Només socis" saves it members-only', async () => {
    (getEvent as jest.Mock).mockResolvedValue({ ...seeded, is_public: true });
    await render(<EditEventScreen />);
    expect(await screen.findByDisplayValue('Vallibierna')).toBeTruthy();
    await fireEvent.press(screen.getByRole('radio', { name: MEMBERS }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ is_public: false })));
  });

  it('loads the saved pins, and saves them back (or clears them)', async () => {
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
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ meeting_lat: 41.437, meeting_lng: 2.166 })));
    // The legacy column is only mirrored by saveTracks, never sent with the event.
    expect(updateEvent).toHaveBeenCalledWith('e1', expect.not.objectContaining({ track_path: expect.anything() }));

    (updateEvent as jest.Mock).mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'Treure el punt' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ meeting_lat: null, meeting_lng: null })));
  });

  it('lists the saved GPX tracks: rename, reorder, remove, and add one GPX at a time', async () => {
    const saved = [
      { id: 't1', path: 'e1/pujada-aa.gpx', name: 'Pujada', position: 0 },
      { id: 't2', path: 'e1/baixada-bb.gpx', name: 'Baixada', position: 1 },
    ];
    (listTracks as jest.Mock).mockResolvedValue(saved);
    const { getDocumentAsync } = jest.requireMock('expo-document-picker');
    await render(<EditEventScreen />);
    expect(await screen.findByDisplayValue('Pujada')).toBeTruthy();
    expect(listTracks).toHaveBeenCalledWith('e1');
    expect(label('Nom del track 2').props.value).toBe('Baixada');

    // Rename, then move it below the second one.
    await fireEvent.changeText(label('Nom del track 1'), 'Pujada pel refugi');
    await fireEvent.press(screen.getByRole('button', { name: 'Mou avall el track 1' }));
    expect(label('Nom del track 1').props.value).toBe('Baixada');
    expect(label('Nom del track 2').props.value).toBe('Pujada pel refugi');
    await fireEvent.press(screen.getByRole('button', { name: 'Mou amunt el track 2' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Mou avall el track 1' }));

    // Only .gpx files within the size limit.
    getDocumentAsync.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'blob:k', name: 'ruta.kml', size: 100 }] });
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un GPX' }));
    expect(await screen.findByText('Ha de ser un fitxer .gpx.')).toBeTruthy();
    getDocumentAsync.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'blob:b', name: 'gran.gpx', size: 3 * 1024 * 1024 }] });
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un GPX' }));
    expect(await screen.findByText('El GPX no pot passar de 2 MB.')).toBeTruthy();
    getDocumentAsync.mockResolvedValueOnce({ canceled: false, assets: [{ uri: 'blob:v', name: 'Variant.gpx', size: 1000 }] });
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un GPX' }));
    expect(await screen.findByDisplayValue('Variant')).toBeTruthy();
    expect(screen.queryByText('Ha de ser un fitxer .gpx.')).toBeNull();

    // Remove "Baixada" (now first).
    await fireEvent.press(screen.getByRole('button', { name: 'Treu el track 1' }));
    expect(screen.queryByDisplayValue('Baixada')).toBeNull();

    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(saveTracks).toHaveBeenCalled());
    expect(saveTracks).toHaveBeenCalledWith(
      'e1',
      [
        expect.objectContaining({ id: 't1', path: 'e1/pujada-aa.gpx', name: 'Pujada pel refugi' }),
        expect.objectContaining({ name: 'Variant', file: { uri: 'blob:v', name: 'Variant.gpx' } }),
      ],
      saved,
    );
    expect((saveTracks as jest.Mock).mock.calls[0][1]).toHaveLength(2);
  });

  it('loads and saves the outing details of an existing outing', async () => {
    (getEvent as jest.Mock).mockResolvedValue({
      ...seeded, distance_km: 14.2, elevation_gain_m: 900, guide: 'Anna', itinerary: [{ time: '07:00', text: 'Sortida' }],
    });
    await render(<EditEventScreen />);
    expect(await screen.findByDisplayValue('14,2')).toBeTruthy();
    expect(screen.getByDisplayValue('900')).toBeTruthy();
    expect(screen.getByDisplayValue('Sortida')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() =>
      expect(updateEvent).toHaveBeenCalledWith(
        'e1',
        expect.objectContaining({ distance_km: 14.2, elevation_gain_m: 900, guide: 'Anna', itinerary: [{ time: '07:00', text: 'Sortida' }] }),
      ),
    );
  });

  it('loads older free-text gear as custom chips next to catalog picks', async () => {
    (getEvent as jest.Mock).mockResolvedValue({ ...seeded, gear: 'Crampons vells\n@headlamp' });
    await render(<EditEventScreen />);
    expect(await screen.findByRole('button', { name: 'Treu Crampons vells' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Frontal' }).props.accessibilityState).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(updateEvent).toHaveBeenCalledWith('e1', expect.objectContaining({ gear: 'Crampons vells\n@headlamp' })));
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

describe('the event photo (under the description)', () => {
  const pick = pickEventPhoto as jest.Mock;
  const save = saveEventPhoto as jest.Mock;
  const PREVIEW = "Foto de l'esdeveniment";

  beforeEach(() => {
    (getEvent as jest.Mock).mockResolvedValue({ ...seeded, type: 'event', photo_path: 'e1/old.jpg' });
    (getWhatsappLink as jest.Mock).mockResolvedValue(null);
  });

  it('a new event uploads the picked photo once it exists', async () => {
    pick.mockResolvedValue('file:///foto.jpg');
    (createEvent as jest.Mock).mockResolvedValue('e9');
    await render(<NewEventScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Esdeveniment' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Altres' }));
    await fireEvent.changeText(label('Títol'), 'Sopar de Nadal');
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '20', '30');
    expect(screen.queryByTestId('event-photo-preview')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix una foto' }));
    expect(await screen.findByTestId('event-photo-preview')).toBeTruthy();
    expect(screen.getByLabelText(PREVIEW).props.source).toEqual({ uri: 'file:///foto.jpg' });
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('e9', { kind: 'set', uri: 'file:///foto.jpg' }, null));
    expect((createEvent as jest.Mock).mock.invocationCallOrder[0]).toBeLessThan(save.mock.invocationCallOrder[0]);
    expect(router.replace).toHaveBeenCalledWith('/events/e9');
  });

  it('a cancelled picker changes nothing', async () => {
    pick.mockResolvedValue(null);
    await render(<EventForm initialKind="esdeveniment" onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Altres' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Afegeix una foto' }));
    await waitFor(() => expect(pick).toHaveBeenCalled());
    expect(screen.queryByTestId('event-photo-preview')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Treu la foto' })).toBeNull();
  });

  it('editing shows the saved photo and keeps it when untouched', async () => {
    await render(<EditEventScreen />);
    await screen.findByDisplayValue('Vallibierna');
    expect(eventPhotoUrl).toHaveBeenCalledWith('e1/old.jpg');
    expect(screen.getByLabelText(PREVIEW).props.source).toEqual({ uri: 'https://signed.test/e1/old.jpg' });
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('e1', { kind: 'keep' }, 'e1/old.jpg'));
    expect(updateEvent).toHaveBeenCalledWith('e1', expect.not.objectContaining({ photo_path: expect.anything() }));
  });

  it('replaces the saved photo with a new one', async () => {
    pick.mockResolvedValue('file:///nova.jpg');
    await render(<EditEventScreen />);
    await screen.findByDisplayValue('Vallibierna');
    await fireEvent.press(screen.getByRole('button', { name: 'Canvia la foto' }));
    await waitFor(() => expect(screen.getByLabelText(PREVIEW).props.source).toEqual({ uri: 'file:///nova.jpg' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('e1', { kind: 'set', uri: 'file:///nova.jpg' }, 'e1/old.jpg'));
  });

  it('removes the saved photo: no preview, and the save clears it', async () => {
    await render(<EditEventScreen />);
    await screen.findByDisplayValue('Vallibierna');
    await fireEvent.press(screen.getByRole('button', { name: 'Treu la foto' }));
    expect(screen.queryByTestId('event-photo-preview')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Treu la foto' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Afegeix una foto' })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    await waitFor(() => expect(save).toHaveBeenCalledWith('e1', { kind: 'remove' }, 'e1/old.jpg'));
    expect(router.replace).toHaveBeenCalledWith('/events/e1');
  });

  it('an event without a photo offers to add one, with no empty preview', async () => {
    (getEvent as jest.Mock).mockResolvedValue({ ...seeded, type: 'event', photo_path: null });
    await render(<EditEventScreen />);
    await screen.findByDisplayValue('Vallibierna');
    expect(screen.queryByTestId('event-photo-preview')).toBeNull();
    expect(screen.getByRole('button', { name: 'Afegeix una foto' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Treu la foto' })).toBeNull();
  });

  it('shows the error and stays on the form when the upload fails', async () => {
    pick.mockResolvedValue('file:///nova.jpg');
    const { EventError } = jest.requireMock('../api');
    const err = new EventError('events.form.photoUploadError');
    err.key = 'events.form.photoUploadError';
    save.mockRejectedValueOnce(err);
    await render(<EditEventScreen />);
    await screen.findByDisplayValue('Vallibierna');
    await fireEvent.press(screen.getByRole('button', { name: 'Canvia la foto' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Desar' }));
    expect(await screen.findByText("No s'ha pogut pujar la foto. Torna-ho a provar.")).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });
});
