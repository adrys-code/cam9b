import { useSyncExternalStore } from 'react';

const noopSubscribe = () => () => {};
let clientNow: number | null = null;
const readNow = () => (clientNow ??= Date.now());
const serverNow = () => null;

/**
 * The time the page first rendered on the client, or null while pre-rendering / hydrating,
 * so the static HTML never depends on the build date. Fixed for the session (a calendar's
 * "today" doesn't need to tick).
 */
export function useNow(): number | null {
  return useSyncExternalStore(noopSubscribe, readNow, serverNow);
}
