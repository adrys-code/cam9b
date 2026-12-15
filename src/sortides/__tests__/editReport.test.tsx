import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import EditReportScreen from '@/app/sortides/[id]/edit';
import { useAuth } from '@/auth/AuthProvider';
import { getEvent, listParticipants } from '@/events/api';
import { initI18n } from '@/i18n';
import { getReport, listAttendees, saveReport, setEventTrackUrl } from '@/sortides/api';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ getEvent: jest.fn(), listParticipants: jest.fn() }));
jest.mock('@/sortides/api', () => ({
  getReport: jest.fn(),
  listAttendees: jest.fn(),
  renameEvent: jest.fn(),
  saveReport: jest.fn(),
  setEventTrackUrl: jest.fn(),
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
