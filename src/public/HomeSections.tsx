import { Link, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { EventCard } from '@/events/EventCard';
import { listUpcoming } from '@/events/api';
import { useLoader } from '@/lib/useLoader';
import { clamp, colors, fonts, radius, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { ExternalLink } from '@/ui/ExternalLink';
import { InstagramLink } from '@/ui/InstagramLink';
import { GoogleMapEmbed } from '@/ui/map/GoogleMapEmbed';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { Cell, Grid, SectionContainer } from '@/ui/Section';
import { INSTAGRAM_URL, MAPS_URL } from './links';
import { Logo } from './Logo';
import { SITE_PHOTOS } from './sitePhotos';
import { useViewportWidth, useWide } from './useWide';

const monoLink = {
  fontFamily: fonts.mono,
  fontSize: 12,
  lineHeight: 18,
  letterSpacing: tracking(12, 0.16),
  textTransform: 'uppercase',
  color: colors.ink,
  textDecorationLine: 'none',
  borderBottomWidth: 1,
  borderBottomColor: colors.ink,
  paddingBottom: 4,
  alignSelf: 'flex-start',
  // Taller tap target that takes no room: grown upwards only, so the underline stays put.
  paddingTop: 12,
  marginTop: -12,
} as const;

/** Ink strip above the header (home only). Phones keep one line: the coordinates need the width. */
export function TopStrip() {
  const { t } = useTranslation();
  const wide = useWide();
  return (
    <SectionContainer style={{ backgroundColor: colors.ink }} innerStyle={styles.strip}>
      <MonoLabel tone="paper" size={11}>
        {t('public.stripOpen')}
      </MonoLabel>
      {wide ? (
        <MonoLabel tone="paper" size={11} style={{ opacity: 0.75 }}>
          {t('public.stripCoords')}
        </MonoLabel>
      ) : null}
    </SectionContainer>
  );
}

/** Senderisme ✕ Trail run ✕ Escalada ✕ Alpinisme ✕ Esquí */
export function ActivityTicker() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const words = (['hiking', 'trail', 'climbing', 'mountaineering', 'ski'] as const).map((k) => t(`public.ticker.${k}`));
  const size = clamp(18, 2, 26, width);
  const word = { fontFamily: fonts.condensedBold, fontSize: size, lineHeight: Math.round(size * 1.15), textTransform: 'uppercase', color: colors.ink, letterSpacing: size * 0.02 } as const;
  return (
    <SectionContainer testID="activity-ticker" style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.ink }} innerStyle={styles.ticker}>
      {words.flatMap((w, i) => [
        ...(i > 0 ? [<Text key={`x${i}`} style={{ ...word, color: colors.mustardText }} aria-hidden>✕</Text>] : []),
        <Text key={w} style={word}>
          {w}
        </Text>,
      ])}
    </SectionContainer>
  );
}

export function AboutSection() {
  const { t } = useTranslation();
  return (
    <SectionContainer id="qui-som" padded="section">
      <Grid gap={56} rowGap={32} style={{ alignItems: 'flex-start' }}>
        <Cell basis={300} style={{ gap: 28 }}>
          <MonoLabel em={0.16}>{t('public.aboutLabel')}</MonoLabel>
          <View style={styles.aboutPhoto}>
            <Image source={{ uri: SITE_PHOTOS.about }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
          </View>
        </Cell>
        <Cell basis={300} span={2} style={{ gap: 44 }}>
          <Headline line1={t('public.aboutTitle')} line2={t('public.aboutTitleAccent')} />
          <Grid gap={32} style={{ maxWidth: 860 }}>
            <Cell basis={260} style={{ gap: 16 }}>
              <Text style={styles.p}>{t('public.aboutText1')}</Text>
              <Text style={styles.p}>{t('public.aboutText2')}</Text>
              <Link href="/qui-som" style={{ ...monoLink, marginTop: 8 - 12 }}>{`${t('public.aboutMore')} →`}</Link>
            </Cell>
          </Grid>
        </Cell>
      </Grid>
    </SectionContainer>
  );
}

const fetchNextEvents = () => listUpcoming(3);

/** Next 3 items of the calendar (any kind), as rows: the full list is on /calendari. */
export function CalendarPreview() {
  const { t } = useTranslation();
  const { data: events } = useLoader(fetchNextEvents);
  return (
    // The about section above shares its paper background: an ink rule over the content column
    // separates them, as «On som» does further down.
    <SectionContainer id="calendari" testID="calendar-preview" padded="section">
      <View testID="calendar-preview-rule" style={[styles.sectionRule, styles.headRow, { marginBottom: 40 }]}>
        <Headline line1={t('public.upcomingTitle')} line2={t('public.upcomingTitleAccent')} />
        <Link href="/calendari" style={monoLink}>{`${t('public.seeCalendar')} →`}</Link>
      </View>
      {events && events.length > 0 ? (
        <View style={styles.listTop}>
          {events.map((e) => (
            <EventCard key={e.id} event={e} variant="home" />
          ))}
        </View>
      ) : (
        <View style={[styles.listTop, styles.empty]}>
          <Text style={styles.emptyText}>{t('public.calendarEmpty')}</Text>
        </View>
      )}
      <View style={styles.bottomLinks}>
        <Link href="/sortides" style={monoLink}>
          {t('public.archiveLink')}
        </Link>
      </View>
    </SectionContainer>
  );
}

/** Mustard band: come to an outing, stay in the club. */
export function JoinBand() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const member = role === 'member' || role === 'admin';
  return (
    <SectionContainer id="soci" style={{ backgroundColor: colors.mustard }} innerStyle={{ paddingVertical: 110 }}>
      <Grid gap={40} style={{ alignItems: 'flex-start' }}>
        <Cell basis={380}>
          <Headline line1={t('public.joinTitle')} line2={t('public.joinTitleAccent')} tone="mustard" size="cta" />
        </Cell>
        <Cell basis={380} style={{ gap: 24, maxWidth: 400, alignItems: 'flex-start' }}>
          <Logo size={110} style={{ transform: [{ rotate: '10deg' }] }} />
          <Text style={styles.p}>{t('public.joinText')}</Text>
          <View style={styles.ctas}>
            {member ? null : <Button label={t('public.ctaJoin')} variant="primary" onPress={() => router.push(role === 'anon' ? '/register?join=1' : '/membership')} />}
            <ButtonLink href="/calendari" label={t('public.ctaOutings')} variant="outline" />
          </View>
        </Cell>
      </Grid>
    </SectionContainer>
  );
}

/** Six static tiles of our own photos, each opening the club's Instagram (no feed API). */
export function InstagramGrid() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const size = clamp(44, 5.5, 88, width);
  return (
    <SectionContainer id="instagram" innerStyle={{ paddingTop: clamp(80, 10, 140, width) }}>
      <View style={[styles.headRow, { marginBottom: 32 }]}>
        <Text accessibilityRole="header" aria-level={2} style={{ fontFamily: fonts.serifItalic, fontSize: size, lineHeight: Math.round(size * 0.95), color: colors.ink }}>
          {t('public.instagramTitle')}
        </Text>
        <InstagramLink url={INSTAGRAM_URL} handle="cam9barris" size={32} />
      </View>
      <Grid gap={8}>
        {SITE_PHOTOS.instagram.map((src, i) => (
          <Cell key={src} basis={200}>
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={t('public.instagramTile', { n: i + 1 })}
              onPress={() => Linking.openURL(INSTAGRAM_URL)}
              style={styles.tile}
            >
              <Image source={{ uri: src }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
            </Pressable>
          </Cell>
        ))}
      </Grid>
    </SectionContainer>
  );
}

/** Masia de la Guineueta (Nou Barris), the club's home. */
const MASIA = { lat: 41.4376, lng: 2.1693 };

export function LocationSection() {
  const { t } = useTranslation();
  return (
    <SectionContainer id="on-som" padded="section">
      <Grid gap={56} style={{ borderTopWidth: 2, borderTopColor: colors.ink, paddingTop: 32 }}>
        <Cell basis={360} style={{ gap: 40, justifyContent: 'space-between' }}>
          <MonoLabel em={0.16}>{t('public.locationLabel')}</MonoLabel>
          <View style={{ gap: 20 }}>
            <Headline line1={t('public.locationTitle')} line2={t('public.locationTitleAccent')} />
            <MonoLabel size={13}>{t('public.locationCity')}</MonoLabel>
          </View>
          <ExternalLink url={MAPS_URL} style={styles.mapButton}>
            {`${t('public.openMap')} →`}
          </ExternalLink>
        </Cell>
        <Cell basis={360} style={{ minHeight: 440, backgroundColor: colors.placeholder, borderRadius: radius.media, overflow: 'hidden' }}>
          <GoogleMapEmbed target={{ pin: MASIA }} zoom={16} height={440} title={t('public.locationMap')} />
        </Cell>
      </Grid>
    </SectionContainer>
  );
}

const styles = StyleSheet.create({
  strip: { paddingVertical: 9, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
  ticker: { paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 20, rowGap: 4 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 24 },
  aboutPhoto: { width: '100%', maxWidth: 340, aspectRatio: 4 / 5, borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  p: { fontFamily: fonts.body, fontSize: 18, lineHeight: 29, color: colors.ink },
  listTop: { borderTopWidth: 2, borderTopColor: colors.ink },
  sectionRule: { borderTopWidth: 2, borderTopColor: colors.ink, paddingTop: 32 },
  empty: { borderBottomWidth: 1, borderBottomColor: colors.ink, paddingVertical: 56 },
  emptyText: { fontFamily: fonts.serifItalic, fontSize: 36, lineHeight: 42, color: colors.ink },
  bottomLinks: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginTop: 20 },
  ctas: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
  tile: { width: '100%', aspectRatio: 1, borderRadius: radius.media, overflow: 'hidden', backgroundColor: colors.placeholder },
  mapButton: {
    alignSelf: 'flex-start',
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    letterSpacing: tracking(13, 0.1),
    textTransform: 'uppercase',
    backgroundColor: colors.ink,
    color: colors.paper,
    paddingVertical: 16,
    paddingHorizontal: 24,
    borderRadius: radius.control,
    overflow: 'hidden',
  },
});
