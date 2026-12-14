import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import { useAuth } from '@/auth/AuthProvider';
import * as api from '@/events/api';
import * as minutes from '@/events/minutes';
import { initI18n } from '@/i18n';
import EventPage from '@/app/events/[id]';
import { noPlaces } from '@/test/eventFixtures';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useLocalSearchParams: () => ({ id: 'e1' }),
    Link: ({ children }: { children: unknown }) => <Text>{children}</Text>,
    router: { push: jest.fn() },
  };
});

jest.mock('@/lib/supabase', () => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: () => Promise.resolve({ data: null, error: null }) };
  return { supabase: { from: () => chain } };
});

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));

// Leaflet stays behind the adapter: the fake map prints what it would draw.
jest.mock('@/ui/map/MapView', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    MAP_SUPPORTED: true,
    MapView: ({ pin, pins, line, accessibilityLabel }: { pin?: unknown; pins?: unknown[]; line?: unknown[]; accessibilityLabel?: string }) => (
      <Text accessibilityLabel={accessibilityLabel}>{`map pin=${JSON.stringify(pin ?? null)} pins=${pins?.length ?? 0} line=${line?.length ?? 0}`}</Text>
    ),
  };
});
jest.mock('@/events/trackApi', () => ({
  loadGpx: jest.fn().mockResolvedValue(null),
  gpxDownloadUrl: jest.fn().mockResolvedValue(null),
}));

jest.mock('@/events/api', () => {
  class EventError extends Error {
    key: string;
    constructor(k: string) {
      super(k);
      this.key = k;
    }
  }
  return {
    EventError,
    getEvent: jest.fn(),
    getMyStatus: jest.fn(),
    getCounts: jest.fn(),
    getWhatsappLink: jest.fn(),
    listParticipants: jest.fn(),
    joinOuting: jest.fn(),
    rsvp: jest.fn(),
    leaveEvent: jest.fn(),
    listUpcoming: jest.fn().mockResolvedValue([]),
    decideParticipant: jest.fn(),
    saveMinutes: jest.fn(),
    coverUrl: () => null,
  };
});

jest.mock('@/events/minutes', () => ({
  pickMinutesFile: jest.fn(),
  pickMinutesPhoto: jest.fn(),
  uploadMinutes: jest.fn(),
  removeMinutes: jest.fn(),
  minutesUrl: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;
const mockedMinutes = minutes as jest.Mocked<typeof minutes>;
const useAuthMock = useAuth as jest.Mock;

const outing = {
  id: 'e1',
  type: 'official_outing' as const,
  title: 'Pica d’Estats',
  description: 'Ascensió clàssica',
  starts_at: '2099-07-01T06:00:00.000Z',
  ends_at: null,
  location: '',
  destination: 'Vall Ferrera',
  meeting_point: 'Plaça Major',
  gear: '',
  difficulty: '',
  discipline: null,
  max_places: 10,
  is_public: true,
  cover_path: null,
  created_by: 'org',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  minutes_path: null,
  minutes_text: null, ...noPlaces,
};

function auth(role: 'anon' | 'user' | 'member' | 'admin', userId?: string) {
  useAuthMock.mockReturnValue({
    role,
    session: userId ? { user: { id: userId } } : null,
    profile: userId ? { id: userId } : null,
    loading: false,
  });
}

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mocked.getEvent.mockResolvedValue(outing);
  mocked.getMyStatus.mockResolvedValue(null);
  mocked.getCounts.mockResolvedValue({ accepted: 3, pending: 1, going: 0 });
  mocked.getWhatsappLink.mockResolvedValue(null);
  mocked.listParticipants.mockResolvedValue([]);
});

it('shows a public outing to anon with a login button', async () => {
  auth('anon');
  await render(<EventPage />);
  expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
  expect(screen.getByRole('button', { name: "Entra per apuntar-t'hi" })).toBeTruthy();
  expect(screen.getByText('3/10 places')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Compartir a WhatsApp' })).toBeTruthy();
  expect(mocked.listParticipants).not.toHaveBeenCalled();
});

it('lets a user join and shows the pending status', async () => {
  auth('user', 'u1');
  mocked.joinOuting.mockResolvedValue('pending');
  await render(<EventPage />);
  await fireEvent.press(await screen.findByRole('button', { name: "M'hi apunto" }));
  expect(mocked.joinOuting).toHaveBeenCalledWith('e1');
  expect(await screen.findByText('Pendent')).toBeTruthy();
});

it('lets the organizer accept a participant', async () => {
  auth('member', 'org');
  mocked.listParticipants.mockResolvedValue([
    {
      user_id: 'u2',
      full_name: 'Berta Serra',
      avatar_path: '',
      created_at: '2026-12-02T00:00:00Z',
      is_member: false,
      is_federated: true,
      status: 'pending',
    },
  ]);
  mocked.decideParticipant.mockResolvedValue();
  await render(<EventPage />);
  expect(await screen.findByText('Berta Serra')).toBeTruthy();
  expect(screen.getByText('No soci')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Acceptar' }));
  await waitFor(() => expect(mocked.decideParticipant).toHaveBeenCalledWith('e1', 'u2', true));
});

it('shows the WhatsApp group link only when there is one', async () => {
  auth('member', 'u1');
  await render(<EventPage />);
  await screen.findByRole('button', { name: 'Compartir a WhatsApp' });
  expect(screen.queryByText('Grup de WhatsApp de la sortida')).toBeNull();
});

it('renders the WhatsApp group box for an accepted participant', async () => {
  auth('member', 'u1');
  mocked.getMyStatus.mockResolvedValue('accepted');
  mocked.getWhatsappLink.mockResolvedValue('https://chat.whatsapp.com/AbC');
  await render(<EventPage />);
  expect(await screen.findByText('Grup de WhatsApp de la sortida')).toBeTruthy();
  expect(screen.getByText('Acceptat')).toBeTruthy();
});

it('shows not found when the event does not exist', async () => {
  auth('member', 'u1');
  mocked.getEvent.mockResolvedValue(null);
  await render(<EventPage />);
  expect(await screen.findByText('No hem trobat aquest esdeveniment.')).toBeTruthy();
});

it('asks anon to log in when the event is not visible', async () => {
  auth('anon');
  mocked.getEvent.mockResolvedValue(null);
  await render(<EventPage />);
  expect(await screen.findByRole('button', { name: 'Entra' })).toBeTruthy();
});

it('tells a non-member the event may be members only', async () => {
  auth('user', 'u1');
  mocked.getEvent.mockResolvedValue(null);
  await render(<EventPage />);
  expect(await screen.findByText('Només per a socis.')).toBeTruthy();
});

it('shows the error and a retry button when loading fails', async () => {
  auth('member', 'u1');
  mocked.getCounts.mockRejectedValueOnce(new api.EventError('events.errors.notAllowed'));
  await render(<EventPage />);
  expect(await screen.findByText('No pots apuntar-te a aquest esdeveniment.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
});

it('shows members (not organizers) who is going, read-only', async () => {
  auth('member', 'u1');
  mocked.listParticipants.mockResolvedValue([
    {
      user_id: 'u2',
      full_name: 'Berta Serra',
      avatar_path: '',
      created_at: '2026-12-02T00:00:00Z',
      is_member: true,
      is_federated: true,
      status: 'accepted',
    },
  ]);
  await render(<EventPage />);
  expect(await screen.findByText('Berta Serra')).toBeTruthy();
  expect(mocked.listParticipants).toHaveBeenCalledWith('e1');
  expect(screen.getByText('Qui hi va')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Acceptar' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Rebutjar' })).toBeNull();
});

it('does not list participants to signed-in non-members', async () => {
  auth('user', 'u1');
  await render(<EventPage />);
  await screen.findByText('Pica d’Estats');
  expect(mocked.listParticipants).not.toHaveBeenCalled();
});

it('never shows "not found" to a member while the session loads', async () => {
  const privateOuting = { ...outing, type: 'private_outing' as const, is_public: false, title: 'Cim secret' };
  // Fetched as anon (auth still loading), RLS hides the event; as a member it is visible.
  let resolveMember: (e: typeof privateOuting) => void = () => {};
  mocked.getEvent
    .mockResolvedValueOnce(null)
    .mockReturnValueOnce(new Promise((r) => (resolveMember = r)));
  useAuthMock.mockReturnValue({ role: 'anon', session: null, profile: null, loading: true });
  const view = await render(<EventPage />);
  await waitFor(() => expect(mocked.getEvent).toHaveBeenCalledTimes(1));
  await act(async () => {});
  expect(screen.queryByText('No hem trobat aquest esdeveniment.')).toBeNull();

  auth('member', 'u1');
  await view.rerender(<EventPage />);
  await waitFor(() => expect(mocked.getEvent).toHaveBeenCalledTimes(2));
  expect(screen.queryByText('No hem trobat aquest esdeveniment.')).toBeNull();
  expect(screen.getByText('Carregant…')).toBeTruthy();

  await act(async () => resolveMember(privateOuting));
  expect(await screen.findByText('Cim secret')).toBeTruthy();
});

it('shows a rejected participant their status, with no join or leave', async () => {
  auth('user', 'u1');
  mocked.getMyStatus.mockResolvedValue('rejected');
  await render(<EventPage />);
  expect(await screen.findByText('Rebutjat')).toBeTruthy();
  expect(screen.queryByRole('button', { name: "M'hi apunto" })).toBeNull();
  expect(screen.queryByRole('button', { name: 'Em dono de baixa' })).toBeNull();
});

it('shows only the outing stats we have, the free places and the gear checklist', async () => {
  auth('anon');
  mocked.getEvent.mockResolvedValue({ ...outing, gear: 'Crampons, piolet', difficulty: 'hard' });
  await render(<EventPage />);
  expect(await screen.findByText('7 places lliures')).toBeTruthy();
  expect(screen.getByText('Crampons')).toBeTruthy();
  expect(screen.getByText('piolet')).toBeTruthy();
  expect(screen.getByText('Difícil')).toBeTruthy();
  expect(screen.queryByText('—')).toBeNull();
  expect(screen.queryByText(/Distància|Desnivell/)).toBeNull();
});

it('says when the outing is full (waiting list)', async () => {
  auth('anon');
  mocked.getCounts.mockResolvedValue({ accepted: 10, pending: 2, going: 0 });
  await render(<EventPage />);
  expect((await screen.findAllByText('Plaça en espera')).length).toBeGreaterThan(0);
});

it('lays out a meeting as members-only, with our RSVP buttons', async () => {
  auth('member', 'u1');
  mocked.getEvent.mockResolvedValue({ ...outing, type: 'meeting', title: 'Assemblea', max_places: null, location: 'Masia de la Guineueta' });
  await render(<EventPage />);
  expect(await screen.findByText('Assemblea')).toBeTruthy();
  expect(screen.getByText('Per a socis')).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Hi aniré' })).toBeTruthy();
  expect(screen.getByRole('link', { name: 'Com arribar →' })).toBeTruthy();
});

const hrefs = (name: string) => screen.getAllByRole('link', { name }).map((l) => (l.props as { href?: string }).href);

describe('places on the detail page', () => {
  it('outings show "Trobada" and "Destinació" with directions to the pin, and a mini map', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, meeting_lat: 41.437, meeting_lng: 2.166, location: 'Antic lloc' });
    await render(<EventPage />);
    expect(await screen.findByText('Trobada')).toBeTruthy();
    expect(screen.getByText('Destinació')).toBeTruthy();
    expect(screen.queryByText('Antic lloc')).toBeNull();
    expect(hrefs('Com arribar →')).toEqual([
      'https://www.google.com/maps/dir/?api=1&destination=41.437,2.166',
      'https://www.google.com/maps/search/?api=1&query=Vall%20Ferrera',
    ]);
    expect(screen.getByText('map pin={"lat":41.437,"lng":2.166} pins=0 line=0')).toBeTruthy();
  });

  it('meetings show "On" from the location, with a text search when there is no pin', async () => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue({ ...outing, type: 'meeting', title: 'Assemblea', max_places: null, location: 'Masia de la Guineueta' });
    await render(<EventPage />);
    expect(await screen.findByText('On')).toBeTruthy();
    expect(screen.getByText('Masia de la Guineueta')).toBeTruthy();
    expect(hrefs('Com arribar →')).toEqual(['https://www.google.com/maps/search/?api=1&query=Masia%20de%20la%20Guineueta']);
    expect(screen.queryByText(/^map /)).toBeNull();
  });

  it('events with a pin get directions to the coordinates', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, type: 'event', title: 'Rocobloc', location: 'Plaça Casassas', location_lat: 41.44, location_lng: 2.17 });
    await render(<EventPage />);
    expect(await screen.findByText('Rocobloc')).toBeTruthy();
    expect(hrefs('Com arribar →')).toEqual(['https://www.google.com/maps/dir/?api=1&destination=41.44,2.17']);
    expect(screen.getByText('map pin={"lat":41.44,"lng":2.17} pins=0 line=0')).toBeTruthy();
  });
});

describe('"Mapa i track" on an outing', () => {
  it('links the Wikiloc track', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, track_url: 'https://ca.wikiloc.com/rutes-senderisme/pica-d-estats-12345678' });
    await render(<EventPage />);
    expect(await screen.findByText(/Mapa i track/)).toBeTruthy();
    expect(hrefs('Veure el track a Wikiloc →')).toEqual(['https://ca.wikiloc.com/rutes-senderisme/pica-d-estats-12345678']);
  });

  it('draws the GPX line and offers the download', async () => {
    const { loadGpx, gpxDownloadUrl } = jest.requireMock('@/events/trackApi');
    loadGpx.mockResolvedValueOnce('<gpx><trkpt lat="42.6" lon="1.4"/><trkpt lat="42.61" lon="1.41"/><trkpt lat="42.62" lon="1.42"/></gpx>');
    gpxDownloadUrl.mockResolvedValueOnce('https://files.example/pica.gpx?token=x');
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, track_path: 'e1/pica.gpx' });
    await render(<EventPage />);
    expect(await screen.findByText('map pin=null pins=0 line=3')).toBeTruthy();
    expect(hrefs('Descarrega el GPX')).toEqual(['https://files.example/pica.gpx?token=x']);
    expect(loadGpx).toHaveBeenCalledWith('e1/pica.gpx');
  });

  it('falls back to the pins', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, destination_lat: 42.66, destination_lng: 1.4 });
    await render(<EventPage />);
    expect(await screen.findByText(/Mapa i track/)).toBeTruthy();
    expect(screen.getByText('map pin=null pins=1 line=0')).toBeTruthy();
  });

  it('hides with nothing to show', async () => {
    auth('anon');
    await render(<EventPage />);
    await screen.findByText('Pica d’Estats');
    expect(screen.queryByText(/Mapa i track/)).toBeNull();
  });
});

describe('meeting minutes file', () => {
  const meeting = {
    ...outing,
    type: 'meeting' as const,
    title: 'Assemblea',
    max_places: null,
    is_public: true,
    starts_at: '2020-03-01T18:00:00.000Z',
  };
  const withFile = { ...meeting, minutes_path: 'e1/1.pdf', minutes_text: 'Acord: sortida a la Pica' };

  beforeEach(() => mockedMinutes.minutesUrl.mockResolvedValue('https://signed/acta'));

  it('lets members open the file through a signed URL, next to the text minutes', async () => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue(withFile);
    await render(<EventPage />);
    expect(await screen.findByRole('link', { name: "Veure l'acta" })).toBeTruthy();
    expect(mockedMinutes.minutesUrl).toHaveBeenCalledWith('e1/1.pdf');
    expect(screen.getByText('Acord: sortida a la Pica')).toBeTruthy();
    expect(screen.queryByRole('button', { name: "Pujar l'acta (PDF o foto)" })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Substituir' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Treure' })).toBeNull();
  });

  it('shows nothing of the minutes to a signed-in non-member', async () => {
    auth('user', 'u3');
    mocked.getEvent.mockResolvedValue(withFile);
    await render(<EventPage />);
    await screen.findByText('Assemblea');
    expect(screen.queryByRole('link', { name: "Veure l'acta" })).toBeNull();
    expect(screen.queryByText('Acta')).toBeNull();
    expect(mockedMinutes.minutesUrl).not.toHaveBeenCalled();
  });

  it('shows nothing of the minutes to anon', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue(withFile);
    await render(<EventPage />);
    await screen.findByText('Assemblea');
    expect(screen.queryByRole('link', { name: "Veure l'acta" })).toBeNull();
    expect(screen.queryByRole('button', { name: "Pujar l'acta (PDF o foto)" })).toBeNull();
    expect(mockedMinutes.minutesUrl).not.toHaveBeenCalled();
  });

  it('lets the organizer upload a PDF or photo, then reloads', async () => {
    auth('member', 'org');
    mocked.getEvent.mockResolvedValue(meeting);
    const file = { uri: 'file:///acta.pdf', mimeType: 'application/pdf' };
    mockedMinutes.pickMinutesFile.mockResolvedValue(file);
    mockedMinutes.uploadMinutes.mockResolvedValue('e1/2.pdf');
    await render(<EventPage />);
    await fireEvent.press(await screen.findByRole('button', { name: "Pujar l'acta (PDF o foto)" }));
    await waitFor(() => expect(mockedMinutes.uploadMinutes).toHaveBeenCalledWith('e1', file));
    await waitFor(() => expect(mocked.getEvent).toHaveBeenCalledTimes(2));
    expect(await screen.findByText('Acta pujada')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Treure' })).toBeNull();
  });

  it('can take the photo from the gallery picker', async () => {
    auth('member', 'org');
    mocked.getEvent.mockResolvedValue(meeting);
    const photo = { uri: 'file:///foto.jpg', mimeType: 'image/*' };
    mockedMinutes.pickMinutesPhoto.mockResolvedValue(photo);
    mockedMinutes.uploadMinutes.mockResolvedValue('e1/3.jpg');
    await render(<EventPage />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Foto de la galeria' }));
    await waitFor(() => expect(mockedMinutes.uploadMinutes).toHaveBeenCalledWith('e1', photo));
  });

  it('does not upload when the picker is cancelled', async () => {
    auth('member', 'org');
    mocked.getEvent.mockResolvedValue(meeting);
    mockedMinutes.pickMinutesFile.mockResolvedValue(null);
    await render(<EventPage />);
    await fireEvent.press(await screen.findByRole('button', { name: "Pujar l'acta (PDF o foto)" }));
    await waitFor(() => expect(mockedMinutes.pickMinutesFile).toHaveBeenCalled());
    expect(mockedMinutes.uploadMinutes).not.toHaveBeenCalled();
  });

  it('shows the error when the upload fails', async () => {
    auth('member', 'org');
    mocked.getEvent.mockResolvedValue(meeting);
    mockedMinutes.pickMinutesFile.mockResolvedValue({ uri: 'file:///acta.pdf', mimeType: 'application/pdf' });
    mockedMinutes.uploadMinutes.mockRejectedValue(new api.EventError('events.minutes.uploadError'));
    await render(<EventPage />);
    await fireEvent.press(await screen.findByRole('button', { name: "Pujar l'acta (PDF o foto)" }));
    expect(await screen.findByText("No s'ha pogut pujar l'acta. Torna-ho a provar.")).toBeTruthy();
  });

  it('lets an admin replace or remove an existing file', async () => {
    auth('admin', 'adm');
    mocked.getEvent.mockResolvedValue(withFile);
    const file = { uri: 'file:///nova.pdf', mimeType: 'application/pdf' };
    mockedMinutes.pickMinutesFile.mockResolvedValue(file);
    mockedMinutes.uploadMinutes.mockResolvedValue('e1/4.pdf');
    mockedMinutes.removeMinutes.mockResolvedValue();
    await render(<EventPage />);
    expect(await screen.findByRole('link', { name: "Veure l'acta" })).toBeTruthy();
    expect(screen.queryByRole('button', { name: "Pujar l'acta (PDF o foto)" })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Substituir' }));
    await waitFor(() => expect(mockedMinutes.uploadMinutes).toHaveBeenCalledWith('e1', file));
    await fireEvent.press(await screen.findByRole('button', { name: 'Treure' }));
    await waitFor(() => expect(mockedMinutes.removeMinutes).toHaveBeenCalledWith('e1'));
    expect(await screen.findByText('Acta treta')).toBeTruthy();
  });
});
