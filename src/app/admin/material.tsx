import { useCallback, useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet } from 'react-native';

import { AdminTabs } from '@/admin/AdminTabs';
import { useAuth } from '@/auth/AuthProvider';
import { utcToMadridParts } from '@/events/dates';
import { useLoader } from '@/lib/useLoader';
import { useNow } from '@/lib/useNow';
import { AdminInventory } from '@/material/AdminInventory';
import { isOverdue, listItems, listOpenReservations, listReturnedBetween } from '@/material/api';
import { ItemReservations } from '@/material/ItemReservations';
import { MaterialCalendar } from '@/material/MaterialCalendar';
import { OpenReservations } from '@/material/OpenReservations';
import { ReservationHistory } from '@/material/ReservationHistory';
import { space } from '@/theme/tokens';
import { Screen } from '@/ui/Screen';
import { SubTabs } from '@/ui/SubTabs';
import { Body, Title } from '@/ui/Text';

const listAllItems = () => listItems(true);
const noPast = () => Promise.resolve([]);

type Month = { year: number; month0: number };
const pad = (n: number) => String(n).padStart(2, '0');

/** First and last day ('YYYY-MM-DD') of a month. */
function monthRange({ year, month0 }: Month): { from: string; to: string } {
  const last = new Date(Date.UTC(year, month0 + 1, 0)).getUTCDate();
  return { from: `${year}-${pad(month0 + 1)}-01`, to: `${year}-${pad(month0 + 1)}-${pad(last)}` };
}

/** The page's sections (`?s=`), in sub-menu order, with their label key. */
const SECTIONS = [
  { value: 'calendari', label: 'calendar' },
  { value: 'reserves', label: 'open' },
  { value: 'historial', label: 'history' },
  { value: 'material', label: 'byItem' },
  { value: 'inventari', label: 'inventory' },
] as const;
type Section = (typeof SECTIONS)[number]['value'];

/** Open reservations by default: what needs doing now (pickups, returns, overdue loans). */
const DEFAULT_SECTION: Section = 'reserves';

const firstParam = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const parseSection = (v: string | undefined): Section => SECTIONS.find((s) => s.value === v)?.value ?? DEFAULT_SECTION;

export default function AdminMaterialScreen() {
  const { t } = useTranslation();
  const { profile } = useAuth();
  // The section and the "Per material" item live in the URL, so reload and back keep them.
  const params = useLocalSearchParams<{ s?: string; item?: string }>();
  const section = parseSection(firstParam(params.s));
  const itemParam = firstParam(params.item) ?? null;
  const { data: items, reload: reloadItems } = useLoader(listAllItems);
  const { data: reservations, reload: reloadReservations } = useLoader(listOpenReservations);
  // "Today" is read only once hydrated: the pre-rendered HTML must not depend on the build date.
  const nowMs = useNow();
  const today = useMemo(() => (nowMs === null ? null : utcToMadridParts(new Date(nowMs).toISOString()).date), [nowMs]);
  // The calendar's month (today's until the admin moves): its returned reservations are fetched.
  const [month, setMonth] = useState<Month | null>(null);
  const shownMonth = month ?? (today ? { year: Number(today.slice(0, 4)), month0: Number(today.slice(5, 7)) - 1 } : null);
  const range = shownMonth ? monthRange(shownMonth) : null;
  const from = range?.from ?? null;
  const to = range?.to ?? null;
  const fetchPast = useMemo(() => (from && to ? () => listReturnedBetween(from, to) : noPast), [from, to]);
  const { data: past, reload: reloadPast } = useLoader(fetchPast);
  const [historyKey, setHistoryKey] = useState(0);
  const overdue = today ? (reservations ?? []).filter((r) => isOverdue(r, today)).length : 0;
  const onReservationsChanged = useCallback(() => {
    reloadReservations();
    reloadPast();
    setHistoryKey((k) => k + 1);
  }, [reloadReservations, reloadPast]);
  // A deleted item leaves the inventory, the "Per material" picker (and the URL, if it was picked)
  // and the history, which lose its reservations.
  const onItemDeleted = useCallback(
    (itemId: string) => {
      reloadItems();
      onReservationsChanged();
      if (itemParam === itemId) router.setParams({ item: undefined });
    },
    [reloadItems, onReservationsChanged, itemParam],
  );

  return (
    <Screen maxWidth={720}>
      <AdminTabs />
      <Title>{t('material.admin.title')}</Title>

      <SubTabs
        label={t('material.admin.sections.label')}
        value={section}
        onChange={(s) => router.setParams({ s })}
        tabs={SECTIONS.map(({ value, label }) => {
          const text = t(`material.admin.sections.${label}`);
          return value === 'reserves'
            ? { value, label: text, badge: overdue, badgeLabel: t('material.admin.sections.overdue', { label: text, count: overdue }) }
            : { value, label: text };
        })}
      />

      {section === 'calendari' ? (
        <>
          <Body accessibilityRole="header" style={styles.section}>
            {t('material.admin.calendar.title')}
          </Body>
          {reservations && today ? (
            <MaterialCalendar reservations={reservations} past={past} today={today} onMonthChange={setMonth} />
          ) : null}
        </>
      ) : null}

      {section === 'reserves' ? (
        <>
          <Body accessibilityRole="header" style={styles.section}>
            {t('material.admin.open.title')}
          </Body>
          {reservations ? (
            <OpenReservations reservations={reservations} today={today} onChanged={onReservationsChanged} />
          ) : null}
        </>
      ) : null}

      {section === 'historial' ? (
        <>
          <Body accessibilityRole="header" style={styles.section}>
            {t('material.admin.history.title')}
          </Body>
          <ReservationHistory refreshKey={historyKey} />
        </>
      ) : null}

      {section === 'material' ? (
        <>
          <Body accessibilityRole="header" style={styles.section}>
            {t('material.admin.byItem.title')}
          </Body>
          {items ? (
            <ItemReservations
              items={items}
              itemId={itemParam}
              onItemChange={(item) => router.setParams({ s: 'material', item })}
              today={today}
              refreshKey={historyKey}
            />
          ) : null}
        </>
      ) : null}

      {section === 'inventari' ? (
        <>
          <Body accessibilityRole="header" style={styles.section}>
            {t('material.admin.inventory')}
          </Body>
          {items ? (
            <AdminInventory
              items={items}
              reservations={reservations}
              today={today}
              userId={profile?.id}
              onItemsChanged={reloadItems}
              onItemDeleted={onItemDeleted}
              onShowReservations={(item) => router.setParams({ s: 'material', item })}
            />
          ) : null}
        </>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { fontWeight: '600', fontSize: 20, marginTop: space.sm },
});
