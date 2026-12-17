import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { reportEditHref, reportHref } from '@/sortides/routes';
import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalLink } from '@/ui/ExternalLink';
import { MonoLabel } from '@/ui/MonoLabel';

import type { EventAction } from './actions';
import { AddToCalendar } from './AddToCalendar';
import type { EventType } from './types';

type Props = {
  eventId: string;
  /** Picks the crònica's section: /sortides/<id> for an outing, /esdeveniments/<id> otherwise. */
  eventType: EventType;
  actions: EventAction[];
  whatsappUrl: string | null;
  hasReport: boolean;
  /** It already happened: says so (as the crònica does). */
  past?: boolean;
  /** Only before the event: Google Calendar's pre-filled page, and the .ics (a download on web, the calendar app on the phone). */
  calendar?: { googleUrl: string; onDownloadIcs: () => void };
};

// /events/<id>/edit and the crònica pages belong to other screens: cast until typed routes know them.
const go = (href: string) => router.push(href as Href);

/**
 * The actions of an event page (from availableActions): WhatsApp group, add to calendar, crònica and
 * edit links. Attendance is handled in WhatsApp: nothing here signs anyone up. Full-width buttons,
 * stacked, for the aside. «Comparteix» is the aside's own last section (ShareSection), the same on
 * every page.
 */
export function EventActions({ eventId, eventType, actions, whatsappUrl, hasReport, past = false, calendar }: Props) {
  const { t } = useTranslation();
  const has = (a: EventAction) => actions.includes(a);

  return (
    <View style={styles.wrap}>
      {past ? <PastNotice /> : null}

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
  group: { padding: space.md, gap: 6, backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel },
  groupLink: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink, textDecorationLine: 'underline' },
});
