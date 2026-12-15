import { render, screen } from '@testing-library/react-native';

import { initI18n } from '@/i18n';
import type { ReportSummary } from '@/sortides/api';
import { FeaturedReport } from '@/sortides/FeaturedReport';
import { ReportCard } from '@/sortides/ReportCard';

jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('expo-router', () => ({
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { View } = require('react-native');
    return <View testID={`link:${href}`}>{children}</View>;
  },
}));

const summary = (over: Partial<ReportSummary>): ReportSummary => ({
  eventId: 'e1',
  title: 'Crònica',
  startsAt: '2026-06-13T14:00:00Z',
  cover: null,
  coverFocus: null,
  type: 'official_outing',
  discipline: null,
  photoCount: 0,
  excerpt: '',
  ...over,
});

beforeAll(() => initI18n('ca'));

describe('crònica cards link by kind', () => {
  it('an outing card opens /sortides/<id>', async () => {
    await render(<ReportCard report={summary({ eventId: 'o1', title: 'Pedraforca' })} />);
    expect(screen.getByTestId('link:/sortides/o1')).toContainElement(screen.getByText('Pedraforca'));
  });

  it('an event card opens /esdeveniments/<id> (the "more" grid of an event crònica too)', async () => {
    await render(<ReportCard report={summary({ eventId: 'r1', title: '8è Rocobloc', type: 'event' })} />);
    expect(screen.getByTestId('link:/esdeveniments/r1')).toContainElement(screen.getByText('8è Rocobloc'));
  });

  it('a meeting (never a crònica) opens its event page', async () => {
    await render(<ReportCard report={summary({ eventId: 'm1', title: 'Assemblea', type: 'meeting' })} />);
    expect(screen.getByTestId('link:/events/m1')).toBeTruthy();
  });

  it('the featured card follows the same rule', async () => {
    await render(<FeaturedReport report={summary({ eventId: 'r1', type: 'event' })} />);
    expect(screen.getByTestId('link:/esdeveniments/r1')).toBeTruthy();
    await render(<FeaturedReport report={summary({ eventId: 'o1' })} />);
    expect(screen.getByTestId('link:/sortides/o1')).toBeTruthy();
  });
});
