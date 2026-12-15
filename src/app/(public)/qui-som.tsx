import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { ABOUT_PHOTOS } from '@/public/sitePhotos';
import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { Headline } from '@/ui/Headline';
import { PageHeader } from '@/ui/PageTop';
import { PhotoLightbox } from '@/ui/PhotoLightbox';
import { Page } from '@/ui/Screen';
import { Cell, Grid, SectionContainer } from '@/ui/Section';

type Item = { h: string; p: string };

/** Qui som: who the club is, what it does (outings, training courses…) and how to join (come to a meeting first). */
export default function QuiSomScreen() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const width = useViewportWidth();
  const member = role === 'member' || role === 'admin';
  const items = t('aboutPage.do', { returnObjects: true }) as Item[];
  const alts = t('aboutPage.photos', { returnObjects: true }) as string[];
  const gap = clamp(16, 2, 24, width);
  const [enlarged, setEnlarged] = useState<string | null>(null);

  return (
    <Page>
      <PageHeader eyebrow={t('aboutPage.eyebrow')} title={{ line1: t('aboutPage.title'), line2: t('aboutPage.titleAccent') }} />

      <SectionContainer style={styles.ruleTop} innerStyle={{ paddingVertical: clamp(80, 10, 140, width) }}>
        <Grid gap={56} rowGap={32} style={{ alignItems: 'flex-start' }}>
          <Cell basis={300}>
            <Pressable style={styles.sidePhoto} onPress={() => setEnlarged(ABOUT_PHOTOS[1])} accessibilityRole="imagebutton" accessibilityLabel={alts[1]}>
              <Image source={{ uri: ABOUT_PHOTOS[1] }} style={styles.fill} resizeMode="cover" />
            </Pressable>
          </Cell>
          <Cell basis={300} span={2} style={{ gap: 28 }}>
            <Headline line1={t('public.aboutTitle')} line2={t('public.aboutTitleAccent')} />
            <View style={styles.text}>
              <Text style={styles.p}>{t('public.aboutText1')}</Text>
              <Text style={styles.p}>{t('public.aboutText2')}</Text>
              <Text style={styles.p}>{t('aboutPage.homeText')}</Text>
            </View>
          </Cell>
        </Grid>
      </SectionContainer>

      <SectionContainer padded="section" style={styles.ruleTop}>
        <Headline line1={t('aboutPage.doTitle')} style={{ marginBottom: 32 }} />
        <Grid gap={40} rowGap={0}>
          {items.map((item, i) => (
            <Cell key={item.h} basis={420} style={styles.row}>
              <Text style={styles.n}>{String(i + 1).padStart(2, '0')}</Text>
              <View style={{ flex: 1, gap: 8 }}>
                <Text role="heading" aria-level={3} style={styles.h3}>
                  {item.h}
                </Text>
                <Text style={styles.p}>{item.p}</Text>
              </View>
            </Cell>
          ))}
        </Grid>
      </SectionContainer>

      <SectionContainer style={{ backgroundColor: colors.mustard }} innerStyle={{ paddingVertical: clamp(64, 8, 110, width) }}>
        <Grid gap={40} style={{ alignItems: 'flex-start' }}>
          <Cell basis={380}>
            <Headline line1={t('aboutPage.joinTitle')} tone="mustard" />
          </Cell>
          <Cell basis={380} style={{ gap: 20, maxWidth: 560 }}>
            <Text style={styles.p}>{t('aboutPage.joinText1')}</Text>
            <Text style={styles.p}>{t('aboutPage.joinText2')}</Text>
            <View style={styles.ctas}>
              {member ? null : (
                <Button label={t('public.ctaJoin')} variant="primary" onPress={() => router.push(role === 'anon' ? '/register?join=1' : '/membership')} />
              )}
              <ButtonLink href="/calendari" label={t('public.ctaOutings')} variant="outline" />
            </View>
          </Cell>
        </Grid>
      </SectionContainer>

      <SectionContainer padded="section">
        <Headline line1={t('aboutPage.photosTitle')} style={{ marginBottom: 32 }} />
        <Grid gap={gap} rowGap={gap}>
          {ABOUT_PHOTOS.map((uri, i) => (
            <Cell key={uri} basis={300}>
              <Pressable style={styles.tile} testID={`qui-som-photo-${i}`} onPress={() => setEnlarged(uri)} accessibilityRole="imagebutton" accessibilityLabel={alts[i]}>
                <Image source={{ uri }} style={styles.fill} resizeMode="cover" />
              </Pressable>
            </Cell>
          ))}
        </Grid>
      </SectionContainer>

      <PhotoLightbox uri={enlarged} onClose={() => setEnlarged(null)} />
    </Page>
  );
}

const styles = StyleSheet.create({
  sidePhoto: { width: '100%', maxWidth: 420, aspectRatio: 4 / 3, borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
  tile: { width: '100%', aspectRatio: 4 / 3, borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  text: { gap: 16, maxWidth: 760 },
  p: { fontFamily: fonts.body, fontSize: 18, lineHeight: 29, color: colors.ink },
  ruleTop: { borderTopWidth: 1, borderTopColor: colors.ink },
  row: { flexDirection: 'row', gap: 20, paddingVertical: 24, borderTopWidth: 1, borderTopColor: colors.ink },
  n: { width: 48, fontFamily: fonts.display, fontSize: 32, lineHeight: 32, color: colors.mustardText },
  h3: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 32, color: colors.ink },
  ctas: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginTop: 8 },
});
