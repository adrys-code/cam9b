import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
import { Notice } from '@/ui/Text';

const RELOAD_FLAG = 'cam9b.reloadedForStaleBundle';

// After a deploy the JS file names change; a tab opened before it asks for files
// that no longer exist when it navigates to a page it has not loaded yet.
export function isStaleBundleError(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  return (
    error.name === 'ChunkLoadError' ||
    /Loading module .* failed/i.test(error.message) ||
    /dynamically imported module/i.test(error.message) ||
    /Loading chunk \S+ failed/i.test(error.message)
  );
}

type Props = { error: Error; retry: () => void; reload: () => void; alreadyReloaded: boolean };

export function AppErrorBoundary({ error, retry, reload, alreadyReloaded }: Props) {
  const { t } = useTranslation();
  const stale = isStaleBundleError(error) && !alreadyReloaded;
  useEffect(() => {
    if (stale) reload();
  }, [stale, reload]);
  if (stale) return null;
  return (
    <Screen footer={false}>
      <Notice tone="error">{t('common.unexpectedError')}</Notice>
      <Button label={t('common.retry')} onPress={retry} />
    </Screen>
  );
}

// expo-router root ErrorBoundary: reload once on a stale bundle, otherwise offer a retry.
export function RootErrorBoundary({ error, retry }: { error: Error; retry: () => Promise<void> }) {
  const web = Platform.OS === 'web' && typeof window !== 'undefined';
  const alreadyReloaded = web && window.sessionStorage.getItem(RELOAD_FLAG) === '1';
  const reload = () => {
    if (!web) return;
    window.sessionStorage.setItem(RELOAD_FLAG, '1');
    window.location.reload();
  };
  return <AppErrorBoundary error={error} retry={() => void retry()} reload={reload} alreadyReloaded={alreadyReloaded} />;
}
