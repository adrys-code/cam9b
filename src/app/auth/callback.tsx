import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { supabase } from '@/lib/supabase';
import { Screen } from '@/ui/Screen';
import { Notice } from '@/ui/Text';

// Landing route for email confirmation, password recovery and OAuth (PKCE code exchange).
export default function AuthCallback() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<{ code?: string; next?: string; error_description?: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!params.code) {
        setFailed(true);
        return;
      }
      const { error } = await supabase.auth.exchangeCodeForSession(params.code);
      if (cancelled) return;
      if (error) return setFailed(true);
      const next = typeof params.next === 'string' && params.next.startsWith('/') ? params.next : '/';
      router.replace(next as never);
    })();
    return () => {
      cancelled = true;
    };
  }, [params.code, params.next]);

  return (
    <Screen>
      <Notice tone={failed ? 'error' : 'info'}>{t(failed ? 'auth.callbackFailed' : 'auth.callbackWorking')}</Notice>
    </Screen>
  );
}
