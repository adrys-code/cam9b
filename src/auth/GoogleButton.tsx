import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui/Button';
import { safeNext } from './callback';
import { signInWithGoogle } from './oauth';

export function GoogleButton({
  onError,
  next,
  onStart,
}: {
  onError: (key: string) => void;
  next?: string;
  /** Runs right before leaving for Google (e.g. to keep a form draft). */
  onStart?: () => void;
}) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      label={t('auth.google')}
      variant="outline"
      loading={busy}
      onPress={async () => {
        setBusy(true);
        onStart?.();
        const { error, signedIn } = await signInWithGoogle(next);
        setBusy(false);
        if (error) onError('common.error');
        else if (signedIn) router.replace(safeNext(next) as never);
      }}
    />
  );
}
