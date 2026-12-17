import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { Platform, Share, StyleSheet } from 'react-native';

import SortidesScreen from '@/app/sortides/index';
import ReportScreen from '@/app/sortides/[id]';
import EventReportScreen from '@/app/esdeveniments/[id]';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { env } from '@/lib/env';
import { getEvent, getOrganizer, listPastOutings, listUpcoming } from '@/events/api';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';
import type { EventRow } from '@/events/types';
import { getReport, listAttendees, listReports } from '@/sortides/api';
import { listOutingPlaces } from '@/sortides/placesApi';
import { ReportForm } from '@/sortides/ReportForm';

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: jest.fn(),
  hasRole: jest.requireActual('@/auth/AuthProvider').hasRole,
}));
jest.mock('@/sortides/api', () => ({
  listReports: jest.fn(),
  getReport: jest.fn(),
  listAttendees: jest.fn(),
  saveReport: jest.fn(),
}));
jest.mock('@/events/api', () => ({ ...jest.requireActual('@/events/api'), listPastOutings: jest.fn(), listUpcoming: jest.fn(), getEvent: jest.fn(), getOrganizer: jest.fn() }));
jest.mock('@/sortides/photos', () => ({
  ...jest.requireActual('@/sortides/photos'),
  pickPhotos: jest.fn().mockResolvedValue([]),
  compressAndUpload: jest.fn(),
}));
// The site footer (same on every page) repeats nav labels and the club's address; keep queries on the page.
jest.mock('@/events/trackApi', () => ({
  listTracks: jest.fn().mockResolvedValue([]),
  loadGpx: jest.fn().mockResolvedValue(null),
  gpxDownloadUrl: jest.fn().mockResolvedValue(null),
}));
jest.mock('@/ui/map/MapView', () => {
  const { Text } = jest.requireActual('react-native');
  return {
    MAP_SUPPORTED: true,
    MapView: ({ lines }: { lines?: { points: unknown[] }[] }) => <Text>{`map lines=${(lines ?? []).map((l) => l.points.length).join(',')}`}</Text>,
  };
});
jest.mock('@/sortides/placesApi', () => ({ listOutingPlaces: jest.fn().mockResolvedValue([]) }));
jest.mock('@/public/SiteFooter', () => ({ SiteFooter: () => null }));
jest.mock('@/ui/map/GoogleMapEmbed', () => jest.requireActual('@/ui/map/GoogleMapEmbed.web'));
jest.mock('@/lib/supabase', () => ({ supabase: { storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } } }));
jest.mock('expo-router', () => ({
  usePathname: () => '/',
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'e1' }),
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text, View } = require('react-native');
    return typeof children === 'string' ? <Text>{children}</Text> : <View>{children}</View>;
  },
}));

const mockedUseAuth = useAuth as jest.Mock;
const event = {
  id: 'e1',
  type: 'official_outing',
  title: 'CAM Pedraforca',
  starts_at: '2026-11-07T07:00:00Z',
  ends_at: null,
  cover_path: null,
  created_by: 'org',
  destination: 'Pedraforca',
  location: '',
  meeting_point: '',
  difficulty: 'hard',
  discipline: 'hiking',
  description: '',
};
const report = {
  event_id: 'e1',
  body: 'Una gran sortida.',
  wikiloc_url: 'https://www.wikiloc.com/x',
  album_url: 'https://photos.app.goo.gl/y',
  photos: ['/seed/a.jpg'],
  attendee_ids: ['u2'],
  guests: 'La cosina de la Marta',
  updated_by: null,
  updated_at: '2026-11-08T00:00:00Z',
  event,
};

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockedUseAuth.mockReturnValue({ role: 'anon', session: null, profile: null, loading: false });
  (listPastOutings as jest.Mock).mockResolvedValue([]);
  (listUpcoming as jest.Mock).mockResolvedValue([]);
});

describe('/sortides', () => {
  it('lists the reports newest first', async () => {
    (listReports as jest.Mock).mockResolvedValue([
      { eventId: 'e2', title: 'CAM Pedraforca', startsAt: '2026-11-07T07:00:00Z', cover: null, type: 'official_outing', discipline: 'climbing', photoCount: 2, excerpt: '' },
      { eventId: 'e1', title: 'CAM Vallibierna–Russell', startsAt: '2026-12-12T07:00:00Z', cover: '/seed/v.jpg', type: 'official_outing', discipline: 'hiking', photoCount: 4, excerpt: 'Cim!' },
    ]);
    await render(<SortidesScreen />);
    await screen.findByText('CAM Pedraforca');
    // The site footer also starts with "CAM 9B": only the report titles count here.
    const titles = screen.getAllByText(/^CAM [^9]/).map((n) => n.props.children);
    expect(titles).toEqual(['CAM Vallibierna–Russell', 'CAM Pedraforca']);
    expect(screen.getAllByText('Sortides').length).toBeGreaterThan(0);
    expect(listReports).toHaveBeenCalledWith({ kind: 'outings' });
  });

  it('lets the title block grow so "Les sortides" never breaks mid-word', async () => {
    (listReports as jest.Mock).mockResolvedValue([]);
    await render(<SortidesScreen />);
    const style = StyleSheet.flatten(screen.getByTestId('sortides-title').props.style);
    expect(style.flexGrow).toBeGreaterThan(0);
  });

  it('shows only the totals we can count, and filters by activity', async () => {
    (listReports as jest.Mock).mockResolvedValue([
      { eventId: 'e2', title: 'CAM Pedraforca', startsAt: '2026-11-07T07:00:00Z', cover: null, type: 'official_outing', discipline: 'climbing', photoCount: 2, excerpt: '' },
      { eventId: 'e1', title: 'CAM Vallibierna–Russell', startsAt: '2026-12-12T07:00:00Z', cover: null, type: 'official_outing', discipline: 'hiking', photoCount: 4, excerpt: '' },
    ]);
    await render(<SortidesScreen />);
    await screen.findByText('CAM Pedraforca');
    expect(screen.queryByText('Fotos')).toBeNull();
    expect(screen.queryByText(/Quilòmetres|Desnivell/)).toBeNull();
    await fireEvent.press(screen.getByRole('radio', { name: 'Escalada' }));
    expect(screen.queryByText('CAM Vallibierna–Russell')).toBeNull();
    expect(screen.getByText('CAM Pedraforca')).toBeTruthy();
  });
});

describe('/sortides: the outings to come', () => {
  const upcoming = (over: Partial<EventRow>): EventRow => ({
    id: 'u1', title: 'Pica d’Estats', type: 'official_outing', starts_at: '2099-01-16T07:00:00Z', ends_at: null,
    location: '', destination: 'Pirineu', meeting_point: '', description: '', difficulty: '', discipline: null, gear: '',
    is_public: true, cover_path: null, minutes_path: null, minutes_text: null, minutes_updated_at: null,
    ...NO_OUTING_DETAILS, ...NO_PLACES, created_by: null, created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z',
    ...over,
  });

  it('lists the outings to come first, by month like /esdeveniments, before the ones we did (no events)', async () => {
    (listUpcoming as jest.Mock).mockResolvedValue([
      upcoming({}),
      upcoming({ id: 'u2', title: 'Sopar de Nadal', type: 'event' }),
      upcoming({ id: 'u3', title: 'Sortida de socis', type: 'private_outing', is_public: false, starts_at: '2099-02-01T07:00:00Z' }),
    ]);
    (listReports as jest.Mock).mockResolvedValue([
      { eventId: 'e1', title: 'CAM Vallibierna', startsAt: '2026-12-12T07:00:00Z', cover: null, type: 'official_outing', discipline: null, photoCount: 0, excerpt: '' },
    ]);
    await render(<SortidesScreen />);
    expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
    // A private outing comes back only to members (RLS): when it does, it is listed too.
    expect(screen.getByText('Sortida de socis')).toBeTruthy();
    expect(screen.queryByText('Sopar de Nadal')).toBeNull();
    const headers = screen.getAllByRole('header').map((h) => String(h.props.accessibilityLabel ?? h.props.children));
    expect(headers.indexOf('Gener 2099')).toBeGreaterThanOrEqual(0);
    expect(headers.indexOf('Gener 2099')).toBeLessThan(headers.indexOf('Febrer 2099'));
    expect(headers.indexOf('Febrer 2099')).toBeLessThan(headers.findIndex((h) => h.startsWith('2026 ·')));
  });

  it('reads top to bottom: the map, the outings we will do, then the ones we did with their totals, filter and years', async () => {
    (listOutingPlaces as jest.Mock).mockResolvedValue([
      { id: 'u1', title: 'Pica d’Estats', starts_at: '2099-01-16T07:00:00Z', type: 'official_outing', destination: 'Pica d’Estats', destination_lat: 42.66, destination_lng: 1.39, location: '', location_lat: null, location_lng: null },
    ]);
    (listUpcoming as jest.Mock).mockResolvedValue([upcoming({})]);
    (listReports as jest.Mock).mockResolvedValue([
      { eventId: 'e1', title: 'CAM Vallibierna', startsAt: '2026-12-12T07:00:00Z', cover: null, type: 'official_outing', discipline: 'hiking', photoCount: 0, excerpt: '' },
    ]);
    await render(<SortidesScreen />);
    await screen.findByText('Pica d’Estats');
    await screen.findByTestId('places-map');
    const page = JSON.stringify(screen.toJSON());
    const at = (s: string) => {
      const i = page.indexOf(s);
      expect(i).toBeGreaterThanOrEqual(0);
      return i;
    };
    // The page header is not "the ones we did" any more: each list has its own title.
    expect(screen.getAllByText('que hem fet')).toHaveLength(1);
    // No "Properes sortides →" up top: the outings to come are right below.
    expect(screen.queryByText('Properes sortides →')).toBeNull();
    expect(at('places-map')).toBeLessThan(at('que farem'));
    expect(at('que farem')).toBeLessThan(at('Gener 2099'));
    expect(at('Gener 2099')).toBeLessThan(at('que hem fet'));
    expect(at('que hem fet')).toBeLessThan(at('Des de'));
    expect(at('Des de')).toBeLessThan(at('Totes'));
    expect(at('Totes')).toBeLessThan(at('CAM Vallibierna'));
    // The map sits right under the photo header band: no rule there; rules between paper sections.
    expect(within(screen.getByTestId('section:sortides/mapa')).queryByTestId('section-rule')).toBeNull();
    for (const a of ['sortides/properes', 'sortides/fetes']) {
      expect(within(screen.getByTestId(`section:${a}`)).queryByTestId('section-rule')).toBeTruthy();
    }
  });

  it('says so when no outing is planned', async () => {
    (listReports as jest.Mock).mockResolvedValue([]);
    await render(<SortidesScreen />);
    expect(await screen.findByText('Encara no hi ha cap sortida programada.')).toBeTruthy();
  });
});

describe('/sortides by year', () => {
  const summary = (id: string, title: string, startsAt: string) => ({ eventId: id, title, startsAt, cover: null, coverFocus: null, type: 'official_outing', discipline: 'hiking', photoCount: 1, excerpt: '' });
  const past = (id: string, title: string, startsAt: string) => ({ id, title, starts_at: startsAt, type: 'official_outing', discipline: 'hiking', cover_path: null, cover_focus: null });

  beforeEach(() => {
    (listReports as jest.Mock).mockResolvedValue([summary('a', 'CAM Vallibierna', '2026-12-12T07:00:00Z'), summary('b', 'CAM Pedraforca', '2026-11-07T07:00:00Z')]);
    (listPastOutings as jest.Mock).mockResolvedValue([
      past('a', 'CAM Vallibierna', '2026-12-12T07:00:00Z'),
      past('b', 'CAM Pedraforca', '2026-11-07T07:00:00Z'),
      past('c', 'CAM Montseny', '2025-10-04T07:00:00Z'),
    ]);
  });

  it('counts and lists every past outing, also those still without a crònica', async () => {
    await render(<SortidesScreen />);
    expect(await screen.findByText('CAM Montseny')).toBeTruthy();
    expect(screen.getByText('3')).toBeTruthy();
  });

  it('groups the outings under one heading per year, newest first, with the first year in the totals', async () => {
    await render(<SortidesScreen />);
    await screen.findByText('CAM Montseny');
    const years = screen.getAllByRole('header').map((h) => h.props.accessibilityLabel ?? h.props.children).filter((x) => /^\d{4}/.test(String(x)));
    expect(years).toEqual(['2026 · 2 sortides', '2025 · 1 sortida']);
    expect(screen.getByText('Des de')).toBeTruthy();
    expect(screen.getAllByText('2025')).toHaveLength(2); // the heading and the total
  });
});

describe('/sortides/<id>', () => {
  beforeEach(() => {
    (getReport as jest.Mock).mockResolvedValue(report);
    (listReports as jest.Mock).mockResolvedValue([]);
    (listAttendees as jest.Mock).mockResolvedValue([{ user_id: 'u2', full_name: 'Marta Puig', avatar_path: null }]);
    (getOrganizer as jest.Mock).mockResolvedValue({ full_name: 'Anna Organitzadora', avatar_path: null });
  });

  it('shows no «Inscrits» (attendance is handled in WhatsApp)', async () => {
    mockedUseAuth.mockReturnValue({ role: 'anon', session: null, profile: null, loading: false });
    await render(<ReportScreen />);
    await screen.findByText("Aquest esdeveniment ja s'ha fet.");
    expect(screen.queryByText('Inscrits')).toBeNull();
    expect(screen.queryByText(/apuntats/)).toBeNull();
  });

  it('shows members who organized it, at the top of the aside', async () => {
    mockedUseAuth.mockReturnValue({ role: 'member', session: { user: { id: 'x' } }, profile: null, loading: false });
    await render(<ReportScreen />);
    expect(await screen.findByText('Anna Organitzadora')).toBeTruthy();
    expect(screen.getByText('Organitza')).toBeTruthy();
    expect(getOrganizer).toHaveBeenCalledWith('e1');
  });

  it('has the same aside as the event page: organizer, date, time, place, and «Comparteix» last', async () => {
    mockedUseAuth.mockReturnValue({ role: 'member', session: { user: { id: 'x' } }, profile: null, loading: false });
    await render(<ReportScreen />);
    expect(await screen.findByText('Anna Organitzadora')).toBeTruthy();
    const json = JSON.stringify(screen.toJSON());
    const at = (text: string) => json.indexOf(text);
    expect(at('Hora')).toBeGreaterThan(at('Anna Organitzadora'));
    expect(at('Destinació')).toBeGreaterThan(at('Hora'));
    expect(at("Aquest esdeveniment ja s'ha fet.")).toBeGreaterThan(at('Destinació'));
    expect(at('Comparteix')).toBeGreaterThan(at("Aquest esdeveniment ja s'ha fet."));
  });

  it.each(['anon', 'user'])('does not ask %s who organized it', async (role) => {
    mockedUseAuth.mockReturnValue({ role, session: role === 'anon' ? null : { user: { id: 'x' } }, profile: null, loading: false });
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    expect(getOrganizer).not.toHaveBeenCalled();
    expect(screen.queryByText('Organitza')).toBeNull();
  });

  it('draws no aside map from the destination text alone (only saved pins, like "On hem estat")', async () => {
    await render(<ReportScreen />);
    expect(await screen.findByText('Destinació')).toBeTruthy();
    const srcs = screen.container.queryAll((n) => n.type === 'iframe').map((f) => f.props.src as string);
    expect(srcs.some((src) => src.includes('q=Pedraforca'))).toBe(false);
  });

  it('tells the organizer the destination has no pin', async () => {
    mockedUseAuth.mockReturnValue({ role: 'admin', session: { user: { id: 'adm' } }, profile: null, loading: false });
    await render(<ReportScreen />);
    expect(await screen.findByText(/Sense punt al mapa/)).toBeTruthy();
  });

  it('keeps a lone gallery photo photo-sized instead of stretching it across the column', async () => {
    await render(<ReportScreen />);
    const photo = await screen.findByRole('imagebutton', { name: /1/ });
    // The nearest ancestor that sets a flex basis is the grid cell.
    let cell = photo.parent;
    while (cell && cell.props.style?.flexBasis === undefined) cell = cell.parent;
    expect(cell?.props.style.maxWidth).toBe(360);
  });

  it('shows the crònica own place, when it has one, in the aside map and the hero', async () => {
    (getReport as jest.Mock).mockResolvedValue({ ...report, place: 'Pedraforca, canal nord', place_lat: 42.25, place_lng: 1.71 });
    await render(<ReportScreen />);
    expect(await screen.findByText('Destinació')).toBeTruthy();
    expect(screen.getAllByText('Pedraforca, canal nord')).toHaveLength(2);
    expect(screen.queryByText('Pedraforca')).toBeNull();
    const srcs = screen.container.queryAll((n) => n.type === 'iframe').map((f) => f.props.src);
    expect(srcs.some((src: string) => src.includes('42.25,1.71'))).toBe(true);
  });

  it('inherits the outing place when the crònica has none of its own', async () => {
    (getReport as jest.Mock).mockResolvedValue({ ...report, place: null, place_lat: null, place_lng: null });
    await render(<ReportScreen />);
    expect(await screen.findByText('Destinació')).toBeTruthy();
    expect(screen.getAllByText('Pedraforca')).toHaveLength(2);
  });

  it('shows the place of a club event crònica as its location, overridden by the crònica', async () => {
    (getReport as jest.Mock).mockResolvedValue({ ...report, place: 'Plaça Major', place_lat: 41.4, place_lng: 2.1, event: { ...event, type: 'event', destination: '', location: 'Rocòdrom' } });
    await render(<ReportScreen />);
    expect(await screen.findByText('On')).toBeTruthy();
    expect(screen.getAllByText('Plaça Major')).toHaveLength(2);
    expect(screen.queryByText('Rocòdrom')).toBeNull();
  });

  it('shows the Wikiloc and album links', async () => {
    await render(<ReportScreen />);
    expect(await screen.findByText('Una gran sortida.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Veure el track a Wikiloc →' })).toBeTruthy();
    expect(screen.getByRole('link', { name: "Àlbum de fotos" })).toBeTruthy();
  });

  it('routes "Com arribar" from the meeting point to the crònica own place, then the "Track"', async () => {
    (getReport as jest.Mock).mockResolvedValue({
      ...report,
      place: 'Pedraforca, canal nord',
      place_lat: 42.25,
      place_lng: 1.71,
      event: { ...event, meeting_lat: 41.4, meeting_lng: 2.1, destination_lat: 42.2, destination_lng: 1.7 },
    });
    await render(<ReportScreen />);
    expect(await screen.findByText('(03) Com arribar')).toBeTruthy();
    expect(screen.getByText('(04) Track')).toBeTruthy();
    const srcs = screen.container.queryAll((n) => n.type === 'iframe').map((f) => f.props.src as string);
    expect(srcs).toContain('https://maps.google.com/maps?saddr=41.4,2.1&daddr=42.25,1.71&hl=ca&output=embed');
    const open = screen.getByRole('link', { name: 'Obre a Google Maps →' });
    expect((open.props as { href?: string }).href).toBe('https://www.google.com/maps/dir/?api=1&origin=41.4,2.1&destination=42.25,1.71');
  });

  it('routes to the outing destination when the crònica has no place of its own', async () => {
    (getReport as jest.Mock).mockResolvedValue({
      ...report,
      place: null,
      place_lat: null,
      place_lng: null,
      wikiloc_url: null,
      event: { ...event, meeting_lat: 41.4, meeting_lng: 2.1, destination_lat: 42.2, destination_lng: 1.7 },
    });
    await render(<ReportScreen />);
    expect(await screen.findByText('(03) Com arribar')).toBeTruthy();
    expect(screen.queryByText(/\) Track$/)).toBeNull();
    const srcs = screen.container.queryAll((n) => n.type === 'iframe').map((f) => f.props.src as string);
    expect(srcs).toContain('https://maps.google.com/maps?saddr=41.4,2.1&daddr=42.2,1.7&hl=ca&output=embed');
  });

  it('has no "Com arribar" without a meeting pin, and the crònica Wikiloc makes the "Track"', async () => {
    await render(<ReportScreen />);
    expect(await screen.findByText('(03) Track')).toBeTruthy();
    expect(screen.queryByText(/\) Com arribar$/)).toBeNull();
  });

  it('shows the outing GPX tracks on the crònica, the same way as the event page', async () => {
    const { listTracks, loadGpx, gpxDownloadUrl } = jest.requireMock('@/events/trackApi');
    listTracks.mockResolvedValueOnce([
      { id: 't1', path: 'e1/pujada.gpx', name: 'Pujada', position: 0 },
      { id: 't2', path: 'e1/baixada.gpx', name: 'Baixada', position: 1 },
    ]);
    loadGpx
      .mockResolvedValueOnce('<gpx><trkpt lat="42.6" lon="1.4"/><trkpt lat="42.61" lon="1.41"/><trkpt lat="42.62" lon="1.42"/></gpx>')
      .mockResolvedValueOnce('<gpx><trkpt lat="42.62" lon="1.42"/><trkpt lat="42.6" lon="1.43"/></gpx>');
    gpxDownloadUrl.mockResolvedValueOnce('https://files.example/pujada.gpx').mockResolvedValueOnce('https://files.example/baixada.gpx');
    await render(<ReportScreen />);
    expect(await screen.findByText('map lines=3,2')).toBeTruthy();
    expect(listTracks).toHaveBeenCalledWith('e1');
    expect(screen.getByText('(03) Track')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Descarrega «Pujada»' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Descarrega «Baixada»' })).toBeTruthy();
  });

  it('shows the outing stats and guide on the crònica, only when set', async () => {
    (getReport as jest.Mock).mockResolvedValue({ ...report, event: { ...event, distance_km: 9.5, elevation_gain_m: 1200, guide: 'Anna' } });
    await render(<ReportScreen />);
    expect(await screen.findByText('9,5 km')).toBeTruthy();
    expect(screen.getByText('+1.200 m')).toBeTruthy();
    expect(screen.getByText('Guia')).toBeTruthy();
    expect(screen.getByText('Anna')).toBeTruthy();
  });

  it('has no outing-detail stats or guide when the outing has none', async () => {
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    expect(screen.queryByText(/Distància|Desnivell|Guia/)).toBeNull();
  });

  it('is the page of the outing: no second link to the same outing', async () => {
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    expect(screen.queryByText(/Veure l'esdeveniment/)).toBeNull();
  });

  it.each(['anon', 'user'])('hides who went from %s', async (role) => {
    mockedUseAuth.mockReturnValue({ role, session: role === 'anon' ? null : { user: { id: 'x' } }, profile: null, loading: false });
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    expect(screen.queryByText('Marta Puig')).toBeNull();
    expect(screen.queryByText(/Hi van anar/)).toBeNull();
    expect(listAttendees).not.toHaveBeenCalled();
  });

  it('shows who went to members', async () => {
    mockedUseAuth.mockReturnValue({ role: 'member', session: { user: { id: 'x' } }, profile: null, loading: false });
    await render(<ReportScreen />);
    expect(await screen.findByText('Marta Puig')).toBeTruthy();
    expect(screen.getByText(/Hi van anar/)).toBeTruthy();
    expect(screen.getByText(/La cosina de la Marta/)).toBeTruthy();
  });

  it('points an event crònica forward to the calendar, not back to the archive', async () => {
    (getReport as jest.Mock).mockResolvedValue({ ...report, event: { ...event, type: 'event' } });
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    expect(screen.getByText('Veure el calendari')).toBeTruthy();
    expect(screen.queryByText('Esdeveniments')).toBeNull();
  });

  it('lets anyone share the crònica, signed out included', async () => {
    const os = jest.replaceProperty(Platform, 'OS', 'android');
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await render(<ReportScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Més opcions' }));
    const message = share.mock.calls[0][0].message as string;
    expect(message.startsWith('*CAM Pedraforca*')).toBe(true);
    expect(message).toContain('Una gran sortida.');
    expect(message).toContain(`Llegeix la crònica: ${env.siteUrl.replace(/\/+$/, '')}/sortides/e1`);
    share.mockRestore();
    os.restore();
  });

  it('offers editing only to the organizer', async () => {
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    expect(screen.queryByRole('button', { name: 'Edita la crònica' })).toBeNull();
    mockedUseAuth.mockReturnValue({ role: 'member', session: { user: { id: 'org' } }, profile: null, loading: false });
    await render(<ReportScreen />);
    expect(await screen.findByRole('button', { name: 'Edita la crònica' })).toBeTruthy();
  });
});

describe('crònica URL by kind', () => {
  beforeEach(() => {
    (listReports as jest.Mock).mockResolvedValue([]);
    (listAttendees as jest.Mock).mockResolvedValue([]);
  });

  it('moves an event crònica opened at the old /sortides/<id> to /esdeveniments/<id>', async () => {
    (getReport as jest.Mock).mockResolvedValue({ ...report, event: { ...event, type: 'event' } });
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/esdeveniments/e1'));
  });

  it('moves an outing crònica opened at /esdeveniments/<id> to /sortides/<id>', async () => {
    (getReport as jest.Mock).mockResolvedValue(report);
    await render(<EventReportScreen />);
    await screen.findByText('Una gran sortida.');
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/sortides/e1'));
  });

  it('stays put when the crònica is already under its own section', async () => {
    (getReport as jest.Mock).mockResolvedValue({ ...report, event: { ...event, type: 'event' } });
    await render(<EventReportScreen />);
    await screen.findByText('Una gran sortida.');
    (getReport as jest.Mock).mockResolvedValue(report);
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('edits an event crònica at /esdeveniments/<id>/edit', async () => {
    mockedUseAuth.mockReturnValue({ role: 'member', session: { user: { id: 'org' } }, profile: null, loading: false });
    (getReport as jest.Mock).mockResolvedValue({ ...report, event: { ...event, type: 'event' } });
    await render(<EventReportScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Edita la crònica' }));
    expect(router.push).toHaveBeenCalledWith('/esdeveniments/e1/edit');
  });

  it('edits an outing crònica at /sortides/<id>/edit', async () => {
    mockedUseAuth.mockReturnValue({ role: 'member', session: { user: { id: 'org' } }, profile: null, loading: false });
    (getReport as jest.Mock).mockResolvedValue(report);
    await render(<ReportScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: 'Edita la crònica' }));
    expect(router.push).toHaveBeenCalledWith('/sortides/e1/edit');
  });

  it('lets the organizer edit the calendar event (place, dates...) from its crònica', async () => {
    (getReport as jest.Mock).mockResolvedValue(report);
    await render(<ReportScreen />);
    await screen.findByText('Una gran sortida.');
    expect(screen.queryByRole('button', { name: "Edita l'event del calendari" })).toBeNull();
    mockedUseAuth.mockReturnValue({ role: 'member', session: { user: { id: 'org' } }, profile: null, loading: false });
    await render(<ReportScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: "Edita l'event del calendari" }));
    expect(router.push).toHaveBeenCalledWith('/events/e1/edit');
  });

  it("offers the same calendar-event edit on an event crònica", async () => {
    mockedUseAuth.mockReturnValue({ role: 'admin', session: { user: { id: 'adm' } }, profile: null, loading: false });
    (getReport as jest.Mock).mockResolvedValue({ ...report, event: { ...event, type: 'event' } });
    await render(<EventReportScreen />);
    await fireEvent.press(await screen.findByRole('button', { name: "Edita l'event del calendari" }));
    expect(router.push).toHaveBeenCalledWith('/events/e1/edit');
  });

  it('lists the calendar-event edit before the crònica edit', async () => {
    mockedUseAuth.mockReturnValue({ role: 'admin', session: { user: { id: 'adm' } }, profile: null, loading: false });
    (getReport as jest.Mock).mockResolvedValue(report);
    await render(<ReportScreen />);
    await screen.findByRole('button', { name: 'Edita la crònica' });
    const all = screen.getAllByRole('button');
    const iEvent = all.findIndex((b) => b === screen.getByRole('button', { name: "Edita l'event del calendari" }));
    const iReport = all.findIndex((b) => b === screen.getByRole('button', { name: 'Edita la crònica' }));
    expect(iEvent).toBeGreaterThanOrEqual(0);
    expect(iEvent).toBeLessThan(iReport);
  });

  it('a missing crònica under /esdeveniments speaks of the event and points back to the events archive', async () => {
    (getReport as jest.Mock).mockResolvedValue(null);
    (getEvent as jest.Mock).mockResolvedValue(null);
    await render(<EventReportScreen />);
    expect(await screen.findByText('← Esdeveniments')).toBeTruthy();
    expect(screen.getByText("No hem trobat la crònica d'aquest esdeveniment.")).toBeTruthy();
    expect(screen.queryByText('No hem trobat aquesta sortida.')).toBeNull();
  });

  it.each([
    ['/esdeveniments', EventReportScreen],
    ['/sortides', ReportScreen],
  ])('sends a meeting opened at %s/<id> to its event page (meetings have minutes, not a crònica)', async (_section, Screen) => {
    (getReport as jest.Mock).mockResolvedValue(null);
    (getEvent as jest.Mock).mockResolvedValue({ ...event, type: 'meeting' });
    await render(<Screen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/events/e1'));
  });

  it('sends a meeting with a leftover crònica to its event page too', async () => {
    (getReport as jest.Mock).mockResolvedValue({ ...report, event: { ...event, type: 'meeting' } });
    await render(<EventReportScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/events/e1'));
  });
});

describe('ReportForm', () => {
  it('refuses a 7th photo', async () => {
    const photos = ['/1.jpg', '/2.jpg', '/3.jpg', '/4.jpg', '/5.jpg', '/6.jpg'];
    await render(
      <ReportForm
        userId="org"
        initial={{ title: 'Pedraforca', body: '', trackUrls: [], albumUrl: null, photos, attendeeIds: [], guests: '' }}
        candidates={[]}
        onSubmit={jest.fn()}
      />,
    );
    const add = screen.getByRole('button', { name: 'Afegeix fotos' });
    expect(add).toBeDisabled();
    expect(screen.getByText('Màxim 6 fotos.')).toBeTruthy();
  });

  it('saves the checked attendees and the links', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(
      <ReportForm
        userId="org"
        initial={{ title: 'Pedraforca', body: 'Hola', trackUrls: [], albumUrl: null, photos: [], attendeeIds: ['u1'], guests: '' }}
        candidates={[
          { user_id: 'u1', full_name: 'Ada' },
          { user_id: 'u2', full_name: 'Bet' },
        ]}
        onSubmit={onSubmit}
      />,
    );
    await fireEvent.press(screen.getByRole('checkbox', { name: 'Bet' }));
    await fireEvent.changeText(screen.getByLabelText('Enllaç de Wikiloc'), 'https://www.wikiloc.com/r');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() =>
      expect(onSubmit).toHaveBeenCalledWith(
        expect.objectContaining({ body: 'Hola', trackUrls: ['https://www.wikiloc.com/r'], albumUrl: null, attendeeIds: ['u1', 'u2'] }),
      ),
    );
  });

  it('lets the organizer rename the outing from the report editor', async () => {
    const onSubmit = jest.fn().mockResolvedValue(undefined);
    await render(
      <ReportForm
        userId="org"
        initial={{ title: 'Pedraforca', body: '', trackUrls: [], albumUrl: null, photos: [], attendeeIds: [], guests: '' }}
        candidates={[]}
        onSubmit={onSubmit}
      />,
    );
    const title = screen.getByLabelText('Títol');
    expect(title.props.value).toBe('Pedraforca');
    await fireEvent.changeText(title, 'Pedraforca per la canal');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ title: 'Pedraforca per la canal' })));
  });

  it('requires a title', async () => {
    const onSubmit = jest.fn();
    await render(
      <ReportForm
        userId="org"
        initial={{ title: 'Pedraforca', body: '', trackUrls: [], albumUrl: null, photos: [], attendeeIds: [], guests: '' }}
        candidates={[]}
        onSubmit={onSubmit}
      />,
    );
    await fireEvent.changeText(screen.getByLabelText('Títol'), '  ');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    expect(await screen.findByText('Cal un títol.')).toBeTruthy();
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
