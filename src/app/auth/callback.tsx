import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { planCallback, type CallbackParams } from '@/auth/callback';
import { supabase } from '@/lib/supabase';
import { Screen } from '@/ui/Screen';
import { Notice } from '@/ui/Text';

// Landing route for email confirmation, password recovery (token_hash) and OAuth (PKCE code).
export default function AuthCallback() {
  const { t } = useTranslation();
  const params = useLocalSearchParams<CallbackParams>();
  const [failed, setFailed] = useState(false);
  const { code, token_hash, type, next } = params;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getSession();
      const plan = planCallback({ code, token_hash, type, next }, !!data.session);
      let error: unknown = null;
      if (plan.kind === 'fail') error = true;
      else if (plan.kind === 'verify') ({ error } = await supabase.auth.verifyOtp({ token_hash: plan.tokenHash, type: plan.type }));
      else if (plan.kind === 'exchange') ({ error } = await supabase.auth.exchangeCodeForSession(plan.code));
      if (cancelled) return;
      if (error || plan.kind === 'fail') return setFailed(true);
      router.replace(plan.next as never);
    })();
    return () => {
      cancelled = true;
    };
  }, [code, token_hash, type, next]);

  return (
    <Screen>
      <Notice tone={failed ? 'error' : 'info'}>{t(failed ? 'auth.callbackFailed' : 'auth.callbackWorking')}</Notice>
    </Screen>
  );
}
