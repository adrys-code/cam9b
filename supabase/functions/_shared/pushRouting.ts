// Pure: which push service each stored device goes through. Android (and any native) tokens are
// FCM registration tokens; 'web' tokens are browser subscriptions for Web Push. Keeping them apart
// matters: FCM would reject a subscription and the sender would then delete it as stale.
import type { PushNotice } from './push.ts';

type Sender = { send: (tokens: string[], notice: PushNotice) => Promise<{ sent: number; stale: string[] }> };

/** Sends the notice to every device row and returns the tokens the services reported dead. */
export async function deliverToDevices(
  rows: { token: string; platform: string }[],
  notice: PushNotice,
  senders: { fcm: Sender | null; web: Sender | null },
): Promise<string[]> {
  const web = rows.filter((r) => r.platform === 'web').map((r) => r.token);
  const native = rows.filter((r) => r.platform !== 'web').map((r) => r.token);
  const results = await Promise.all([
    senders.fcm && native.length ? senders.fcm.send(native, notice) : null,
    senders.web && web.length ? senders.web.send(web, notice) : null,
  ]);
  return results.flatMap((r) => r?.stale ?? []);
}
