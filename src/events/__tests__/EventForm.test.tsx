import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { Alert, type AlertButton } from 'react-native';
import { NO_OUTING_DETAILS } from '@/test/events';

import { initI18n } from '@/i18n';
import EditEventScreen from '@/app/events/[id]/edit';
import { deleteEvent, getEvent, getWhatsappLink, updateEvent } from '../api';
import { EventForm } from '../EventForm';
import type { EventRow } from '../types';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/profile/avatar', () => ({ pickImage: jest.fn() }));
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

// "Today" for the date pickers: Monday 14 Dec 2026.
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.UTC(2026, 11, 14, 10) }));

beforeAll(() => initI18n('ca'));
beforeEach(() => jest.clearAllMocks());

const label = (name: string) => screen.getByLabelText(name);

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
    expect(label('Destinació')).toBeTruthy();
    expect(label("Enllaç del grup de WhatsApp")).toBeTruthy();
    expect(screen.queryByLabelText('Públic')).toBeNull();
  });

  it('Esdeveniment → Reunió shows "Públic" and hides destination', async () => {
    await render(<EventForm onSubmit={jest.fn()} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Esdeveniment' }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Reunió' }));
    expect(label('Públic')).toBeTruthy();
    expect(screen.queryByLabelText('Destinació')).toBeNull();
    expect(screen.queryByLabelText("Enllaç del grup de WhatsApp")).toBeNull();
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
    await pickDate('Data', 'diumenge, 20 de desembre del 2026');
    await pickTime('Hora', '08', '00');
    await fireEvent.changeText(label('Places màximes'), '12');
    await fireEvent.press(screen.getByRole('button', { name: 'Publicar' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ type: 'official_outing', title: 'Pedraforca', date: '2026-12-20', time: '08:00', maxPlaces: 12 }),
        null,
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
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ difficulty: 'moderate' }), null));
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
    for (const l of ['Distància (km)', 'Desnivell positiu (m)', 'Durada', 'Nivell físic i tècnic', 'Preu socis', 'Preu no socis', 'Transport', 'Guia']) {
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
    await fireEvent.changeText(label('Preu socis'), 'Gratuït');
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
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ gear: '@helmet\nMapa\n@crampons' }), null));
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
  max_places: null,
  discipline: 'hiking',
  is_public: true,
  cover_path: '/seed/20261212_vallibierna.jpg',
  created_by: null,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  minutes_path: null,
  minutes_text: null,
  ...NO_OUTING_DETAILS,
};

describe('edit event screen', () => {
  beforeEach(() => {
    (getEvent as jest.Mock).mockResolvedValue(seeded);
    (getWhatsappLink as jest.Mock).mockResolvedValue(null);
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
