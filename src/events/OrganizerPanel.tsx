import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Body } from '@/ui/Text';

import { statusColor } from './ParticipationPanel';
import type { Participant } from './types';

type Props = {
  participants: Participant[];
  /** Outings need a decision; meetings/events only show who is going. */
  decidable: boolean;
  busyUser: string | null;
  onDecide: (userId: string, accept: boolean) => void;
  /** Heading; defaults to "Participants" (the organizer's view). */
  title?: string;
};

export function OrganizerPanel({ participants, decidable, busyUser, onDecide, title }: Props) {
  const { t } = useTranslation();
  // Arrival order: the first to sign up is the first in line.
  const rows = [...participants].sort((a, b) => a.created_at.localeCompare(b.created_at));

  return (
    <View style={styles.wrap}>
      <Text accessibilityRole="header" style={styles.title}>
        {title ?? t('events.page.participants')}
      </Text>
      {rows.length === 0 ? <Body>{t('events.page.noParticipants')}</Body> : null}
      {rows.map((p) => {
        const busy = busyUser === p.user_id;
        return (
          <View key={p.user_id} style={styles.row}>
            <Text style={styles.name}>{p.full_name}</Text>
            <View style={styles.badges}>
              <Text style={[styles.badge, p.is_member ? styles.badgeOn : null]}>
                {t(p.is_member ? 'events.page.member' : 'events.page.nonMember')}
              </Text>
              {p.is_federated ? <Text style={[styles.badge, styles.badgeOn]}>{t('events.page.federated')}</Text> : null}
              <Text style={[styles.status, { color: statusColor(p.status) }]}>{t(`events.status.${p.status}`)}</Text>
            </View>
            {decidable && (p.status === 'pending' || p.status === 'accepted' || p.status === 'rejected') ? (
              <View style={styles.buttons}>
                {p.status !== 'accepted' ? (
                  <Button label={t('events.page.accept')} variant="primary" onPress={() => onDecide(p.user_id, true)} disabled={busy} />
                ) : null}
                {p.status !== 'rejected' ? (
                  <Button label={t('events.page.reject')} variant="outline" onPress={() => onDecide(p.user_id, false)} disabled={busy} />
                ) : null}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  title: { fontFamily: fonts.condensed, fontSize: 24, lineHeight: 26, textTransform: 'uppercase', color: colors.ink },
  row: { gap: space.xs, paddingVertical: space.sm, borderTopWidth: 1, borderTopColor: colors.border },
  name: { fontFamily: fonts.bodySemiBold, fontSize: 16, color: colors.body },
  badges: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: space.xs },
  badge: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: colors.sub,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    overflow: 'hidden',
  },
  badgeOn: { color: colors.primary, backgroundColor: colors.tint, borderColor: colors.tint },
  status: { fontFamily: fonts.bodySemiBold, fontSize: 13, marginLeft: space.xs },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
});
