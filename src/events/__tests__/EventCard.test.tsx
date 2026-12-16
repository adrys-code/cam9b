import { render, screen } from '@testing-library/react-native';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

import { EventCard } from '@/events/EventCard';
import { GatheringDetail } from '@/events/EventLayouts';
import type { EventRow } from '@/events/types';
import { initI18n } from '@/i18n';
import { ReportCard } from '@/sortides/ReportCard';

jest.mock('@/events/api', () => ({ coverUrl: () => null }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text, View } = require('react-native');
    return <View>{typeof children === 'string' ? <Text>{children}</Text> : children}</View>;
  },
}));

const thisYear = new Date().getFullYear();
// Mid-June: the same year in Madrid and UTC.
const inYear = (y: number) => `${y}-06-13T14:00:00Z`;

function event(startsAt: string): EventRow {
  return {
    id: 'e1',
    title: 'Event',
    type: 'event',
    starts_at: startsAt,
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
  };
}

const counts = { accepted: 0, pending: 0, going: 0 };

beforeAll(() => initI18n('ca'));

describe('event dates show the year only outside the current year', () => {
  it('EventCard', async () => {
    await render(<EventCard event={event(inYear(thisYear - 1))} />);
    expect(screen.getByText(new RegExp(`${thisYear - 1}`))).toBeTruthy();
    await render(<EventCard event={event(inYear(thisYear))} />);
    expect(screen.queryByText(new RegExp(`${thisYear}`))).toBeNull();
  });
  it('the event page date line (formatEventDate, under the title)', async () => {
    const page = (e: EventRow) => <GatheringDetail event={e} past={false} counts={counts} lang="ca" actions={null} extras={null} share={{ title: "", text: "", url: "" }} more={[]} />;
    const dateLines = () => screen.getAllByText(/\d{2}:\d{2}$/).map((n) => String(n.props.children));
    await render(page(event(inYear(thisYear - 1))));
    expect(dateLines().some((l) => l.includes(String(thisYear - 1)))).toBe(true);
    await render(page(event(inYear(thisYear))));
    expect(dateLines().filter((l) => l.includes('·')).some((l) => l.includes(String(thisYear)))).toBe(false);
  });
  it('ReportCard', async () => {
    const report = { eventId: 'e1', title: 'Crònica', cover: null, coverFocus: null, type: 'official_outing' as const, discipline: null, photoCount: 0, excerpt: '', startsAt: inYear(thisYear - 1) };
    await render(<ReportCard report={report} />);
    expect(screen.getByText(new RegExp(`${thisYear - 1}`))).toBeTruthy();
    await render(<ReportCard report={{ ...report, startsAt: inYear(thisYear) }} />);
    expect(screen.queryByText(new RegExp(`${thisYear}`))).toBeNull();
  });
});

describe('EventCard meta', () => {
  it('adds "km · +m" to an outing row when it has them', async () => {
    await render(<EventCard event={{ ...event(inYear(thisYear)), type: 'official_outing', destination: 'Pedraforca', distance_km: 14, elevation_gain_m: 950 }} />);
    expect(screen.getByText(/Pedraforca · 14 km · \+950 m$/)).toBeTruthy();
  });
  it('leaves the meta alone without them', async () => {
    await render(<EventCard event={{ ...event(inYear(thisYear)), type: 'official_outing', destination: 'Pedraforca' }} />);
    expect(screen.queryByText(/km/)).toBeNull();
    expect(screen.getByText(/Pedraforca$/)).toBeTruthy();
  });
});

describe('EventCard says when an event is only for members', () => {
  it('a members-only event shows "Per a socis"', async () => {
    await render(<EventCard event={{ ...event(inYear(thisYear)), is_public: false }} />);
    expect(screen.getByText('Per a socis')).toBeTruthy();
  });
  it('a members-only meeting shows it, a public one does not', async () => {
    await render(<EventCard event={{ ...event(inYear(thisYear)), type: 'meeting', is_public: false }} />);
    expect(screen.getByText('Per a socis')).toBeTruthy();
    await render(<EventCard event={{ ...event(inYear(thisYear)), type: 'meeting', is_public: true }} />);
    expect(screen.queryByText('Per a socis')).toBeNull();
  });
  it('a public event has no such chip', async () => {
    await render(<EventCard event={event(inYear(thisYear))} />);
    expect(screen.queryByText('Per a socis')).toBeNull();
  });
  it.each(['home', 'compact'] as const)('the %s variant shows it too', async (variant) => {
    await render(<EventCard event={{ ...event(inYear(thisYear)), is_public: false }} variant={variant} />);
    expect(screen.getByText('Per a socis')).toBeTruthy();
  });
});
