import { fireEvent, render, screen } from '@testing-library/react-native';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

import CalendarScreen from '@/app/calendari';
import { useAuth } from '@/auth/AuthProvider';
import { listEvents, listPast, listUpcoming } from '@/events/api';
import type { EventRow } from '@/events/types';
import { initI18n } from '@/i18n';
import { env } from '@/lib/env';
import { listReports } from '@/sortides/api';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({
  listUpcoming: jest.fn(),
  listPast: jest.fn(),
  listEvents: jest.fn(),
  coverUrl: (p: string | null) => p,
}));
jest.mock('@/sortides/api', () => ({ listReports: jest.fn() }));
jest.mock('expo-router', () => ({
  usePathname: () => '/',
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text } = require('react-native');
    return <Text testID={`link:${href}`}>{children}</Text>;
  },
}));

const mockedUseAuth = useAuth as jest.Mock;
const mockedUpcoming = listUpcoming as jest.Mock;
const mockedListEvents = listEvents as jest.Mock;
const mockedPast = listPast as jest.Mock;

function event(over: Partial<EventRow>): EventRow {
  return {
    id: 'e1',
    title: 'Event',
    type: 'event',
    starts_at: '2027-01-16T07:00:00Z',
    ends_at: null,
    location: '',
    destination: '',
    meeting_point: '',
    description: '',
    difficulty: '',
    discipline: null,
    gear: '',
    is_public: true,
    max_places: null,
    cover_path: null,
    minutes_path: null,
    minutes_text: null, minutes_updated_at: null,
    ...NO_OUTING_DETAILS, ...NO_PLACES,
    created_by: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...over,
  };
}

const outing = event({ id: 'o1', title: 'Pica d’Estats', type: 'official_outing', destination: 'Pirineu' });
const meeting = event({ id: 'm1', title: 'Assemblea anual', type: 'meeting', location: 'Masia' });

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockedUseAuth.mockReturnValue({ role: 'anon' });
  mockedListEvents.mockResolvedValue([]);
  mockedPast.mockResolvedValue([]);
  (listReports as jest.Mock).mockResolvedValue([]);
});

describe('calendar page', () => {
  it('offers to subscribe to the club calendar (Google by URL, webcal, copyable URL)', async () => {
    mockedUpcoming.mockResolvedValue([]);
    await render(<CalendarScreen />);
    expect(screen.getByText('Subscriu-te')).toBeTruthy();
    // Built from the same env the app reads: CI's deploy job sets the production site URL. The feed
    // lives on the club's own site (/calendari.ics), not on the Supabase project URL.
    const feed = `${env.siteUrl.replace(/\/+$/, '')}/calendari.ics?v=2`;
    const webcal = feed.replace(/^https?:\/\//, 'webcal://');
    const google = screen.getByRole('link', { name: 'Google Calendar' });
    expect((google.props as { href?: string }).href).toBe(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`);
    const apple = screen.getByRole('link', { name: 'Apple Calendar i altres' });
    expect((apple.props as { href?: string }).href).toBe(webcal);
    expect(screen.getByText(feed)).toBeTruthy();
  });

  it('lists the upcoming events', async () => {
    mockedUpcoming.mockResolvedValue([outing, meeting]);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
    expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
    expect(screen.getByText('Assemblea anual')).toBeTruthy();
  });

  it('hides meetings when filtering by outings', async () => {
    mockedUpcoming.mockResolvedValue([outing, meeting]);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
    await screen.findByText('Assemblea anual');
    await fireEvent.press(screen.getByRole('radio', { name: 'Sortides' }));
    expect(screen.queryByText('Assemblea anual')).toBeNull();
    expect(screen.getByText('Pica d’Estats')).toBeTruthy();
  });

  it('shows the empty state when there are no events', async () => {
    mockedUpcoming.mockResolvedValue([]);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
    expect(await screen.findByText('Encara no hi ha esdeveniments programats.')).toBeTruthy();
  });

  it('leaves the create button to the site header (no duplicate on the page)', async () => {
    mockedUpcoming.mockResolvedValue([]);
    mockedUseAuth.mockReturnValue({ role: 'member' });
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
    await screen.findByText('Encara no hi ha esdeveniments programats.');
    expect(screen.queryByText('+ Crear')).toBeNull();
  });

  it('does not offer the create button to anonymous visitors', async () => {
    mockedUpcoming.mockResolvedValue([]);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
    await screen.findByText('Encara no hi ha esdeveniments programats.');
    expect(screen.queryByText('+ Crear')).toBeNull();
  });

  it('shows a month grid and the events of a tapped day', async () => {
    mockedUpcoming.mockResolvedValue([]);
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    mockedListEvents.mockResolvedValue([event({ id: 'd1', title: 'Escalada a Montserrat', starts_at: `${y}-${m}-15T08:00:00Z` })]);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Mes' }));
    expect(mockedListEvents).toHaveBeenCalled();
    await fireEvent.press(await screen.findByLabelText(`${y}-${m}-15`));
    // Once in the day cell, once as the card below the grid.
    expect(await screen.findAllByText('Escalada a Montserrat')).toHaveLength(2);
  });
});

it('opens on the month view, with every kind of event titled in its day', async () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  mockedUpcoming.mockResolvedValue([]);
  mockedListEvents.mockResolvedValue([
    event({ id: 'a', title: 'Pica d’Estats', type: 'official_outing', starts_at: `${y}-${m}-10T07:00:00Z` }),
    event({ id: 'b', title: 'Junta', type: 'meeting', starts_at: `${y}-${m}-12T17:00:00Z` }),
    event({ id: 'c', title: 'Rocobloc', type: 'event', starts_at: `${y}-${m}-20T14:00:00Z` }),
  ]);
  await render(<CalendarScreen />);
  expect(await screen.findByText('Pica d’Estats')).toBeTruthy();
  expect(screen.getByText('Junta')).toBeTruthy();
  expect(screen.getByText('Rocobloc')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Mes' }).props.accessibilityState).toMatchObject({ checked: true });
});

it('lists past events under "Anteriors" so the club history shows', async () => {
  mockedUpcoming.mockResolvedValue([]);
  mockedPast.mockResolvedValue([event({ id: 'r1', title: '8è Rocobloc', starts_at: '2026-06-13T14:00:00Z' })]);
  await render(<CalendarScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
  expect(await screen.findByText('8è Rocobloc')).toBeTruthy();
  expect(screen.getByText('Anteriors')).toBeTruthy();
  expect(screen.getByText('Encara no hi ha esdeveniments programats.')).toBeTruthy();
});

describe('links to past events', () => {
  const reportOf = (id: string, type: EventRow['type']) => ({ eventId: id, title: id, startsAt: '2026-06-13T14:00:00Z', type, discipline: null, cover: null });
  beforeEach(() => {
    (listReports as jest.Mock).mockImplementation(({ kind } = {}) =>
      Promise.resolve(kind === 'events' ? [reportOf('r1', 'event')] : [reportOf('o1', 'official_outing')]),
    );
  });

  it('the «Anteriors» list opens the crònica when there is one, else the event page (meetings always)', async () => {
    mockedUpcoming.mockResolvedValue([]);
    mockedPast.mockResolvedValue([
      event({ id: 'r1', title: '8è Rocobloc', starts_at: '2026-06-13T14:00:00Z' }),
      event({ id: 'o1', title: 'Pedraforca', type: 'official_outing', starts_at: '2026-06-06T07:00:00Z' }),
      event({ id: 'x1', title: 'Festa sense crònica', starts_at: '2026-06-01T14:00:00Z' }),
      event({ id: 'm1', title: 'Junta', type: 'meeting', starts_at: '2026-05-01T17:00:00Z' }),
    ]);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
    await screen.findByText('Anteriors');
    expect(await screen.findByTestId('link:/esdeveniments/r1')).toBeTruthy();
    expect(screen.getByTestId('link:/sortides/o1')).toBeTruthy();
    expect(screen.getByTestId('link:/events/x1')).toBeTruthy();
    expect(screen.getByTestId('link:/events/m1')).toBeTruthy();
  });

  it('the day list under the month grid does the same for a past day', async () => {
    mockedUpcoming.mockResolvedValue([]);
    const now = new Date();
    const prev = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    const ym = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}`;
    mockedListEvents.mockResolvedValue([
      event({ id: 'r1', title: 'Rocobloc', starts_at: `${ym}-10T14:00:00Z` }),
      event({ id: 'x1', title: 'Festa', starts_at: `${ym}-10T18:00:00Z` }),
      event({ id: 'm1', title: 'Junta', type: 'meeting', starts_at: `${ym}-10T19:00:00Z` }),
    ]);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Mes anterior' }));
    await fireEvent.press(await screen.findByLabelText(`${ym}-10`));
    expect(await screen.findByTestId('link:/esdeveniments/r1')).toBeTruthy();
    expect(screen.getByTestId('link:/events/x1')).toBeTruthy();
    expect(screen.getByTestId('link:/events/m1')).toBeTruthy();
  });

  it('an upcoming day keeps linking to the event page', async () => {
    mockedUpcoming.mockResolvedValue([]);
    const now = new Date();
    const next = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const ym = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
    mockedListEvents.mockResolvedValue([event({ id: 'r1', title: 'Rocobloc', starts_at: `${ym}-10T14:00:00Z` })]);
    await render(<CalendarScreen />);
    await fireEvent.press(screen.getByRole('button', { name: 'Mes següent' }));
    await fireEvent.press(await screen.findByLabelText(`${ym}-10`));
    expect(await screen.findByTestId('link:/events/r1')).toBeTruthy();
  });
});

it('groups the list by month with a count, and counts each type on the filter pills', async () => {
  mockedUpcoming.mockResolvedValue([
    event({ id: 'a', title: 'Pica d’Estats', type: 'official_outing', starts_at: '2099-01-10T07:00:00Z' }),
    event({ id: 'b', title: 'Junta', type: 'meeting', starts_at: '2099-01-12T17:00:00Z' }),
    event({ id: 'c', title: 'Rocobloc', type: 'event', starts_at: '2099-02-20T14:00:00Z' }),
  ]);
  await render(<CalendarScreen />);
  await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
  expect(await screen.findByText('Gener 2099')).toBeTruthy();
  expect(screen.getByText('Febrer 2099')).toBeTruthy();
  expect(screen.getByText('2 activitats')).toBeTruthy();
  expect(screen.getByText('1 activitat')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Tots' })).toHaveTextContent('Tots 3');
  expect(screen.getByRole('radio', { name: 'Reunions' })).toHaveTextContent('Reunions 1');
});

it('on the month view counts the types shown in that month, past events included', async () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  // Nothing upcoming, but the month already had activities.
  mockedUpcoming.mockResolvedValue([]);
  mockedListEvents.mockResolvedValue([
    event({ id: 'a', title: 'Pica d’Estats', type: 'official_outing', starts_at: `${y}-${m}-10T07:00:00Z` }),
    event({ id: 'b', title: 'Junta', type: 'meeting', starts_at: `${y}-${m}-12T17:00:00Z` }),
  ]);
  await render(<CalendarScreen />);
  await screen.findByText('Junta');
  expect(screen.getByRole('radio', { name: 'Tots' })).toHaveTextContent('Tots 2');
  expect(screen.getByRole('radio', { name: 'Reunions' })).toHaveTextContent('Reunions 1');
  expect(screen.getByRole('radio', { name: 'Esdeveniments' })).toHaveTextContent('Esdeveniments 0');

  // The list view goes back to counting what it lists: the upcoming items.
  await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
  expect(await screen.findByText('Encara no hi ha esdeveniments programats.')).toBeTruthy();
  expect(screen.getByRole('radio', { name: 'Tots' })).toHaveTextContent('Tots 0');
});

it('is titled Calendari, not Esdeveniments', async () => {
  await render(<CalendarScreen />);
  expect(screen.getByRole('header', { name: 'Calendari sortides, trobades i reunions' })).toBeTruthy();
});

describe('calendar archive sections', () => {
  const report = (id: string, title: string, startsAt: string) => ({ eventId: id, title, startsAt, type: 'official_outing', discipline: null, cover: null });

  it('shows the three newest outings with a crònica under «Sortides»', async () => {
    mockedUpcoming.mockResolvedValue([]);
    (listReports as jest.Mock).mockImplementation(({ kind } = {}) =>
      Promise.resolve(
        kind === 'events'
          ? []
          : [report('r1', 'Aneto', '2026-08-01T07:00:00Z'), report('r2', 'Vallibierna', '2026-09-01T07:00:00Z'), report('r3', 'Monte Perdido', '2026-10-01T07:00:00Z'), report('r4', 'Montseny', '2026-06-01T07:00:00Z')],
      ),
    );
    await render(<CalendarScreen />);
    expect(await screen.findByRole('header', { name: 'Sortides que hem fet' })).toBeTruthy();
    expect(screen.getByText('Monte Perdido')).toBeTruthy();
    expect(screen.getByText('Vallibierna')).toBeTruthy();
    expect(screen.getByText('Aneto')).toBeTruthy();
    expect(screen.queryByText('Montseny')).toBeNull();
    expect(screen.getByText("Veure l'arxiu →")).toBeTruthy();
  });

  it('shows the outings to come first, under «Sortides que farem», then the ones we did', async () => {
    mockedUpcoming.mockResolvedValue([outing, meeting]);
    (listReports as jest.Mock).mockImplementation(({ kind } = {}) =>
      Promise.resolve(kind === 'events' ? [] : [report('r1', 'Aneto', '2026-08-01T07:00:00Z')]),
    );
    await render(<CalendarScreen />);
    expect(await screen.findByRole('header', { name: 'Sortides que farem' })).toBeTruthy();
    await screen.findByRole('header', { name: 'Sortides que hem fet' });
    const names = screen.getAllByRole('header').map((h) => h.props.accessibilityLabel ?? h.props['aria-label']);
    expect(names.indexOf('Sortides que farem')).toBeLessThan(names.indexOf('Sortides que hem fet'));
    expect(screen.getByText('Pica d’Estats')).toBeTruthy();
    // Only outings: meetings and events are in the calendar above.
    expect(screen.queryByText('Assemblea anual')).toBeNull();
    expect(screen.getByText('Totes les sortides →')).toBeTruthy();
  });

  it('shows past club events (not outings) under «Esdeveniments»', async () => {
    mockedUpcoming.mockResolvedValue([]);
    mockedPast.mockResolvedValue([
      event({ id: 'p1', title: 'Festa de Nadal', type: 'event', starts_at: '2025-12-20T18:00:00Z' }),
      event({ id: 'p2', title: 'Sortida passada', type: 'official_outing', starts_at: '2025-11-20T07:00:00Z' }),
    ]);
    await render(<CalendarScreen />);
    expect(await screen.findByRole('header', { name: 'Esdeveniments que hem fet' })).toBeTruthy();
    expect(await screen.findByText('Festa de Nadal')).toBeTruthy();
    expect(screen.queryByText('Sortida passada')).toBeNull();
    expect(screen.getByText('Esdeveniments passats →')).toBeTruthy();
  });

  it('links a past event with a crònica to /esdeveniments/<id>', async () => {
    mockedUpcoming.mockResolvedValue([]);
    mockedPast.mockResolvedValue([event({ id: 'p1', title: 'Festa de Nadal', type: 'event', starts_at: '2025-12-20T18:00:00Z' })]);
    (listReports as jest.Mock).mockImplementation(({ kind } = {}) =>
      Promise.resolve(kind === 'events' ? [{ eventId: 'p1', title: 'Festa de Nadal', startsAt: '2025-12-20T18:00:00Z', type: 'event', discipline: null, cover: null }] : []),
    );
    await render(<CalendarScreen />);
    await screen.findByRole('header', { name: 'Esdeveniments que hem fet' });
    expect(await screen.findByTestId('link:/esdeveniments/p1')).toBeTruthy();
    expect(screen.queryByTestId('link:/sortides/p1')).toBeNull();
  });

  it('leaves the archive out of the list view, which already ends with «Anteriors»', async () => {
    mockedUpcoming.mockResolvedValue([]);
    mockedPast.mockResolvedValue([event({ id: 'p1', title: 'Festa de Nadal', type: 'event', starts_at: '2025-12-20T18:00:00Z' })]);
    await render(<CalendarScreen />);
    await screen.findByRole('header', { name: 'Esdeveniments que hem fet' });
    await fireEvent.press(screen.getByRole('radio', { name: 'Llista' }));
    expect(await screen.findByText('Anteriors')).toBeTruthy();
    expect(screen.getAllByText('Festa de Nadal')).toHaveLength(1);
    expect(screen.queryByRole('header', { name: 'Esdeveniments que hem fet' })).toBeNull();
  });

  it('no longer ends with the dark archive band', async () => {
    mockedUpcoming.mockResolvedValue([]);
    (listReports as jest.Mock).mockResolvedValue([report('r1', 'Aneto', '2026-08-01T07:00:00Z')]);
    await render(<CalendarScreen />);
    await screen.findByRole('header', { name: 'Sortides que hem fet' });
    expect(screen.queryByRole('header', { name: 'Les sortides que hem fet' })).toBeNull();
  });
});
