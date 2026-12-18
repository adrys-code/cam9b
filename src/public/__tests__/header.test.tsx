import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { StyleSheet } from 'react-native';

import { PublicHeader } from '@/public/PublicHeader';
import { initI18n } from '@/i18n';
import { useAuth } from '@/auth/AuthProvider';
import { getMyLatestRequest } from '@/membership/api';

let mockWidth = 1400;
let mockPathname = '/sortides';
jest.mock('react-native/Libraries/Utilities/useWindowDimensions', () => ({
  __esModule: true,
  default: () => ({ width: mockWidth, height: 900, scale: 1, fontScale: 1 }),
}));
jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('@/membership/api', () => ({ getMyLatestRequest: jest.fn(() => Promise.resolve(null)) }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => mockPathname,
  Link: ({ children, href, asChild: _asChild, ...rest }: { children: React.ReactNode; href: string; asChild?: boolean }) => {
    const { Text, View } = require('react-native');
    return (
      <View testID={`link:${href}`} {...rest}>
        {typeof children === 'string' ? <Text>{children}</Text> : children}
      </View>
    );
  },
}));

// Where the header sits on screen when the menu opens (the bars above it: status bar, edit bar, band).
let mockHeaderTop = 0;
jest.mock('@/public/measureTop', () => ({ measureTop: (_node: unknown, done: (y: number) => void) => done(mockHeaderTop) }));

const mockChangeLanguage = jest.fn();
const asRole = (role: 'anon' | 'user' | 'member' | 'admin') =>
  (useAuth as jest.Mock).mockReturnValue({ role, profile: null, session: role === 'anon' ? null : {}, changeLanguage: mockChangeLanguage });

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  mockWidth = 1400;
  mockPathname = '/sortides';
  asRole('anon');
});

describe('PublicHeader', () => {
  it('the language switch goes through the auth picker (saved to the profile when signed in)', async () => {
    mockChangeLanguage.mockClear();
    asRole('admin');
    await render(<PublicHeader />);
    await fireEvent.press(screen.getByRole('radio', { name: 'Castellano' }));
    expect(mockChangeLanguage).toHaveBeenCalledWith('es');
  });

  it('shows the CAM 9B wordmark next to the logo, both linking home', async () => {
    await render(<PublicHeader />);
    const home = screen.getByTestId('link:/');
    expect(home).toContainElement(screen.getByText('CAM 9B'));
    expect(home).toContainElement(screen.getByLabelText('CAM 9B'));
  });

  it('links Calendari, Sortides and Esdeveniments as separate pages, in that order', async () => {
    await render(<PublicHeader />);
    expect(screen.getByTestId('link:/calendari')).toContainElement(screen.getByText('Calendari'));
    expect(screen.getByTestId('link:/sortides')).toContainElement(screen.getByText('Sortides'));
    expect(screen.getByTestId('link:/esdeveniments')).toContainElement(screen.getByText('Esdeveniments'));
    const nav = within(screen.getByTestId('site-nav'));
    const order = nav.getAllByTestId(/^link:/).map((l) => l.props.testID as string);
    expect(order.filter((x) => ['link:/calendari', 'link:/sortides', 'link:/esdeveniments'].includes(x))).toEqual([
      'link:/calendari',
      'link:/sortides',
      'link:/esdeveniments',
    ]);
  });

  it('marks the current section with the mustard underline', async () => {
    await render(<PublicHeader />);
    const active = screen.getByTestId('link:/sortides');
    expect(active.props.style.borderBottomColor).toBe('#E0B23A');
    expect(screen.getByTestId('link:/calendari').props.style.borderBottomColor).toBe('transparent');
  });

  it('marks Esdeveniments on an event crònica (/esdeveniments/<id>)', async () => {
    mockPathname = '/esdeveniments/00000000-0000-4000-8000-000000002026';
    await render(<PublicHeader />);
    expect(screen.getByTestId('link:/esdeveniments').props.style.borderBottomColor).toBe('#E0B23A');
    expect(screen.getByTestId('link:/sortides').props.style.borderBottomColor).toBe('transparent');
  });

  it('shows Material to members and keeps Admin out of the main menu', async () => {
    await render(<PublicHeader />);
    expect(screen.queryByText('Material')).toBeNull();
    expect(screen.queryByText('Admin')).toBeNull();

    asRole('member');
    await render(<PublicHeader />);
    expect(screen.getByTestId('link:/material')).toContainElement(screen.getByText('Material'));
    expect(screen.queryByText('Admin')).toBeNull();

    asRole('admin');
    await render(<PublicHeader />);
    expect(screen.getByText('Material')).toBeTruthy();
    expect(screen.queryByText('Admin')).toBeNull();
  });

  it('links Botiga for everyone, between Material and On som', async () => {
    await render(<PublicHeader />);
    expect(screen.getByTestId('link:/botiga')).toContainElement(screen.getByText('Botiga'));
    asRole('member');
    await render(<PublicHeader />);
    const nav = within(screen.getByTestId('site-nav'));
    const order = nav.getAllByTestId(/^link:/).map((l) => l.props.testID as string);
    expect(order.slice(-2)).toEqual(['link:/material', 'link:/botiga']);
  });

  it('shows the cart button only when signed in (visitors cannot buy)', async () => {
    await render(<PublicHeader />);
    expect(screen.queryByTestId('header-cart')).toBeNull();
    asRole('user');
    await render(<PublicHeader />);
    expect(screen.getByRole('button', { name: 'Carret' })).toBeTruthy();
  });

  it('the avatar menu has only Perfil, Admin (admins) and Tancar sessió', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: { full_name: 'Pep', avatar_path: null }, session: { user: {} }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    await fireEvent.press(screen.getByRole('button', { name: 'Perfil · Pep' }));
    expect(screen.getAllByRole('menuitem').map((m) => within(m).getByText(/./).props.children)).toEqual(['Perfil', 'Admin', 'Tancar sessió']);
    expect(screen.queryByTestId('link:/profile?tab=comandes')).toBeNull();
  });

  it('puts Admin in the avatar menu for admins only', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'admin', profile: { full_name: 'Ada', avatar_path: null }, session: { user: {} }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    await fireEvent.press(screen.getByRole('button', { name: 'Perfil · Ada' }));
    expect(screen.getByTestId('link:/admin')).toContainElement(screen.getByRole('menuitem', { name: 'Admin' }));

    (useAuth as jest.Mock).mockReturnValue({ role: 'member', profile: { full_name: 'Ada', avatar_path: null }, session: { user: {} }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    await fireEvent.press(screen.getByRole('button', { name: 'Perfil · Ada' }));
    expect(screen.getByTestId('header-menu')).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'Admin' })).toBeNull();
  });

  it('no «Vull ser soci» once the request is sent (pending)', async () => {
    (getMyLatestRequest as jest.Mock).mockResolvedValueOnce({ id: 'r1', status: 'pending' });
    (useAuth as jest.Mock).mockReturnValue({ role: 'user', profile: { id: 'u9', full_name: 'Nou', avatar_path: null }, session: { user: {} }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    await waitFor(() => expect(getMyLatestRequest).toHaveBeenCalledWith('u9'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Vull ser soci' })).toBeNull());
  });

  it('shows "+ Crear" only to members, and "Vull ser soci" only to non-members', async () => {
    await render(<PublicHeader />);
    expect(screen.queryByText('+ Crear')).toBeNull();
    expect(screen.getByRole('button', { name: 'Vull ser soci' })).toBeTruthy();
    asRole('member');
    await render(<PublicHeader />);
    expect(screen.getByText('+ Crear')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Vull ser soci' })).toBeNull();
  });

  it('keeps everything on one row on a wide screen', async () => {
    await render(<PublicHeader />);
    expect(screen.getByTestId('site-nav').props.style.width).not.toBe('100%');
  });

  it('shows a round avatar with the initials instead of the Perfil text when signed in', async () => {
    (useAuth as jest.Mock).mockReturnValue({
      role: 'member',
      profile: { full_name: 'Ada Lovelace', avatar_path: null },
      session: { user: { email: 'ada@example.com' } },
      changeLanguage: mockChangeLanguage,
    });
    await render(<PublicHeader />);
    const avatar = screen.getByRole('button', { name: 'Perfil · Ada Lovelace' });
    expect(avatar).toContainElement(screen.getByText('AL'));
    expect(avatar.props.accessibilityState).toMatchObject({ expanded: false });
    expect(screen.queryByText('Perfil')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Entrar' })).toBeNull();
  });

  it('opens a menu with Perfil and Tancar sessió from the avatar', async () => {
    const signOut = jest.fn(() => Promise.resolve());
    (useAuth as jest.Mock).mockReturnValue({
      role: 'member',
      profile: { full_name: 'Ada Lovelace', avatar_path: null },
      session: { user: { email: 'ada@example.com' } },
      changeLanguage: mockChangeLanguage,
      signOut,
    });
    await render(<PublicHeader />);
    expect(screen.queryByTestId('header-menu')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Perfil · Ada Lovelace' }));
    const menu = screen.getByTestId('header-menu');
    expect(screen.getByRole('button', { name: 'Perfil · Ada Lovelace' }).props.accessibilityState).toMatchObject({ expanded: true });
    expect(screen.getByTestId('link:/profile')).toContainElement(screen.getByRole('menuitem', { name: 'Perfil' }));
    expect(menu).toContainElement(screen.getByRole('menuitem', { name: 'Tancar sessió' }));
    await fireEvent.press(screen.getByRole('menuitem', { name: 'Tancar sessió' }));
    await waitFor(() => expect(signOut).toHaveBeenCalled());
    expect(router.replace).toHaveBeenCalledWith('/');
  });

  it('opens the menu on mouse hover and closes it when the pointer leaves', async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'member', profile: { full_name: 'Ada', avatar_path: null }, session: { user: {} }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    const wrap = screen.getByTestId('header-account');
    await fireEvent(wrap, 'pointerEnter');
    expect(screen.getByTestId('header-menu')).toBeTruthy();
    await fireEvent(wrap, 'pointerLeave');
    await waitFor(() => expect(screen.queryByTestId('header-menu')).toBeNull());
  });

  it("falls back to the email's first letter before the profile has a name", async () => {
    (useAuth as jest.Mock).mockReturnValue({ role: 'user', profile: null, session: { user: { email: 'bea@example.com' } }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    expect(screen.getByRole('button', { name: 'Perfil · bea@example.com' })).toContainElement(screen.getByText('B'));
  });

  it('shows the profile photo when there is one', async () => {
    (useAuth as jest.Mock).mockReturnValue({
      role: 'member',
      profile: { full_name: 'Ada Lovelace', avatar_path: 'u1/avatar.jpg' },
      session: { user: { email: 'ada@example.com' } },
      changeLanguage: mockChangeLanguage,
    });
    await render(<PublicHeader />);
    const photo = screen.getByTestId('header-avatar-photo');
    expect(photo.props.source).toEqual({ uri: expect.stringMatching(/\/storage\/v1\/object\/public\/avatars\/u1\/avatar\.jpg$/) });
    expect(screen.queryByText('AL')).toBeNull();
  });

  it('keeps Entrar and no avatar when signed out', async () => {
    await render(<PublicHeader />);
    expect(screen.getByRole('button', { name: 'Entrar' })).toBeTruthy();
    expect(screen.queryByTestId('header-account')).toBeNull();
  });

  it('shows the avatar in the phone header too', async () => {
    mockWidth = 390;
    (useAuth as jest.Mock).mockReturnValue({ role: 'member', profile: { full_name: 'Ada', avatar_path: null }, session: { user: {} }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    expect(screen.getByTestId('header-top')).toContainElement(screen.getByRole('button', { name: 'Perfil · Ada' }));
  });

  it('collapses the links behind a menu button on a phone, keeping the logo, language switch and CTA in the bar', async () => {
    mockWidth = 390;
    await render(<PublicHeader />);
    const top = screen.getByTestId('header-top');
    expect(top).toContainElement(screen.getByLabelText('CAM 9B'));
    expect(top).toContainElement(screen.getByRole('radio', { name: 'Català' }));
    expect(top).toContainElement(screen.getByRole('button', { name: 'Fes-te soci' }));
    expect(screen.queryByTestId('site-nav')).toBeNull();
    expect(screen.queryByText('Calendari')).toBeNull();

    const button = screen.getByRole('button', { name: 'Obrir el menú' });
    expect(button.props.accessibilityState).toMatchObject({ expanded: false });
    await fireEvent.press(button);
    const nav = screen.getByTestId('site-nav');
    expect(nav).toContainElement(screen.getByRole('menuitem', { name: 'Calendari' }));
    expect(nav).toContainElement(screen.getByRole('menuitem', { name: 'Sortides' }));
    expect(nav).toContainElement(screen.getByRole('menuitem', { name: 'Esdeveniments' }));
    // Entrar has no room in a phone bar: it moves into the panel.
    expect(screen.getByTestId('header-menu-panel')).toContainElement(screen.getByRole('button', { name: 'Entrar' }));
  });

  it('closes the menu panel when a link is pressed', async () => {
    mockWidth = 360;
    await render(<PublicHeader />);
    await fireEvent.press(screen.getByRole('button', { name: 'Obrir el menú' }));
    await fireEvent.press(screen.getByRole('menuitem', { name: 'Sortides' }));
    expect(screen.queryByTestId('header-menu-panel')).toBeNull();
  });

  it('lists Material in the phone menu for members, with + Crear when the bar has no room for it', async () => {
    mockWidth = 360;
    (useAuth as jest.Mock).mockReturnValue({ role: 'member', profile: { full_name: 'Ada', avatar_path: null }, session: { user: {} }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    expect(screen.getByTestId('header-top')).toContainElement(screen.getByRole('button', { name: 'Perfil · Ada' }));
    expect(screen.queryByText('+ Crear')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Obrir el menú' }));
    expect(screen.getByRole('menuitem', { name: 'Material' })).toBeTruthy();
    expect(screen.getByTestId('header-menu-panel')).toContainElement(screen.getByRole('button', { name: '+ Crear' }));
  });

  it('does not open the avatar menu from a touch pointerenter (the tap toggles it)', async () => {
    mockWidth = 390;
    (useAuth as jest.Mock).mockReturnValue({ role: 'member', profile: { full_name: 'Ada', avatar_path: null }, session: { user: {} }, changeLanguage: mockChangeLanguage });
    await render(<PublicHeader />);
    await fireEvent(screen.getByTestId('header-account'), 'pointerEnter', { nativeEvent: { pointerType: 'touch' } });
    expect(screen.queryByTestId('header-menu')).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: 'Perfil · Ada' }));
    expect(screen.getByTestId('header-menu')).toBeTruthy();
  });
});

describe('phone menu in the app', () => {
  beforeEach(() => {
    mockHeaderTop = 0;
  });

  it('drops from the header itself, leaving the bars above it uncovered', async () => {
    const { Platform } = require('react-native');
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      mockWidth = 360;
      mockHeaderTop = 120;
      await render(<PublicHeader />);
      await fireEvent.press(screen.getByRole('button', { name: 'Obrir el menú' }));
      const above = screen.getByTestId('header-menu-above');
      expect(StyleSheet.flatten(above.props.style)).toMatchObject({ height: 120 });
      // The bars above keep showing: the header row in the panel replaces the status-bar band.
      expect(within(screen.getByTestId('header-menu-panel')).queryByTestId('status-bar-inset')).toBeNull();
      await fireEvent.press(above);
      expect(screen.queryByTestId('header-menu-panel')).toBeNull();
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    }
  });

  it('starts below the status bar when nothing sits above the header', async () => {
    const { Platform } = require('react-native');
    const os = Platform.OS;
    Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
    try {
      mockWidth = 360;
      await render(<PublicHeader />);
      await fireEvent.press(screen.getByRole('button', { name: 'Obrir el menú' }));
      expect(screen.getByTestId('header-menu-panel')).toContainElement(screen.getByTestId('status-bar-inset'));
    } finally {
      Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    }
  });
});

describe('navActive', () => {
  const { navActive } = require('@/public/PublicHeader');
  it('marks «On som» on the home page when its section is the hash', () => {
    expect(navActive({ key: 'location', label: 'On som', anchor: 'on-som' }, '/', '#on-som')).toBe(true);
  });
  it('leaves «On som» unmarked elsewhere or without the hash', () => {
    expect(navActive({ key: 'location', label: 'On som', anchor: 'on-som' }, '/', '')).toBe(false);
    expect(navActive({ key: 'location', label: 'On som', anchor: 'on-som' }, '/sortides', '#on-som')).toBe(false);
  });
  it('marks a page link by its path', () => {
    expect(navActive({ key: 'outings', label: 'Sortides', href: '/sortides' }, '/sortides/abc', '')).toBe(true);
    expect(navActive({ key: 'outings', label: 'Sortides', href: '/sortides' }, '/', '#on-som')).toBe(false);
  });
});

/**
 * «On som» on the web: a plain `href="/#on-som"` made the browser load the whole page again from
 * another page (and jump without scrolling on the home page). It now stays in the app.
 */
describe('«On som» on the web', () => {
  const { Platform } = require('react-native');
  const os = Platform.OS;
  const g = globalThis as unknown as { window: Record<string, unknown>; document?: unknown };
  const saved: Record<string, unknown> = {};
  let url: { pathname: string; search: string; hash: string };
  let scrollIntoView: jest.Mock;
  let hiddenScroll: jest.Mock;
  let pushState: jest.Mock;
  let assign: jest.Mock;

  beforeEach(() => {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
    url = { pathname: '/', search: '', hash: '' };
    scrollIntoView = jest.fn();
    hiddenScroll = jest.fn();
    assign = jest.fn();
    pushState = jest.fn((_state: unknown, _title: string, to: string) => {
      url.hash = to.slice(to.indexOf('#'));
    });
    for (const k of ['location', 'history', 'addEventListener', 'removeEventListener', 'dispatchEvent']) saved[k] = g.window[k];
    saved.document = g.document;
    // The window as an event target: hash listeners, and the event the app fires after pushState.
    const events = new EventTarget();
    g.window.addEventListener = events.addEventListener.bind(events);
    g.window.removeEventListener = events.removeEventListener.bind(events);
    g.window.dispatchEvent = events.dispatchEvent.bind(events);
    g.window.location = { get pathname() { return url.pathname; }, get search() { return url.search; }, get hash() { return url.hash; }, assign };
    g.window.history = { state: { id: 'router-entry' }, pushState };
    // The web stack keeps an earlier home page in the DOM, hidden: only the one on screen scrolls.
    const hidden = { scrollIntoView: hiddenScroll, getClientRects: () => [] };
    const shown = { scrollIntoView, getClientRects: () => [{}] };
    g.document = { querySelectorAll: (sel: string) => (sel === '[id="on-som"]' ? [hidden, shown] : []) };
    (router.push as jest.Mock).mockClear();
  });
  afterEach(async () => {
    // Unmount while the fake window is still there: the header unsubscribes from it.
    await cleanup();
    Object.defineProperty(Platform, 'OS', { value: os, configurable: true });
    for (const k of ['location', 'history', 'addEventListener', 'removeEventListener', 'dispatchEvent']) g.window[k] = saved[k];
    g.document = saved.document;
  });

  const onSom = () => screen.getByRole('link', { name: 'On som' });

  it('keeps a real link to /#on-som (a new tab still works)', async () => {
    await render(<PublicHeader />);
    expect(onSom().props.href).toBe('/#on-som');
  });

  it('on the home page scrolls smoothly to the section and sets the hash, without loading the page', async () => {
    mockPathname = '/';
    await render(<PublicHeader />);
    const preventDefault = jest.fn();
    await fireEvent.press(onSom(), { button: 0, preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(pushState).toHaveBeenCalledWith({ id: 'router-entry' }, '', '/#on-som');
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(hiddenScroll).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
    expect(assign).not.toHaveBeenCalled();
    // The underline follows the new hash (pushState fires no hashchange).
    expect(onSom().props.style.borderBottomColor).toBe('#E0B23A');
  });

  it('from another page goes home inside the app, at the section', async () => {
    mockPathname = '/material';
    url.pathname = '/material';
    await render(<PublicHeader />);
    const preventDefault = jest.fn();
    await fireEvent.press(onSom(), { button: 0, preventDefault });
    expect(preventDefault).toHaveBeenCalled();
    expect(router.push).toHaveBeenCalledWith('/#on-som');
    expect(assign).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
  });

  it('leaves Ctrl/Cmd-click to the browser (opens a new tab)', async () => {
    mockPathname = '/';
    await render(<PublicHeader />);
    const preventDefault = jest.fn();
    await fireEvent.press(onSom(), { button: 0, metaKey: true, preventDefault });
    await fireEvent.press(onSom(), { button: 0, ctrlKey: true, preventDefault });
    expect(preventDefault).not.toHaveBeenCalled();
    expect(pushState).not.toHaveBeenCalled();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('in the phone menu closes the panel and goes to the section in the app', async () => {
    mockWidth = 360;
    mockPathname = '/';
    await render(<PublicHeader />);
    await fireEvent.press(screen.getByRole('button', { name: 'Obrir el menú' }));
    await fireEvent.press(screen.getByRole('menuitem', { name: 'On som' }));
    expect(screen.queryByTestId('header-menu-panel')).toBeNull();
    expect(assign).not.toHaveBeenCalled();
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });

    mockPathname = '/material';
    url.pathname = '/material';
    url.hash = '';
    await render(<PublicHeader />);
    await fireEvent.press(screen.getByRole('button', { name: 'Obrir el menú' }));
    await fireEvent.press(screen.getByRole('menuitem', { name: 'On som' }));
    expect(screen.queryByTestId('header-menu-panel')).toBeNull();
    expect(router.push).toHaveBeenCalledWith('/#on-som');
    expect(assign).not.toHaveBeenCalled();
  });
});
