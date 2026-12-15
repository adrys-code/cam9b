import { fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';

import MeetingsScreen from '@/app/admin/meetings';
import { listAdminMeetings, saveMinutes } from '@/events/api';
import type { AdminMeeting } from '@/events/meetings';
import { minutesUrl, uploadMinutes, pickMinutesFile } from '@/events/minutes';
import { initI18n } from '@/i18n';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    usePathname: () => '/admin/meetings',
    Link: ({ href, children, asChild: _asChild, ...rest }: { href: string; children: React.ReactNode; asChild?: boolean }) => (
      <Text {...rest} accessibilityHint={href}>
        {children}
      </Text>
    ),
  };
});
jest.mock('@/membership/api', () => ({ listPendingRequests: jest.fn(() => Promise.resolve([])) }));
jest.mock('@/events/useNowYear', () => ({ useNowYear: () => 2026 }));
jest.mock('@/lib/useNow', () => ({ useNow: () => Date.parse('2026-12-15T12:00:00Z') }));
jest.mock('@/events/api', () => ({
  ...jest.requireActual('@/events/api'),
  listAdminMeetings: jest.fn(),
  saveMinutes: jest.fn(),
}));
jest.mock('@/events/minutes', () => ({
  minutesUrl: jest.fn(),
  uploadMinutes: jest.fn(),
  removeMinutes: jest.fn(),
  pickMinutesFile: jest.fn(),
  pickMinutesPhoto: jest.fn(),
}));

const mockedList = listAdminMeetings as jest.Mock;

function meeting(over: Partial<AdminMeeting>): AdminMeeting {
  return {
    id: 'm',
    title: 'Junta',
    starts_at: '2026-06-01T18:00:00+00:00',
    is_public: false,
    minutes_text: null,
    minutes_path: null,
    minutes_updated_at: null,
    ...over,
  };
}

const assemblea = meeting({
  id: 'a1',
  title: 'Assemblea anual',
  starts_at: '2026-03-01T18:00:00+00:00',
  minutes_text: 'Acords',
  minutes_path: 'a1/1.pdf',
  minutes_updated_at: '2026-12-15T10:00:00Z',
});
const junta = meeting({ id: 'j1', title: 'Junta de juny', starts_at: '2026-06-01T18:00:00+00:00' });
const old = meeting({ id: 'o1', title: 'Assemblea 2025', starts_at: '2025-02-01T18:00:00+00:00' });
const next = meeting({ id: 'n1', title: 'Junta de gener', starts_at: '2027-01-20T18:00:00+00:00' });

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockedList.mockResolvedValue([next, junta, assemblea, old]);
  (minutesUrl as jest.Mock).mockResolvedValue('https://signed/acta');
});

it('is a tab of the admin area', async () => {
  await render(<MeetingsScreen />);
  const tab = screen.getByTestId('admin-tab-meetings');
  expect(tab.props.children).toBe('Reunions');
  expect(tab.props['aria-selected']).toBe(true);
});

it('lists every meeting under its year, newest first', async () => {
  await render(<MeetingsScreen />);
  await screen.findByText('Assemblea anual');
  const years = screen.getAllByRole('header').map((h) => h.props.children).filter((c) => /^\d{4}$/.test(String(c)));
  expect(years).toEqual(['2027', '2026', '2025']);
  const titles = screen.getAllByTestId('meeting-title').map((t) => t.props.children);
  expect(titles).toEqual(['Junta de gener', 'Junta de juny', 'Assemblea anual', 'Assemblea 2025']);
});

it('shows the minutes status of each row', async () => {
  await render(<MeetingsScreen />);
  const row = within(await screen.findByTestId('meeting-a1'));
  expect(row.getByText('Acta pujada · 15 des. 2026')).toBeTruthy();
  expect(within(screen.getByTestId('meeting-j1')).getByText('Sense acta')).toBeTruthy();
  // A meeting still to come has no minutes to write yet.
  expect(within(screen.getByTestId('meeting-n1')).queryByRole('button')).toBeNull();
});

it('links each meeting to its page', async () => {
  await render(<MeetingsScreen />);
  const title = await screen.findByText('Assemblea anual');
  expect(title.props.accessibilityHint).toBe('/events/a1');
});

it('opens the minutes editor of a meeting and saves, then reloads the list', async () => {
  (saveMinutes as jest.Mock).mockResolvedValue(undefined);
  await render(<MeetingsScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: "Pujar l'acta: Junta de juny" }));
  const field = screen.getByLabelText("Text de l'acta");
  await fireEvent.changeText(field, 'Nous acords');
  await fireEvent.press(screen.getByRole('button', { name: "Desa l'acta" }));
  await waitFor(() => expect(saveMinutes).toHaveBeenCalledWith('j1', { text: 'Nous acords' }));
  await waitFor(() => expect(mockedList).toHaveBeenCalledTimes(2));
});

it('replaces the file of a meeting that has one (signed link to the current file)', async () => {
  const file = { uri: 'file:///acta.pdf', mimeType: 'application/pdf' };
  (pickMinutesFile as jest.Mock).mockResolvedValue(file);
  (uploadMinutes as jest.Mock).mockResolvedValue('a1/2.pdf');
  await render(<MeetingsScreen />);
  await fireEvent.press(await screen.findByRole('button', { name: "Editar l'acta: Assemblea anual" }));
  expect(await screen.findByRole('link', { name: "Veure l'acta" })).toBeTruthy();
  expect(minutesUrl).toHaveBeenCalledWith('a1/1.pdf');
  await fireEvent.press(screen.getByRole('button', { name: 'Substituir' }));
  await waitFor(() => expect(uploadMinutes).toHaveBeenCalledWith('a1', file));
});

it('says when there are no meetings', async () => {
  mockedList.mockResolvedValue([]);
  await render(<MeetingsScreen />);
  expect(await screen.findByText('Encara no hi ha cap reunió.')).toBeTruthy();
});
