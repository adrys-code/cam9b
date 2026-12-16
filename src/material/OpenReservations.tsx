import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, StyleSheet, Text, View } from 'react-native';

import { colors, fonts, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';
import { cancelReservation, GearError, gearPhotoUrl, isOverdue, pickUp, returnGear } from './api';
import { MemberLine } from './MemberLine';
import type { GearReservation } from './types';

const LOCALES = { ca: 'ca-ES', es: 'es-ES' } as const;

// Plain calendar dates (YYYY-MM-DD): formatted in UTC so the day never shifts.
function formatDay(date: string, lang: 'ca' | 'es'): string {
  return new Intl.DateTimeFormat(LOCALES[lang], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/** Overdue first; otherwise the order given (return date ascending from the API). */
export function sortOpenReservations(list: GearReservation[], today: string | null): GearReservation[] {
  if (!today) return list;
  return [...list.filter((r) => isOverdue(r, today)), ...list.filter((r) => !isOverdue(r, today))];
}

type Props = {
  reservations: GearReservation[];
  /** Today's Madrid date (YYYY-MM-DD), or null before hydration. */
  today: string | null;
  onChanged: () => void;
};

export function OpenReservations({ reservations, today, onChanged }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const [busyId, setBusyId] = useState<string | null>(null);
  const [returningId, setReturningId] = useState<string | null>(null);
  const [incident, setIncident] = useState('');
  const [errorKey, setErrorKey] = useState<string | null>(null);

  const act = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setErrorKey(null);
    try {
      await fn();
      setReturningId(null);
      setIncident('');
      onChanged();
    } catch (e) {
      setErrorKey(e instanceof GearError ? e.key : 'common.error');
    } finally {
      setBusyId(null);
    }
  };

  if (reservations.length === 0) return <Body>{t('material.admin.open.none')}</Body>;

  return (
    <View style={styles.list}>
      {errorKey ? <Notice tone="error">{t(errorKey)}</Notice> : null}
      {sortOpenReservations(reservations, today).map((r) => {
        const overdue = today !== null && isOverdue(r, today);
        const busy = busyId === r.id;
        return (
          <View key={r.id} testID="open-reservation" style={overdue ? styles.overdueCard : styles.card}>
            <View style={styles.top}>
            <ItemThumb id={r.id} name={r.item_name} path={r.item_photo_path} />
            <View style={styles.details}>
            <View style={styles.header}>
              <Body style={styles.name}>
                {r.item_name} · {t('material.admin.units', { count: r.qty })}
              </Body>
              {overdue ? (
                <Notice tone="error" style={styles.badge}>
                  {t('material.admin.open.overdue')}
                </Notice>
              ) : null}
            </View>
            <MemberLine name={r.member_name} avatarPath={r.member_avatar_path} avatarTestID={`avatar-open-${r.id}`} size={40}>
              <Body>{r.member_name ?? '—'}</Body>
            </MemberLine>
            <Body style={styles.sub}>
              {t('material.admin.open.dates', { from: formatDay(r.pickup_date, lang), to: formatDay(r.return_date, lang) })}
            </Body>
            <Body style={styles.sub}>{t(`material.admin.status.${r.status}`)}</Body>
            </View>
            </View>
            {returningId === r.id ? (
              <View style={styles.returnBox}>
                <TextField label={t('material.admin.open.incident')} value={incident} onChangeText={setIncident} multiline />
                <View style={styles.actions}>
                  <Button
                    label={t('material.admin.open.confirmReturn')}
                    onPress={() => act(r.id, () => returnGear(r.id, incident.trim() || null))}
                    loading={busy}
                  />
                  <Button label={t('common.cancel')} variant="ghost" onPress={() => setReturningId(null)} disabled={busy} />
                </View>
              </View>
            ) : (
              <View style={styles.actions}>
                {r.status === 'reserved' ? (
                  <Button label={t('material.admin.open.pickUp')} onPress={() => act(r.id, () => pickUp(r.id))} loading={busy} />
                ) : null}
                <Button
                  label={t('material.admin.open.return')}
                  variant="outline"
                  onPress={() => {
                    setIncident('');
                    setReturningId(r.id);
                  }}
                  disabled={busy}
                />
                {r.status === 'reserved' ? (
                  <Button
                    label={t('material.admin.open.cancel')}
                    variant="ghost"
                    onPress={() => act(r.id, () => cancelReservation(r.id))}
                    disabled={busy}
                  />
                ) : null}
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}

const THUMB = 72;

/** The reserved item's photo, or its initial on a placeholder (decorative: the name is beside it). */
function ItemThumb({ id, name, path }: { id: string; name: string; path: string | null }) {
  const { t } = useTranslation();
  const uri = gearPhotoUrl(path);
  return uri ? (
    <Image source={{ uri }} style={styles.thumb} resizeMode="cover" testID={`item-photo-open-${id}`} accessibilityLabel={t('material.photo', { name })} />
  ) : (
    <View style={[styles.thumb, styles.thumbEmpty]} testID={`item-photo-open-${id}-none`} aria-hidden>
      <Text style={styles.thumbInitial}>{name.trim().charAt(0).toUpperCase()}</Text>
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
  list: { gap: space.md },
  top: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  details: { flex: 1, minWidth: 0, gap: space.xs },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.panel, backgroundColor: colors.placeholder },
  thumbEmpty: { alignItems: 'center', justifyContent: 'center' },
  thumbInitial: { fontFamily: fonts.display, fontSize: 32, color: colors.sub },
  card,
  overdueCard: { ...card, borderColor: colors.danger, borderWidth: 2 },
  header: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: space.sm },
  name: { fontWeight: '600' },
  badge: { fontWeight: '600' },
  sub: { color: colors.sub },
  returnBox: { gap: space.sm, marginTop: space.sm },
  actions: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap', marginTop: space.sm },
});
