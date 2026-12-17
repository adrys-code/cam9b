import { router, useLocalSearchParams } from 'expo-router';
import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth, type Role } from '@/auth/AuthProvider';
import { availableActions } from '@/events/actions';
import { EventError, getEvent, getOrganizer, getWhatsappLink, listUpcoming } from '@/events/api';
import { isPast } from '@/events/dates';
import { EventActions } from '@/events/EventActions';
import { GatheringDetail, OutingDetail } from '@/events/EventLayouts';
import { useGearLending } from '@/events/gearLending';
import { googleCalendarUrl } from '@/events/googleCalendar';
import { buildIcs, downloadIcs, icsFileName } from '@/events/ics';
import { minutesUrl } from '@/events/minutes';
import { MinutesSection } from '@/events/MinutesSection';
import { OrganizerCard } from '@/events/OrganizerCard';
import { eventPhotoUrl } from '@/events/photo';
import { buildShareMessage, eventUrl } from '@/events/share';
import { listTracks, type EventTrack } from '@/events/trackApi';
import { canHaveReport, isOuting, type EventRow, type Organizer } from '@/events/types';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { useLoader } from '@/lib/useLoader';
import { Button } from '@/ui/Button';
import { Page, Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';

type Loaded =
  | { event: null }
  | { event: undefined; errorKey: string }
  | {
      event: EventRow;
      past: boolean;
      whatsappUrl: string | null;
      hasReport: boolean;
      wikilocUrl: string | null;
      /** GPX tracks of an outing (event_tracks), loaded before render so the blocks number right. */
      tracks: EventTrack[];
      /** Members only: the "Organitza" card. */
      organizer: Organizer | null;
      minutesFileUrl: string | null;
      /** The body photo (signed URL), under the description; null without one. */
      photoUrl: string | null;
    };

/** The crònica of an outing or club event, if any (outing_reports is readable by whoever sees the event): its Wikiloc link for "Track". */
async function findReport(id: string): Promise<{ wikiloc_url: string | null } | null> {
  const { data } = await supabase.from('outing_reports').select('event_id, wikiloc_url').eq('event_id', id).maybeSingle();
  return data ? { wikiloc_url: (data as { wikiloc_url: string | null }).wikiloc_url ?? null } : null;
}

async function loadPage(id: string | undefined, userId: string | null, role: Role): Promise<Loaded> {
  const event = id ? await getEvent(id) : null;
  if (!event) return { event: null };
  const isMember = role === 'member' || role === 'admin';
  const [whatsappUrl, report, minutesFileUrl, tracks, organizer, photoUrl] = await Promise.all([
    getWhatsappLink(event.id),
    canHaveReport(event.type) ? findReport(event.id) : Promise.resolve(null),
    event.minutes_path && isMember ? minutesUrl(event.minutes_path) : Promise.resolve(null),
    // A track that can't be listed just leaves the "Track" block out.
    isOuting(event.type) ? listTracks(event.id).catch(() => []) : Promise.resolve([]),
    // Not executable by anon, and empty for non-members: only ask with a member's session. Not
    // knowing who organizes never blocks the page.
    !!userId && isMember ? getOrganizer(event.id).catch(() => null) : Promise.resolve(null),
    // A photo that can't be signed is left out, like a missing one.
    eventPhotoUrl(event.photo_path),
  ]);
  return { event, past: isPast(event.starts_at), whatsappUrl, hasReport: !!report, wikilocUrl: report?.wikiloc_url ?? null, tracks, organizer, minutesFileUrl, photoUrl };
}

// The footer: the next ones of the same kind (one more, in case the page's own event is among them).
/** How many come under the page. */
const MORE_LIMIT = 3;
const fetchNextOutings = () => listUpcoming(MORE_LIMIT + 1, 'outings');
const fetchNextGatherings = () => listUpcoming(MORE_LIMIT + 1, 'gatherings');
const noEvents = () => Promise.resolve([]);

export default function EventPage() {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const { id } = useLocalSearchParams<{ id: string }>();
  const { role, session, loading: authLoading } = useAuth();
  const userId = session?.user.id ?? null;
  const isMember = role === 'member' || role === 'admin';

  const fetchPage = useCallback(async (): Promise<Loaded> => {
    try {
      return await loadPage(id, userId, role);
    } catch (e) {
      return { event: undefined, errorKey: e instanceof EventError ? e.key : 'common.error' };
    }
  }, [id, userId, role]);
  const { data, reload } = useLoader(fetchPage);
  const kind = data?.event ? (isOuting(data.event.type) ? 'outings' : 'gatherings') : null;
  const { data: upcoming } = useLoader(kind === 'outings' ? fetchNextOutings : kind === 'gatherings' ? fetchNextGatherings : noEvents);
  // Members see which gear the club lends, for upcoming outings only.
  const outingEvent = data?.event && isOuting(data.event.type) && !data.past ? data.event : null;
  const lending = useGearLending(outingEvent, isMember);

  // Wait for the session: fetched as anon, a private event would flash "not found" to a member.
  if (authLoading || data === undefined) {
    return (
      <Screen>
        <Notice>{t('common.loading')}</Notice>
      </Screen>
    );
  }

  if (data.event === undefined) {
    return (
      <Screen>
        <Notice tone="error">{t(data.errorKey)}</Notice>
        <Button label={t('common.retry')} variant="outline" onPress={reload} />
      </Screen>
    );
  }

  if (data.event === null) {
    // RLS hides private events, so "missing" and "not for you" look the same from here.
    return (
      <Screen>
        <Title>{t('events.notFound')}</Title>
        {role === 'anon' ? (
          <>
            <Body>{t('events.page.privateHint')}</Body>
            <Button label={t('events.page.loginShort')} variant="accent" onPress={() => router.push('/login')} />
          </>
        ) : null}
        {role === 'user' ? (
          <>
            <Notice>{t('events.page.membersOnly')}</Notice>
            <Button label={t('events.page.becomeMember')} variant="outline" onPress={() => router.push('/membership')} />
          </>
        ) : null}
      </Screen>
    );
  }

  const { event, past, whatsappUrl, hasReport, wikilocUrl, tracks, organizer, minutesFileUrl, photoUrl } = data;
  const actions = availableActions({ type: event.type, role, isOrganizer: !!userId && event.created_by === userId, past });

  const showMinutes = event.type === 'meeting' && isMember && (past || !!event.minutes_text || !!minutesFileUrl);

  const pageUrl = eventUrl(env.siteUrl, event.id);
  const share = { title: event.title.trim(), text: buildShareMessage(event, lang, env.siteUrl), url: pageUrl };
  const calendar = past
    ? undefined
    : {
        googleUrl: googleCalendarUrl(event, pageUrl),
        onDownloadIcs: () => void downloadIcs(buildIcs(event, { url: pageUrl, now: Date.now() }), icsFileName(event.title)).catch(() => undefined),
      };

  const panel = (
    <EventActions eventId={event.id} eventType={event.type} actions={actions} whatsappUrl={whatsappUrl} hasReport={hasReport} past={past} calendar={calendar} />
  );

  const extras = showMinutes ? (
    <MinutesSection
      eventId={event.id}
      text={event.minutes_text}
      updatedAt={event.minutes_updated_at}
      fileUrl={minutesFileUrl}
      hasFile={!!event.minutes_path}
      canEdit={actions.includes('uploadMinutes')}
      onSaved={reload}
    />
  ) : null;

  const more = (upcoming ?? []).filter((e) => e.id !== event.id).slice(0, MORE_LIMIT);
  const organizerCard = organizer ? <OrganizerCard name={organizer.full_name} avatarPath={organizer.avatar_path} /> : null;
  const common = { event, past, lang, actions: panel, extras, organizer: organizerCard, share, more, photoUrl } as const;
  return (
    <Page>
      {isOuting(event.type) ? <OutingDetail {...common} wikilocUrl={wikilocUrl} tracks={tracks} lending={lending} /> : <GatheringDetail {...common} />}
    </Page>
  );
}
