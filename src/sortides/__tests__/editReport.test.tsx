import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import EditReportScreen from '@/app/sortides/[id]/edit';
import EditEventReportScreen from '@/app/esdeveniments/[id]/edit';
import { router } from 'expo-router';
import { useAuth } from '@/auth/AuthProvider';
import { getEvent, listParticipants } from '@/events/api';
import { initI18n } from '@/i18n';
import { getReport, listAttendees, saveReport, setEventCoverFocus, setEventTrackUrl } from '@/sortides/api';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ getEvent: jest.fn(), listParticipants: jest.fn() }));
jest.mock('@/sortides/api', () => ({
  getReport: jest.fn(),
  listAttendees: jest.fn(),
  renameEvent: jest.fn(),
  saveReport: jest.fn(),
  setEventTrackUrl: jest.fn(),
  setEventCoverFocus: jest.fn(),
}));
jest.mock('@/sortides/photos', () => ({
  ...jest.requireActual('@/sortides/photos'),
  pickPhotos: jest.fn().mockResolvedValue([]),
  compressAndUpload: jest.fn(),
}));
jest.mock('@/public/SiteFooter', () => ({ SiteFooter: () => null }));
jest.mock('@/lib/supabase', () => ({ supabase: { storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } } }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({ id: 'e1' }),
}));

const TRACK = 'https://ca.wikiloc.com/rutes-senderisme/vallibierna-1';
const event = { id: 'e1', type: 'official_outing', title: 'CAM Vallibierna', created_by: 'org', track_url: TRACK };

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ role: 'admin', session: { user: { id: 'admin' } }, loading: false });
  (getEvent as jest.Mock).mockResolvedValue(event);
  (listParticipants as jest.Mock).mockResolvedValue([]);
  (listAttendees as jest.Mock).mockResolvedValue([]);
  (getReport as jest.Mock).mockResolvedValue(null);
});

it('fills the Wikiloc field with the outing link the page shows when the crònica has none', async () => {
  await render(<EditReportScreen />);
  expect(await screen.findByLabelText('Enllaç de Wikiloc')).toHaveProp('value', TRACK);
});

it('prefers the crònica link when it has one', async () => {
  (getReport as jest.Mock).mockResolvedValue({ body: '', wikiloc_url: 'https://ca.wikiloc.com/other-2', album_url: null, photos: [], attendee_ids: [], guests: '' });
  await render(<EditReportScreen />);
  expect(await screen.findByLabelText('Enllaç de Wikiloc')).toHaveProp('value', 'https://ca.wikiloc.com/other-2');
});

it('saves a changed link on the outing too, so the page shows it', async () => {
  await render(<EditReportScreen />);
  await fireEvent.changeText(await screen.findByLabelText('Enllaç de Wikiloc'), 'https://ca.wikiloc.com/new-3');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(saveReport).toHaveBeenCalled());
  expect(setEventTrackUrl).toHaveBeenCalledWith('e1', 'https://ca.wikiloc.com/new-3');
});

it('does not touch the outing when the link did not change', async () => {
  await render(<EditReportScreen />);
  await screen.findByLabelText('Enllaç de Wikiloc');
  await fireEvent.press(screen.getByRole('button', { name: 'Desa' }));
  await waitFor(() => expect(saveReport).toHaveBeenCalled());
  expect(setEventTrackUrl).not.toHaveBeenCalled();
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
