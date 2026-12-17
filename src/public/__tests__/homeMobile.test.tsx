import { render, screen, within } from '@testing-library/react-native';

import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { Hero } from '@/public/Hero';
import { ActivityTicker } from '@/public/HomeSections';

let mockWidth = 390;
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }),
}));
jest.mock('@/public/useWide', () => ({ ...jest.requireActual('@/public/useWide'), useHydrated: () => true }));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ listUpcoming: jest.fn().mockResolvedValue([]), coverUrl: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => '/',
  Link: ({ children }: { children: React.ReactNode }) => children,
}));

beforeAll(() => initI18n('ca'));
beforeEach(() => (useAuth as jest.Mock).mockReturnValue({ role: 'anon', profile: null, session: null }));

const words = (row: ReturnType<typeof screen.getByTestId>) =>
  within(row)
    .getAllByText(/./)
    .map((n) => n.props.children as string)
    .filter((w) => w !== '✕');

describe('home on a phone', () => {
  it('drops the hero logo: the header right above already shows it', async () => {
    mockWidth = 390;
    await render(<Hero />);
    expect(screen.queryByTestId('hero-logo', { includeHiddenElements: true })).toBeNull();
  });

  it('keeps the hero logo beside the headline on wide screens', async () => {
    mockWidth = 1280;
    await render(<Hero />);
    expect(screen.getByTestId('hero-logo', { includeHiddenElements: true })).toBeTruthy();
  });

  it('lets the intro text wrap inside a phone instead of running off the right edge', async () => {
    mockWidth = 390;
    await render(<Hero />);
    expect(screen.getByTestId('hero-text').props.style).toEqual(expect.objectContaining({ flexShrink: 1 }));
  });

  it('sets the activities in two centred rows (3 + 3), so no row ends on a ✕', async () => {
    mockWidth = 390;
    await render(<ActivityTicker />);
    const rows = screen.getAllByTestId('activity-ticker-row');
    expect(rows.map(words)).toEqual([['Escalada', 'Alpinisme', 'Barranquisme'], ['Senderisme', 'Esquí', 'Trail run']]);
    for (const row of rows) expect(row.props.style).toEqual(expect.objectContaining({ justifyContent: 'center' }));
  });

  it('keeps one spread-out line on wide screens', async () => {
    mockWidth = 1280;
    await render(<ActivityTicker />);
    expect(screen.queryAllByTestId('activity-ticker-row')).toHaveLength(0);
  });
});
