import { act, render } from '@testing-library/react-native';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';

import { PushNotifications } from '@/push/PushNotifications';
import { registerForPush } from '@/push/registration';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: jest.fn() } }));
jest.mock('@/push/registration', () => ({
  ...jest.requireActual('@/push/registration'),
  registerForPush: jest.fn().mockResolvedValue('tok'),
  savePushToken: jest.fn().mockResolvedValue(true),
}));
let mockUserId: string | null = 'u1';
jest.mock('@/auth/AuthProvider', () => ({ useAuth: () => ({ session: mockUserId ? { user: { id: mockUserId } } : null }) }));

const N = Notifications as jest.Mocked<typeof Notifications>;
const response = (url: unknown) => ({ notification: { request: { content: { data: { url } } } } }) as never;

beforeEach(() => {
  jest.clearAllMocks();
  mockUserId = 'u1';
  N.getLastNotificationResponse.mockReturnValue(null);
});

it('registers the device once signed in on Android', async () => {
  await render(<PushNotifications os="android" />);
  expect(registerForPush).toHaveBeenCalledWith('android');
});

it('does not register while signed out', async () => {
  mockUserId = null;
  await render(<PushNotifications os="android" />);
  expect(registerForPush).not.toHaveBeenCalled();
});

it('does nothing at all on the web', async () => {
  await render(<PushNotifications os="web" />);
  expect(registerForPush).not.toHaveBeenCalled();
  expect(N.addNotificationResponseReceivedListener).not.toHaveBeenCalled();
  expect(N.setNotificationHandler).not.toHaveBeenCalled();
});

it('opens the route of a tapped notification', async () => {
  await render(<PushNotifications os="android" />);
  const listener = N.addNotificationResponseReceivedListener.mock.calls[0][0];
  await act(async () => listener(response('/events/e1')));
  expect(router.push).toHaveBeenCalledWith('/events/e1');
});

it('ignores a tap whose url is not an app route', async () => {
  await render(<PushNotifications os="android" />);
  const listener = N.addNotificationResponseReceivedListener.mock.calls[0][0];
  await act(async () => listener(response('https://evil.example')));
  expect(router.push).not.toHaveBeenCalled();
});

it('opens the route of the notification that launched the app, once', async () => {
  N.getLastNotificationResponse.mockReturnValue(response('/material'));
  await render(<PushNotifications os="android" />);
  expect(router.push).toHaveBeenCalledWith('/material');
  expect(N.clearLastNotificationResponse).toHaveBeenCalled();
});

it('re-saves the token when FCM rotates it', async () => {
  const { savePushToken } = jest.requireMock('@/push/registration');
  await render(<PushNotifications os="android" />);
  const listener = N.addPushTokenListener.mock.calls[0][0];
  await act(async () => listener({ type: 'android', data: 'tok-2' }));
  expect(savePushToken).toHaveBeenCalledWith('tok-2', 'android');
});
