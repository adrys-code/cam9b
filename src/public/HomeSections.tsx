import { Link, router } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAuth } from '@/auth/AuthProvider';
import { usePendingRequest } from '@/membership/usePendingRequest';
import { EventCard } from '@/events/EventCard';
import { listUpcoming } from '@/events/api';
import { useLoader } from '@/lib/useLoader';
import { clamp, colors, fonts, radius, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { ExternalLink } from '@/ui/ExternalLink';
import { InstagramLink } from '@/ui/InstagramLink';
import { GoogleMapEmbed } from '@/ui/map/GoogleMapEmbed';
import { MonoLabel } from '@/ui/MonoLabel';
import { Cell, Grid, SectionContainer } from '@/ui/Section';
import { Image as ExpoImage } from 'expo-image';

import { contentPositionOf } from '@/events/coverFocus';
import { sectionPhotoUrl } from '@/sections/api';
import { EditableSection } from '@/sections/EditableSection';
import { sidePhotos } from '@/sections/model';
import { buttonsFor, DataPanel, SectionBand, SectionHeadline, SectionLabel, SectionParagraphs, SectionPhotos, textColor } from '@/sections/parts';
import { ClubFacts } from './ClubSections';
import { INSTAGRAM_URL, MAPS_URL } from './links';
import { Logo } from './Logo';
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

/** Below this width the activities no longer fit on one line. */
const TICKER_ONE_LINE = 768;

/** Escalada ✕ Alpinisme ✕ Senderisme ✕ Esquí ✕ Trail run */
export function ActivityTicker() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const words = (['climbing', 'mountaineering', 'hiking', 'ski', 'trail'] as const).map((k) => t(`public.ticker.${k}`));
  const size = clamp(18, 2, 26, width);
  const word = { fontFamily: fonts.condensedBold, fontSize: size, lineHeight: Math.round(size * 1.15), textTransform: 'uppercase', color: colors.ink, letterSpacing: size * 0.02 } as const;
  const line = (list: string[]) =>
    list.flatMap((w, i) => [
      ...(i > 0 ? [<Text key={`x${w}`} style={{ ...word, color: colors.mustardText }} aria-hidden>✕</Text>] : []),
      <Text key={w} style={word}>
        {w}
      </Text>,
    ]);
  const frame = { borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.ink };
  // Phones: a free wrap left rows ragged and ending on a ✕, so the words go in two centred rows.
  if (width > 0 && width < TICKER_ONE_LINE) {
    return (
      <SectionContainer testID="activity-ticker" style={frame} innerStyle={styles.tickerRows}>
        {[words.slice(0, 3), words.slice(3)].map((row, i) => (
          <View key={i} testID="activity-ticker-row" style={styles.tickerRow}>
            {line(row)}
          </View>
        ))}
      </SectionContainer>
    );
  }
  return (
    <SectionContainer testID="activity-ticker" style={frame} innerStyle={styles.ticker}>
      {line(words)}
    </SectionContainer>
  );
}

/** «(01) Qui som» (editable section `portada/qui-som`): label + photo, then the headline and text. */
export function AboutSection() {
  const { t } = useTranslation();
  return (
    <EditableSection address="portada/qui-som">
      {(c) => {
        const text = (
          <Grid gap={32} style={{ maxWidth: 860 }}>
            <Cell basis={260} style={{ gap: 16 }}>
              <SectionParagraphs c={c} style={styles.p} />
              <Link href="/qui-som" style={{ ...monoLink, color: textColor(c.tone), borderBottomColor: textColor(c.tone), marginTop: 8 - 12 }}>{`${t('public.aboutMore')} →`}</Link>
            </Cell>
          </Grid>
        );
        const facts = <ClubFacts tone={c.tone} />;
        return (
          <SectionBand c={c} id="qui-som" padded="section">
            {sidePhotos(c).length > 0 ? (
              <Grid gap={56} rowGap={32} style={{ alignItems: 'flex-start' }}>
                <Cell basis={300} style={{ gap: 28 }}>
                  <SectionLabel c={c} />
                  <SectionPhotos c={c} aspect={4 / 5} style={{ maxWidth: 340 }} />
                </Cell>
                <Cell basis={300} span={2} style={{ gap: 44 }}>
                  <SectionHeadline c={c} />
                  {text}
                  {facts}
                </Cell>
              </Grid>
            ) : (
              <View style={{ gap: 28 }}>
                <SectionLabel c={c} />
                <View style={{ gap: 44 }}>
                  <SectionHeadline c={c} />
                  {text}
                  {facts}
                </View>
              </View>
            )}
          </SectionBand>
        );
      }}
    </EditableSection>
  );
}

const fetchNextEvents = () => listUpcoming(3);

/**
 * Next 3 items of the calendar (any kind), as rows: the full list is on /calendari. Editable
 * section `portada/calendari`: only the wrapper; the rows come from the calendar.
 */
export function CalendarPreview() {
  const { t } = useTranslation();
  const { data: events } = useLoader(fetchNextEvents);
  return (
    <EditableSection address="portada/calendari">
      {(c) => {
        const ink = textColor(c.tone);
        const link = { ...monoLink, color: ink, borderBottomColor: ink };
        const plain = !c.label && c.paragraphs.length === 0;
        return (
          // The about section above shares its paper background: an ink rule over the content column
          // separates them, as «On som» does further down.
          <SectionBand c={c} id="calendari" testID="calendar-preview" padded="section">
            <View testID="calendar-preview-rule" style={[styles.sectionRule, styles.headRow, { marginBottom: 40, borderTopColor: ink }]}>
              {plain ? (
                <SectionHeadline c={c} />
              ) : (
                <View style={styles.headText}>
                  <SectionLabel c={c} />
                  <SectionHeadline c={c} />
                  <SectionParagraphs c={c} style={styles.p} />
                </View>
              )}
              <SectionPhotos c={c} style={{ maxWidth: 420 }} />
              <Link href="/calendari" style={link}>{`${t('public.seeCalendar')} →`}</Link>
            </View>
            <DataPanel c={c}>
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
            </DataPanel>
            <View style={styles.bottomLinks}>
              <Link href="/sortides" style={link}>
                {t('public.archiveLink')}
              </Link>
            </View>
          </SectionBand>
        );
      }}
    </EditableSection>
  );
}

/** Mustard band (editable section `portada/vine`): come to an outing, stay in the club. */
export function JoinBand() {
  const { t } = useTranslation();
  const { role } = useAuth();
  const member = role === 'member' || role === 'admin';
  const requestSent = usePendingRequest();
  return (
    <EditableSection address="portada/vine">
      {(c) => {
        const [main, second] = buttonsFor(c.tone);
        return (
          <SectionBand c={c} id="soci" innerStyle={{ paddingVertical: 110 }}>
            <Grid gap={40} style={{ alignItems: 'flex-start' }}>
              <Cell basis={380} style={{ gap: 24 }}>
                <SectionLabel c={c} />
                <SectionHeadline c={c} size="cta" />
              </Cell>
              <Cell basis={380} style={{ gap: 24, maxWidth: 400, alignItems: 'flex-start' }}>
                {sidePhotos(c).length > 0 ? (
                  <SectionPhotos c={c} />
                ) : (
                  <Logo size={110} onDark={c.tone === 'ink'} style={{ transform: [{ rotate: '10deg' }] }} />
                )}
                <SectionParagraphs c={c} style={styles.p} />
                <View style={styles.ctas}>
                  {member || requestSent ? null : <Button label={t('public.ctaJoin')} variant={main} onPress={() => router.push(role === 'anon' ? '/register?join=1' : '/membership')} />}
                  <ButtonLink href="/calendari" label={t('public.ctaOutings')} variant={second} />
                </View>
              </Cell>
            </Grid>
          </SectionBand>
        );
      }}
    </EditableSection>
  );
}

/**
 * Six tiles of our own photos, each opening the club's Instagram (no feed API). Editable section
 * `portada/xarxes`: the tiles are its photos (up to six, each on its focal point), and the heading
 * is the serif accent alone until a title is written.
 */
export function InstagramGrid() {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const size = clamp(44, 5.5, 88, width);
  const pad = clamp(80, 10, 140, width);
  return (
    <EditableSection address="portada/xarxes">
      {(c) => (
        <SectionBand c={c} id="instagram" innerStyle={{ paddingTop: pad, ...(c.bg === 'paper' ? null : { paddingBottom: pad }) }}>
          <View style={[styles.headRow, { marginBottom: 32 }]}>
            <View style={styles.headText}>
              <SectionLabel c={c} />
              {c.title ? (
                <SectionHeadline c={c} />
              ) : c.accent ? (
                <Text accessibilityRole="header" aria-level={2} style={{ fontFamily: fonts.serifItalic, fontSize: size, lineHeight: Math.round(size * 0.95), color: textColor(c.tone) }}>
                  {c.accent}
                </Text>
              ) : null}
              <SectionParagraphs c={c} style={styles.p} />
            </View>
            <InstagramLink url={INSTAGRAM_URL} handle="cam9barris" size={32} />
          </View>
          <Grid gap={8}>
            {c.photos.map((photo, i) => (
              <Cell key={photo.path} basis={200}>
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={t('public.instagramTile', { n: i + 1 })}
                  onPress={() => Linking.openURL(INSTAGRAM_URL)}
                  style={styles.tile}
                >
                  <ExpoImage
                    testID="instagram-photo"
                    source={{ uri: sectionPhotoUrl(photo.path) }}
                    style={styles.fill}
                    contentFit="cover"
                    contentPosition={contentPositionOf(photo)}
                    accessibilityIgnoresInvertColors
                  />
                </Pressable>
              </Cell>
            ))}
          </Grid>
        </SectionBand>
      )}
    </EditableSection>
  );
}

/** Masia de la Guineueta (Nou Barris), the club's home. */
const MASIA = { lat: 41.4376, lng: 2.1693 };

/**
 * «On som» (editable section `portada/on-som`, the last one above the footer): the text, the
 * "Obrir el mapa" button and the map. Two columns put the map beside the text, one under it; the
 * map itself is automatic. The text is the mono address line.
 */
export function LocationSection() {
  const { t } = useTranslation();
  return (
    <EditableSection address="portada/on-som" last>
      {(c) => {
        const onInk = c.tone === 'ink';
        const map = <GoogleMapEmbed target={{ pin: MASIA }} zoom={16} height={440} title={t('public.locationMap')} />;
        return (
          <SectionBand c={c} id="on-som" padded="section">
            <Grid gap={56} style={{ borderTopWidth: 2, borderTopColor: textColor(c.tone), paddingTop: 32 }}>
              <Cell basis={360} style={{ gap: 40, justifyContent: 'space-between' }}>
                <SectionLabel c={c} />
                <View style={{ gap: 20 }}>
                  <SectionHeadline c={c} />
                  {c.paragraphs.map((p, i) => (
                    <MonoLabel key={i} size={13} tone={onInk ? 'paper' : 'ink'}>
                      {p}
                    </MonoLabel>
                  ))}
                </View>
                <ExternalLink url={MAPS_URL} style={onInk ? { ...styles.mapButton, backgroundColor: colors.paper, color: colors.ink } : styles.mapButton}>
                  {`${t('public.openMap')} →`}
                </ExternalLink>
              </Cell>
              {c.cols === 2 ? (
                <Cell basis={360} style={styles.mapCell}>
                  {map}
                </Cell>
              ) : null}
            </Grid>
            {c.cols === 1 ? <View style={[styles.mapCell, { marginTop: 40 }]}>{map}</View> : null}
          </SectionBand>
        );
      }}
    </EditableSection>
  );
}

const styles = StyleSheet.create({
  strip: { paddingVertical: 9, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
  ticker: { paddingVertical: 16, flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', columnGap: 20, rowGap: 4 },
  tickerRows: { paddingVertical: 14, gap: 4 },
  tickerRow: { flexDirection: 'row', justifyContent: 'center', flexWrap: 'wrap', columnGap: 14 },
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
  headText: { gap: 16, flexShrink: 1, minWidth: 0 },
  mapCell: { minHeight: 440, backgroundColor: colors.placeholder, borderRadius: radius.media, overflow: 'hidden' },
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
