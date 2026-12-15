import { fireEvent, render, screen } from '@testing-library/react-native';

import { headerOptionsFor, SiteHeader } from '@/public/SiteHeader';
import { initI18n } from '@/i18n';
import { useAuth } from '@/auth/AuthProvider';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  usePathname: () => '/calendari',
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text } = require('react-native');
    return typeof children === 'string' ? <Text>{children}</Text> : children;
  },
}));

beforeAll(() => initI18n('ca'));
beforeEach(() => (useAuth as jest.Mock).mockReturnValue({ role: 'anon', profile: null, session: null }));

describe('site header', () => {
  it('is shown on every page except the home page (which has its own hero)', () => {
    expect(headerOptionsFor('(public)/index')).toEqual({ headerShown: false });
    for (const route of ['sortides/index', 'sortides/[id]', 'esdeveniments', 'esdeveniments/[id]', 'events/[id]', 'calendari', 'login', 'profile']) {
      const options = headerOptionsFor(route);
      expect(options.headerShown).toBe(true);
      expect(typeof options.header).toBe('function');
    }
  });

  it('renders the logo, wordmark and menu', async () => {
    await render(<SiteHeader />);
    expect(screen.getByText('CAM 9B')).toBeTruthy();
    // The test window (750 px) is a tablet: the links open from the menu button.
    await fireEvent.press(screen.getByRole('button', { name: 'Obrir el menú' }));
    expect(screen.getByText('Calendari')).toBeTruthy();
    expect(screen.getByText('Sortides')).toBeTruthy();
    expect(screen.getByText('Esdeveniments')).toBeTruthy();
  });
});
