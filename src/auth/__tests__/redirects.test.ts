import { authRedirectUrl, emailRedirectUrl } from '../oauth';

jest.mock('react-native', () => ({ Platform: { OS: 'android' } }));
jest.mock('expo-web-browser', () => ({ maybeCompleteAuthSession: jest.fn() }));
jest.mock('@/lib/supabase', () => ({ supabase: {} }));
jest.mock('@/lib/env', () => ({ env: { siteUrl: 'https://club.example' } }));

it('email links always point at the web callback, even from the native app', () => {
  expect(emailRedirectUrl()).toBe('https://club.example/auth/callback');
});
it('OAuth on native still returns to the app scheme', () => {
  expect(authRedirectUrl()).toBe('cam9b://auth/callback');
});
it('carries a safe next on the OAuth return', () => {
  expect(authRedirectUrl('/membership')).toBe('cam9b://auth/callback?next=%2Fmembership');
  expect(authRedirectUrl('/')).toBe('cam9b://auth/callback');
  expect(authRedirectUrl('//evil.example')).toBe('cam9b://auth/callback');
});
