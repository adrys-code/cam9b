import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import EditReportScreen from '@/app/sortides/[id]/edit';
import EditEventReportScreen from '@/app/esdeveniments/[id]/edit';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { getEvent } from '@/events/api';
import { initI18n } from '@/i18n';
import { getReport, listAttendees, listMembers, saveReport, setEventCoverFocus, setEventTrackUrls } from '@/sortides/api';
import { listTracks, saveTracks } from '@/events/trackApi';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ getEvent: jest.fn() }));
jest.mock('@/sortides/api', () => ({
  getReport: jest.fn(),
  listAttendees: jest.fn(),
  listMembers: jest.fn(),
  renameEvent: jest.fn(),
  saveReport: jest.fn(),
  setEventTrackUrls: jest.fn(),
  setEventCoverFocus: jest.fn(),
}));
jest.mock('@/sortides/photos', () => ({
  ...jest.requireActual('@/sortides/photos'),
  pickPhotos: jest.fn().mockResolvedValue([]),
  compressAndUpload: jest.fn(),
}));
jest.mock('@/events/trackApi', () => ({ listTracks: jest.fn(), saveTracks: jest.fn() }));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('@/public/SiteFooter', () => ({ SiteFooter: () => null }));
jest.mock('@/lib/supabase', () => ({ supabase: { storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } } }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'e1' }),
}));

const TRACK = 'https://ca.wikiloc.com/rutes-senderisme/vallibierna-1';
const event = {
  id: 'e1',
  type: 'official_outing',
  title: 'CAM Vallibierna',
  created_by: 'org',
  track_url: TRACK,
  destination: '',
  destination_lat: null,
  destination_lng: null,
  location: '',
  location_lat: null,
  location_lng: null,
};

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ role: 'admin', session: { user: { id: 'admin' } }, loading: false });
  (getEvent as jest.Mock).mockResolvedValue(event);
  (listMembers as jest.Mock).mockResolvedValue([]);
  (listAttendees as jest.Mock).mockResolvedValue([]);
  (getReport as jest.Mock).mockResolvedValue(null);
  (listTracks as jest.Mock).mockResolvedValue([]);
});

it('fills the Wikiloc field with the outing link the page shows when the crònica has none', async () => {
  await render(<EditReportScreen />);
  expect(await screen.findByLabelText('Enllaç de Wikiloc')).toHaveProp('value', TRACK);
});

it("starts from the crònica's older link when the outing has none", async () => {
  (getEvent as jest.Mock).mockResolvedValue({ ...event, track_url: null, track_urls: [] });
  (getReport as jest.Mock).mockResolvedValue({ body: '', wikiloc_url: 'https://ca.wikiloc.com/other-2', album_url: null, photos: [], attendee_ids: [], guests: '' });
  await render(<EditReportScreen />);
  expect(await screen.findByLabelText('Enllaç de Wikiloc')).toHaveProp('value', 'https://ca.wikiloc.com/other-2');
});

it('edits every Wikiloc link of the outing and saves the list on the outing', async () => {
  (getEvent as jest.Mock).mockResolvedValue({ ...event, track_urls: [TRACK, 'https://ca.wikiloc.com/b-2'] });
  await render(<EditReportScreen />);
  expect(await screen.findByLabelText('Enllaç de Wikiloc 2')).toHaveProp('value', 'https://ca.wikiloc.com/b-2');
  await fireEvent.press(screen.getByRole('button', { name: 'Afegeix un altre enllaç de Wikiloc' }));
  await fireEvent.changeText(screen.getByLabelText('Enllaç de Wikiloc 3'), 'https://ca.wikiloc.com/new-3');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(saveReport).toHaveBeenCalled());
  expect(setEventTrackUrls).toHaveBeenCalledWith('e1', [TRACK, 'https://ca.wikiloc.com/b-2', 'https://ca.wikiloc.com/new-3']);
});

it("edits the outing's GPX tracks too", async () => {
  const saved = [{ id: 't1', path: 'e1/pujada.gpx', name: 'Pujada', position: 0 }];
  (listTracks as jest.Mock).mockResolvedValue(saved);
  await render(<EditReportScreen />);
  expect(await screen.findByDisplayValue('Pujada')).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Treu el track 1' }));
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(saveTracks).toHaveBeenCalledWith('e1', [], saved));
});

it('does not touch the outing links when they did not change', async () => {
  await render(<EditReportScreen />);
  await screen.findByLabelText('Enllaç de Wikiloc');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(saveReport).toHaveBeenCalled());
  expect(setEventTrackUrls).not.toHaveBeenCalled();
});

describe('«Hi van anar»', () => {
  it('offers the club members, none ticked on a new crònica, and keeps former members already in it', async () => {
    (listMembers as jest.Mock).mockResolvedValue([
      { user_id: 'm1', full_name: 'Anna Soci' },
      { user_id: 'm2', full_name: 'Bernat Soci' },
    ]);
    (listAttendees as jest.Mock).mockResolvedValue([{ user_id: 'x9', full_name: 'Exsoci', avatar_path: null }]);
    await render(<EditReportScreen />);
    expect(await screen.findByRole('checkbox', { name: 'Anna Soci' })).toHaveProp('accessibilityState', { checked: false });
    expect(screen.getByRole('checkbox', { name: 'Bernat Soci' })).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Exsoci' })).toBeTruthy();
    expect(screen.queryByText(/inscrits/)).toBeNull();
  });
});

describe('the crònica place', () => {
  const pinned = { ...event, destination: 'Vallibierna', destination_lat: 42.6, destination_lng: 0.6, location: '', location_lat: null, location_lng: null };
  const report = (over: object = {}) => ({ body: '', wikiloc_url: null, album_url: null, photos: [], attendee_ids: [], guests: '', place: null, place_lat: null, place_lng: null, ...over });
  const save = async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(saveReport).toHaveBeenCalled());
    return (saveReport as jest.Mock).mock.calls[0][1];
  };

  beforeEach(() => (getEvent as jest.Mock).mockResolvedValue(pinned));

  it('pre-fills the place of the outing when the crònica has none of its own', async () => {
    (getReport as jest.Mock).mockResolvedValue(report());
    await render(<EditReportScreen />);
    expect(await screen.findByLabelText('Lloc')).toHaveProp('value', 'Vallibierna');
    // Nothing to reset: it already is the outing place.
    expect(screen.queryByRole('button', { name: 'Usa el lloc de la sortida' })).toBeNull();
  });

  it('pre-fills the crònica own place when it has one', async () => {
    (getReport as jest.Mock).mockResolvedValue(report({ place: 'Russell', place_lat: 42.62, place_lng: 0.65 }));
    await render(<EditReportScreen />);
    expect(await screen.findByLabelText('Lloc')).toHaveProp('value', 'Russell');
  });

  it('sends no place (keeps inheriting) when it was not changed', async () => {
    await render(<EditReportScreen />);
    await screen.findByLabelText('Lloc');
    expect(await save()).toMatchObject({ place: null });
  });

  it('sends the place as the crònica own when it was changed', async () => {
    await render(<EditReportScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Lloc'), 'Vallibierna i Russell');
    expect(await save()).toMatchObject({ place: { text: 'Vallibierna i Russell', lat: 42.6, lng: 0.6 } });
  });

  it('sends no place when the outing place is typed back', async () => {
    await render(<EditReportScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Lloc'), 'Russell');
    await fireEvent.changeText(screen.getByLabelText('Lloc'), ' Vallibierna ');
    expect(await save()).toMatchObject({ place: null });
  });

  it('"Usa el lloc de la sortida" drops the crònica own place', async () => {
    (getReport as jest.Mock).mockResolvedValue(report({ place: 'Russell', place_lat: 42.62, place_lng: 0.65 }));
    await render(<EditReportScreen />);
    await screen.findByLabelText('Lloc');
    await fireEvent.press(screen.getByRole('button', { name: 'Usa el lloc de la sortida' }));
    expect(screen.getByLabelText('Lloc')).toHaveProp('value', 'Vallibierna');
    expect(await save()).toMatchObject({ place: null });
  });

  it('asks for a map pin before keeping a place of its own (an unpinned one would be ignored)', async () => {
    (getEvent as jest.Mock).mockResolvedValue({ ...pinned, destination_lat: null, destination_lng: null });
    await render(<EditReportScreen />);
    await fireEvent.changeText(await screen.findByLabelText('Lloc'), 'Russell');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    expect(await screen.findByText('Marca el lloc al mapa perquè la crònica el faci servir.')).toBeTruthy();
    expect(saveReport).not.toHaveBeenCalled();
  });
});

describe('cover framing of the crònica', () => {
  const report = (photos: string[]) => ({ body: '', wikiloc_url: null, album_url: null, photos, attendee_ids: [], guests: '' });
  const picker = () => screen.getByLabelText('Punt important de la foto');

  it('sets the important point of the first photo (the page header) and saves it with that photo', async () => {
    (getReport as jest.Mock).mockResolvedValue(report(['e1/a.jpg', 'e1/b.jpg']));
    await render(<EditReportScreen />);
    await screen.findByLabelText('Enllaç de Wikiloc');
    await fireEvent(picker(), 'layout', { nativeEvent: { layout: { x: 0, y: 0, width: 200, height: 100 } } });
    await fireEvent(picker(), 'responderGrant', { nativeEvent: { locationX: 50, locationY: 10 } });
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(setEventCoverFocus).toHaveBeenCalledWith('e1', { path: 'e1/a.jpg', x: 25, y: 10 }));
  });

  it('opens with the saved point of that photo and leaves the outing alone when it did not change', async () => {
    (getEvent as jest.Mock).mockResolvedValue({ ...event, cover_focus: { path: 'e1/a.jpg', x: 40, y: 20 } });
    (getReport as jest.Mock).mockResolvedValue(report(['e1/a.jpg']));
    await render(<EditReportScreen />);
    await screen.findByLabelText('Enllaç de Wikiloc');
    expect(picker().props.accessibilityValue).toEqual({ text: '40 %, 20 %' });
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(saveReport).toHaveBeenCalled());
    expect(setEventCoverFocus).not.toHaveBeenCalled();
  });

  it('has no picker without photos', async () => {
    await render(<EditReportScreen />);
    await screen.findByLabelText('Enllaç de Wikiloc');
    expect(screen.queryByLabelText('Punt important de la foto')).toBeNull();
  });
});

describe('crònica URL by kind', () => {
  it('goes back to /sortides/<id> after saving an outing crònica', async () => {
    await render(<EditReportScreen />);
    await screen.findByLabelText('Enllaç de Wikiloc');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/sortides/e1'));
  });

  it('goes back to /esdeveniments/<id> after saving an event crònica', async () => {
    (getEvent as jest.Mock).mockResolvedValue({ ...event, type: 'event' });
    await render(<EditEventReportScreen />);
    await screen.findByLabelText('Enllaç de Wikiloc');
    await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/esdeveniments/e1'));
  });

  it('moves the editor of an event crònica from /sortides/<id>/edit to /esdeveniments/<id>/edit', async () => {
    (getEvent as jest.Mock).mockResolvedValue({ ...event, type: 'event' });
    await render(<EditReportScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/esdeveniments/e1/edit'));
  });

  it('moves the editor of an outing crònica from /esdeveniments/<id>/edit to /sortides/<id>/edit', async () => {
    await render(<EditEventReportScreen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/sortides/e1/edit'));
  });

  it.each([
    ['/sortides', EditReportScreen],
    ['/esdeveniments', EditEventReportScreen],
  ])('sends the editor of a meeting at %s/<id>/edit to its event page', async (_section, Screen) => {
    (getEvent as jest.Mock).mockResolvedValue({ ...event, type: 'meeting' });
    await render(<Screen />);
    await waitFor(() => expect(router.replace).toHaveBeenCalledWith('/events/e1'));
  });

  it('does not move an editor already in its section', async () => {
    await render(<EditReportScreen />);
    await screen.findByLabelText('Enllaç de Wikiloc');
    expect(router.replace).not.toHaveBeenCalled();
  });
});
