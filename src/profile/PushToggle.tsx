import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { Notice } from '@/ui/Text';
import { Toggle } from '@/ui/Toggle';

/**
 * The member's push opt-out (profiles.push_enabled), saved as soon as it is flipped. Only in the
 * Android app: the web has no push. Emails are not affected.
 */
export function PushToggle({
  userId,
  enabled,
  onSaved,
  os = Platform.OS,
}: {
  userId: string;
  enabled: boolean;
  onSaved: () => void;
  os?: typeof Platform.OS;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(enabled);
  const [failed, setFailed] = useState(false);
  if (os !== 'android') return null;

  const change = async (next: boolean) => {
    setFailed(false);
    setValue(next);
    const { error } = await supabase.from('profiles').update({ push_enabled: next }).eq('id', userId);
    if (error) {
      setValue(!next);
      setFailed(true);
      return;
    }
    onSaved();
  };

  return (
    <View style={{ gap: 8 }}>
      <Toggle label={t('profile.push')} value={value} onChange={(v) => void change(v)} />
      {failed ? <Notice tone="error">{t('common.error')}</Notice> : null}
    </View>
  );
}
