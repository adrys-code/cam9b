import { deliverToDevices } from '../pushRouting';

const notice = { title: 'CAM 9B', body: 'Hola', url: '/events/e1' };
const sender = (stale: string[] = []) => ({ send: jest.fn(async (tokens: string[]) => ({ sent: tokens.length, stale })) });

it('sends Android tokens through FCM and web subscriptions through Web Push', async () => {
  const fcm = sender();
  const web = sender();
  const rows = [
    { token: 'fcm-1', platform: 'android' },
    { token: '{"endpoint":"https://web.push.apple.com/x"}', platform: 'web' },
    { token: 'fcm-2', platform: 'android' },
  ];
  await deliverToDevices(rows, notice, { fcm, web });
  expect(fcm.send).toHaveBeenCalledWith(['fcm-1', 'fcm-2'], notice);
  expect(web.send).toHaveBeenCalledWith(['{"endpoint":"https://web.push.apple.com/x"}'], notice);
});

it('returns the dead tokens of both services', async () => {
  const stale = await deliverToDevices(
    [
      { token: 'a', platform: 'android' },
      { token: 'w', platform: 'web' },
    ],
    notice,
    { fcm: sender(['a']), web: sender(['w']) },
  );
  expect(stale).toEqual(['a', 'w']);
});

it('skips a platform whose service is not configured, without touching its tokens', async () => {
  const fcm = sender();
  const stale = await deliverToDevices(
    [
      { token: 'a', platform: 'android' },
      { token: 'w', platform: 'web' },
    ],
    notice,
    { fcm, web: null },
  );
  expect(fcm.send).toHaveBeenCalledWith(['a'], notice);
  expect(stale).toEqual([]);
});

it('never sends a web subscription to FCM or a device token to Web Push', async () => {
  const fcm = sender();
  const web = sender();
  await deliverToDevices([{ token: 'w', platform: 'web' }], notice, { fcm, web });
  expect(fcm.send).not.toHaveBeenCalled();
  await deliverToDevices([{ token: 'a', platform: 'android' }], notice, { fcm, web });
  expect(web.send).toHaveBeenCalledTimes(1);
});
