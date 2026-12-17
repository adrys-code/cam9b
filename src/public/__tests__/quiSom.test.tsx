import { fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';

import QuiSomScreen from '@/app/(public)/qui-som';
import { useAuth } from '@/auth/AuthProvider';
import { initI18n } from '@/i18n';

jest.mock('@/auth/AuthProvider', () => ({ useAuth: jest.fn() }));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), replace: jest.fn() },
  usePathname: () => '/qui-som',
  Link: ({ children, href }: { children: React.ReactNode; href: string }) => {
    const { Text, View } = require('react-native');
    return <View testID={`link:${href}`}>{typeof children === 'string' ? <Text>{children}</Text> : children}</View>;
  },
}));

const mockedUseAuth = useAuth as jest.Mock;

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  jest.clearAllMocks();
  mockedUseAuth.mockReturnValue({ role: 'anon', profile: null, session: null });
});

it('tells who the club is, what it does and how to join', async () => {
  await render(<QuiSomScreen />);
  const headings = screen.getAllByRole('header').map((h) => h.props.accessibilityLabel ?? [h.props.children].flat().join(''));
  expect(headings).toEqual(expect.arrayContaining(['Qui som gent de muntanya de Nou Barris', 'Què fem', 'Com unir-te']));
  expect(screen.getByText(/neix a principis dels anys 80/)).toBeTruthy();
  expect(screen.getByText(/Grup Estable de l'Ateneu de la Guineueta/)).toBeTruthy();
});

it('mentions the training courses, open to members and to everyone', async () => {
  await render(<QuiSomScreen />);
  expect(screen.getByText(/Per als socis i obertes a tothom/)).toBeTruthy();
});

it('tells the club history in six steps, from the 80s to 2024, with photos', async () => {
  await render(<QuiSomScreen />);
  for (const when of ['Anys 80', 'Prosperitat', 'Roquetes', 'Guineueta', '2020', '2024']) expect(screen.getByText(when)).toBeTruthy();
  expect(screen.getByText(/Totxos del CAM9B/)).toBeTruthy();
  expect(screen.getAllByTestId('history-photo')).toHaveLength(3);
});

it('explains how the club is run: values, the yearly assembly and the monthly Gestora', async () => {
  await render(<QuiSomScreen />);
  for (const h of ['Democràcia', 'Participació', 'Autogestió', 'Assemblea', 'Gestora']) expect(screen.getByRole('header', { name: h })).toBeTruthy();
  expect(screen.getByText(/Segon dimecres de cada mes, a les 19 h/)).toBeTruthy();
});

it('shows rock-climbing photos under what we do', async () => {
  await render(<QuiSomScreen />);
  expect(within(screen.getByTestId('rock-strip')).getAllByTestId('strip-photo')).toHaveLength(4);
});

it('asks people to come to an information meeting before joining', async () => {
  await render(<QuiSomScreen />);
  expect(screen.getByText(/el club el fem entre tots/)).toBeTruthy();
  expect(screen.getByText(/Vine a una reunió informativa a La Masia/)).toBeTruthy();
});

it('shows the six club photos', async () => {
  await render(<QuiSomScreen />);
  expect(screen.getAllByTestId(/^qui-som-photo-/)).toHaveLength(6);
});

it('loads the club photos from the website in the app, where there is no site to be relative to', async () => {
  const { Platform } = require('react-native');
  const { env } = require('@/lib/env');
  Object.defineProperty(Platform, 'OS', { value: 'android', configurable: true });
  try {
    await render(<QuiSomScreen />);
    expect(screen.getByTestId('qui-som-image-0').props.source.uri).toBe(`${env.siteUrl}/fotos-club/cursa-bombers.jpg`);
  } finally {
    Object.defineProperty(Platform, 'OS', { value: 'web', configurable: true });
  }
});

it('sends a visitor to sign up and join, and links the upcoming outings', async () => {
  await render(<QuiSomScreen />);
  expect(screen.getByText('Properes sortides')).toBeTruthy();
  await fireEvent.press(screen.getAllByRole('button', { name: 'Vull ser soci' }).at(-1)!);
  expect(router.push).toHaveBeenCalledWith('/register?join=1');
});

it('does not offer joining to a member', async () => {
  mockedUseAuth.mockReturnValue({ role: 'member', profile: { id: 'u1' }, session: {} });
  await render(<QuiSomScreen />);
  expect(screen.queryByText(/Vine a una reunió informativa a La Masia/)).toBeTruthy();
  expect(screen.queryAllByRole('button', { name: 'Vull ser soci' })).toHaveLength(0);
});

it('opens a photo big when tapped, and closes it', async () => {
  await render(<QuiSomScreen />);
  await fireEvent.press(screen.getAllByRole('imagebutton', { name: 'Paella a la Masia' }).at(-1)!);
  expect(screen.getByTestId('photo-lightbox-image')).toHaveProp('source', { uri: '/fotos-club/paella-masia.jpg' });
  await fireEvent.press(screen.getByRole('button', { name: 'Tanca' }));
  expect(screen.queryByTestId('photo-lightbox-image')).toBeNull();
});

it('has a two-line header like the other pages', async () => {
  await render(<QuiSomScreen />);
  expect(screen.getByRole('header', { name: 'Qui som gent de muntanya de Nou Barris' })).toBeTruthy();
});
