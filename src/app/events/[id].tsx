import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { useAuth, type Role } from '@/auth/AuthProvider';
import { availableActions } from '@/events/actions';
import {
  decideParticipant,
  EventError,
  getCounts,
  getEvent,
  getMyStatus,
  getOrganizer,
  getWhatsappLink,
  joinOuting,
  leaveEvent,
  listUpcoming,
  listParticipants,
  rsvp,
} from '@/events/api';
import { isPast } from '@/events/dates';
import { GatheringDetail, OutingDetail } from '@/events/EventLayouts';
import { useGearLending } from '@/events/gearLending';
import { googleCalendarUrl } from '@/events/googleCalendar';
import { buildIcs, downloadIcs, icsFileName } from '@/events/ics';
import { minutesUrl } from '@/events/minutes';
import { MinutesSection } from '@/events/MinutesSection';
import { OrganizerCard } from '@/events/OrganizerCard';
import { OrganizerPanel } from '@/events/OrganizerPanel';
import { ParticipationPanel } from '@/events/ParticipationPanel';
import { buildShareMessage, eventUrl } from '@/events/share';
import { listTracks, type EventTrack } from '@/events/trackApi';
import { canHaveReport, isOuting, type EventCounts, type EventRow, type Organizer, type Participant, type ParticipantStatus } from '@/events/types';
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
      myStatus: ParticipantStatus | null;
      counts: EventCounts;
      whatsappUrl: string | null;
      hasReport: boolean;
      wikilocUrl: string | null;
      /** GPX tracks of an outing (event_tracks), loaded before render so the blocks number right. */
      tracks: EventTrack[];
      participants: Participant[];
      /** Members only: the "Organitza" card. */
      organizer: Organizer | null;
      minutesFileUrl: string | null;
    };

/** The crònica of an outing or club event, if any (outing_reports is readable by whoever sees the event): its Wikiloc link for "Track". */
async function findReport(id: string): Promise<{ wikiloc_url: string | null } | null> {
  const { data } = await supabase.from('outing_reports').select('event_id, wikiloc_url').eq('event_id', id).maybeSingle();
  return data ? { wikiloc_url: (data as { wikiloc_url: string | null }).wikiloc_url ?? null } : null;
}

async function loadPage(id: string | undefined, userId: string | null, role: Role): Promise<Loaded> {
  const event = id ? await getEvent(id) : null;
  if (!event) return { event: null };
  const canManage = !!userId && (event.created_by === userId || role === 'admin');
  const isMember = role === 'member' || role === 'admin';
  const [myStatus, counts, whatsappUrl, report, participants, minutesFileUrl, tracks, organizer] = await Promise.all([
    getMyStatus(event.id),
    getCounts(event.id),
    getWhatsappLink(event.id),
    canHaveReport(event.type) ? findReport(event.id) : Promise.resolve(null),
    // event_participant_list is not executable by anon: only call it with a session. Organizers get
    // everyone; members get only accepted/going (the database filters).
    canManage || (!!userId && isMember) ? listParticipants(event.id) : Promise.resolve([]),
    event.minutes_path && isMember ? minutesUrl(event.minutes_path) : Promise.resolve(null),
    // A track that can't be listed just leaves the "Track" block out.
    isOuting(event.type) ? listTracks(event.id).catch(() => []) : Promise.resolve([]),
    // Not executable by anon, and empty for non-members: only ask with a member's session. Not
    // knowing who organizes never blocks the page.
    !!userId && isMember ? getOrganizer(event.id).catch(() => null) : Promise.resolve(null),
  ]);
  return { event, past: isPast(event.starts_at), myStatus, counts, whatsappUrl, hasReport: !!report, wikilocUrl: report?.wikiloc_url ?? null, tracks, participants, organizer, minutesFileUrl };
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

  // Status returned by the last action, shown until the reload lands; tied to the user who acted.
  const [statusOverride, setStatusOverride] = useState<{ userId: string | null; status: ParticipantStatus | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [busyUser, setBusyUser] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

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

  const { event, past, counts, whatsappUrl, hasReport, wikilocUrl, tracks, participants, organizer, minutesFileUrl } = data;
  const myStatus = statusOverride && statusOverride.userId === userId ? statusOverride.status : data.myStatus;
  const actions = availableActions({
    type: event.type,
    isPublic: event.is_public,
    role,
    myStatus,
    isOrganizer: !!userId && event.created_by === userId,
    past,
  });

  const run = async (task: () => Promise<ParticipantStatus | null>) => {
    setBusy(true);
    setErrorKey(null);
    try {
      const status = await task();
      setStatusOverride({ userId, status });
      reload();
    } catch (e) {
      setErrorKey(e instanceof EventError ? e.key : 'common.error');
    } finally {
      setBusy(false);
    }
  };

  const decide = async (participant: string, accept: boolean) => {
    setBusyUser(participant);
    setErrorKey(null);
    try {
      await decideParticipant(event.id, participant, accept);
      reload();
    } catch (e) {
      setErrorKey(e instanceof EventError ? e.key : 'common.error');
    } finally {
      setBusyUser(null);
    }
  };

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
    <ParticipationPanel
      eventId={event.id}
      eventType={event.type}
      actions={actions}
      status={myStatus}
      whatsappUrl={whatsappUrl}
      hasReport={hasReport}
      busy={busy}
      onJoin={() => run(() => joinOuting(event.id))}
      onLeave={() =>
        run(async () => {
          await leaveEvent(event.id);
          return null;
        })
      }
      onRsvp={(going) => run(() => rsvp(event.id, going))}
      past={past}
      calendar={calendar}
    />
  );

  const extras = (
    <>
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {actions.includes('manage') ? (
        <OrganizerPanel participants={participants} decidable={isOuting(event.type)} busyUser={busyUser} onDecide={decide} />
      ) : isMember && participants.length > 0 ? (
        <OrganizerPanel participants={participants} decidable={false} busyUser={null} onDecide={() => {}} title={t('events.page.whoGoes')} />
      ) : null}
      {showMinutes ? (
        <MinutesSection
          eventId={event.id}
          text={event.minutes_text}
          updatedAt={event.minutes_updated_at}
          fileUrl={minutesFileUrl}
          hasFile={!!event.minutes_path}
          canEdit={actions.includes('uploadMinutes')}
          onSaved={reload}
        />
      ) : null}
    </>
  );

  const more = (upcoming ?? []).filter((e) => e.id !== event.id).slice(0, MORE_LIMIT);
  const organizerCard = organizer ? <OrganizerCard name={organizer.full_name} avatarPath={organizer.avatar_path} /> : null;
  const common = { event, past, counts, lang, actions: panel, extras, organizer: organizerCard, share, more } as const;
  return (
    <Page>
      {isOuting(event.type) ? <OutingDetail {...common} wikilocUrl={wikilocUrl} tracks={tracks} lending={lending} /> : <GatheringDetail {...common} />}
    </Page>
  );
}
