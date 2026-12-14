import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useAuth } from '@/auth/AuthProvider';
import { clamp, colors, fonts } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { SectionContainer } from '@/ui/Section';
import { Logo } from './Logo';
import { SITE_PHOTOS } from './sitePhotos';
import { useHydrated, useViewportWidth } from './useWide';

/** Dark scrim over a photo so paper text stays readable (top a little, bottom a lot). */
export function Scrim({ stops }: { stops: [number, number][] }) {
  // Unique per set of stops: two scrims on one web page must not share an SVG id.
  const id = `scrim-${stops.map(([o, a]) => `${o}-${a}`).join('-').replace(/\./g, '')}`;
  return (
    <Svg width="100%" height="100%" style={StyleSheet.absoluteFill} pointerEvents="none" aria-hidden preserveAspectRatio="none" viewBox="0 0 1 1">
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {stops.map(([offset, opacity]) => (
            <Stop key={offset} offset={offset} stopColor={colors.ink} stopOpacity={opacity} />
          ))}
        </LinearGradient>
      </Defs>
      <Rect x="0" y="0" width="1" height="1" fill={`url(#${id})`} />
    </Svg>
  );
}

/** Full-bleed photo hero of the home page: H1, intro and the two CTAs. */
export function Hero() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const width = useViewportWidth();
  const { height: windowHeight } = useWindowDimensions();
  const hydrated = useHydrated();
  const height = hydrated ? clamp(640, 90, 1000, windowHeight) : 640;
  const gutter = clamp(20, 4, 56, width);
  return (
    <View nativeID="top" style={{ height, backgroundColor: colors.ink, overflow: 'hidden' }}>
      <Image source={{ uri: SITE_PHOTOS.hero }} style={StyleSheet.absoluteFill} resizeMode="cover" accessibilityIgnoresInvertColors />
      <Scrim stops={[[0, 0.25], [0.35, 0], [0.6, 0.2], [1, 0.82]]} />
      <Logo
        size={clamp(96, 11, 160, width)}
        onDark
        style={{ position: 'absolute', top: clamp(24, 4, 48, width), right: gutter, opacity: 0.92, transform: [{ rotate: '-8deg' }] }}
      />
      <SectionContainer style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }} innerStyle={{ paddingBottom: clamp(36, 5, 64, width), gap: clamp(24, 3, 40, width) }}>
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
                onPress={() => router.push(role === 'anon' ? '/register' : '/membership')}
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
    gap: 24,
    borderTopWidth: 1,
    borderTopColor: 'rgba(236,237,228,0.45)',
    paddingTop: 24,
  },
  text: { fontFamily: fonts.body, fontSize: 18, lineHeight: 27, color: colors.paper, maxWidth: 420 },
  ctas: { flexDirection: 'row', gap: 12, flexWrap: 'wrap' },
});
