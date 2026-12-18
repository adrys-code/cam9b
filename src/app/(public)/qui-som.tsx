import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Image as RNImage, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { usePendingRequest } from '@/membership/usePendingRequest';
import { siteAsset } from '@/lib/siteAsset';
import { HistorySection, HowWeWork, RockStrip } from '@/public/ClubSections';
import { ABOUT_PHOTOS } from '@/public/sitePhotos';
import { useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, radius } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { PhotoLightbox } from '@/ui/PhotoLightbox';
import { Page } from '@/ui/Screen';
import { Cell, Grid } from '@/ui/Section';
import { contentPositionOf } from '@/events/coverFocus';
import { sectionPhotoUrl } from '@/sections/api';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { EditableSection, useSectionContent } from '@/sections/EditableSection';
import { sidePhotos } from '@/sections/model';
import { buttonsFor, DataPanel, SectionBand, SectionHeadline, SectionLabel, SectionParagraphs, SectionPhotos } from '@/sections/parts';

type Item = { h: string; p: string };

/** Qui som: who the club is, what it does (outings, training courses…) and how to join (come to a meeting first). */
export default function QuiSomScreen() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const width = useViewportWidth();
  const member = role === 'member' || role === 'admin';
  const requestSent = usePendingRequest();
  const items = t('aboutPage.do', { returnObjects: true }) as Item[];
  const alts = t('aboutPage.photos', { returnObjects: true }) as string[];
  const gap = clamp(16, 2, 24, width);
  const [enlarged, setEnlarged] = useState<string | null>(null);
  // Each section draws the content-width rule only under a paper neighbour (`ruleAfter`).
  const above = {
    club: useSectionContent('qui-som/capcalera').bg,
    history: useSectionContent('qui-som/club').bg,
    queFem: useSectionContent('qui-som/funcionem').bg,
    join: useSectionContent('qui-som/que-fem').bg,
    photos: useSectionContent('qui-som/fes-te-soci').bg,
  };

  return (
    <Page>
      <EditablePageHeader address="qui-som/capcalera" />

      <EditableSection address="qui-som/club">
        {(c) => {
          const photo = sidePhotos(c)[0];
          const text = (
            <View style={styles.text}>
              <SectionParagraphs c={c} style={styles.p} />
            </View>
          );
          return (
            <SectionBand c={c} rule above={above.club} innerStyle={{ paddingVertical: clamp(80, 10, 140, width) }}>
              <Grid gap={56} rowGap={32} style={{ alignItems: 'flex-start' }}>
                {photo ? (
                  <Cell basis={300}>
                    <Pressable style={styles.sidePhoto} onPress={() => setEnlarged(sectionPhotoUrl(photo.path))} accessibilityRole="imagebutton" accessibilityLabel={alts[1]}>
                      <Image source={{ uri: sectionPhotoUrl(photo.path) }} style={styles.fill} contentFit="cover" contentPosition={contentPositionOf(photo)} />
                    </Pressable>
                  </Cell>
                ) : null}
                <Cell basis={300} span={2} style={{ gap: 28 }}>
                  <SectionLabel c={c} />
                  <SectionHeadline c={c} />
                  {text}
                </Cell>
              </Grid>
            </SectionBand>
          );
        }}
      </EditableSection>

      <HistorySection above={above.history} />
      <HowWeWork />

      <EditableSection address="qui-som/que-fem">
        {(c) => (
          <SectionBand c={c} rule above={above.queFem} padded="section">
            <View style={{ gap: 16, marginBottom: 32 }}>
              <SectionLabel c={c} />
              <SectionHeadline c={c} />
              <SectionParagraphs c={c} style={styles.p} />
            </View>
            <SectionPhotos c={c} style={{ maxWidth: 520, marginBottom: 32 }} />
            <DataPanel c={c}>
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
            </DataPanel>
            <RockStrip />
          </SectionBand>
        )}
      </EditableSection>

      <EditableSection address="qui-som/fes-te-soci">
        {(c) => {
          const [main, second] = buttonsFor(c.tone);
          return (
            <SectionBand c={c} rule above={above.join} innerStyle={{ paddingVertical: clamp(64, 8, 110, width) }}>
              <Grid gap={40} style={{ alignItems: 'flex-start' }}>
                <Cell basis={380} style={{ gap: 24 }}>
                  <SectionLabel c={c} />
                  <SectionHeadline c={c} />
                  <SectionPhotos c={c} style={{ maxWidth: 480 }} />
                </Cell>
                <Cell basis={380} style={{ gap: 20, maxWidth: 560 }}>
                  <SectionParagraphs c={c} style={styles.p} />
                  <View style={styles.ctas}>
                    {member || requestSent ? null : (
                      <Button label={t('public.ctaJoin')} variant={main} onPress={() => router.push(role === 'anon' ? '/register?join=1' : '/membership')} />
                    )}
                    <ButtonLink href="/calendari" label={t('public.ctaOutings')} variant={second} />
                  </View>
                </Cell>
              </Grid>
            </SectionBand>
          );
        }}
      </EditableSection>

      <EditableSection address="qui-som/fotos" last>
        {(c) => (
          <SectionBand c={c} rule above={above.photos} padded="section">
            <View style={{ gap: 16, marginBottom: 32 }}>
              <SectionLabel c={c} />
              <SectionHeadline c={c} />
              <SectionParagraphs c={c} style={styles.p} />
            </View>
            <SectionPhotos c={c} style={{ maxWidth: 520, marginBottom: 32 }} />
            <Grid gap={gap} rowGap={gap}>
              {ABOUT_PHOTOS.map((path, i) => (
                <Cell key={path} basis={300}>
                  <Pressable style={styles.tile} testID={`qui-som-photo-${i}`} onPress={() => setEnlarged(siteAsset(path))} accessibilityRole="imagebutton" accessibilityLabel={alts[i]}>
                    <RNImage testID={`qui-som-image-${i}`} source={{ uri: siteAsset(path) }} style={styles.fill} resizeMode="cover" />
                  </Pressable>
                </Cell>
              ))}
            </Grid>
          </SectionBand>
        )}
      </EditableSection>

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
  row: { flexDirection: 'row', gap: 20, paddingVertical: 24, borderTopWidth: 1, borderTopColor: colors.ink },
  n: { width: 48, fontFamily: fonts.display, fontSize: 32, lineHeight: 32, color: colors.mustardText },
  h3: { fontFamily: fonts.serif, fontSize: 28, lineHeight: 32, color: colors.ink },
  ctas: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', marginTop: 8 },
});
