import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { MonoLabel } from '@/ui/MonoLabel';
import { Body, Notice } from '@/ui/Text';
import { Toggle } from '@/ui/Toggle';

type Column = 'admin_push_enabled' | 'admin_email_enabled';

/**
 * An admin's choice to get the notices they receive as admin (membership requests, gear, sign-ups
 * to events without an organiser) by push and by email, each saved as soon as it is flipped. The
 * Edge Functions read them (supabase/functions/_shared/adminNotices.ts). Personal notices are not
 * affected; push also needs the general switch on and a device that receives it.
 */
export function AdminNoticeSettings({
  userId,
  push,
  email,
  onSaved,
}: {
  userId: string;
  push: boolean;
  email: boolean;
  onSaved: () => void;
}) {
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<Column, boolean>>({ admin_push_enabled: push, admin_email_enabled: email });
  const [failed, setFailed] = useState(false);

  const change = async (column: Column, next: boolean) => {
    setFailed(false);
    setValues((v) => ({ ...v, [column]: next }));
    const patch = column === 'admin_push_enabled' ? { admin_push_enabled: next } : { admin_email_enabled: next };
    const { error } = await supabase.from('profiles').update(patch).eq('id', userId);
    if (error) {
      setValues((v) => ({ ...v, [column]: !next }));
      setFailed(true);
      return;
    }
    onSaved();
  };

  return (
    <View style={{ gap: 12 }}>
      <MonoLabel size={11} tone="muted">
        {t('profile.adminNotices.title')}
      </MonoLabel>
      <Body>{t('profile.adminNotices.help')}</Body>
      <Toggle
        label={t('profile.adminNotices.push')}
        value={values.admin_push_enabled}
        onChange={(v) => void change('admin_push_enabled', v)}
      />
      <Toggle
        label={t('profile.adminNotices.email')}
        value={values.admin_email_enabled}
        onChange={(v) => void change('admin_email_enabled', v)}
      />
      {failed ? <Notice tone="error">{t('common.error')}</Notice> : null}
    </View>
  );
}
