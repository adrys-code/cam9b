import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { reportEditHref, reportHref } from '@/sortides/routes';
import { colors, fonts, radius, space, tracking } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalLink } from '@/ui/ExternalLink';
import { MonoLabel } from '@/ui/MonoLabel';

import type { EventAction } from './actions';
import { AddToCalendar } from './AddToCalendar';
import type { EventType, ParticipantStatus } from './types';

type Props = {
  eventId: string;
  /** Picks the crònica's section: /sortides/<id> for an outing, /esdeveniments/<id> otherwise. */
  eventType: EventType;
  actions: EventAction[];
  status: ParticipantStatus | null;
  whatsappUrl: string | null;
  hasReport: boolean;
  busy: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onRsvp: (going: boolean) => void;
  /** It already happened: says so instead of the sign-up buttons (as the crònica does). */
  past?: boolean;
  /** Only before the event: Google Calendar's pre-filled page, and the .ics (a download on web, the calendar app on the phone). */
  calendar?: { googleUrl: string; onDownloadIcs: () => void };
};

export function statusColor(status: ParticipantStatus): string {
  if (status === 'pending') return colors.accentText;
  if (status === 'rejected' || status === 'not_going') return colors.danger;
  return colors.success;
}

// /events/<id>/edit and the crònica pages belong to other screens: cast until typed routes know them.
const go = (href: string) => router.push(href as Href);

/**
 * The actions of an event page (from availableActions): sign up / RSVP, leave, WhatsApp group,
 * add to calendar, crònica and edit links. Full-width buttons, stacked, for the aside. «Comparteix»
 * is the aside's own last section (ShareSection), the same on every page.
 */
export function ParticipationPanel({ eventId, eventType, actions, status, whatsappUrl, hasReport, busy, onJoin, onLeave, onRsvp, past = false, calendar }: Props) {
  const { t } = useTranslation();
  const has = (a: EventAction) => actions.includes(a);

  return (
    <View style={styles.wrap}>
      {past ? <PastNotice /> : null}
      {status ? (
        <View style={styles.statusRow}>
          <MonoLabel size={11} tone="muted">
            {t('events.status.label')}
          </MonoLabel>
          <Text style={[styles.status, { color: statusColor(status) }]}>{t(`events.status.${status}`)}</Text>
        </View>
      ) : null}

      {has('login') ? <Button label={t('events.page.login')} variant="primary" onPress={() => go('/login')} /> : null}
      {has('becomeMember') ? <Button label={t('events.page.becomeMember')} variant="accent" onPress={() => go('/membership')} /> : null}
      {has('join') ? <Button label={t('events.page.join')} variant="primary" onPress={onJoin} loading={busy} /> : null}
      {has('going') ? <Button label={t('events.page.going')} variant="primary" onPress={() => onRsvp(true)} loading={busy} /> : null}
      {has('notGoing') ? <Button label={t('events.page.notGoing')} variant="outline" onPress={() => onRsvp(false)} disabled={busy} /> : null}
      {has('leave') ? <Button label={t('events.page.leave')} variant="outline" onPress={onLeave} disabled={busy} /> : null}

      {whatsappUrl ? (
        <View style={styles.group}>
          <MonoLabel size={11}>{t('events.page.whatsappGroup')}</MonoLabel>
          <ExternalLink url={whatsappUrl} style={styles.groupLink}>
            {`${t('events.page.whatsappOpen')} →`}
          </ExternalLink>
        </View>
      ) : null}

      {calendar ? <AddToCalendar googleUrl={calendar.googleUrl} onDownloadIcs={calendar.onDownloadIcs} /> : null}

      {hasReport ? <Button label={t('events.page.readReport')} variant="accent" onPress={() => go(reportHref(eventId, eventType))} /> : null}
      {has('writeReport') ? (
        <Button label={t(hasReport ? 'events.page.editReport' : 'events.page.writeReport')} variant="outline" onPress={() => go(reportEditHref(eventId, eventType))} />
      ) : null}
      {has('edit') ? <Button label={t('events.page.edit')} variant="ghost" onPress={() => go(`/events/${eventId}/edit`)} /> : null}
    </View>
  );
}

/** «Aquest esdeveniment ja s'ha fet.»: the actions of a past event page and of a crònica. */
export function PastNotice() {
  const { t } = useTranslation();
  return (
    <MonoLabel size={11} tone="muted">
      {t('events.page.pastNotice')}
    </MonoLabel>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  statusRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.sm, paddingBottom: 4 },
  status: { fontFamily: fonts.monoMedium, fontSize: 12, letterSpacing: tracking(12, 0.12), textTransform: 'uppercase' },
  group: { padding: space.md, gap: 6, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel },
  groupLink: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink, textDecorationLine: 'underline' },
});
