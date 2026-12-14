import { Link } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

import { EventCard } from '@/events/EventCard';
import { listUpcoming } from '@/events/api';
import { useLoader } from '@/lib/useLoader';
import { colors, fonts, radius } from '@/theme/tokens';
import { ExternalLink } from '@/ui/ExternalLink';
import { ActivityCarousel } from './ActivityCarousel';
import { ACTIVITY_PHOTOS } from './activityPhotos';
import { INSTAGRAM_URL, MAPS_URL } from './links';
import { Section } from './Section';
import { useWide } from './useWide';

function Heading({ children, size = 40, color = colors.body }: { children: string; size?: number; color?: string }) {
  return (
    <Text accessibilityRole="header" aria-level={2} style={{ fontFamily: fonts.heading, fontSize: size, lineHeight: size * 1.15, color }}>
      {children}
    </Text>
  );
}

export function AboutSection() {
  const { t } = useTranslation();
  const wide = useWide();
  return (
    <Section id="qui-som" style={{ paddingVertical: wide ? 80 : 48 }} innerStyle={{ flexDirection: wide ? 'row' : 'column', gap: 48, alignItems: 'center' }}>
      <View style={{ flex: wide ? 1 : undefined, gap: 16 }}>
        <Heading size={15} color={colors.accentText}>{t('public.aboutEyebrow')}</Heading>
        <Text style={styles.h2}>{t('public.aboutTitle')}</Text>
        <Text style={styles.p}>{t('public.aboutText')}</Text>
        <Text style={styles.p}>{t('public.aboutOpen')}</Text>
      </View>
      <View style={[styles.aboutArt, { flex: wide ? 1 : undefined, width: wide ? undefined : '100%' }]}>
        <Image source={require('../../assets/logo.png')} style={styles.aboutLogo} accessibilityIgnoresInvertColors />
      </View>
    </Section>
  );
}

const icons = {
  hiking: <Path d="M3 20l6-11 4 7 3-4 5 8z" />,
  trail: <Path d="M13 3l-7 11h6l-1 7 7-11h-6z" />,
  climbing: (
    <>
      <Rect x={7} y={2} width={10} height={20} rx={5} />
      <Path d="M12 6v8" />
    </>
  ),
  gear: (
    <>
      <Path d="M6 8a6 6 0 0 1 12 0v12H6z" />
      <Path d="M9 4V2h6v2" />
      <Path d="M6 13h12" />
    </>
  ),
};

export function ActivitiesBand() {
  const { t } = useTranslation();
  const wide = useWide();
  const items = ['hiking', 'trail', 'climbing', 'gear'] as const;
  return (
    <Section id="activitats" style={{ backgroundColor: colors.primary, paddingVertical: 56 }} innerStyle={{ flexDirection: wide ? 'row' : 'column', gap: 32 }}>
      {items.map((k) => (
        <View key={k} style={{ flex: wide ? 1 : undefined, gap: 8 }}>
          {ACTIVITY_PHOTOS[k].length > 0 ? (
            <ActivityCarousel photos={ACTIVITY_PHOTOS[k]} label={t(`public.activities.${k}`)} />
          ) : (
            <Svg width={36} height={36} viewBox="0 0 24 24" fill="none" stroke={colors.accent} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
              {icons[k]}
            </Svg>
          )}
          <Heading size={24} color={colors.onPrimary}>{t(`public.activities.${k}`)}</Heading>
          <Text style={[styles.p, { color: colors.mutedOnPrimary }]}>{t(`public.activities.${k}Text`)}</Text>
        </View>
      ))}
    </Section>
  );
}

const fetchNextEvents = () => listUpcoming(3);

export function CalendarPreview() {
  const { t } = useTranslation();
  const { data: events } = useLoader(fetchNextEvents);
  return (
    <Section id="calendari" style={{ paddingVertical: 72 }} innerStyle={{ gap: 24 }}>
      <Heading size={36}>{t('events.calendar.title')}</Heading>
      {events && events.length > 0 ? (
        <View style={{ gap: 16 }}>
          {events.map((e) => (
            <EventCard key={e.id} event={e} />
          ))}
        </View>
      ) : (
        <View style={styles.empty}>
          <Text style={styles.p}>{t('public.calendarEmpty')}</Text>
        </View>
      )}
      <Link href="/calendari" style={styles.seeAll}>{`${t('public.seeCalendar')} →`}</Link>
    </Section>
  );
}

export function LocationSection() {
  const { t } = useTranslation();
  return (
    <Section id="on-som" style={{ paddingBottom: 72 }}>
      <View style={styles.locationCard}>
        <Heading size={32} color={colors.onPrimary}>{t('nav.location')}</Heading>
        <Text style={[styles.p, styles.locationName]}>{t('public.locationName')}</Text>
        <Text style={[styles.p, { color: colors.mutedOnPrimary }]}>{t('public.locationCity')}</Text>
        <ExternalLink url={MAPS_URL} style={styles.mapLink}>{`${t('public.openMap')} →`}</ExternalLink>
      </View>
    </Section>
  );
}

export function PublicFooter() {
  const { t } = useTranslation();
  return (
    <Section style={{ paddingBottom: 40 }} innerStyle={{ flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
      <Text style={styles.footer}>{`CAM 9B · ${t('common.clubName')}`}</Text>
      <View style={{ flexDirection: 'row', gap: 16 }}>
        <Link href="/privacitat" style={styles.footerLink}>{t('public.privacyLink')}</Link>
        <ExternalLink url={INSTAGRAM_URL} style={[styles.footer, { color: colors.primary }]}>@cam9barris</ExternalLink>
      </View>
    </Section>
  );
}

const styles = StyleSheet.create({
  h2: { fontFamily: fonts.heading, fontSize: 40, lineHeight: 46, color: colors.body },
  p: { fontFamily: fonts.body, fontSize: 18, lineHeight: 29, color: colors.sub },
  aboutArt: { aspectRatio: 4 / 3, borderRadius: radius.lg, backgroundColor: colors.tint, alignItems: 'center', justifyContent: 'center' },
  aboutLogo: { width: '45%', height: '60%', resizeMode: 'contain' },
  seeAll: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.primary },
  empty: { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: radius.md, padding: 32 },
  locationCard: { backgroundColor: colors.primary, borderRadius: radius.lg, padding: 32, gap: 6 },
  locationName: { fontFamily: fonts.bodySemiBold, fontSize: 20, color: colors.onPrimary, marginTop: 8 },
  mapLink: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.accent, marginTop: 12 },
  footer: { fontFamily: fonts.body, fontSize: 14, color: colors.sub },
  // One style object, not an array: expo-router's Link writes web styles straight to the <a>.
  footerLink: { fontFamily: fonts.body, fontSize: 14, color: colors.primary },
});
