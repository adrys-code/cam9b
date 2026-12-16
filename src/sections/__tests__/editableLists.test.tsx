import { act, render, screen, within } from '@testing-library/react-native';
import { NO_OUTING_DETAILS, NO_PLACES } from '@/test/events';

import CalendarScreen from '@/app/calendari';
import SortidesScreen from '@/app/sortides/index';
import { useAuth } from '@/auth/AuthProvider';
import { listEvents, listPast, listPastOutings, listUpcoming } from '@/events/api';
import type { EventRow } from '@/events/types';
import { initI18n } from '@/i18n';
import { listReports } from '@/sortides/api';
import { colors } from '@/theme/tokens';
import { TestEditProvider } from '../EditProvider';
import { replaceSections, resetSectionsStore } from '../store';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn(), hasRole: jest.requireActual('@/auth/AuthProvider').hasRole }));
jest.mock('@/events/api', () => ({
  ...jest.requireActual('@/events/api'),
  listUpcoming: jest.fn(),
  listPast: jest.fn(),
  listEvents: jest.fn(),
  listPastOutings: jest.fn(),
  coverUrl: (p: string | null) => p,
}));
jest.mock('@/sortides/api', () => ({ listReports: jest.fn() }));
jest.mock('@/sortides/placesApi', () => ({ listOutingPlaces: jest.fn().mockResolvedValue([]) }));
jest.mock('@/lib/supabase', () => ({ supabase: { storage: { from: () => ({ getPublicUrl: () => ({ data: { publicUrl: '' } }) }) } } }));
jest.mock('@/public/SiteFooter', () => ({ SiteFooter: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => '/',
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text, View } = require('react-native');
    return typeof children === 'string' ? <Text>{children}</Text> : <View>{children}</View>;
  },
}));

const row = (address: string, over: object = {}) => ({ address, texts: {}, cols: null, bg: null, photos: null, ...over });

function event(over: Partial<EventRow>): EventRow {
  return {
    id: 'e1',
    title: 'Event',
    type: 'event',
    starts_at: '2026-10-16T07:00:00Z',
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
    minutes_text: null,
    minutes_updated_at: null,
    ...NO_OUTING_DETAILS,
    ...NO_PLACES,
    created_by: null,
    created_at: '2026-10-01T00:00:00Z',
    updated_at: '2026-10-01T00:00:00Z',
    ...over,
  };
}

const outingReport = { eventId: 'o1', title: 'CAM Pedraforca', startsAt: '2026-11-07T07:00:00Z', cover: null, type: 'official_outing', discipline: 'hiking', photoCount: 0, excerpt: '' };

beforeAll(() => initI18n('ca'));
beforeEach(async () => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ role: 'anon', profile: null, session: null, loading: false });
  (listUpcoming as jest.Mock).mockResolvedValue([]);
  (listEvents as jest.Mock).mockResolvedValue([]);
  (listPast as jest.Mock).mockResolvedValue([event({ id: 'p1', title: 'Rocobloc' })]);
  (listPastOutings as jest.Mock).mockResolvedValue([]);
  (listReports as jest.Mock).mockImplementation(({ kind }: { kind: string }) => Promise.resolve(kind === 'outings' ? [outingReport] : []));
  await act(async () => resetSectionsStore());
});

describe('Calendari', () => {
  it('shows nothing editable to visitors', async () => {
    await render(<CalendarScreen />);
    await screen.findByText('CAM Pedraforca');
    expect(screen.queryByText('Editar')).toBeNull();
  });

  it('has an EDITAR on the header, the subscribe band and both archive bands', async () => {
    await render(
      <TestEditProvider>
        <CalendarScreen />
      </TestEditProvider>,
    );
    await screen.findByText('CAM Pedraforca');
    expect(screen.getAllByText('Editar')).toHaveLength(4);
  });

  it('shows saved titles on the header and the «Sortides que hem fet» band', async () => {
    await act(async () =>
      replaceSections([
        row('calendari/capcalera', { texts: { ca: { title: 'Agenda', accent: '' } } }),
        row('calendari/sortides-fetes', { texts: { ca: { title: 'Les últimes', accent: '' } } }),
      ]),
    );
    await render(<CalendarScreen />);
    await screen.findByText('CAM Pedraforca');
    expect(screen.getByRole('header', { name: 'Agenda' })).toBeTruthy();
    expect(screen.getByRole('header', { name: 'Les últimes' })).toBeTruthy();
  });

  it('keeps a paper gap above the footer when the last band turns ink', async () => {
    await act(async () => replaceSections([row('calendari/esdeveniments-fets', { bg: 'ink' })]));
    await render(<CalendarScreen />);
    await screen.findByText('Rocobloc');
    expect(within(screen.getByTestId('section:calendari/esdeveniments-fets')).getByTestId('section-footer-gap')).toHaveStyle({ backgroundColor: colors.paper });
  });

  it('keeps the subscribe buttons readable on an ink band', async () => {
    await act(async () => replaceSections([row('calendari/subscriu', { bg: 'ink' })]));
    await render(<CalendarScreen />);
    await screen.findByText('CAM Pedraforca');
    expect(within(screen.getByTestId('section:calendari/subscriu')).getByTestId('section-data-panel')).toBeTruthy();
  });
});

describe('Calendari: the rule between stacked sections', () => {
  const rule = (address: string) => within(screen.getByTestId(`section:${address}`)).queryByTestId('section-rule');

  it('separates paper sections with the content-width rule', async () => {
    await render(<CalendarScreen />);
    await screen.findByText('Rocobloc');
    expect(rule('calendari/subscriu')).toBeTruthy();
    expect(rule('calendari/sortides-fetes')).toBeTruthy();
    expect(rule('calendari/esdeveniments-fets')).toBeTruthy();
  });

  it('draws no rule on a paper section right under an ink band', async () => {
    await act(async () => replaceSections([row('calendari/subscriu', { bg: 'ink' })]));
    await render(<CalendarScreen />);
    await screen.findByText('Rocobloc');
    expect(rule('calendari/sortides-fetes')).toBeNull();
    // Further down, paper under paper keeps it.
    expect(rule('calendari/esdeveniments-fets')).toBeTruthy();
  });

  it('looks at the section actually above: the events archive under the subscribe band when there are no outings', async () => {
    (listReports as jest.Mock).mockResolvedValue([]);
    await act(async () => replaceSections([row('calendari/subscriu', { bg: 'mustard' })]));
    await render(<CalendarScreen />);
    await screen.findByText('Rocobloc');
    expect(screen.queryByTestId('section:calendari/sortides-fetes')).toBeNull();
    expect(rule('calendari/esdeveniments-fets')).toBeNull();
  });
});

describe('Sortides', () => {
  it('has an EDITAR on the header and on the head of each list (the lists themselves stay automatic)', async () => {
    (listReports as jest.Mock).mockResolvedValue([outingReport]);
    await render(
      <TestEditProvider>
        <SortidesScreen />
      </TestEditProvider>,
    );
    await screen.findAllByText('CAM Pedraforca');
    expect(screen.getAllByText('Editar')).toHaveLength(3);
    expect(screen.getByTestId('section:sortides/properes')).toBeTruthy();
    expect(screen.getByTestId('section:sortides/fetes')).toBeTruthy();
  });

  it('shows a saved header, with no button (the outings to come are right below)', async () => {
    (listReports as jest.Mock).mockResolvedValue([]);
    await act(async () => replaceSections([row('sortides/capcalera', { bg: 'ink', texts: { ca: { title: 'Arxiu', accent: '' } } })]));
    await render(<SortidesScreen />);
    expect(screen.getByRole('header', { name: 'Arxiu' })).toBeTruthy();
    expect(screen.getByTestId('page-header-band')).toHaveStyle({ backgroundColor: colors.ink });
    expect(screen.queryByText('Properes sortides →')).toBeNull();
  });
});
