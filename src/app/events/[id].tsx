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
  getWhatsappLink,
  joinOuting,
  leaveEvent,
  listParticipants,
  minutesFileUrl,
  rsvp,
} from '@/events/api';
import { isPast } from '@/events/dates';
import { EventDetails } from '@/events/EventDetails';
import { MinutesSection } from '@/events/MinutesSection';
import { OrganizerPanel } from '@/events/OrganizerPanel';
import { ParticipationPanel } from '@/events/ParticipationPanel';
import { buildShareMessage, shareEvent } from '@/events/share';
import { isOuting, type EventCounts, type EventRow, type Participant, type ParticipantStatus } from '@/events/types';
import { env } from '@/lib/env';
import { supabase } from '@/lib/supabase';
import { useLoader } from '@/lib/useLoader';
import { Button } from '@/ui/Button';
import { Screen } from '@/ui/Screen';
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
      participants: Participant[];
      minutesUrl: string | null;
    };

/** Whether the outing already has a crònica (outing_reports is readable by whoever sees the event). */
async function reportExists(id: string): Promise<boolean> {
  const { data } = await supabase.from('outing_reports').select('event_id').eq('event_id', id).maybeSingle();
  return !!data;
}

async function loadPage(id: string | undefined, userId: string | null, role: Role): Promise<Loaded> {
  const event = id ? await getEvent(id) : null;
  if (!event) return { event: null };
  const canManage = !!userId && (event.created_by === userId || role === 'admin');
  const isMember = role === 'member' || role === 'admin';
  const [myStatus, counts, whatsappUrl, hasReport, participants, minutesUrl] = await Promise.all([
    getMyStatus(event.id),
    getCounts(event.id),
    getWhatsappLink(event.id),
    isOuting(event.type) ? reportExists(event.id) : Promise.resolve(false),
    // event_participant_list is not executable by anon: only call it with a session. Organizers get
    // everyone; members get only accepted/going (the database filters).
    canManage || (!!userId && isMember) ? listParticipants(event.id) : Promise.resolve([]),
    event.minutes_path && isMember ? minutesFileUrl(event.minutes_path) : Promise.resolve(null),
  ]);
  return { event, past: isPast(event.starts_at), myStatus, counts, whatsappUrl, hasReport, participants, minutesUrl };
}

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

  const { event, past, counts, whatsappUrl, hasReport, participants, minutesUrl } = data;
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

  const share = () => {
    shareEvent(buildShareMessage(event, lang, env.siteUrl)).catch(() => setErrorKey('common.error'));
  };

  const showMinutes = event.type === 'meeting' && isMember && (past || !!event.minutes_text || !!minutesUrl);

  return (
    <Screen maxWidth={640}>
      <EventDetails event={event} counts={counts} lang={lang} />
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      <ParticipationPanel
        eventId={event.id}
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
        onShare={share}
      />
      {actions.includes('manage') ? (
        <OrganizerPanel participants={participants} decidable={isOuting(event.type)} busyUser={busyUser} onDecide={decide} />
      ) : isMember && participants.length > 0 ? (
        <OrganizerPanel participants={participants} decidable={false} busyUser={null} onDecide={() => {}} title={t('events.page.whoGoes')} />
      ) : null}
      {showMinutes ? (
        <MinutesSection
          eventId={event.id}
          text={event.minutes_text}
          fileUrl={minutesUrl}
          canEdit={actions.includes('uploadMinutes')}
          userId={userId}
          onSaved={reload}
        />
      ) : null}
    </Screen>
  );
}
