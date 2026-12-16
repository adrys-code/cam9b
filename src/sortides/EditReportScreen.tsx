import { router, useLocalSearchParams, type Href } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/auth/AuthProvider';
import { getEvent, listParticipants } from '@/events/api';
import { cleanTrackUrls, trackDrafts, type EventTrack } from '@/events/track';
import { listTracks, saveTracks } from '@/events/trackApi';
import { trackUrlsOf } from '@/events/TrackSection';
import type { EventRow } from '@/events/types';
import { useLoader } from '@/lib/useLoader';
import { focusFor, sameFocus } from '@/events/coverFocus';
import { getReport, listAttendees, renameEvent, saveReport, setEventCoverFocus, setEventTrackUrls, type ReportInput } from '@/sortides/api';
import { effectivePlaceValue, eventPlaceValue, samePlace, type PlaceText } from '@/sortides/places';
import { ReportForm, type AttendeeCandidate } from '@/sortides/ReportForm';
import { canHaveReport, reportEditHref, reportHref, reportSection, type ReportSection } from '@/sortides/routes';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';

type Loaded =
  | { kind: 'notFound' }
  | { kind: 'notAllowed' }
  | { kind: 'ok'; event: EventRow; eventPlace: PlaceText; initial: ReportInput; tracks: EventTrack[]; candidates: AttendeeCandidate[] };

async function load(id: string, userId: string, isAdmin: boolean): Promise<Loaded> {
  const event = await getEvent(id);
  if (!event) return { kind: 'notFound' };
  if (!isAdmin && event.created_by !== userId) return { kind: 'notAllowed' };
  const [report, participants, attendees, tracks] = await Promise.all([
    getReport(id),
    listParticipants(id).catch(() => []),
    listAttendees(id).catch(() => []),
    listTracks(id),
  ]);
  // Default "who went": the accepted sign-ups (or "going" for events/meetings).
  const accepted = participants.filter((p) => p.status === 'accepted' || p.status === 'going');
  const candidates: AttendeeCandidate[] = accepted.map((p) => ({ user_id: p.user_id, full_name: p.full_name }));
  // Keep people already in the report even if they are no longer accepted participants.
  for (const a of attendees) {
    if (!candidates.some((c) => c.user_id === a.user_id)) candidates.push({ user_id: a.user_id, full_name: a.full_name });
  }
  const saved = report?.attendee_ids ?? [];
  return {
    kind: 'ok',
    event,
    eventPlace: eventPlaceValue(event),
    candidates,
    tracks,
    initial: {
      title: event.title,
      body: report?.body ?? '',
      // The outing's links (the same list as its editor), as the page shows them.
      trackUrls: trackUrlsOf(event, report?.wikiloc_url),
      tracks: trackDrafts(tracks),
      albumUrl: report?.album_url ?? null,
      photos: report?.photos ?? [],
      attendeeIds: saved.length ? saved : accepted.map((p) => p.user_id),
      guests: report?.guests ?? '',
      coverFocus: focusFor(event.cover_focus, report?.photos?.[0]),
      // The crònica's own place, else the outing's.
      place: effectivePlaceValue(event, report),
    },
  };
}

/** The crònica editor at /sortides/<id>/edit or /esdeveniments/<id>/edit (`section`, see ReportScreen). */
export function EditReportScreen({ section }: { section: ReportSection }) {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { role, session, loading } = useAuth();
  const userId = session?.user.id ?? null;
  const isAdmin = role === 'admin';

  const fetcher = useCallback(
    (): Promise<Loaded | null> => (userId ? load(id, userId, isAdmin) : Promise.resolve(null)),
    [id, userId, isAdmin],
  );
  const { data } = useLoader(fetcher);

  // Same single URL as the crònica page: an editor opened from the other section moves, and a
  // meeting (minutes, never a crònica) goes to its event page.
  const type = data?.kind === 'ok' ? data.event.type : undefined;
  useEffect(() => {
    if (type && (!canHaveReport(type) || reportSection(type) !== section)) router.replace(reportEditHref(id, type) as Href);
  }, [type, section, id]);

  if (loading || (userId && data === undefined)) {
    return (
      <Screen>
        <Body>{t('common.loading')}</Body>
      </Screen>
    );
  }
  if (!userId || !data || data.kind === 'notAllowed') {
    return (
      <Screen>
        <Notice tone="error">{t('sortides.notAllowed')}</Notice>
      </Screen>
    );
  }
  if (data.kind === 'notFound') {
    return (
      <Screen>
        <Notice tone="error">{t('sortides.notFound')}</Notice>
      </Screen>
    );
  }

  return (
    <Screen maxWidth={760}>
      <Title>{t('sortides.editTitle')}</Title>
      <ReportForm
        userId={userId}
        initial={data.initial}
        eventPlace={data.eventPlace}
        candidates={data.candidates}
        onSubmit={async (input) => {
          if (input.title.trim() !== data.event.title) await renameEvent(data.event.id, input.title);
          // The crònica keeps inheriting the outing's place (null) unless it was changed.
          const place = input.place && !samePlace(input.place, data.eventPlace) ? input.place : null;
          await saveReport(data.event.id, { ...input, place });
          // The links and GPX tracks are the outing's: the event page shows the same ones.
          const links = cleanTrackUrls(input.trackUrls);
          if (links.join('\n') !== cleanTrackUrls(data.initial.trackUrls).join('\n')) await setEventTrackUrls(data.event.id, links);
          if (input.tracks) await saveTracks(data.event.id, input.tracks, data.tracks);
          // The header photo's point, tied to that photo; only written when it changed.
          const first = input.photos[0];
          const point = input.coverFocus ?? null;
          if (first && !sameFocus(point, focusFor(data.event.cover_focus, first))) {
            await setEventCoverFocus(data.event.id, point ? { path: first, ...point } : null);
          }
          router.replace(reportHref(data.event.id, data.event.type) as Href);
        }}
      />
    </Screen>
  );
}
