import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, View } from 'react-native';

import { supabase } from '@/lib/supabase';
import { browserEnv, enableWebPush, webPushState, type BrowserEnv, type WebPushState } from '@/push/webPush';
import { Button } from '@/ui/Button';
import { Notice } from '@/ui/Text';
import { Toggle } from '@/ui/Toggle';

/**
 * The member's push opt-out (profiles.push_enabled), saved as soon as it is flipped. In the Android
 * app it is just the switch. On the web (installed web app on iPhone/Mac, desktop browsers) this
 * device first has to subscribe with a tap: see WebPush. Emails are not affected.
 */
export function PushToggle({
  userId,
  enabled,
  onSaved,
  os = Platform.OS,
  webEnv,
}: {
  userId: string;
  enabled: boolean;
  onSaved: () => void;
  os?: typeof Platform.OS;
  /** The browser, injected in tests. */
  webEnv?: BrowserEnv;
}) {
  if (os === 'android') return <PushEnabledSwitch userId={userId} enabled={enabled} onSaved={onSaved} label="profile.push" />;
  if (os === 'web') return <WebPush userId={userId} enabled={enabled} onSaved={onSaved} webEnv={webEnv} />;
  return null;
}

function PushEnabledSwitch({
  userId,
  enabled,
  onSaved,
  label,
}: {
  userId: string;
  enabled: boolean;
  onSaved: () => void;
  label: string;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState(enabled);
  const [failed, setFailed] = useState(false);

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
      <Toggle label={t(label)} value={value} onChange={(v) => void change(v)} />
      {failed ? <Notice tone="error">{t('common.error')}</Notice> : null}
    </View>
  );
}

/** Web Push for this browser: install hint on iPhone/iPad, a tap to subscribe, then the switch. */
function WebPush({
  userId,
  enabled,
  onSaved,
  webEnv,
}: {
  userId: string;
  enabled: boolean;
  onSaved: () => void;
  webEnv?: BrowserEnv;
}) {
  const { t } = useTranslation();
  const env = useMemo(() => webEnv ?? browserEnv(), [webEnv]);
  const [state, setState] = useState<WebPushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void webPushState(env).then((s) => active && setState(s));
    return () => {
      active = false;
    };
  }, [env]);

  const enable = async () => {
    setBusy(true);
    setFailed(false);
    const next = await enableWebPush(env);
    setBusy(false);
    setState(next);
    setFailed(next === 'off');
  };

  if (state === 'on') return <PushEnabledSwitch userId={userId} enabled={enabled} onSaved={onSaved} label="profile.webPush.toggle" />;
  if (state === 'install') return <Notice>{t('profile.webPush.install')}</Notice>;
  if (state === 'denied') return <Notice>{t('profile.webPush.denied')}</Notice>;
  if (state === 'unsupported') return <Notice>{t('profile.webPush.unsupported')}</Notice>;
  if (state !== 'off') return null;
  return (
    <View style={{ gap: 8 }}>
      <Button label={t('profile.webPush.enable')} variant="outline" onPress={() => void enable()} loading={busy} />
      {failed ? <Notice tone="error">{t('common.error')}</Notice> : null}
    </View>
  );
}
