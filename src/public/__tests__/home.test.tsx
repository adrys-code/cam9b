import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import HomeScreen from '@/app/(public)/index';
import { PublicHeader } from '@/public/PublicHeader';
import { initI18n } from '@/i18n';
import { useAuth } from '@/auth/AuthProvider';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ listUpcoming: jest.fn().mockResolvedValue([]), coverUrl: () => null }));
jest.mock('@/sortides/api', () => ({ listReports: jest.fn().mockResolvedValue([]) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  Link: ({ children }: { children: React.ReactNode }) => {
    const { Text } = require('react-native');
    return <Text>{children}</Text>;
  },
}));

const mockedUseAuth = useAuth as jest.Mock;

function headings(): string[] {
  return screen.getAllByRole('header').map((h) => {
    const c = h.props.children;
    return Array.isArray(c) ? c.join('') : String(c);
  });
}

beforeEach(() => mockedUseAuth.mockReturnValue({ role: 'anon', profile: null, session: null }));

describe('public home (ca)', () => {
  beforeAll(() => initI18n('ca'));

  it('shows the sections in the agreed order', async () => {
    await render(<HomeScreen />);
    const order = ['Qui som', 'Senderisme', 'Trail run', 'Escalada', 'Material', 'Esdeveniments', 'On som'];
    const found = headings().filter((h) => order.includes(h));
    expect(found).toEqual(order);
  });

  it('shows the calendar empty state and links to all events', async () => {
    await render(<HomeScreen />);
    expect(await screen.findByText('Aviat publicarem les properes sortides.')).toBeTruthy();
    expect(screen.getByText('Veure tots els esdeveniments →')).toBeTruthy();
  });

  it('shows the club logo in the hero, next to the title', async () => {
    await render(<HomeScreen />);
    expect(screen.getByTestId('hero-logo', { includeHiddenElements: true })).toBeTruthy();
  });

  it('does not list skiing as an activity', async () => {
    await render(<HomeScreen />);
    expect(screen.queryByText('Esquí')).toBeNull();
  });

  it('links to the club Instagram', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByRole('link', { name: '@cam9barris' }));
    expect(open).toHaveBeenCalledWith('https://www.instagram.com/cam9barris/');
  });

  it("opens the club's Google Maps place for the Masia", async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByRole('link', { name: 'Obrir el mapa →' }));
    expect(open).toHaveBeenCalledWith('https://maps.app.goo.gl/d2hV8K8BmLrixRUU6');
  });

  it('offers to sign in when logged out', async () => {
    await render(<PublicHeader />);
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('shows the profile button when logged in', async () => {
    mockedUseAuth.mockReturnValue({ role: 'member', profile: { full_name: 'Ada' }, session: {} });
    await render(<PublicHeader />);
    expect(screen.getByRole('button', { name: 'Perfil' })).toBeTruthy();
  });
});

describe('public home (es)', () => {
  beforeAll(() => initI18n('es'));
  it('is translated to Spanish', async () => {
    await render(<HomeScreen />);
    expect(headings()).toContain('Quiénes somos');
  });
});
