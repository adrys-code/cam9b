import { fireEvent, render, screen } from '@testing-library/react-native';
import { setStringAsync } from 'expo-clipboard';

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
  // Built from env: CI runs this with the local Supabase URL (http://127.0.0.1), deploy with prod's.
  expect(setStringAsync).toHaveBeenCalledWith(clubFeedLinks(env.supabaseUrl).https);
  expect(await screen.findByRole('button', { name: 'Enllaç copiat' })).toBeTruthy();
});
