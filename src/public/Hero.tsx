import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { clamp, colors, fonts } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { Scrim } from '@/ui/Scrim';
import { SectionContainer } from '@/ui/Section';
import { Logo } from './Logo';
import { SITE_PHOTOS } from './sitePhotos';
import { useHydrated, useViewportWidth, useWide } from './useWide';

/** Full-bleed photo hero of the home page: H1, intro and the two CTAs. */
export function Hero() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const width = useViewportWidth();
  const { height: windowHeight } = useWindowDimensions();
  const hydrated = useHydrated();
  // Compact hero: about half the viewport on desktop, so the next band peeks in on phones too.
  // A min height (not a fixed one) keeps the content in flow, so it is never clipped.
  const minHeight = hydrated ? clamp(420, 50, 560, windowHeight) : 420;
  const gutter = clamp(20, 4, 56, width);
  const logoSize = clamp(64, 9, 132, width);
  const logoTop = clamp(16, 3, 40, width);
  // On phones the headline spans the full width, so the content starts below the logo;
  // on wide screens the logo sits to the right of the headline.
  const wide = useWide();
  const paddingTop = wide ? logoTop : logoTop + logoSize + 8;
  return (
    <View nativeID="top" style={{ minHeight, justifyContent: 'flex-end', backgroundColor: colors.ink, overflow: 'hidden' }}>
      <Image source={{ uri: SITE_PHOTOS.hero }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      <Scrim stops={[[0, 0.25], [0.35, 0], [0.6, 0.2], [1, 0.82]]} />
      <Logo
        size={logoSize}
        onDark
        style={{ position: 'absolute', top: logoTop, right: gutter, opacity: 0.92, transform: [{ rotate: '-8deg' }] }}
      />
      <SectionContainer
        innerStyle={{ paddingTop, paddingBottom: clamp(28, 3.5, 48, width), gap: clamp(16, 1.8, 24, width) }}
      >
        <MonoLabel tone="paper" em={0.16}>
          {t('public.eyebrow')}
        </MonoLabel>
        <Headline line1={t('public.heroTitle')} line2={t('public.heroTitleAccent')} size="hero" tone="ink" level={1} />
        <View style={styles.bottom}>
          <Text style={styles.text}>{t('public.heroText')}</Text>
          <View style={styles.ctas}>
            <ButtonLink href="/calendari" label={t('public.ctaOutings')} variant="paper" />
            {role === 'member' || role === 'admin' ? null : (
              <Button
                label={t('public.ctaJoin')}
                variant="outlineLight"
                onPress={() => router.push(role === 'anon' ? '/register?join=1' : '/membership')}
              />
            )}
          </View>
        </View>
      </SectionContainer>
    </View>
  );
}

const styles = StyleSheet.create({
  bottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    flexWrap: 'wrap',
    gap: 20,
    borderTopWidth: 1,
    borderTopColor: 'rgba(236,237,228,0.45)',
    paddingTop: 20,
  },
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 27, color: colors.paper, maxWidth: 560 },
  ctas: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
});
