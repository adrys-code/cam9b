import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { Linking } from 'react-native';

import HomeScreen from '@/app/(public)/index';
import { navItems, PublicHeader } from '@/public/PublicHeader';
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
      'La muntanya comença a Nou Barris',
      'Un club de muntanya de barri',
      'Properes activitats',
      "Vine a una sortida. Queda't al club.",
      'A les xarxes',
      'Masia de la Guineueta',
    ];
    expect(headings().filter((h) => order.includes(h))).toEqual(order);
  });

  it('invites people to an information meeting in the join band', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText(/passa per una reunió informativa a La Masia/)).toBeTruthy();
  });

  it('separates the calendar from the about section with a rule as wide as the content, like «On som»', async () => {
    await render(<HomeScreen />);
    expect(screen.getByTestId('calendar-preview')).not.toHaveStyle({ borderTopWidth: 1 });
    expect(screen.getByTestId('calendar-preview-rule')).toHaveStyle({ borderTopWidth: 2, paddingTop: 32 });
  });

  it('links the about section to the Qui som page', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText('Més sobre el club →')).toBeTruthy();
    expect(screen.getAllByTestId('link:/qui-som').length).toBeGreaterThan(0);
  });

  it('sends the Qui som menu item to its own page', () => {
    const about = navItems('anon', (k) => k, true).find((i) => i.key === 'about');
    expect(about).toEqual({ key: 'about', label: 'nav.about', href: '/qui-som' });
  });

  it('keeps Qui som in the app menu; only the home-page «On som» anchor is web-only', () => {
    const keys = navItems('anon', (k) => k, false).map((i) => i.key);
    expect(keys).toContain('about');
    expect(keys).not.toContain('location');
  });

  it('has a real presentation text instead of the placeholder', async () => {
    await render(<HomeScreen />);
    expect(screen.queryByText(/\[Text de presentació/)).toBeNull();
    expect(screen.getByText(/Som el club de muntanya de Nou Barris des dels anys 80/)).toBeTruthy();
  });

  it('leads the hero with the club share text, without the old material wording', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText('Escalada, alpinisme i senderisme. Sortides, formacions i un bulder obert al barri. Vine a conèixer-nos!')).toBeTruthy();
    expect(screen.queryByText(/compartim material/i)).toBeNull();
  });

  it('shows the calendar empty state and links to all events', async () => {
    await render(<HomeScreen />);
    expect(await screen.findByText('Aviat publicarem les properes sortides.')).toBeTruthy();
    expect(screen.getByText('Veure el calendari →')).toBeTruthy();
  });

  it('lists at most the next three items of the calendar', async () => {
    await render(<HomeScreen />);
    expect(listUpcoming).toHaveBeenCalledWith(3);
  });

  it('no longer has the activities section with its photo cards and the Material band', async () => {
    await render(<HomeScreen />);
    expect(screen.queryByText('(02) Activitats')).toBeNull();
    expect(screen.queryByText('Veure el material →')).toBeNull();
    expect(screen.queryByTestId('link:/material')).toBeNull();
    expect(headings()).not.toContain('Tres maneres de pujar');
  });

  it('shows the club in figures, its three sections and what it does in the neighbourhood', async () => {
    await render(<HomeScreen />);
    expect(within(screen.getByTestId('club-facts')).getByText('Anys 80')).toBeTruthy();
    expect(screen.getByText('3 seccions')).toBeTruthy();
    const cards = screen.getAllByTestId('club-card').map((c) => within(c).getByRole('header').props.children);
    expect(cards).toEqual(['Escalada', 'Alpinisme', 'Senderisme', 'Rocobloc', 'Bulder de La Masia', 'Festes i entitats']);
    expect(screen.queryByText(/BTT/)).toBeNull();
    expect(within(screen.getByTestId('barri-strip')).getAllByTestId('strip-photo')).toHaveLength(4);
  });

  it('numbers the home section labels consecutively', async () => {
    await render(<HomeScreen />);
    expect(screen.getByText('(01) Qui som')).toBeTruthy();
    expect(screen.getByText('(02) Què fem')).toBeTruthy();
    expect(screen.getByText('(03) Al barri')).toBeTruthy();
    expect(screen.getByText('(04) On som')).toBeTruthy();
    expect(screen.queryByText('(02) On som')).toBeNull();
  });

  it('lists the activities in the ticker', async () => {
    await render(<HomeScreen />);
    const ticker = screen.getByTestId('activity-ticker');
    const words = within(ticker)
      .getAllByText(/./)
      .map((n) => n.props.children as string)
      .filter((w) => w !== '✕');
    expect(words).toEqual(['Escalada', 'Alpinisme', 'Barranquisme', 'Senderisme', 'Esquí', 'Trail run']);
  });

  it('links to the club Instagram, also from every photo tile', async () => {
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    await render(<HomeScreen />);
    await fireEvent.press(screen.getAllByRole('link', { name: 'Instagram @cam9barris' })[0]);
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
    expect(screen.getByRole('button', { name: 'Perfil · Ada' })).toBeTruthy();
  });
});

describe('public home (es)', () => {
  beforeAll(() => initI18n('es'));
  it('is translated to Spanish', async () => {
    await render(<HomeScreen />);
    expect(headings()).toContain('Un club de montaña de barrio');
    expect(headings()).toContain('La montaña empieza en Nou Barris');
    expect(screen.getByText('Escalada, alpinismo y senderismo. Salidas, formaciones y un búlder abierto al barrio. ¡Ven a conocernos!')).toBeTruthy();
    expect(screen.queryByText(/compartimos material/i)).toBeNull();
  });

  it('lists the activities in the ticker in Spanish', async () => {
    await render(<HomeScreen />);
    const words = within(screen.getByTestId('activity-ticker'))
      .getAllByText(/./)
      .map((n) => n.props.children as string)
      .filter((w) => w !== '✕');
    expect(words).toEqual(['Escalada', 'Alpinismo', 'Barranquismo', 'Senderismo', 'Esquí', 'Trail run']);
  });
});
