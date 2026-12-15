import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, View } from 'react-native';

import { copyLink, openWhatsappShare, shareLink, type ShareContent } from '@/events/share';
import { space } from '@/theme/tokens';
import { Button, type ButtonVariant } from '@/ui/Button';
import { MonoLabel } from '@/ui/MonoLabel';

const COPIED_MS = 2500;

type Props = {
  content: ShareContent;
  /** Defaults to «Comparteix» / «Compartir». */
  label?: string;
  variant?: ButtonVariant;
};

/**
 * Share a page, the same way everywhere: the app's share sheet, the browser's on a phone, and on a
 * desktop browser (no Web Share) a small inline menu with WhatsApp and copy link.
 */
export function ShareButton({ content, label, variant = 'outline' }: Props) {
  const { t } = useTranslation();
  const [menu, setMenu] = useState(false);
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const onPress = async () => {
    if (menu) {
      setMenu(false);
      return;
    }
    // shareLink first: the browser's share sheet only opens during the press itself.
    const outcome = await shareLink(content).catch(() => (Platform.OS === 'web' ? 'menu' : 'cancelled'));
    if (outcome === 'menu') setMenu(true);
  };

  const onCopy = async () => {
    if (!(await copyLink(content.url))) return;
    setCopied(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), COPIED_MS);
  };

  return (
    <View style={styles.wrap}>
      <Button label={label ?? t('share.button')} variant={variant} onPress={onPress} />
      {menu ? (
        <View style={styles.menu}>
          <View style={styles.row}>
            <View style={styles.item}>
              <Button label={t('share.whatsapp')} variant="ghost" compact onPress={() => void openWhatsappShare(content.text).catch(() => undefined)} />
            </View>
            <View style={styles.item}>
              <Button label={t('share.copyLink')} variant="ghost" compact onPress={onCopy} />
            </View>
          </View>
          {copied ? (
            <View accessibilityLiveRegion="polite" style={styles.copied}>
              <MonoLabel size={11} tone="muted">
                {t('share.copied')}
              </MonoLabel>
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.xs },
  menu: { gap: space.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  item: { flexGrow: 1, flexBasis: 120 },
  copied: { alignItems: 'center' },
});
