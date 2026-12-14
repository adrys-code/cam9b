import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { hasRole, useAuth } from '@/auth/AuthProvider';
import { useLoader } from '@/lib/useLoader';
import { GearError, getAvailability, listItems, listMyReservations, reserveGear } from '@/material/api';
import { isValidDay, useMadridToday } from '@/material/dates';
import { ItemCard } from '@/material/ItemCard';
import { MyReservations } from '@/material/MyReservations';
import { ReserveForm } from '@/material/ReserveForm';
import { CATEGORIES, type GearCategory, type GearItem } from '@/material/types';
import { space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { SegmentedChoice } from '@/ui/Choice';
import { Screen } from '@/ui/Screen';
import { Body, Notice, Title } from '@/ui/Text';
import { DateField } from '@/ui/DateField';

type Filter = 'all' | GearCategory;
type Loaded<T> = { value: T } | { errorKey: string };

const errorKeyOf = (e: unknown) => (e instanceof GearError ? e.key : 'common.error');

// useLoader swallows rejections (data would stay undefined = "loading" forever): turn them into a key.
async function settle<T>(task: () => Promise<T>): Promise<Loaded<T>> {
  try {
    return { value: await task() };
  } catch (e) {
    return { errorKey: errorKeyOf(e) };
  }
}

const fetchItems = () => settle(() => listItems());
const fetchMine = () => settle(() => listMyReservations());

export default function MaterialPage() {
  const { t } = useTranslation();
  const { role, loading } = useAuth();

  if (loading) {
    return (
      <Screen>
        <Notice>{t('common.loading')}</Notice>
      </Screen>
    );
  }

  if (!hasRole(role, 'member')) {
    return (
      <Screen>
        <Title aria-level={1}>{t('material.title')}</Title>
        <Body>{t('material.membersOnly')}</Body>
        {role === 'anon' ? (
          <Button label={t('material.login')} variant="accent" onPress={() => router.push('/login')} />
        ) : (
          <Button label={t('material.becomeMember')} variant="accent" onPress={() => router.push('/membership')} />
        )}
      </Screen>
    );
  }

  // Mounted only for members, so non-members never query the inventory.
  return <MemberMaterial />;
}

function MemberMaterial() {
  const { t } = useTranslation();
  // An outing's "El club en presta" link opens /material?item=…&from=…&to=… with the form ready.
  const params = useLocalSearchParams<{ item?: string; from?: string; to?: string }>();
  const [from, setFrom] = useState(typeof params.from === 'string' && isValidDay(params.from) ? params.from : '');
  const [to, setTo] = useState(typeof params.to === 'string' && isValidDay(params.to) ? params.to : '');
  const [filter, setFilter] = useState<Filter>('all');
  const [openItem, setOpenItem] = useState<string | null>(typeof params.item === 'string' ? params.item : null);
  const [success, setSuccess] = useState(false);

  const today = useMadridToday();

  // A pickup after the chosen return clears the return.
  const choosePickup = (day: string) => {
    setFrom(day);
    if (to && day > to) setTo('');
  };

  const fromOk = isValidDay(from);
  const toOk = isValidDay(to);
  const orderOk = !fromOk || !toOk || to >= from;
  // A range only when both days are real and in order; otherwise the page shows just the inventory.
  const range = fromOk && toOk && orderOk ? `${from}|${to}` : null;

  const { data: items, reload: reloadItems } = useLoader(fetchItems);
  const { data: mine, reload: reloadMine } = useLoader(fetchMine);
  const fetchAvailability = useCallback(async () => {
    if (!range) return null;
    const [f, tt] = range.split('|');
    return { range, result: await settle(() => getAvailability(f, tt)) };
  }, [range]);
  const { data: availability, reload: reloadAvailability } = useLoader(fetchAvailability);
  // Current stock: free units today. Only once hydrated, so the pre-rendered HTML never depends on the build date.
  const fetchToday = useCallback(async () => {
    if (!today) return null;
    return { today, result: await settle(() => getAvailability(today, today)) };
  }, [today]);
  const { data: todayAvailability, reload: reloadToday } = useLoader(fetchToday);

  // Ignore availability loaded for a previous range until the new one lands.
  const current = availability && availability.range === range ? availability.result : null;
  const free = current && 'value' in current ? current.value : null;
  const freeNow =
    todayAvailability && todayAvailability.today === today && 'value' in todayAvailability.result
      ? todayAvailability.result.value
      : null;

  const reloadAll = () => {
    reloadAvailability();
    reloadToday();
    reloadMine();
  };

  const reserve = async (item: GearItem, qty: number) => {
    if (!range) return;
    await reserveGear(item.id, qty, from, to);
    setOpenItem(null);
    setSuccess(true);
    reloadAll();
  };

  const openForm = (id: string) => {
    setSuccess(false);
    setOpenItem(id);
  };

  const blockedKey = (item: GearItem): string | null => {
    if (!range || !free) return 'material.needDates';
    if ((free[item.id] ?? 0) < 1) return 'material.noneAvailable';
    return null;
  };

  const filters: { value: Filter; label: string }[] = [
    { value: 'all', label: t('material.all') },
    ...CATEGORIES.map((c) => ({ value: c, label: t(`material.categories.${c}`) })),
  ];

  const list = items && 'value' in items ? items.value.filter((i) => filter === 'all' || i.category === filter) : [];

  return (
    <Screen maxWidth={720}>
      <Title aria-level={1}>{t('material.title')}</Title>
      <Body>{t('material.intro')}</Body>

      {mine === undefined ? (
        <Notice>{t('common.loading')}</Notice>
      ) : 'errorKey' in mine ? (
        <View style={styles.block}>
          <Notice tone="error">{t(mine.errorKey)}</Notice>
          <Button label={t('common.retry')} variant="outline" onPress={reloadMine} />
        </View>
      ) : (
        <MyReservations reservations={mine.value} onChanged={reloadAll} />
      )}

      <View style={styles.block}>
        <Title aria-level={2} style={styles.h2}>
          {t('material.dates.heading')}
        </Title>
        <Notice>{t('material.dates.hint')}</Notice>
        <View style={styles.dates}>
          <View style={styles.dateField}>
            <DateField
              label={t('material.dates.pickup')}
              placeholder={t('material.dates.placeholder')}
              value={from}
              min={today ?? undefined}
              onChange={choosePickup}
              error={from && !fromOk ? t('material.dates.badFormat') : undefined}
            />
          </View>
          <View style={styles.dateField}>
            <DateField
              label={t('material.dates.return')}
              placeholder={t('material.dates.placeholder')}
              value={to}
              min={(fromOk ? from : today) ?? undefined}
              onChange={setTo}
              error={
                to && !toOk ? t('material.dates.badFormat') : !orderOk ? t('material.dates.returnBeforePickup') : undefined
              }
            />
          </View>
        </View>
        {current && 'errorKey' in current ? <Notice tone="error">{t(current.errorKey)}</Notice> : null}
      </View>

      {success ? <Notice tone="success">{t('material.reserved')}</Notice> : null}

      <SegmentedChoice label={t('material.filterLabel')} options={filters} value={filter} onChange={setFilter} />

      {items === undefined ? (
        <Notice>{t('common.loading')}</Notice>
      ) : 'errorKey' in items ? (
        <View style={styles.block}>
          <Notice tone="error">{t(items.errorKey)}</Notice>
          <Button label={t('common.retry')} variant="outline" onPress={reloadItems} />
        </View>
      ) : list.length === 0 ? (
        <Notice>{t('material.empty')}</Notice>
      ) : (
        <View style={styles.list}>
          {list.map((item) => {
            const available = free ? (free[item.id] ?? 0) : undefined;
            return (
              <ItemCard
                key={item.id}
                item={item}
                availableNow={freeNow ? (freeNow[item.id] ?? 0) : undefined}
                available={available}
                range={range ? { from, to } : null}
                blockedKey={blockedKey(item)}
                open={openItem === item.id && !!range && !!available}
                onReserve={() => openForm(item.id)}
              >
                <ReserveForm
                  key={`${item.id}|${range}`}
                  itemName={item.name}
                  max={available ?? 0}
                  from={from}
                  to={to}
                  onSubmit={(qty) => reserve(item, qty)}
                  onCancel={() => setOpenItem(null)}
                />
              </ItemCard>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  h2: { fontSize: 24 },
  dates: { flexDirection: 'row', flexWrap: 'wrap', gap: space.md },
  dateField: { flexGrow: 1, flexBasis: 200 },
  list: { gap: space.md },
});
