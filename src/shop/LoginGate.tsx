import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Headline } from '@/ui/Headline';
import { Body } from '@/ui/Text';

/**
 * «Entra per comprar»: what a visitor gets on pressing «Afegir al carret». Buying needs an account
 * (member or not); Entrar comes back to `next`.
 */
export function LoginGate({ visible, next, onClose }: { visible: boolean; next: string; onClose: () => void }) {
  const { t } = useTranslation();
  const go = (href: string) => {
    onClose();
    router.push(href as never);
  };
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.layer}>
        <Pressable accessibilityLabel={t('shop.gate.close')} focusable={false} onPress={onClose} style={StyleSheet.flatten([StyleSheet.absoluteFill, styles.scrim])} />
        <View testID="login-gate" accessibilityViewIsModal style={styles.box}>
          <Headline line1={t('shop.gate.title')} line2={t('shop.gate.accent')} size="small" style={{ alignItems: 'center' }} />
          <Body style={styles.text}>{t('shop.gate.text')}</Body>
          <View style={styles.buttons}>
            <Button label={t('shop.gate.login')} variant="accent" onPress={() => go(`/login?next=${encodeURIComponent(next)}`)} />
            <Button label={t('shop.gate.register')} variant="outline" onPress={() => go('/register')} />
          </View>
          <Button label={t('shop.gate.close')} variant="ghost" compact onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  layer: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.md },
  scrim: { backgroundColor: colors.scrim },
  box: {
    width: '100%',
    maxWidth: 640,
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
    paddingHorizontal: space.lg,
    paddingVertical: space.xl,
  },
  text: { textAlign: 'center', color: colors.sub, maxWidth: 460 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, justifyContent: 'center', marginTop: space.sm },
});
