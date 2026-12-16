import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';

import { hasRole, useAuth } from '@/auth/AuthProvider';
import { getEvent, getOrganizer } from '@/events/api';
import { dayParts } from '@/events/dates';
import { OrganizerCard } from '@/events/OrganizerCard';
import { PlaceFact } from '@/events/PlaceFact';
import { buildReportShareMessage, reportUrl } from '@/events/share';
import { outingStats, splitTitle } from '@/events/presentation';
import { pinOf, placeOfRow } from '@/events/places';
import { hasRouteSection, RouteSection } from '@/events/RouteSection';
import { listTracks } from '@/events/trackApi';
import { hasTrackSection, TrackSection, trackUrlsOf } from '@/events/TrackSection';
import { isOuting } from '@/events/types';
import { focusFor } from '@/events/coverFocus';
import { env } from '@/lib/env';
import { useLoader } from '@/lib/useLoader';
import { useViewportWidth } from '@/public/useWide';
import { getReport, listAttendees, listReports, type Attendee } from '@/sortides/api';
import { photoUrl } from '@/sortides/photos';
import { effectivePlaceValue } from '@/sortides/places';
import { ReportCard } from '@/sortides/ReportCard';
import { canHaveReport, reportEditHref, reportHref, reportSection, type ReportSection } from '@/sortides/routes';
import { clamp, colors, fonts, radius, space, tracking } from '@/theme/tokens';
import { PhotoLightbox } from '@/ui/PhotoLightbox';
import { BackLink } from '@/ui/BackLink';
import { Button } from '@/ui/Button';
import { ButtonLink } from '@/ui/ButtonLink';
import { Chip } from '@/ui/Chip';
import { Aside, AsideSection, Block, DetailBody, Fact } from '@/ui/Detail';
import { ExternalLink } from '@/ui/ExternalLink';
import { Headline } from '@/ui/Headline';
import { MonoLabel } from '@/ui/MonoLabel';
import { PageHero } from '@/ui/PageTop';
import { Page } from '@/ui/Screen';
import { ShareButton } from '@/ui/ShareButton';
import { Cell, Grid, PhotoCardCell, SectionContainer } from '@/ui/Section';
import { StatsStrip } from '@/ui/StatsStrip';
import { Lead } from '@/ui/Text';

const noAttendees = (): Promise<Attendee[]> => Promise.resolve([]);

const linkButton = (filled: boolean) =>
  ({
    textAlign: 'center',
    fontFamily: fonts.monoMedium,
    fontSize: 13,
    letterSpacing: tracking(13, 0.1),
    textTransform: 'uppercase',
    paddingVertical: 16,
    paddingHorizontal: 20,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: radius.control,
    backgroundColor: filled ? colors.ink : 'transparent',
    color: filled ? colors.paper : colors.ink,
    overflow: 'hidden',
  }) as const;

/**
 * The crònica of a past outing (/sortides/<id>) or club event (/esdeveniments/<id>) — hero, stats,
 * crònica, gallery, aside. `section` is the route it was opened from: once the crònica loads, a
 * link to the other section (old shared /sortides/<event> links) is replaced by the right URL.
 */
export function ReportScreen({ section }: { section: ReportSection }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const width = useViewportWidth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { role, session } = useAuth();
  const member = hasRole(role, 'member');
  const [enlarged, setEnlarged] = useState<string | null>(null);

  // The outing's GPX tracks come with the crònica, so its blocks are numbered once, in place.
  const fetchReport = useCallback(async () => {
    const [found, tracks] = await Promise.all([getReport(id), listTracks(id).catch(() => [])]);
    return found ? { ...found, tracks } : found;
  }, [id]);
  const { data: report } = useLoader(fetchReport);
  // Names of who went are for members only (the database also returns no rows to anyone else).
  const fetchAttendees = useCallback(() => (member ? listAttendees(id) : noAttendees()), [id, member]);
  const { data: attendees } = useLoader(fetchAttendees);
  // Who organized it, members only, like on the event page; not knowing never blocks the crònica.
  const signedIn = !!session;
  const fetchOrganizer = useCallback(() => (member && signedIn ? getOrganizer(id).catch(() => null) : Promise.resolve(null)), [id, member, signedIn]);
  const { data: organizedBy } = useLoader(fetchOrganizer);
  const outing = report ? isOuting(report.event.type) : true;
  const fetchMore = useCallback(() => listReports({ kind: outing ? 'outings' : 'events', limit: 4 }), [outing]);
  const { data: more } = useLoader(fetchMore);

  const back = outing ? { href: '/sortides', label: t('sortides.title') } : { href: '/esdeveniments', label: t('nav.events') };

  // No crònica: still find out whether the id is a meeting, which never has one (see below).
  const fetchMissing = useCallback(() => (report === null ? getEvent(id).catch(() => null) : Promise.resolve(null)), [report, id]);
  const { data: missing } = useLoader(fetchMissing);

  // Each crònica has one URL: send a link from the other section to it. A meeting has minutes,
  // never a crònica: its event page (reportHref gives /events/<id>).
  const type = report?.event.type ?? (missing?.type === 'meeting' ? missing.type : undefined);
  useEffect(() => {
    if (type && (!canHaveReport(type) || reportSection(type) !== section)) router.replace(reportHref(id, type) as Href);
  }, [type, section, id]);

  if (report === undefined || report === null) {
    return (
      <Page>
        <SectionContainer innerStyle={{ paddingVertical: 72, gap: space.lg }}>
          {report === null ? (
            <>
              <Lead>{t(section === 'sortides' ? 'sortides.notFound' : 'esdeveniments.notFound')}</Lead>
              {section === 'sortides' ? (
                <BackLink href="/sortides" label={t('sortides.title')} tone="paper" />
              ) : (
                <BackLink href="/esdeveniments" label={t('nav.events')} tone="paper" />
              )}
            </>
          ) : (
            <MonoLabel tone="muted">{t('common.loading')}</MonoLabel>
          )}
        </SectionContainer>
      </Page>
    );
  }

  const { event } = report;
  const organizer = role === 'admin' || (!!session && event.created_by === session.user.id);
  const photos = report.photos.map(photoUrl);
  const heroImage = photos[0] ?? null;
  const [titleA, titleB] = splitTitle(event.title);
  const d = dayParts(event.starts_at, lang);
  // The crònica's own place when it has one, else the outing's (the calendar page keeps the outing's).
  const place = effectivePlaceValue(event, report);
  // "Com arribar": from the outing's meeting point to that same effective place.
  const meetingPin = pinOf(placeOfRow(event, 'meetingPoint'));
  const placePin = pinOf(place);
  const activity = event.discipline ? t(`events.page.disciplines.${event.discipline}`, { defaultValue: event.discipline }) : t(`events.types.${event.type}`);
  const others = (more ?? []).filter((r) => r.eventId !== event.id).slice(0, 3);
  const shareContent = {
    title: event.title.trim(),
    text: buildReportShareMessage(report, lang, env.siteUrl),
    url: reportUrl(env.siteUrl, event.id, event.type),
  };
  const n = (i: number) => `(0${i})`;
  let block = 0;

  return (
    <Page>
      <PageHero
        image={heroImage}
        focus={focusFor(event.cover_focus, report.photos[0])}
        title={{ line1: titleA, line2: titleB || undefined }}
        top={
          <View style={styles.heroTop}>
            <BackLink href={back.href} label={back.label} />
            {place.text.trim() ? <MonoLabel tone="paper">{place.text.trim()}</MonoLabel> : null}
          </View>
        }
        eyebrow={
          <View style={styles.chips}>
            <Chip label={activity} kind="mustard" size="md" />
            <Chip label={t(outing ? 'sortides.done' : 'esdeveniments.done')} kind="outlineLight" size="md" />
          </View>
        }
      />
      <StatsStrip stats={outingStats(event, lang, t)} />

      <DetailBody
        main={
          <>
            {report.body ? (
              <Block label={`${n(++block)} ${t('sortides.body')}`}>
                <Lead size={clamp(26, 2.6, 38, width)}>{report.body}</Lead>
              </Block>
            ) : null}
            {photos.length ? (
              <Block id="galeria" label={`${n(++block)} ${t('sortides.gallery')}`}>
                <Grid gap={8}>
                  {photos.map((p, i) => (
                    <Cell key={p} basis={220} style={{ maxWidth: GALLERY_PHOTO_MAX }}>
                      <Pressable accessibilityRole="imagebutton" accessibilityLabel={t('sortides.photo', { n: i + 1 })} onPress={() => setEnlarged(p)} style={styles.photo}>
                        <Image source={{ uri: p }} style={styles.fill} resizeMode="cover" accessibilityIgnoresInvertColors />
                      </Pressable>
                    </Cell>
                  ))}
                </Grid>
              </Block>
            ) : null}
            {hasRouteSection(meetingPin, placePin) ? (
              <RouteSection label={`${n(++block)} ${t('events.route.title')}`} from={meetingPin!} to={placePin!} />
            ) : null}
            {hasTrackSection(report.tracks, trackUrlsOf(event, report.wikiloc_url)) ? (
              <TrackSection label={`${n(++block)} ${t('events.track.title')}`} tracks={report.tracks} trackUrls={trackUrlsOf(event, report.wikiloc_url)} />
            ) : null}
            {member ? (
              <Block label={`${n(++block)} ${t('sortides.attendees')}`}>
                <View style={styles.names}>
                  {attendees?.map((a) => (
                    <Text key={a.user_id} style={styles.name}>
                      {a.full_name}
                    </Text>
                  ))}
                </View>
                {report.guests ? <Text style={styles.p}>{t('sortides.guests', { guests: report.guests })}</Text> : null}
              </Block>
            ) : null}
          </>
        }
        aside={
          <Aside>
            {organizedBy ? <OrganizerCard name={organizedBy.full_name} avatarPath={organizedBy.avatar_path} /> : null}
            <AsideSection style={{ gap: 6 }}>
              <MonoLabel size={11} tone="muted">
                {d.weekday}
              </MonoLabel>
              <Text style={styles.dateLine}>{`${d.day} ${d.monthName} ${d.year}`}</Text>
              <View style={styles.share}>
                <ShareButton content={shareContent} />
              </View>
            </AsideSection>
            {member && attendees && attendees.length > 0 ? <Fact label={t('sortides.participants')} value={String(attendees.length)} /> : null}
            <PlaceFact label={t(outing ? 'events.page.destination' : 'events.page.location')} place={place} missingPinHint={organizer ? t('place.noPinHint') : undefined} />
            {event.guide?.trim() ? <Fact label={t('events.page.guide')} value={event.guide.trim()} /> : null}
            <AsideSection last>
              {report.album_url ? (
                <ExternalLink url={report.album_url} style={linkButton(true)}>
                  {t('sortides.album')}
                </ExternalLink>
              ) : null}
              {/* Forward, not back: after a crònica, what's coming next (the archive link is below). */}
              <ButtonLink href="/calendari" label={outing ? t('public.ctaOutings') : t('public.seeCalendar')} variant="outline" block />
              {/* The calendar event behind the crònica (dates, destination pin...): its page is never linked once past. */}
              {organizer ? <Button label={t('sortides.editCalendarEvent')} variant="ghost" onPress={() => router.push(`/events/${event.id}/edit` as Href)} /> : null}
              {organizer ? <Button label={t('sortides.edit')} variant="ghost" onPress={() => router.push(reportEditHref(event.id, event.type) as Href)} /> : null}
            </AsideSection>
          </Aside>
        }
      />

      {others.length > 0 ? (
        <SectionContainer rule innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: 32 }}>
          <View style={styles.moreHead}>
            <Headline line1={t(outing ? 'sortides.moreTitle' : 'esdeveniments.moreTitle')} line2={t(outing ? 'sortides.moreTitleAccent' : 'esdeveniments.moreTitleAccent')} size="band" />
            <BackLink href={back.href} label={t('sortides.seeAll')} tone="paper" />
          </View>
          <Grid gap={clamp(16, 2, 24, width)} rowGap={32}>
            {others.map((r) => (
              <PhotoCardCell key={r.eventId}>
                <ReportCard report={r} aspect={4 / 3} titleSize={28} />
              </PhotoCardCell>
            ))}
          </Grid>
        </SectionContainer>
      ) : null}

      <PhotoLightbox uri={enlarged} onClose={() => setEnlarged(null)} />
    </Page>
  );
}

/** Widest a gallery photo gets: a crònica with one or two photos keeps them photo-sized, not column-wide. */
const GALLERY_PHOTO_MAX = 360;

const styles = StyleSheet.create({
  heroTop: { flexDirection: 'row', justifyContent: 'space-between', flexWrap: 'wrap', gap: 16 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { width: '100%', aspectRatio: 4 / 5, backgroundColor: colors.placeholder, borderRadius: radius.media, overflow: 'hidden' },
  fill: { position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' },
  names: { borderTopWidth: 2, borderTopColor: colors.ink },
  name: { fontFamily: fonts.body, fontSize: 18, lineHeight: 26, color: colors.ink, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.hairline },
  p: { fontFamily: fonts.body, fontSize: 17, lineHeight: 27, color: colors.ink },
  dateLine: { fontFamily: fonts.serif, fontSize: 34, lineHeight: 36, color: colors.ink },
  share: { paddingTop: space.sm },
  moreHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: 24 },
});
