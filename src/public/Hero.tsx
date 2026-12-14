import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { clamp, colors, fonts, layout, pageTop } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { MonoLabel } from '@/ui/MonoLabel';
import { PageHero } from '@/ui/PageTop';
import { Logo } from './Logo';
import { SITE_PHOTOS } from './sitePhotos';
import { useViewportWidth, useWide } from './useWide';

/** Home hero: the shared `PageHero` (sizes from `pageTop`) with the club's photo, logo, intro and CTAs. */
export function Hero() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const width = useViewportWidth();
  const wide = useWide();
  const gutter = clamp(layout.gutter[0], layout.gutter[1], layout.gutter[2], width);
  const logoSize = clamp(64, 9, 132, width);
  const logoTop = clamp(pageTop.heroPadTop[0], pageTop.heroPadTop[1], pageTop.heroPadTop[2], width);
  return (
    <PageHero
      variant="home"
      nativeID="top"
      image={SITE_PHOTOS.hero}
      title={{ line1: t('public.heroTitle'), line2: t('public.heroTitleAccent') }}
      decoration={
        <Logo
          size={logoSize}
          onDark
          style={{ position: 'absolute', top: logoTop, right: gutter, opacity: 0.92, transform: [{ rotate: '-8deg' }] }}
        />
      }
      // On phones the headline spans the full width, so the content starts below the logo;
      // on wide screens the logo sits to the right of the headline.
      top={wide ? undefined : <View style={{ height: logoSize - 8 }} />}
      eyebrow={
        <MonoLabel tone="paper" em={0.16}>
          {t('public.eyebrow')}
        </MonoLabel>
      }
    >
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
    </PageHero>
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
