import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Linking, Platform, StyleSheet } from 'react-native';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

import { useAuth } from '@/auth/AuthProvider';
import * as api from '@/events/api';
import * as minutes from '@/events/minutes';
import * as photo from '@/events/photo';
import { trackColorAt } from '@/events/track';
import { initI18n } from '@/i18n';
import { env } from '@/lib/env';
import * as material from '@/material/api';
import EventPage from '@/app/events/[id]';
import { router } from 'expo-router';

jest.mock('expo-router', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    useLocalSearchParams: () => ({ id: 'e1' }),
    Link: ({ children }: { children: unknown }) => <Text>{children}</Text>,
    router: { push: jest.fn() },
  };
});

// The crònica row (outing_reports) the page looks up; null = no crònica.
let mockReportRow: { event_id: string; wikiloc_url: string | null } | null = null;
jest.mock('@/lib/supabase', () => {
  const chain = { select: () => chain, eq: () => chain, maybeSingle: () => Promise.resolve({ data: mockReportRow, error: null }) };
  return { supabase: { from: () => chain } };
});

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));

// Leaflet stays behind the adapter: the fake map prints what it would draw.
jest.mock('@/ui/map/MapView', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    MAP_SUPPORTED: true,
    MapView: ({ pin, pins, line, lines, accessibilityLabel }: { pin?: unknown; pins?: unknown[]; line?: unknown[]; lines?: { points: unknown[]; color: string }[]; accessibilityLabel?: string }) => (
      <Text accessibilityLabel={accessibilityLabel}>
        {`map pin=${JSON.stringify(pin ?? null)} pins=${pins?.length ?? 0} line=${line?.length ?? 0} lines=${(lines ?? []).map((l) => `${l.points.length}:${l.color}`).join(',')}`}
      </Text>
    ),
  };
});
// Read-only maps are Google's keyless iframe embed: render the real web component.
// The site footer (same on every page) repeats nav labels and the club's address; keep queries on the page.
jest.mock('@/public/SiteFooter', () => ({ SiteFooter: () => null }));
jest.mock('@/ui/map/GoogleMapEmbed', () => jest.requireActual('@/ui/map/GoogleMapEmbed.web'));
jest.mock('@/events/trackApi', () => ({
  listTracks: jest.fn().mockResolvedValue([]),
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
    getWhatsappLink: jest.fn(),
    getOrganizer: jest.fn(),
    listUpcoming: jest.fn().mockResolvedValue([]),
    saveMinutes: jest.fn(),
    coverUrl: () => null,
  };
});

jest.mock('@/material/api', () => ({ listItems: jest.fn(), getAvailability: jest.fn() }));
// The body photo: a signed URL for a saved path, null without one.
jest.mock('@/events/photo', () => ({
  eventPhotoUrl: jest.fn((path: string | null) => Promise.resolve(path ? `https://signed.test/${path}` : null)),
}));
jest.mock('@/events/minutes', () => ({
  pickMinutesFile: jest.fn(),
  pickMinutesPhoto: jest.fn(),
  uploadMinutes: jest.fn(),
  removeMinutes: jest.fn(),
  minutesUrl: jest.fn(),
}));

const mocked = api as jest.Mocked<typeof api>;
const gear = material as jest.Mocked<typeof material>;
const mockedMinutes = minutes as jest.Mocked<typeof minutes>;
const mockedPhoto = photo as jest.Mocked<typeof photo>;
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
  is_public: true,
  cover_path: null,
  created_by: 'org',
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  minutes_path: null,
  minutes_text: null, minutes_updated_at: null,
  ...NO_OUTING_DETAILS, ...NO_PLACES,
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
  mockReportRow = null;
  mocked.getEvent.mockResolvedValue(outing);
  mocked.getWhatsappLink.mockResolvedValue(null);
  mocked.getOrganizer.mockResolvedValue({ full_name: 'Anna Organitzadora', avatar_path: null });
});

it('shows a public outing to anon, with nothing to sign up to (attendance is in WhatsApp)', async () => {
  auth('anon');
  await render(<EventPage />);
  expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
  expect(screen.queryByText(/apuntar-t'hi/)).toBeNull();
  expect(screen.queryByText(/places/)).toBeNull();
  expect(screen.getByRole('button', { name: 'WhatsApp' })).toBeTruthy();
});

it('shares the event like a crònica: WhatsApp on a desktop browser', async () => {
  auth('anon');
  const os = jest.replaceProperty(Platform, 'OS', 'web');
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  await render(<EventPage />);
  await fireEvent.press(await screen.findByRole('button', { name: 'WhatsApp' }));
  const text = decodeURIComponent(String(open.mock.calls[0][0]).replace('https://wa.me/?text=', ''));
  expect(text).toContain(`${env.siteUrl.replace(/\/+$/, '')}/events/e1`);
  open.mockRestore();
  os.restore();
});

it('shows the WhatsApp group link only when there is one', async () => {
  auth('member', 'u1');
  await render(<EventPage />);
  await screen.findByRole('button', { name: 'Instagram' });
  expect(screen.queryByText('Grup de WhatsApp de la sortida')).toBeNull();
});

it('renders the WhatsApp group box when the link is readable', async () => {
  auth('member', 'org');
  mocked.getWhatsappLink.mockResolvedValue('https://chat.whatsapp.com/AbC');
  await render(<EventPage />);
  expect(await screen.findByText('Grup de WhatsApp de la sortida')).toBeTruthy();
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
  mocked.getWhatsappLink.mockRejectedValueOnce(new api.EventError('events.errors.notAllowed'));
  await render(<EventPage />);
  expect(await screen.findByText('No tens permís per fer això.')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Torna-ho a provar' }));
  expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
});

it.each([
  ['a member', 'member', 'u1'],
  ['the organizer', 'member', 'org'],
  ['an admin', 'admin', 'adm'],
] as const)('never shows %s who is going, nor accept / reject buttons', async (_who, role, id) => {
  auth(role, id);
  await render(<EventPage />);
  await screen.findByText('Pica d’Estats');
  for (const text of ['Qui hi va', 'Participants', 'Acceptar', 'Rebutjar']) expect(screen.queryByText(text)).toBeNull();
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

it('shows only the outing stats we have and the gear checklist', async () => {
  auth('anon');
  mocked.getEvent.mockResolvedValue({ ...outing, gear: 'Crampons, piolet', difficulty: 'hard' });
  await render(<EventPage />);
  expect(await screen.findByText('Crampons')).toBeTruthy();
  expect(screen.getByText('piolet')).toBeTruthy();
  expect(screen.getByText('Difícil')).toBeTruthy();
  expect(screen.queryByText('—')).toBeNull();
  expect(screen.queryByText(/Distància|Desnivell/)).toBeNull();
});

it('shows the outing details we have: stats, itinerary, checklist and facts', async () => {
  auth('anon');
  mocked.getEvent.mockResolvedValue({
    ...outing,
    difficulty: 'moderate',
    gear: 'Botes\nCasc, frontal\n\n  Aigua (2 l) ',
    distance_km: 12.5,
    elevation_gain_m: 1100,
    duration_text: '6 h',
    level_notes: 'Bona forma física',
    itinerary: [{ time: '07:00', text: 'Sortida de Gósol' }, { time: '', text: 'Cim' }],
    price_member: 'Gratuït',
    price_guest: '5 €',
    transport: 'Cotxes compartits',
    guide: 'Anna',
  });
  await render(<EventPage />);
  expect(await screen.findByText('12,5 km')).toBeTruthy();
  expect(screen.getByText('Distància')).toBeTruthy();
  expect(screen.getByText('+1.100 m')).toBeTruthy();
  expect(screen.getByText('Desnivell')).toBeTruthy();
  expect(screen.getByText('6 h')).toBeTruthy();
  expect(screen.getByText('(02) Itinerari')).toBeTruthy();
  expect(screen.getByText('07:00')).toBeTruthy();
  expect(screen.getByText('Sortida de Gósol')).toBeTruthy();
  expect(screen.getByText('Cim')).toBeTruthy();
  expect(screen.getByText('(03) Què cal portar')).toBeTruthy();
  // One checklist item per line: commas inside a line stay.
  expect(screen.getByText('Casc, frontal')).toBeTruthy();
  expect(screen.getByText('Aigua (2 l)')).toBeTruthy();
  expect(screen.getByText('Trobada')).toBeTruthy();
  // The time has its own row (as on every event page), the meeting point only the place.
  expect(screen.getByText('Plaça Major')).toBeTruthy();
  expect(screen.getByText('Hora')).toBeTruthy();
  expect(screen.getByText('Nivell')).toBeTruthy();
  expect(screen.getByText('Bona forma física')).toBeTruthy();
  expect(screen.getByText('Cotxes compartits')).toBeTruthy();
  expect(screen.getByText('Anna')).toBeTruthy();
  expect(screen.getByText('Preu socis')).toBeTruthy();
  expect(screen.getByText('Gratuït')).toBeTruthy();
  expect(screen.getByText('Preu no socis')).toBeTruthy();
  expect(screen.getByText('5 €')).toBeTruthy();
});

it('shows the prices as prices: labelled, a bare number in euros and 0 as free', async () => {
  auth('anon');
  mocked.getEvent.mockResolvedValue({ ...outing, price_member: '0', price_guest: '7' });
  await render(<EventPage />);
  expect(await screen.findByText('Preu socis')).toBeTruthy();
  expect(screen.getByText('Gratuït')).toBeTruthy();
  expect(screen.getByText('Preu no socis')).toBeTruthy();
  expect(screen.getByText('7 €')).toBeTruthy();
  expect(screen.queryByText('Socis')).toBeNull();
  expect(screen.queryByText('7')).toBeNull();
  initI18n('es');
  try {
    mocked.getEvent.mockResolvedValue({ ...outing, price_member: '0', price_guest: '12,5' });
    await render(<EventPage />);
    expect(await screen.findByText('Precio socios')).toBeTruthy();
    expect(screen.getByText('Gratis')).toBeTruthy();
    expect(screen.getByText('Precio no socios')).toBeTruthy();
    expect(screen.getByText('12,50 €')).toBeTruthy();
  } finally {
    initI18n('ca');
  }
});

it('hides the outing details the outing does not have', async () => {
  auth('anon');
  await render(<EventPage />);
  expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
  expect(screen.queryByText(/Itinerari/)).toBeNull();
  expect(screen.queryByText(/Què cal portar/)).toBeNull();
  for (const l of ['Distància', 'Desnivell', 'Durada', 'Nivell', 'Transport', 'Guia', 'Preu socis', 'Preu no socis']) {
    expect(screen.queryByText(l)).toBeNull();
  }
  // The time has its own row, whatever the outing has.
  expect(screen.getByText('Hora')).toBeTruthy();
  expect(screen.getByText('Plaça Major')).toBeTruthy();
});

it('shows catalog gear in the reader\'s language and custom gear as typed, one row each, grouped like the picker', async () => {
  auth('anon');
  mocked.getEvent.mockResolvedValue({ ...outing, gear: '@water\n@headlamp\nCorda pròpia\n@anorak\n@crampons\n@gels' });
  await render(<EventPage />);
  expect(await screen.findByText('(02) Què cal portar')).toBeTruthy();
  expect(screen.queryByText('@headlamp')).toBeNull();
  expect(screen.getAllByTestId('gear-row')).toHaveLength(6);
  // Groups in the picker's order (empty ones left out), each alphabetical in the reader's language;
  // custom items under "Altres"; a retired key shows as the item that replaced it.
  const groups = () =>
    screen.getAllByTestId('gear-group').map((g) => [
      within(g).getByRole('header').props.children,
      within(g).getAllByTestId('gear-row').map((r) => within(r).getAllByText(/./)[0].props.children),
    ]);
  expect(groups()).toEqual([
    ['Alpinisme', ['Crampons', 'Jaqueta de plomes']],
    ['Seguretat', ['Frontal']],
    ['Menjar', ['Aigua', 'Gels energètics']],
    ['Altres', ['Corda pròpia']],
  ]);
  initI18n('es');
  try {
    await render(<EventPage />);
    expect(await screen.findByText('Agua')).toBeTruthy();
    expect(groups()).toEqual([
      ['Alpinismo', ['Chaqueta de plumas', 'Crampones']],
      ['Seguridad', ['Frontal']],
      ['Comida', ['Agua', 'Geles energéticos']],
      ['Otros', ['Corda pròpia']],
    ]);
  } finally {
    initI18n('ca');
  }
});

describe('club lending on the gear checklist', () => {
  const piolet = {
    id: 'g1', name: 'Piolet', category: 'snow' as const, photo_path: null, total_qty: 10, notes: '', archived: false,
    created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', catalog_key: 'iceAxe',
  };
  beforeEach(() => {
    mocked.getEvent.mockResolvedValue({ ...outing, gear: '@iceAxe\n@headlamp\nCorda pròpia', ends_at: '2099-07-02T16:00:00.000Z' });
    gear.listItems.mockResolvedValue([piolet, { ...piolet, id: 'g2', name: 'Fogonet', catalog_key: null }]);
    gear.getAvailability.mockResolvedValue({ g1: 7, g2: 1 });
  });

  it('tells members the club lends a linked item, with free units for the outing dates', async () => {
    auth('member', 'm1');
    await render(<EventPage />);
    expect(await screen.findByText('El club en presta · 7 disponibles')).toBeTruthy();
    expect(screen.getAllByText(/El club en presta/)).toHaveLength(1);
    expect(gear.getAvailability).toHaveBeenCalledWith('2099-07-01', '2099-07-02');
  });

  it.each(['anon', 'user'] as const)('shows %s the plain checklist and never asks the inventory', async (role) => {
    auth(role, role === 'anon' ? undefined : 'u1');
    await render(<EventPage />);
    expect(await screen.findByText('Piolet')).toBeTruthy();
    expect(screen.queryByText(/El club en presta/)).toBeNull();
    expect(gear.listItems).not.toHaveBeenCalled();
  });
});

it('a public meeting says it is open to all', async () => {
  auth('user', 'u9');
  mocked.getEvent.mockResolvedValue({ ...outing, type: 'meeting', is_public: true, title: 'Assemblea oberta' });
  await render(<EventPage />);
  expect(await screen.findByText('Assemblea oberta')).toBeTruthy();
  expect(screen.getByText('Obert a tothom')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Hi aniré' })).toBeNull();
});

it('lays out a members-only meeting, with no going / not going buttons', async () => {
  auth('member', 'u1');
  mocked.getEvent.mockResolvedValue({ ...outing, type: 'meeting', is_public: false, title: 'Assemblea', location: 'Masia de la Guineueta' });
  await render(<EventPage />);
  expect(await screen.findByText('Assemblea')).toBeTruthy();
  expect(screen.getByText('Per a socis')).toBeTruthy();
  expect(screen.queryByRole('button', { name: 'Hi aniré' })).toBeNull();
  expect(screen.queryByRole('button', { name: 'No hi aniré' })).toBeNull();
  expect(screen.getByRole('link', { name: 'Com arribar →' })).toBeTruthy();
});

const hrefs = (name: string) => screen.getAllByRole('link', { name }).map((l) => (l.props as { href?: string }).href);
const mapSrcs = () => screen.container.queryAll((n) => n.type === 'iframe').map((f) => f.props.src as string);

describe('places on the detail page', () => {
  it('outings show "Trobada" and "Destinació" with directions, and a Google mini map of each', async () => {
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
    expect(mapSrcs()).toContain('https://maps.google.com/maps?q=41.437,2.166&z=15&hl=ca&output=embed');
    // No pin, no map: never a Google search of the destination text.
    expect(mapSrcs().some((src) => src.includes('Vall%20Ferrera'))).toBe(false);
    expect(screen.queryByText(/^map /)).toBeNull();
  });

  it('meetings show "On" from the location, with directions by text and no map when there is no pin', async () => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue({ ...outing, type: 'meeting', title: 'Assemblea', location: 'Masia de la Guineueta' });
    await render(<EventPage />);
    expect(await screen.findByText('On')).toBeTruthy();
    expect(screen.getByText('Masia de la Guineueta')).toBeTruthy();
    expect(hrefs('Com arribar →')).toEqual(['https://www.google.com/maps/search/?api=1&query=Masia%20de%20la%20Guineueta']);
    expect(mapSrcs()).toEqual([]);
  });

  it('events with a pin get directions to the coordinates', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, type: 'event', title: 'Rocobloc', location: 'Plaça Casassas', location_lat: 41.44, location_lng: 2.17 });
    await render(<EventPage />);
    expect(await screen.findByText('Rocobloc')).toBeTruthy();
    expect(hrefs('Com arribar →')).toEqual(['https://www.google.com/maps/dir/?api=1&destination=41.44,2.17']);
    expect(mapSrcs()).toEqual(['https://maps.google.com/maps?q=41.44,2.17&z=15&hl=ca&output=embed']);
  });
});

const sectionTitles = () => screen.queryAllByText(/^\(0\d\) /).map((n) => n.props.children as string);
const both = { meeting_lat: 41.437, meeting_lng: 2.166, destination_lat: 42.66, destination_lng: 1.4 };

describe('"Com arribar" on an outing', () => {
  it('shows the driving route from the meeting point to the destination when both have a pin', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, ...both });
    await render(<EventPage />);
    expect(await screen.findByText('(02) Com arribar')).toBeTruthy();
    expect(mapSrcs()).toContain('https://maps.google.com/maps?saddr=41.437,2.166&daddr=42.66,1.4&hl=ca&output=embed');
    expect(hrefs('Obre a Google Maps →')).toEqual(['https://www.google.com/maps/dir/?api=1&origin=41.437,2.166&destination=42.66,1.4']);
    // The pins are not a track.
    expect(screen.queryByText(/\) Track$/)).toBeNull();
    expect(screen.queryByText(/^map /)).toBeNull();
  });

  it('hides with only one pin (the aside already has its mini map)', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, meeting_lat: 41.437, meeting_lng: 2.166 });
    await render(<EventPage />);
    expect(await screen.findByText('Trobada')).toBeTruthy();
    expect(screen.queryByText(/\) Com arribar$/)).toBeNull();
    expect(mapSrcs().some((src) => src.includes('saddr='))).toBe(false);
    expect(screen.queryByRole('link', { name: 'Obre a Google Maps →' })).toBeNull();
  });
});

describe('"Track" on an outing', () => {
  it('links the Wikiloc track', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, track_url: 'https://ca.wikiloc.com/rutes-senderisme/pica-d-estats-12345678' });
    await render(<EventPage />);
    expect(await screen.findByText('(02) Track')).toBeTruthy();
    expect(hrefs('Veure el track a Wikiloc →')).toEqual(['https://ca.wikiloc.com/rutes-senderisme/pica-d-estats-12345678']);
    const link = screen.getByRole('link', { name: 'Veure el track a Wikiloc →' });
    expect(within(link).getByTestId('wikiloc-logo', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.queryByText(/\) Com arribar$/)).toBeNull();
  });

  it('draws every GPX track on one map, each in its own colour, with a legend and a download per track', async () => {
    const { listTracks, loadGpx, gpxDownloadUrl } = jest.requireMock('@/events/trackApi');
    listTracks.mockResolvedValueOnce([
      { id: 't1', path: 'e1/pujada.gpx', name: 'Pujada', position: 0 },
      { id: 't2', path: 'e1/baixada.gpx', name: 'Baixada', position: 1 },
    ]);
    loadGpx
      .mockResolvedValueOnce('<gpx><trkpt lat="42.6" lon="1.4"/><trkpt lat="42.61" lon="1.41"/><trkpt lat="42.62" lon="1.42"/></gpx>')
      .mockResolvedValueOnce('<gpx><trkpt lat="42.62" lon="1.42"/><trkpt lat="42.6" lon="1.43"/></gpx>');
    gpxDownloadUrl.mockResolvedValueOnce('https://files.example/pujada.gpx?token=x').mockResolvedValueOnce('https://files.example/baixada.gpx?token=y');
    auth('anon');
    await render(<EventPage />);
    expect(await screen.findByText(`map pin=null pins=0 line=0 lines=3:${trackColorAt(0)},2:${trackColorAt(1)}`)).toBeTruthy();
    expect(listTracks).toHaveBeenCalledWith('e1');
    expect(loadGpx.mock.calls).toEqual([['e1/pujada.gpx'], ['e1/baixada.gpx']]);
    expect(screen.getByText('(02) Track')).toBeTruthy();
    // Legend: a swatch of the line's colour next to each name.
    const swatches = screen.getAllByTestId('track-swatch', { includeHiddenElements: true });
    expect(swatches.map((v) => StyleSheet.flatten(v.props.style).backgroundColor)).toEqual([trackColorAt(0), trackColorAt(1)]);
    expect(screen.getByText('Pujada')).toBeTruthy();
    expect(screen.getByText('Baixada')).toBeTruthy();
    expect(hrefs('Descarrega «Pujada»')).toEqual(['https://files.example/pujada.gpx?token=x']);
    expect(hrefs('Descarrega «Baixada»')).toEqual(['https://files.example/baixada.gpx?token=y']);
  });

  it('reads only event_tracks, not the legacy track_path', async () => {
    const { loadGpx } = jest.requireMock('@/events/trackApi');
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, track_path: 'e1/pica.gpx' });
    await render(<EventPage />);
    await screen.findByText('Pica d’Estats');
    expect(screen.queryByText(/\) Track$/)).toBeNull();
    expect(loadGpx).not.toHaveBeenCalled();
  });
});

describe('numbering of "Com arribar" and "Track"', () => {
  it('numbers both, in order, when both render', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, ...both, track_url: 'https://ca.wikiloc.com/rutes-senderisme/pica-d-estats-12345678' });
    await render(<EventPage />);
    expect(await screen.findByText('(03) Track')).toBeTruthy();
    expect(sectionTitles()).toEqual(['(01) La sortida', '(02) Com arribar', '(03) Track']);
  });

  it('numbers only the one that renders', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, ...both });
    await render(<EventPage />);
    expect(await screen.findByText('(02) Com arribar')).toBeTruthy();
    expect(sectionTitles()).toEqual(['(01) La sortida', '(02) Com arribar']);
  });

  it('numbers neither with nothing to show', async () => {
    auth('anon');
    await render(<EventPage />);
    await screen.findByText('Pica d’Estats');
    expect(sectionTitles()).toEqual(['(01) La sortida']);
  });
});

describe('meeting minutes file', () => {
  const meeting = {
    ...outing,
    type: 'meeting' as const,
    title: 'Assemblea',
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

  it('says when the minutes were last updated', async () => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue({ ...withFile, minutes_updated_at: '2026-12-15T10:00:00Z' });
    await render(<EventPage />);
    expect(await screen.findByText('Acta actualitzada el 15 des. 2026')).toBeTruthy();
  });

  it('shows no update date without minutes', async () => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue({ ...meeting, minutes_updated_at: '2026-12-15T10:00:00Z' });
    await render(<EventPage />);
    await screen.findByText('Encara no hi ha acta.');
    expect(screen.queryByText(/Acta actualitzada/)).toBeNull();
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

describe('«Llegeix la crònica» on the event page', () => {
  const pastEvent = { ...outing, type: 'event' as const, title: '8è Rocobloc', starts_at: '2026-06-13T14:00:00Z', created_by: 'org' };

  it.each(['anon', 'user', 'member'] as const)('shows %s the crònica of a past club event', async (role) => {
    auth(role, role === 'anon' ? undefined : 'u1');
    mocked.getEvent.mockResolvedValue(pastEvent);
    mockReportRow = { event_id: 'e1', wikiloc_url: null };
    await render(<EventPage />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Llegeix la crònica' }));
    expect(router.push).toHaveBeenCalledWith('/esdeveniments/e1');
  });

  it('shows anon the crònica of a past outing', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, starts_at: '2026-06-13T07:00:00Z' });
    mockReportRow = { event_id: 'e1', wikiloc_url: null };
    await render(<EventPage />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Llegeix la crònica' }));
    expect(router.push).toHaveBeenCalledWith('/sortides/e1');
  });

  it('offers the organizer of a past club event to write its crònica', async () => {
    auth('member', 'org');
    mocked.getEvent.mockResolvedValue(pastEvent);
    await render(<EventPage />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Escriure la crònica' }));
    expect(router.push).toHaveBeenCalledWith('/esdeveniments/e1/edit');
  });

  it('never offers a crònica on a meeting', async () => {
    auth('admin', 'org');
    mocked.getEvent.mockResolvedValue({ ...pastEvent, type: 'meeting', is_public: false });
    await render(<EventPage />);
    await screen.findByText('8è Rocobloc');
    expect(screen.queryByRole('button', { name: 'Escriure la crònica' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Llegeix la crònica' })).toBeNull();
  });
});

describe('the next ones, under the page', () => {
  const next = (id: string, title: string, starts_at: string, type: 'official_outing' | 'meeting' | 'event' = 'official_outing') => ({ ...outing, id, title, starts_at, type });

  it('an outing lists only the next outings (asked to the server, so meetings never take their place), at most 3, never itself', async () => {
    auth('anon');
    mocked.listUpcoming.mockResolvedValue([
      next('e1', 'Pica d’Estats', '2099-07-01T06:00:00.000Z'),
      next('o2', 'Puigmal', '2099-07-08T06:00:00.000Z'),
      next('o3', 'Carlit', '2099-07-15T06:00:00.000Z'),
      next('o4', 'Aneto', '2099-07-22T06:00:00.000Z'),
      next('o5', 'Posets', '2099-07-29T06:00:00.000Z'),
    ]);
    await render(<EventPage />);
    expect(await screen.findByRole('link', { name: /Puigmal/ })).toBeTruthy();
    expect(mocked.listUpcoming).toHaveBeenCalledWith(4, 'outings');
    expect(screen.getByRole('link', { name: /Carlit/ })).toBeTruthy();
    expect(screen.getByRole('link', { name: /Aneto/ })).toBeTruthy();
    expect(screen.queryByRole('link', { name: /Posets/ })).toBeNull();
    expect(screen.getByText('Properes')).toBeTruthy();
    expect(screen.getByText('sortides')).toBeTruthy();
    expect(screen.getByText('← Totes les sortides')).toBeTruthy();
  });

  it('a meeting or club event lists only the next club events and meetings, at most 3', async () => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue({ ...outing, type: 'meeting', title: 'Assemblea' });
    mocked.listUpcoming.mockResolvedValue([
      next('m2', 'Junta de gener', '2099-07-08T18:00:00.000Z', 'meeting'),
      next('v3', 'Sopar de Nadal', '2099-07-15T18:00:00.000Z', 'event'),
    ]);
    await render(<EventPage />);
    expect(await screen.findByText('Junta de gener')).toBeTruthy();
    expect(mocked.listUpcoming).toHaveBeenCalledWith(4, 'gatherings');
    expect(screen.getByText('Sopar de Nadal')).toBeTruthy();
    expect(screen.getByText('Propers')).toBeTruthy();
    expect(screen.getByText('esdeveniments')).toBeTruthy();
    expect(screen.getByText('← Tots els esdeveniments')).toBeTruthy();
  });
});

describe('who organizes it', () => {
  it('a member sees the organizer at the top of the aside', async () => {
    auth('member', 'u1');
    await render(<EventPage />);
    expect(await screen.findByText('Anna Organitzadora')).toBeTruthy();
    expect(screen.getByText('Organitza')).toBeTruthy();
    expect(mocked.getOrganizer).toHaveBeenCalledWith('e1');
  });

  it('on a club event too', async () => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue({ ...outing, type: 'event', title: 'Sopar de Nadal', is_public: false });
    await render(<EventPage />);
    expect(await screen.findByText('Anna Organitzadora')).toBeTruthy();
  });

  it.each([['anon', undefined], ['user', 'u9']] as const)('%s does not ask for it nor see it', async (role, id) => {
    auth(role, id);
    await render(<EventPage />);
    expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
    expect(mocked.getOrganizer).not.toHaveBeenCalled();
    expect(screen.queryByText('Organitza')).toBeNull();
  });

  it('an event with no organizer (seeded) shows no card', async () => {
    auth('member', 'u1');
    mocked.getOrganizer.mockResolvedValue(null);
    await render(<EventPage />);
    expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
    await waitFor(() => expect(mocked.getOrganizer).toHaveBeenCalled());
    expect(screen.queryByText('Organitza')).toBeNull();
  });
});

describe('one aside for every kind of event (same order everywhere)', () => {
  /** Where each text first appears in the rendered tree, to compare their order. */
  const at = (text: string) => {
    const json = JSON.stringify(screen.toJSON());
    const i = json.indexOf(text);
    expect(i).toBeGreaterThan(-1);
    return i;
  };
  const meetingRow = { ...outing, type: 'meeting' as const, title: 'Assemblea', is_public: false, location: 'Masia' };

  it.each([
    ['an outing', outing],
    ['a club event', { ...outing, type: 'event' as const, title: 'Sopar de Nadal' }],
    ['a meeting', meetingRow],
  ] as const)('%s: organizer, date, time, actions, and «Comparteix» last; nothing to sign up to', async (_kind, row) => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue(row);
    await render(<EventPage />);
    expect(await screen.findByText('Anna Organitzadora')).toBeTruthy();
    expect(screen.getByText('Hora')).toBeTruthy();
    expect(at('Anna Organitzadora')).toBeLessThan(at('Hora'));
    expect(at('Hora')).toBeLessThan(at('Afegir al calendari'));
    // «Comparteix» closes the aside: nothing of the panel after it.
    expect(at('Comparteix')).toBeGreaterThan(at('Afegir al calendari'));
    for (const name of ["M'hi apunto", 'Em dono de baixa', 'Hi aniré', 'No hi aniré']) expect(screen.queryByRole('button', { name })).toBeNull();
    for (const text of ['Inscrits', 'Inscripcions obertes', 'Plaça en espera', 'El teu estat']) expect(screen.queryByText(text)).toBeNull();
  });

  it.each([
    ['an outing', { ...outing, starts_at: '2020-06-13T07:00:00Z' }],
    ['a club event', { ...outing, type: 'event' as const, starts_at: '2020-06-13T14:00:00Z' }],
    ['a meeting', { ...meetingRow, starts_at: '2020-06-13T14:00:00Z' }],
  ] as const)('%s that already happened says so', async (_kind, row) => {
    auth('member', 'u1');
    mocked.getEvent.mockResolvedValue(row);
    await render(<EventPage />);
    expect(await screen.findByText("Aquest esdeveniment ja s'ha fet.")).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Hi aniré' })).toBeNull();
    expect(screen.queryByRole('button', { name: "M'hi apunto" })).toBeNull();
    expect(at("Aquest esdeveniment ja s'ha fet.")).toBeLessThan(at('Comparteix'));
  });

  it.each([
    ['an outing with a place limit', outing],
    ['a club event with a place limit', { ...outing, type: 'event' as const }],
    ['a past outing', { ...outing, starts_at: '2020-06-13T07:00:00Z' }],
  ] as const)('%s shows no «Inscrits», places or waiting list', async (_kind, row) => {
    auth('anon');
    mocked.getEvent.mockResolvedValue(row);
    await render(<EventPage />);
    await screen.findByText('Hora');
    expect(screen.queryByText('Inscrits')).toBeNull();
    expect(screen.queryByText(/places|apuntats|lliures?$|espera/)).toBeNull();
  });

  it('an outing without a photo shows the club logo and the big date in the header, like a club event', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, cover_path: null });
    await render(<EventPage />);
    expect(await screen.findByTestId('hero-no-photo')).toBeTruthy();
  });
});

describe('the event photo, under the description', () => {
  const PHOTO = 'e1/1700000000000.jpg';
  const club = { ...outing, type: 'event' as const, title: 'Sopar de Nadal', description: 'Sopar de germanor a la Masia', photo_path: PHOTO };
  const ALT = 'Foto de l’esdeveniment «Sopar de Nadal»'.replace('’', "'");
  const at = (text: string) => {
    const json = JSON.stringify(screen.toJSON());
    const i = json.indexOf(text);
    expect(i).toBeGreaterThan(-1);
    return i;
  };

  it('a club event shows its photo full width, with alt text, right under the description', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue(club);
    await render(<EventPage />);
    const img = await screen.findByLabelText(ALT);
    expect(mockedPhoto.eventPhotoUrl).toHaveBeenCalledWith(PHOTO);
    expect(img.props.source).toEqual({ uri: `https://signed.test/${PHOTO}` });
    expect(img.props.alt).toBe(ALT);
    const box = screen.getByTestId('event-photo');
    expect(StyleSheet.flatten(box.props.style)).toMatchObject({ width: '100%' });
    // Inside the description's block, after its text and before anything else of the page.
    expect(at('Sopar de germanor a la Masia')).toBeLessThan(at('event-photo'));
    expect(at('event-photo')).toBeLessThan(at('Comparteix'));
    expect(screen.getAllByTestId('event-photo')).toHaveLength(1);
  });

  it('takes the photo\'s own proportions once loaded, within 4:5 and 2:1', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue(club);
    await render(<EventPage />);
    const img = await screen.findByLabelText(ALT);
    const aspect = () => StyleSheet.flatten(screen.getByTestId('event-photo').props.style).aspectRatio;
    expect(aspect()).toBe(3 / 2);
    await act(async () => img.props.onLoad({ nativeEvent: { source: { width: 1600, height: 1200 } } }));
    expect(aspect()).toBe(4 / 3);
    await act(async () => img.props.onLoad({ nativeEvent: { source: { width: 900, height: 1600 } } }));
    expect(aspect()).toBe(4 / 5);
  });

  it('an outing shows it under «La sortida», before the next numbered block', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...outing, photo_path: PHOTO, itinerary: [{ time: '07:00', text: 'Sortida' }] });
    await render(<EventPage />);
    await screen.findByLabelText("Foto de l'esdeveniment «Pica d’Estats»");
    expect(at('Ascensió clàssica')).toBeLessThan(at('event-photo'));
    expect(at('event-photo')).toBeLessThan(at('(02)'));
  });

  it('a photo that fails to load leaves no empty box', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue(club);
    await render(<EventPage />);
    const img = await screen.findByLabelText(ALT);
    await act(async () => img.props.onError({ nativeEvent: { error: 'gone' } }));
    expect(screen.queryByTestId('event-photo')).toBeNull();
  });

  it('still shows the photo when the event has no description', async () => {
    auth('anon');
    mocked.getEvent.mockResolvedValue({ ...club, description: '' });
    await render(<EventPage />);
    expect(await screen.findByLabelText(ALT)).toBeTruthy();
    expect(screen.queryByText('(01) De què va')).toBeNull();
  });

  it.each([
    ['no photo', null],
    ['a photo the caller cannot read (no signed URL)', 'e1/private.jpg'],
  ] as const)('%s renders nothing: no image, no empty box', async (_case, path) => {
    auth('anon');
    if (path) mockedPhoto.eventPhotoUrl.mockResolvedValueOnce(null);
    mocked.getEvent.mockResolvedValue({ ...club, photo_path: path });
    await render(<EventPage />);
    expect(await screen.findByText('Sopar de germanor a la Masia')).toBeTruthy();
    expect(screen.queryByTestId('event-photo')).toBeNull();
    expect(screen.queryByRole('image', { name: /Foto de l'esdeveniment/ })).toBeNull();
    expect(JSON.stringify(screen.toJSON())).not.toContain('event-photo');
  });
});
