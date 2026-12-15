import * as Notifications from 'expo-notifications';

import { ANDROID_CHANNEL_ID, currentPushToken, isInternalPath, registerForPush, unregisterPush, urlFromResponse } from '@/push/registration';

const mockRpc = jest.fn();
jest.mock('@/lib/supabase', () => ({ supabase: { rpc: (...args: unknown[]) => mockRpc(...args) } }));

const N = Notifications as jest.Mocked<typeof Notifications>;

beforeEach(async () => {
  jest.clearAllMocks();
  mockRpc.mockResolvedValue({ error: null });
  N.getPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
  N.requestPermissionsAsync.mockResolvedValue({ status: 'granted' } as never);
  N.getDevicePushTokenAsync.mockResolvedValue({ type: 'android', data: 'fcm-token-1' });
  await unregisterPush();
  mockRpc.mockClear();
});

describe('registerForPush', () => {
  it('does nothing on the web (no web push)', async () => {
    expect(await registerForPush('web')).toBeNull();
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
    expect(N.getDevicePushTokenAsync).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('creates the channel, asks permission and stores the native FCM token', async () => {
    N.getPermissionsAsync.mockResolvedValue({ status: 'undetermined' } as never);
    expect(await registerForPush('android')).toBe('fcm-token-1');
    expect(N.setNotificationChannelAsync).toHaveBeenCalledWith(ANDROID_CHANNEL_ID, expect.objectContaining({ name: 'CAM 9B' }));
    // The channel comes first: Android 13+ only shows the permission prompt once one exists.
    expect(N.setNotificationChannelAsync.mock.invocationCallOrder[0]).toBeLessThan(
      N.requestPermissionsAsync.mock.invocationCallOrder[0],
    );
    expect(mockRpc).toHaveBeenCalledWith('register_push_token', { p_token: 'fcm-token-1', p_platform: 'android' });
    expect(currentPushToken()).toBe('fcm-token-1');
  });

  it('does not ask again when permission is already granted', async () => {
    await registerForPush('android');
    expect(N.requestPermissionsAsync).not.toHaveBeenCalled();
  });

  it('stores nothing when the user denies permission', async () => {
    N.getPermissionsAsync.mockResolvedValue({ status: 'undetermined' } as never);
    N.requestPermissionsAsync.mockResolvedValue({ status: 'denied' } as never);
    expect(await registerForPush('android')).toBeNull();
    expect(N.getDevicePushTokenAsync).not.toHaveBeenCalled();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('never throws when the token cannot be read (APK built without Firebase config)', async () => {
    N.getDevicePushTokenAsync.mockRejectedValue(new Error('Default FirebaseApp is not initialized'));
    await expect(registerForPush('android')).resolves.toBeNull();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('keeps no token when saving it fails', async () => {
    mockRpc.mockResolvedValue({ error: { message: 'nope' } });
    expect(await registerForPush('android')).toBeNull();
    expect(currentPushToken()).toBeNull();
  });
});

describe('unregisterPush', () => {
  it('removes this device token from the server on logout', async () => {
    await registerForPush('android');
    mockRpc.mockClear();
    await unregisterPush();
    expect(mockRpc).toHaveBeenCalledWith('unregister_push_token', { p_token: 'fcm-token-1' });
    expect(currentPushToken()).toBeNull();
  });

  it('does nothing when this device never registered', async () => {
    await unregisterPush();
    expect(mockRpc).not.toHaveBeenCalled();
  });

  it('never throws, so a network error cannot block logout', async () => {
    await registerForPush('android');
    mockRpc.mockRejectedValue(new Error('offline'));
    await expect(unregisterPush()).resolves.toBeUndefined();
    expect(currentPushToken()).toBeNull();
  });
});

describe('notification taps', () => {
  const response = (data: unknown) => ({ notification: { request: { content: { data } } } }) as never;

  it('reads the route from the payload', () => {
    expect(urlFromResponse(response({ url: '/events/abc' }))).toBe('/events/abc');
  });

  it('falls back to the raw FCM data on the trigger', () => {
    const r = { notification: { request: { content: { data: {} }, trigger: { type: 'push', remoteMessage: { data: { url: '/material' } } } } } };
    expect(urlFromResponse(r as never)).toBe('/material');
  });

  it('ignores missing, external or protocol-relative urls', () => {
    expect(urlFromResponse(response({}))).toBeNull();
    expect(urlFromResponse(response(null))).toBeNull();
    expect(urlFromResponse(response({ url: 'https://evil.example' }))).toBeNull();
    expect(urlFromResponse(response({ url: '//evil.example' }))).toBeNull();
    expect(urlFromResponse(response({ url: 42 }))).toBeNull();
  });

  it('isInternalPath accepts only app paths', () => {
    expect(isInternalPath('/material')).toBe(true);
    expect(isInternalPath('/\\evil.example')).toBe(false);
    expect(isInternalPath('javascript:alert(1)')).toBe(false);
  });
});
