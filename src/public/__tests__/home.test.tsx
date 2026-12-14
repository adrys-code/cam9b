import { fireEvent, render, screen } from '@testing-library/react-native';
import { Linking } from 'react-native';

import HomeScreen from '@/app/(public)/index';
import { PublicHeader } from '@/public/PublicHeader';
import { initI18n } from '@/i18n';
import { useAuth } from '@/auth/AuthProvider';
import { listUpcoming } from '@/events/api';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/events/api', () => ({ listUpcoming: jest.fn().mockResolvedValue([]), coverUrl: () => null }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => '/',
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text, View } = require('react-native');
    return <View testID={`link:${href}`}>{typeof children === 'string' ? <Text>{children}</Text> : children}</View>;
  },
}));

const mockedUseAuth = useAuth as jest.Mock;

/** Section headings in document order (two-line headlines carry both lines in their label). */
function headings(): string[] {
  return screen.getAllByRole('header').map((h) => {
    if (h.props.accessibilityLabel) return h.props.accessibilityLabel as string;
    const c = h.props.children;
    return Array.isArray(c) ? c.join('') : String(c);
  });
}

beforeEach(() => mockedUseAuth.mockReturnValue({ role: 'anon', profile: null, session: null }));

describe('public home (ca)', () => {
  beforeAll(() => initI18n('ca'));

  it('shows the sections in the agreed order, with our copy', async () => {
    await render(<HomeScreen />);
    const order = [
      'La muntanya comença a la Guineueta',
      'Un club de muntanya de barri',
      'Tres maneres de pujar',
      'Senderisme',
      'Trail run',
      'Escalada',
      'Material',
      'Properes sortides',
      "Vine a una sortida. Queda't al club.",
      'Des de la muntanya',
      'Masia de la Guineueta',
    ];
    expect(headings().filter((h) => order.includes(h))).toEqual(order);
  });

  it('has a real presentation text instead of the placeholder', async () => {
    await render(<HomeScreen />);
    expect(screen.queryByText(/\[Text de presentació/)).toBeNull();
    expect(screen.getByText(/Som un grup de veïns de Nou Barris/)).toBeTruthy();
  });

  it('shows the calendar empty state and links to all events', async () => {
    await render(<HomeScreen />);
    expect(await screen.findByText('Aviat publicarem les properes sortides.')).toBeTruthy();
    expect(screen.getByText('Veure tots els esdeveniments →')).toBeTruthy();
  });

  it('lists the next four items of the calendar', async () => {
    await render(<HomeScreen />);
    expect(listUpcoming).toHaveBeenCalledWith(4);
  });

  it('links the Material band to the material page', async () => {
    await render(<HomeScreen />);
    expect(screen.getByTestId('link:/material')).toContainElement(screen.getByText('Veure el material →'));
  });

  it('does not list skiing as an activity', async () => {
    await render(<HomeScreen />);
    expect(screen.queryByText('Esquí')).toBeNull();
  });

  it('links to the club Instagram, also from every photo tile', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await fireEvent.press(screen.getByRole('link', { name: '@cam9barris →' }));
    expect(open).toHaveBeenCalledWith('https://www.instagram.com/cam9barris/');
    open.mockClear();
    await fireEvent.press(screen.getByRole('link', { name: 'Foto 3 a Instagram' }));
    expect(open).toHaveBeenCalledWith('https://www.instagram.com/cam9barris/');
  });

  it("opens the club's Google Maps place for the Masia", async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await fireEvent.press(screen.getAllByRole('link', { name: 'Obrir el mapa →' })[0]);
    expect(open).toHaveBeenCalledWith('https://maps.app.goo.gl/d2hV8K8BmLrixRUU6');
  });

  it('offers to sign in when logged out', async () => {
    await render(<PublicHeader />);
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
  });

  it('shows the profile avatar when logged in', async () => {
    mockedUseAuth.mockReturnValue({ role: 'member', profile: { full_name: 'Ada', avatar_path: null }, session: {} });
    await render(<PublicHeader />);
    expect(screen.getByRole('link', { name: 'Perfil · Ada' })).toBeTruthy();
  });
});

describe('public home (es)', () => {
  beforeAll(() => initI18n('es'));
  it('is translated to Spanish', async () => {
    await render(<HomeScreen />);
    expect(headings()).toContain('Un club de montaña de barrio');
  });
});
