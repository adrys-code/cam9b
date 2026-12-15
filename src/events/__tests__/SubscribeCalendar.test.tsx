import { fireEvent, render, screen } from '@testing-library/react-native';
import { setStringAsync } from 'expo-clipboard';
import { Linking } from 'react-native';

import { clubFeedLinks } from '@/events/googleCalendar';
import { SubscribeCalendar } from '@/events/SubscribeCalendar';
import { env } from '@/lib/env';
import { initI18n } from '@/i18n';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

beforeAll(() => initI18n('ca'));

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
