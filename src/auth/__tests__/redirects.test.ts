import { authRedirectUrl, emailRedirectUrl } from '../oauth';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));

it('email links always point at the web callback, even from the native app', () => {
  expect(emailRedirectUrl()).toBe('http://localhost:8081/auth/callback');
});
it('OAuth on native still returns to the app scheme', () => {
  expect(authRedirectUrl()).toBe('cam9b://auth/callback');
});
