import { useCallback, useEffect, useState } from 'react';

/** Loads data from an async function; `reload()` fetches it again. Pass a stable (memoised) fetcher. */
export function useLoader<T>(fetcher: () => Promise<T>): { data: T | undefined; reload: () => void } {
  const [data, setData] = useState<T | undefined>(undefined);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let active = true;
    fetcher().then(
      (d) => active && setData(d),
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [fetcher, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { data, reload };
}
