import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/ui/Button';
import { signInWithGoogle } from './oauth';

export function GoogleButton({ onError }: { onError: (key: string) => void }) {
  const { t } = useTranslation();
  const [busy, setBusy] = useState(false);
  return (
    <Button
      label={t('auth.google')}
      variant="outline"
      loading={busy}
      onPress={async () => {
        setBusy(true);
        const { error } = await signInWithGoogle();
        setBusy(false);
        if (error) onError('common.error');
      }}
    />
  );
}
