import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { colors, fonts, space } from '@/theme/tokens';
import { Body, Notice } from '@/ui/Text';

import { isOverdue } from './api';
import { MemberLine } from './MemberLine';
import type { GearReservation } from './types';

const LOCALES = { ca: 'ca-ES', es: 'es-ES' } as const;

// Plain calendar dates (YYYY-MM-DD) as "20 de des." / "20 dic", in UTC so the day never shifts.
function shortDay(date: string, lang: 'ca' | 'es'): string {
  return new Intl.DateTimeFormat(LOCALES[lang], { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(
    new Date(`${date}T00:00:00Z`),
  );
}

/** Open reservations grouped by item id. */
export function groupByItem(reservations: GearReservation[]): Map<string, GearReservation[]> {
  const byItem = new Map<string, GearReservation[]>();
  for (const r of reservations) byItem.set(r.item_id, [...(byItem.get(r.item_id) ?? []), r]);
  return byItem;
}

type Props = {
  itemId: string;
  totalQty: number;
  /** This item's open (reserved / picked-up) reservations. */
  reservations: GearReservation[];
  /** Today's Madrid date (YYYY-MM-DD), or null before hydration. */
  today: string | null;
};

/** Admin inventory: who has the item right now and who has it reserved next. */
export function ItemHolders({ itemId, totalQty, reservations, today }: Props) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const holding = reservations.filter((r) => r.status === 'picked_up');
  const reserved = reservations
    .filter((r) => r.status === 'reserved')
    .sort((a, b) => a.pickup_date.localeCompare(b.pickup_date));
  const out = holding.reduce((sum, r) => sum + r.qty, 0);

  const late = (r: GearReservation) =>
    today !== null && isOverdue(r, today) ? (
      <Notice tone="error" style={styles.late}>
        {t('material.admin.holders.overdue')}
      </Notice>
    ) : null;

  return (
    <View testID={`holders-${itemId}`} style={styles.box}>
      {reservations.length === 0 ? (
        <Body style={styles.sub}>{t('material.admin.holders.none')}</Body>
      ) : (
        <>
          <Body style={styles.sub}>
            {t('material.admin.holders.count', { out, home: Math.max(totalQty - out, 0) })}
          </Body>
          {holding.length > 0 ? (
            <View style={styles.group}>
              <Body style={styles.heading}>{t('material.admin.holders.holding')}</Body>
              {holding.map((r) => (
                <View key={r.id} testID={`holder-${r.id}`} style={styles.line}>
                  <MemberLine name={r.member_name} avatarPath={r.member_avatar_path} avatarTestID={`avatar-holder-${r.id}`}>
                    <Body>
                      {t('material.admin.holders.holdingLine', {
                        name: r.member_name ?? '—',
                        qty: r.qty,
                        to: shortDay(r.return_date, lang),
                      })}
                    </Body>
                  </MemberLine>
                  {late(r)}
                </View>
              ))}
            </View>
          ) : null}
          {reserved.length > 0 ? (
            <View style={styles.group}>
              <Body style={styles.heading}>{t('material.admin.holders.reserved')}</Body>
              {reserved.map((r) => (
                <View key={r.id} testID={`holder-${r.id}`} style={styles.line}>
                  <MemberLine name={r.member_name} avatarPath={r.member_avatar_path} avatarTestID={`avatar-holder-${r.id}`}>
                    <Body>
                      {t('material.admin.holders.reservedLine', {
                        name: r.member_name ?? '—',
                        qty: r.qty,
                        from: shortDay(r.pickup_date, lang),
                        to: shortDay(r.return_date, lang),
                      })}
                    </Body>
                  </MemberLine>
                  {late(r)}
                </View>
              ))}
            </View>
          ) : null}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: space.sm, borderTopWidth: 1, borderTopColor: colors.hairline, paddingTop: space.sm },
  group: { gap: space.xs },
  heading: { fontFamily: fonts.bodySemiBold },
  line: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.sm, rowGap: space.xs },
  late: { fontFamily: fonts.bodySemiBold },
  sub: { color: colors.sub },
});
