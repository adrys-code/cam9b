import { router, type Href } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { ExternalLink } from '@/ui/ExternalLink';

import type { EventAction } from './actions';
import type { ParticipantStatus } from './types';

type Props = {
  eventId: string;
  actions: EventAction[];
  status: ParticipantStatus | null;
  whatsappUrl: string | null;
  hasReport: boolean;
  busy: boolean;
  onJoin: () => void;
  onLeave: () => void;
  onRsvp: (going: boolean) => void;
  onShare: () => void;
};

export function statusColor(status: ParticipantStatus): string {
  if (status === 'pending') return colors.accentText;
  if (status === 'rejected' || status === 'not_going') return colors.danger;
  return colors.success;
}

// /events/<id>/edit and /sortides/... belong to other screens: cast until typed routes know them.
const go = (href: string) => router.push(href as Href);

export function ParticipationPanel({ eventId, actions, status, whatsappUrl, hasReport, busy, onJoin, onLeave, onRsvp, onShare }: Props) {
  const { t } = useTranslation();
  const has = (a: EventAction) => actions.includes(a);

  return (
    <View style={styles.wrap}>
      {status ? (
        <View style={styles.statusRow}>
          <Text style={styles.statusLabel}>{t('events.status.label')}</Text>
          <Text style={[styles.status, { color: statusColor(status) }]}>
            {t(`events.status.${status}`)}
          </Text>
        </View>
      ) : null}

      {has('login') ? <Button label={t('events.page.login')} variant="accent" onPress={() => go('/login')} /> : null}
      {has('becomeMember') ? (
        <Button label={t('events.page.becomeMember')} variant="accent" onPress={() => go('/membership')} />
      ) : null}
      {has('join') ? <Button label={t('events.page.join')} variant="accent" onPress={onJoin} loading={busy} /> : null}
      {has('going') ? <Button label={t('events.page.going')} variant="accent" onPress={() => onRsvp(true)} loading={busy} /> : null}
      {has('notGoing') ? (
        <Button label={t('events.page.notGoing')} variant="outline" onPress={() => onRsvp(false)} disabled={busy} />
      ) : null}
      {has('leave') ? <Button label={t('events.page.leave')} variant="outline" onPress={onLeave} disabled={busy} /> : null}

      {whatsappUrl ? (
        <View style={styles.group}>
          <Text style={styles.groupTitle}>{t('events.page.whatsappGroup')}</Text>
          <ExternalLink url={whatsappUrl} style={styles.groupLink}>
            {t('events.page.whatsappOpen')}
          </ExternalLink>
        </View>
      ) : null}

      <Button label={t('events.page.share')} variant="primary" onPress={onShare} />

      {hasReport ? (
        <Button label={t('events.page.readReport')} variant="ghost" onPress={() => go(`/sortides/${eventId}`)} />
      ) : null}
      {has('writeReport') ? (
        <Button
          label={t(hasReport ? 'events.page.editReport' : 'events.page.writeReport')}
          variant="outline"
          onPress={() => go(`/sortides/${eventId}/edit`)}
        />
      ) : null}
      {has('edit') ? <Button label={t('events.page.edit')} variant="ghost" onPress={() => go(`/events/${eventId}/edit`)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.sm },
  statusRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  statusLabel: { fontFamily: fonts.body, fontSize: 15, color: colors.sub },
  status: { fontFamily: fonts.bodySemiBold, fontSize: 15 },
  group: {
    padding: space.md,
    gap: space.xs,
    borderRadius: radius.md,
    backgroundColor: colors.tint,
    borderWidth: 1,
    borderColor: colors.border,
  },
  groupTitle: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.primary },
  groupLink: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.accentText },
});
