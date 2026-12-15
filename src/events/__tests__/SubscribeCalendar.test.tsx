import { fireEvent, render, screen } from '@testing-library/react-native';
import { setStringAsync } from 'expo-clipboard';

import { SubscribeCalendar } from '@/events/SubscribeCalendar';
import { initI18n } from '@/i18n';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(() => Promise.resolve(true)) }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

beforeAll(() => initI18n('ca'));

it('copies the feed URL on the phone too', async () => {
  await render(<SubscribeCalendar />);
  const button = screen.getByRole('button', { name: "Copiar l'enllaç" });
  await fireEvent.press(button);
  expect(setStringAsync).toHaveBeenCalledWith(expect.stringMatching(/^https:\/\/.+calendar-feed/));
  expect(await screen.findByRole('button', { name: 'Enllaç copiat' })).toBeTruthy();
});
