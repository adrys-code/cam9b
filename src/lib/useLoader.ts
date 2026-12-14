import { useCallback, useEffect, useState } from 'react';

/**
 * Loads data from an async function; `reload()` fetches it again. Pass a stable (memoised) fetcher.
 * Data is tied to the fetcher that produced it: when the fetcher changes (e.g. its user or role did),
 * `data` is undefined again until the new fetch lands, so a stale result never shows. A `reload()`
 * keeps the current data on screen while it refetches.
 */
export function useLoader<T>(fetcher: () => Promise<T>): { data: T | undefined; reload: () => void } {
  const [result, setResult] = useState<{ fetcher: () => Promise<T>; data: T } | undefined>(undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    fetcher().then(
      (data) => active && setResult({ fetcher, data }),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [fetcher, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { data: result && result.fetcher === fetcher ? result.data : undefined, reload };
}
