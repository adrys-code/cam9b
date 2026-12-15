import { fireEvent, render, screen } from '@testing-library/react-native';
import { setStringAsync } from 'expo-clipboard';
import { Linking } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { clubFeedLinks, memberFeedLinks } from '@/events/googleCalendar';
import { SubscribeCalendar } from '@/events/SubscribeCalendar';
import { env } from '@/lib/env';
import { initI18n } from '@/i18n';
import { supabase } from '@/lib/supabase';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('@/auth/AuthProvider', () => ({
  ...jest.requireActual('@/auth/AuthProvider'),
  useAuth: jest.fn(),
}));

const TOKEN = '0123456789abcdef'.repeat(4);
const rpc = supabase.rpc as unknown as jest.Mock;
const signedIn = (role: string) =>
  (useAuth as jest.Mock).mockReturnValue({ role, session: role === 'anon' ? null : { user: { id: `u-${role}` } }, loading: false });

beforeAll(() => initI18n('ca'));
beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: TOKEN, error: null });
  signedIn('anon');
});

it('copies the feed URL on the phone too', async () => {
  await render(<SubscribeCalendar />);
  const button = screen.getByRole('button', { name: "Copiar l'enllaç" });
  await fireEvent.press(button);
  // Built from env: CI and deploy run this with different site URLs. The site's own feed, not Supabase's.
  expect(setStringAsync).toHaveBeenCalledWith(clubFeedLinks(env.siteUrl).https);
  expect(setStringAsync).toHaveBeenCalledWith(expect.stringMatching(/\/calendari\.ics\?v=2$/));
  expect(await screen.findByRole('button', { name: 'Enllaç copiat' })).toBeTruthy();
});

it('shows the site feed URL and links Apple and Google to it', async () => {
  const links = clubFeedLinks(env.siteUrl);
  await render(<SubscribeCalendar />);
  expect(screen.getByText(links.https)).toBeTruthy();
  expect(screen.queryByText(new RegExp(env.supabaseUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')))).toBeNull();
});

it('opens the webcal:// site feed for Apple Calendar & co.', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const links = clubFeedLinks(env.siteUrl);
  await render(<SubscribeCalendar />);
  await fireEvent.press(screen.getByRole('link', { name: 'Apple Calendar i altres' }));
  expect(open).toHaveBeenCalledWith(links.webcal);
});

it('subscribes Google by URL to the webcal:// feed', async () => {
  const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
  const links = clubFeedLinks(env.siteUrl);
  await render(<SubscribeCalendar />);
  await fireEvent.press(screen.getByRole('link', { name: 'Google Calendar' }));
  expect(open).toHaveBeenCalledWith(links.google);
  expect(links.google).toBe(`https://calendar.google.com/calendar/r?cid=${encodeURIComponent(links.webcal)}`);
});

describe('signed in as a member or admin', () => {
  it.each(['member', 'admin'])('a %s gets their personal feed on every button and the copy box', async (role) => {
    signedIn(role);
    const open = jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    const links = memberFeedLinks(env.siteUrl, TOKEN);
    await render(<SubscribeCalendar />);
    expect(await screen.findByText(links.https)).toBeTruthy();
    expect(rpc).toHaveBeenCalledWith('my_calendar_token');
    await fireEvent.press(screen.getByRole('link', { name: 'Google Calendar' }));
    expect(open).toHaveBeenLastCalledWith(links.google);
    await fireEvent.press(screen.getByRole('link', { name: 'Apple Calendar i altres' }));
    expect(open).toHaveBeenLastCalledWith(links.webcal);
    await fireEvent.press(screen.getByRole('button', { name: "Copiar l'enllaç" }));
    expect(setStringAsync).toHaveBeenLastCalledWith(links.https);
    expect(screen.getByText(/calendari personal/)).toBeTruthy();
    expect(screen.queryByText(/Només hi surten les activitats obertes/)).toBeNull();
  });

  it('shows the public feed (never a broken link) until the token arrives', async () => {
    signedIn('member');
    rpc.mockReturnValue(new Promise(() => undefined));
    await render(<SubscribeCalendar />);
    expect(screen.getByText(clubFeedLinks(env.siteUrl).https)).toBeTruthy();
    expect(screen.queryByText(/calendari-socis/)).toBeNull();
  });

  it('keeps the public feed if the token cannot be loaded', async () => {
    signedIn('member');
    rpc.mockResolvedValue({ data: null, error: { message: 'boom' } });
    await render(<SubscribeCalendar />);
    await Promise.resolve();
    expect(screen.getByText(clubFeedLinks(env.siteUrl).https)).toBeTruthy();
    expect(screen.queryByText(/calendari-socis/)).toBeNull();
  });
});

describe('not a member', () => {
  it.each(['anon', 'user'])('%s sees the public feed and never asks for a token', async (role) => {
    signedIn(role);
    await render(<SubscribeCalendar />);
    expect(screen.getByText(clubFeedLinks(env.siteUrl).https)).toBeTruthy();
    expect(screen.getByText(/Només hi surten les activitats obertes/)).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
});
