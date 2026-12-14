import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { setLanguage, type Language } from '@/i18n';
import { colors, fonts, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalLink } from '@/ui/ExternalLink';
import { INSTAGRAM_URL } from './links';
import { useWide } from './useWide';

function Anchor({ to, label }: { to: string; label: string }) {
  // Anchors only make sense on the web page.
  return (
    <Text style={styles.nav} {...({ href: `#${to}` } as object)} accessibilityRole="link">
      {label}
    </Text>
  );
}

export function PublicHeader() {
  const { t, i18n } = useTranslation();
  const { role } = useAuth();
  const wide = useWide();
  const lang = (i18n.language === 'es' ? 'es' : 'ca') as Language;

  return (
    <View style={styles.row}>
      <View style={styles.logoWrap}>
        <Image source={require('../../assets/logo.png')} style={styles.logo} accessibilityLabel="CAM 9B" />
      </View>
      <View style={styles.navRow}>
        {wide && Platform.OS === 'web' ? (
          <>
            <Anchor to="qui-som" label={t('nav.about')} />
            <Anchor to="activitats" label={t('nav.activities')} />
            <Anchor to="calendari" label={t('nav.calendar')} />
            <Anchor to="on-som" label={t('nav.location')} />
            <ExternalLink url={INSTAGRAM_URL} style={styles.nav}>
              {t('nav.instagram')}
            </ExternalLink>
          </>
        ) : null}
      </View>
      <View style={styles.langs} accessibilityRole="radiogroup" accessibilityLabel={t('common.language')}>
        {(['ca', 'es'] as const).map((l) => (
          <Pressable
            key={l}
            accessibilityRole="radio"
            accessibilityLabel={t(`common.languages.${l}`)}
            accessibilityState={{ checked: lang === l }}
            onPress={() => setLanguage(l)}
            style={[styles.lang, lang === l && styles.langOn]}
          >
            <Text style={[styles.langText, lang === l && styles.langTextOn]}>{l.toUpperCase()}</Text>
          </Pressable>
        ))}
      </View>
      {role === 'anon' ? (
        <Button label={t('nav.login')} variant="accent" onPress={() => router.push('/login')} />
      ) : (
        <Button label={t('nav.profile')} variant="accent" onPress={() => router.push('/profile')} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 20, flexWrap: 'wrap' },
  logoWrap: { width: 52, height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  logo: { width: 48, height: 48 },
  navRow: { flex: 1, flexDirection: 'row', gap: 24, flexWrap: 'wrap' },
  nav: { fontFamily: fonts.bodyMedium, fontSize: 16, color: colors.onPrimary, textDecorationLine: 'none' },
  langs: { flexDirection: 'row', borderWidth: 1, borderColor: colors.mutedOnPrimary, borderRadius: radius.pill, overflow: 'hidden' },
  lang: { minHeight: 44, minWidth: 44, paddingHorizontal: 12, alignItems: 'center', justifyContent: 'center' },
  langOn: { backgroundColor: colors.onPrimary },
  langText: { fontFamily: fonts.bodySemiBold, fontSize: 14, color: colors.onPrimary },
  langTextOn: { color: colors.primary },
});
