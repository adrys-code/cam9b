import { Link, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { EventCard } from '@/events/EventCard';
import { listUpcoming } from '@/events/api';
import { useLoader } from '@/lib/useLoader';
import { clamp, colors, fonts, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { ExternalLink } from '@/ui/ExternalLink';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { Cell, Grid, SectionContainer } from '@/ui/Section';
import { Lead } from '@/ui/Text';
import { ActivityPhoto } from './ActivityPhoto';
import { ACTIVITY_PHOTOS } from './activityPhotos';
import { INSTAGRAM_URL, MAPS_URL } from './links';
import { Logo } from './Logo';
import { SITE_PHOTOS } from './sitePhotos';
import { useViewportWidth } from './useWide';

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
} as const;
// One style object (not an array) for every Link: expo-router writes web styles straight to the <a>.
const monoLinkOnInk = { ...monoLink, color: colors.mustardLight, borderBottomColor: colors.mustardLight } as const;

/** Ink strip above the header (home only). */
export function TopStrip() {
  const { t } = useTranslation();
  return (
    <SectionContainer style={{ backgroundColor: colors.ink }} innerStyle={styles.strip}>
      <MonoLabel tone="paper" size={11}>
        {t('public.stripOpen')}
      </MonoLabel>
      <MonoLabel tone="paper" size={11} style={{ opacity: 0.75 }}>
        {t('public.stripCoords')}
      </MonoLabel>
    </SectionContainer>
  );
}

/** Senderisme ✕ Trail run ✕ Escalada ✕ Material ✕ La Masia */
export function ActivityTicker() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const words = [t('public.activities.hiking'), t('public.activities.trail'), t('public.activities.climbing'), t('public.activities.gear'), t('public.tickerMasia')];
  const size = clamp(18, 2, 26, width);
  const word = { fontFamily: fonts.condensedBold, fontSize: size, lineHeight: Math.round(size * 1.15), textTransform: 'uppercase', color: colors.ink, letterSpacing: size * 0.02 } as const;
  return (
    <SectionContainer style={{ borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.ink }} innerStyle={styles.ticker}>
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
            </Cell>
            <Cell basis={260}>
              <Lead size={28} style={styles.quote}>
                {t('public.aboutOpen')}
              </Lead>
            </Cell>
          </Grid>
        </Cell>
      </Grid>
    </SectionContainer>
  );
}

export function ActivitiesBand() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const items = ['hiking', 'trail', 'climbing'] as const;
  return (
    <SectionContainer id="activitats" padded="section" style={{ backgroundColor: colors.ink }}>
      <View style={[styles.headRow, { marginBottom: clamp(40, 5, 72, width) }]}>
        <Headline line1={t('public.activitiesTitle')} line2={t('public.activitiesTitleAccent')} tone="ink" />
        <MonoLabel tone="paper" em={0.16}>
          {t('public.activitiesLabel')}
        </MonoLabel>
      </View>
      <Grid gap={clamp(16, 2, 24, width)} rowGap={40}>
        {items.map((k, i) => (
          <Cell key={k} basis={300} style={{ gap: 18 }}>
            <ActivityPhoto photo={ACTIVITY_PHOTOS[k]} label={t(`public.activities.${k}`)} number={`0${i + 1}`} />
            <Text accessibilityRole="header" aria-level={3} style={[styles.cardTitle, { fontSize: clamp(30, 2.8, 40, width) }]}>
              {t(`public.activities.${k}`)}
            </Text>
            <Text style={styles.pOnInk}>{t(`public.activities.${k}Text`)}</Text>
          </Cell>
        ))}
      </Grid>
      <Grid gap={0} style={{ marginTop: clamp(56, 7, 100, width), borderWidth: 1, borderColor: colors.paper }}>
        <Cell basis={320} style={{ padding: clamp(24, 3, 44, width), gap: 32, justifyContent: 'space-between' }}>
          <Text accessibilityRole="header" aria-level={3} style={styles.gearLabel}>
            {t('public.activities.gear')}
          </Text>
          <Lead size={clamp(30, 3, 46, width)} style={{ color: colors.paper, lineHeight: Math.round(clamp(30, 3, 46, width) * 1.1) }}>
            {t('public.activities.gearText')}
          </Lead>
          <Link href={'/material' as never} style={monoLinkOnInk}>
            {t('public.gearLink')}
          </Link>
        </Cell>
        <Cell basis={320} style={{ minHeight: 260 }}>
          <Image source={{ uri: SITE_PHOTOS.gear }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
        </Cell>
      </Grid>
    </SectionContainer>
  );
}

const fetchNextEvents = () => listUpcoming(4);

/** Next 4 items of the calendar (any kind), as rows. */
export function CalendarPreview() {
  const { t } = useTranslation();
  const { data: events } = useLoader(fetchNextEvents);
  return (
    <SectionContainer id="calendari" padded="section">
      <View style={[styles.headRow, { marginBottom: 40 }]}>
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
      <Grid gap={40} style={{ alignItems: 'flex-end' }}>
        <Cell basis={380}>
          <Headline line1={t('public.joinTitle')} line2={t('public.joinTitleAccent')} tone="mustard" size="cta" />
        </Cell>
        <Cell basis={380} style={{ gap: 24, maxWidth: 400, alignItems: 'flex-start' }}>
          <Logo size={110} style={{ transform: [{ rotate: '10deg' }] }} />
          <Text style={styles.p}>{t('public.aboutOpen')}</Text>
          <View style={styles.ctas}>
            {member ? null : <Button label={t('public.ctaJoin')} variant="primary" onPress={() => router.push(role === 'anon' ? '/register' : '/membership')} />}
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
        <ExternalLink url={INSTAGRAM_URL} style={{ ...monoLink, fontSize: 13 }}>
          @cam9barris →
        </ExternalLink>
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
        <Cell basis={360} style={{ minHeight: 440, backgroundColor: colors.placeholder }}>
          <Image source={{ uri: SITE_PHOTOS.location }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
        </Cell>
      </Grid>
    </SectionContainer>
  );
}

const styles = StyleSheet.create({
  strip: { paddingVertical: 9, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
  ticker: { paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 20, rowGap: 4 },
  headRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 24 },
  aboutPhoto: { width: '100%', maxWidth: 340, aspectRatio: 4 / 5, overflow: 'hidden', backgroundColor: colors.placeholder },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  p: { fontFamily: fonts.body, fontSize: 18, lineHeight: 29, color: colors.ink },
  pOnInk: { fontFamily: fonts.body, fontSize: 16, lineHeight: 25, color: colors.paper, maxWidth: 340 },
  quote: { borderTopWidth: 1, borderTopColor: colors.ink, paddingTop: 16 },
  cardTitle: { fontFamily: fonts.condensed, textTransform: 'uppercase', color: colors.paper, borderTopWidth: 1, borderTopColor: colors.paper, paddingTop: 16 },
  gearLabel: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: tracking(12, 0.16), textTransform: 'uppercase', color: colors.mustardLight },
  listTop: { borderTopWidth: 2, borderTopColor: colors.ink },
  empty: { borderBottomWidth: 1, borderBottomColor: colors.ink, paddingVertical: 56 },
  emptyText: { fontFamily: fonts.serifItalic, fontSize: 36, lineHeight: 42, color: colors.ink },
  bottomLinks: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16, marginTop: 20 },
  ctas: { flexDirection: 'row', gap: 12, flexWrap: 'wrap', flexShrink: 1, maxWidth: '100%' },
  tile: { width: '100%', aspectRatio: 1, overflow: 'hidden', backgroundColor: colors.placeholder },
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
    borderRadius: 2,
    overflow: 'hidden',
  },
});
