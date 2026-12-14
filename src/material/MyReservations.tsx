import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Body, Notice, Title } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

import { cancelReservation, GearError, isOverdue, pickUp, returnGear } from './api';
import { formatDay, useMadridToday } from './dates';
import { OPEN_STATUSES, type GearReservation } from './types';

type Props = {
  reservations: GearReservation[];
  /** Called after any change so the page reloads reservations and availability. */
  onChanged: () => void;
};

/** Open reservations first; the API order (status enum, then pickup date) is kept within each group. */
function openFirst(list: GearReservation[]): GearReservation[] {
  const open = list.filter((r) => OPEN_STATUSES.includes(r.status));
  const closed = list.filter((r) => !OPEN_STATUSES.includes(r.status));
  return [...open, ...closed];
}

export function MyReservations({ reservations, onChanged }: Props) {
  const { t } = useTranslation();
  // Read once hydrated: "overdue" must not depend on the build date.
  const today = useMadridToday();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [returningId, setReturningId] = useState<string | null>(null);
  const [incident, setIncident] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const run = async (id: string, task: () => Promise<void>) => {
    setBusyId(id);
    setErrorKey(null);
    try {
      await task();
      setReturningId(null);
      setIncident('');
      onChanged();
    } catch (e) {
      setErrorKey(e instanceof GearError ? e.key : 'common.error');
    } finally {
      setBusyId(null);
    }
  };

  const startReturn = (id: string) => {
    setReturningId(id);
    setIncident('');
    setErrorKey(null);
  };

  return (
    <View style={styles.section}>
      <Title aria-level={2} style={styles.h2}>
        {t('material.mine.title')}
      </Title>
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {reservations.length === 0 ? <Notice>{t('material.mine.empty')}</Notice> : null}
      {openFirst(reservations).map((r) => {
        const overdue = today !== null && isOverdue(r, today);
        const busy = busyId === r.id;
        const open = OPEN_STATUSES.includes(r.status);
        return (
          <View key={r.id} style={overdue ? styles.cardOverdue : open ? styles.card : styles.cardClosed}>
            <Body style={styles.line}>{t('material.mine.line', { qty: r.qty, name: r.item_name })}</Body>
            <Notice>{t('material.mine.range', { from: formatDay(r.pickup_date), to: formatDay(r.return_date) })}</Notice>
            <Body>{t(`material.mine.status.${r.status}`)}</Body>
            {overdue ? (
              <Notice tone="error" style={styles.overdue}>
                {t('material.mine.overdue')}
              </Notice>
            ) : null}
            {r.incident ? <Notice>{t('material.mine.incidentSaved', { text: r.incident })}</Notice> : null}

            {r.status === 'reserved' ? (
              <View style={styles.buttons}>
                <Button label={t('material.mine.pickUp')} onPress={() => run(r.id, () => pickUp(r.id))} loading={busy} />
                <Button
                  label={t('material.mine.cancel')}
                  variant="outline"
                  onPress={() => run(r.id, () => cancelReservation(r.id))}
                  disabled={busy}
                />
              </View>
            ) : null}

            {r.status === 'picked_up' && returningId !== r.id ? (
              <View style={styles.buttons}>
                <Button label={t('material.mine.return')} onPress={() => startReturn(r.id)} disabled={busy} />
              </View>
            ) : null}

            {r.status === 'picked_up' && returningId === r.id ? (
              <View style={styles.returnForm}>
                <TextField
                  label={t('material.mine.incident')}
                  placeholder={t('material.mine.incidentHint')}
                  value={incident}
                  onChangeText={setIncident}
                  multiline
                  textAlignVertical="top"
                  style={styles.incident}
                />
                <View style={styles.buttons}>
                  <Button
                    label={t('material.mine.confirmReturn')}
                    onPress={() => run(r.id, () => returnGear(r.id, incident.trim() ? incident.trim() : null))}
                    loading={busy}
                  />
                  <Button label={t('common.cancel')} variant="ghost" onPress={() => setReturningId(null)} disabled={busy} />
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const card = {
  backgroundColor: colors.surface,
  borderColor: colors.border,
  borderWidth: 1,
  borderRadius: radius.panel,
  padding: space.md,
  gap: space.xs,
} as const;

const styles = StyleSheet.create({
  section: { gap: space.md },
  h2: { fontSize: 24 },
  card,
  cardClosed: { ...card, opacity: 0.7 },
  cardOverdue: { ...card, borderColor: colors.danger, borderWidth: 2 },
  line: { fontFamily: fonts.bodySemiBold },
  overdue: { fontFamily: fonts.bodySemiBold },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm, marginTop: space.sm },
  returnForm: { gap: space.sm, marginTop: space.sm },
  incident: { minHeight: 96, paddingVertical: space.sm },
});
