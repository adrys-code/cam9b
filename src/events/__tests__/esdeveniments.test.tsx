import { render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { colors } from '@/theme/tokens';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

import EventsScreen from '@/app/esdeveniments';
import { useAuth } from '@/auth/AuthProvider';
import { listPast, listUpcoming } from '@/events/api';
import type { EventRow } from '@/events/types';
import { initI18n } from '@/i18n';
import { listReports } from '@/sortides/api';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({
  listUpcoming: jest.fn(),
  listPast: jest.fn(),
  coverUrl: (p: string | null) => p,
}));
jest.mock('@/sortides/api', () => ({ listReports: jest.fn() }));
jest.mock('expo-router', () => ({
  usePathname: () => '/',
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text, View } = require('react-native');
    return <View testID={`link:${href}`}>{typeof children === 'string' ? <Text>{children}</Text> : children}</View>;
  },
}));

function event(over: Partial<EventRow>): EventRow {
  return {
    id: 'e1', title: 'Event', type: 'event', starts_at: '2099-01-16T07:00:00Z', ends_at: null, location: '', destination: '',
    meeting_point: '', description: '', difficulty: '', discipline: null, gear: '', is_public: true, max_places: null,
    cover_path: null, minutes_path: null, minutes_text: null, minutes_updated_at: null, ...NO_OUTING_DETAILS, ...NO_PLACES, created_by: null, created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z', ...over,
  };
}

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ role: 'anon' });
  (listUpcoming as jest.Mock).mockResolvedValue([
    event({ id: 'o1', title: 'Pica d’Estats', type: 'official_outing' }),
    event({ id: 'm1', title: 'Assemblea anual', type: 'meeting' }),
    event({ id: 'f1', title: 'Sopar de Nadal', type: 'event' }),
  ]);
  (listPast as jest.Mock).mockResolvedValue([
    event({ id: 'r1', title: '8è Rocobloc', starts_at: '2026-06-13T14:00:00Z', cover_path: '/seed/rocobloc_2026.jpg' }),
    event({ id: 'p1', title: 'Pedraforca', type: 'official_outing', starts_at: '2026-11-07T07:00:00Z' }),
    event({ id: 'j1', title: 'Junta de juny', type: 'meeting', starts_at: '2026-06-01T17:00:00Z' }),
  ]);
  (listReports as jest.Mock).mockResolvedValue([
    { eventId: 'r1', title: '8è Rocobloc', startsAt: '2026-06-13T14:00:00Z', cover: '/seed/r.jpg', type: 'event', discipline: null, photoCount: 3, excerpt: '' },
  ]);
});

it('lists upcoming events and meetings, never outings', async () => {
  await render(<EventsScreen />);
  expect(await screen.findByText('Assemblea anual')).toBeTruthy();
  expect(screen.getByText('Sopar de Nadal')).toBeTruthy();
  expect(screen.queryByText('Pica d’Estats')).toBeNull();
});

it('shows past events and meetings as cards, the ones with a crònica linking to it', async () => {
  await render(<EventsScreen />);
  expect(await screen.findByText('8è Rocobloc')).toBeTruthy();
  expect(screen.getByText('Junta de juny')).toBeTruthy();
  expect(screen.queryByText('Pedraforca')).toBeNull();
  expect(screen.getByTestId('link:/esdeveniments/r1')).toContainElement(screen.getByText('8è Rocobloc'));
  expect(screen.getByTestId('link:/events/j1')).toContainElement(screen.getByText('Junta de juny'));
  expect(listReports).toHaveBeenCalledWith({ kind: 'events' });
});

it('opens with the title only, without the "(Esdeveniments)" eyebrow', async () => {
  await render(<EventsScreen />);
  expect(await screen.findByText('Assemblea anual')).toBeTruthy();
  expect(screen.queryByText('(Esdeveniments)')).toBeNull();
  expect(screen.getAllByRole('header').length).toBeGreaterThan(0);
});

it('ends with a paper section, not an ink band that would merge with the ink footer', async () => {
  await render(<EventsScreen />);
  const head = await screen.findByRole('header', { name: 'Tot el calendari' });
  let node: ReturnType<typeof screen.getByRole> | null = head;
  while (node) {
    expect(StyleSheet.flatten(node.props.style ?? {})?.backgroundColor).not.toBe(colors.ink);
    node = node.parent as typeof node;
  }
});
