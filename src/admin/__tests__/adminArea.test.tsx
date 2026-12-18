import { render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';

import { AdminTabs } from '@/admin/AdminTabs';
import AdminLayout from '@/app/admin/_layout';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';
import { listPendingRequests } from '@/membership/api';
import { colors, fonts } from '@/theme/tokens';
import { pillStyle } from '@/ui/Choice';

let mockPathname = '/admin/material';
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/membership/api', () => ({ listPendingRequests: jest.fn() }));
jest.mock('@/auth/AuthProvider', () => ({
  useAuth: jest.fn(),
  hasRole: jest.requireActual('@/auth/AuthProvider').hasRole,
}));
let mockStackProps: { screenOptions?: unknown } = {};
jest.mock('expo-router', () => {
  const { Text } = require('react-native');
  return {
    router: { push: jest.fn(), replace: jest.fn(), back: jest.fn() },
    usePathname: () => mockPathname,
    Stack: Object.assign(
      (props: { screenOptions?: unknown; children?: React.ReactNode }) => {
        mockStackProps = props;
        return <Text>admin content</Text>;
      },
      { Screen: () => null },
    ),
    Link: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
      <Text {...rest} accessibilityHint={href}>
        {children}
      </Text>
    ),
  };
});

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  (listPendingRequests as jest.Mock).mockResolvedValue([]);
});

describe('AdminTabs', () => {
  it('renders the four sections with their hrefs, the current one selected', async () => {
    mockPathname = '/admin/material';
    await render(<AdminTabs />);
    const tabs = [
      ['members', 'Membres', '/admin/members'],
      ['requests', 'Sol·licituds', '/admin/requests'],
      ['material', 'Material', '/admin/material'],
      ['treasury', 'Tresoreria', '/admin/treasury'],
      ['botiga', 'Botiga', '/admin/botiga'],
    ];
    for (const [key, label, href] of tabs) {
      const tab = screen.getByTestId(`admin-tab-${key}`);
      expect(tab.props.children).toBe(label);
      expect(tab.props.accessibilityHint).toBe(href);
      expect(tab.props['aria-selected']).toBe(key === 'material');
      // A single style object (expo-router Link on web cannot take an array).
      expect(Array.isArray(tab.props.style)).toBe(false);
    }
  });

  it('switches sections in place: each tab replaces the screen instead of stacking a new one', async () => {
    mockPathname = '/admin/members';
    await render(<AdminTabs />);
    for (const tab of screen.getAllByTestId(/^admin-tab-/)) expect(tab.props.replace).toBe(true);
  });

  it('shows the tabs grouped: people (Membres, Sol·licituds), money (Tresoreria, Botiga), then Material and Reunions', async () => {
    mockPathname = '/admin/members';
    await render(<AdminTabs />);
    const labels = screen.getAllByTestId(/^admin-tab-/).map((tab) => tab.props.children);
    expect(labels).toEqual(['Membres', 'Sol·licituds', 'Tresoreria', 'Botiga', 'Material', 'Reunions']);
  });

  it('uses the design\'s filter pills: mono uppercase, ink border, ink fill when active', async () => {
    mockPathname = '/admin/material';
    await render(<AdminTabs />);
    const active = screen.getByTestId('admin-tab-material').props.style;
    const idle = screen.getByTestId('admin-tab-members').props.style;
    expect(active).toEqual(pillStyle(true));
    expect(idle).toEqual(pillStyle(false));
    expect(idle).toMatchObject({ fontFamily: fonts.mono, textTransform: 'uppercase', borderWidth: 1, borderColor: colors.ink, color: colors.ink });
    expect(idle.letterSpacing).toBeGreaterThan(0);
    expect(active).toMatchObject({ backgroundColor: colors.ink, color: colors.paper });
  });

  it('shows how many membership requests are waiting', async () => {
    mockPathname = '/admin/members';
    (listPendingRequests as jest.Mock).mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);
    await render(<AdminTabs />);
    await waitFor(() => expect(screen.getByTestId('admin-tab-requests').props.children).toBe('Sol·licituds (2)'));
  });

  it('lets the requests page pass its own, fresher count', async () => {
    mockPathname = '/admin/requests';
    (listPendingRequests as jest.Mock).mockResolvedValue([{ id: 'r1' }, { id: 'r2' }]);
    await render(<AdminTabs pending={1} />);
    expect(screen.getByTestId('admin-tab-requests').props.children).toBe('Sol·licituds (1)');
  });

  it('treats /admin itself as the members section', async () => {
    mockPathname = '/admin';
    await render(<AdminTabs />);
    expect(screen.getByTestId('admin-tab-members').props['aria-selected']).toBe(true);
  });
});

describe('admin layout', () => {
  it('blocks members who are not admins', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'member', loading: false });
    await render(<AdminLayout />);
    expect(screen.queryByText('admin content')).toBeNull();
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('sends signed-out visitors to the login', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'anon', loading: false });
    await render(<AdminLayout />);
    expect(screen.queryByText('admin content')).toBeNull();
    expect(router.replace).toHaveBeenCalledWith('/login');
  });

  it('lets admins in', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', loading: false });
    await render(<AdminLayout />);
    expect(screen.getByText('admin content')).toBeTruthy();
    expect(router.replace).not.toHaveBeenCalled();
  });

  it('swaps admin sections without the native slide animation', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', loading: false });
    await render(<AdminLayout />);
    expect(mockStackProps.screenOptions).toEqual(expect.objectContaining({ headerShown: false, animation: 'none' }));
  });
});
