import { router, useLocalSearchParams } from 'expo-router';
import { Fragment, useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, View } from 'react-native';

import { hasRole, useAuth } from '@/auth/AuthProvider';
import { useLoader } from '@/lib/useLoader';
import { GearError, getAvailability, listItems, listMyReservations, reserveGear } from '@/material/api';
import { isValidDay, useMadridToday } from '@/material/dates';
import { groupByCategory } from '@/material/group';
import { ItemCard } from '@/material/ItemCard';
import { MyReservations } from '@/material/MyReservations';
import { ReserveForm } from '@/material/ReserveForm';
import { CATEGORIES, OPEN_STATUSES, type GearCategory, type GearItem } from '@/material/types';
import { useViewportWidth } from '@/public/useWide';
import { colors, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { CARD_GAP, gridColumns, rowsOf } from '@/ui/cardGrid';
import { SegmentedChoice } from '@/ui/Choice';
import { Screen } from '@/ui/Screen';
import { SubTabs } from '@/ui/SubTabs';
import { Body, Notice, Title } from '@/ui/Text';
import { DateRangeField, type DateRange } from '@/ui/DateRangeField';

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

// Dates from an outing link: real days only, and a return before the pickup is dropped.
function initialDates(from: unknown, to: unknown): DateRange {
  const f = typeof from === 'string' && isValidDay(from) ? from : '';
  const t = typeof to === 'string' && isValidDay(to) && (!f || to >= f) ? to : '';
  return { from: f, to: f ? t : '' };
}

/** The page column: the standard 720 px of the member and admin utility pages. */
const MAX_WIDTH = 720;
/** Smallest card: four fit in the 720 px column, two on phones. */
const CARD_MIN = 160;

/** The page's sections (`?s=`), in sub-menu order, as on the admin material page. */
const SECTIONS = ['reservar', 'reserves'] as const;
type Section = (typeof SECTIONS)[number];
const parseSection = (v: unknown): Section => SECTIONS.find((s) => s === v) ?? 'reservar';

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
  const params = useLocalSearchParams<{ item?: string; from?: string; to?: string; s?: string }>();
  // Reserving first; «Les meves reserves» one tab away (/material?s=reserves opens on it).
  const [section, setSection] = useState<Section>(() => parseSection(params.s));
  const [{ from, to }, setDates] = useState(() => initialDates(params.from, params.to));
  const [filter, setFilter] = useState<Filter>('all');
  const [openItem, setOpenItem] = useState<string | null>(typeof params.item === 'string' ? params.item : null);
  const [success, setSuccess] = useState(false);

  const today = useMadridToday();

  // A range only once both days are set (the picker keeps them in order); otherwise just the inventory.
  const range = from && to ? `${from}|${to}` : null;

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

  const openMine = mine && 'value' in mine ? mine.value.filter((r) => OPEN_STATUSES.includes(r.status)).length : 0;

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

  const columns = gridColumns(useViewportWidth(), MAX_WIDTH, CARD_MIN);
  const list = items && 'value' in items ? items.value.filter((i) => filter === 'all' || i.category === filter) : [];

  const renderRows = (cards: GearItem[]) =>
    rowsOf(cards, columns).map((row) => {
      const openHere = row.find((item) => openItem === item.id && !!range && !!free && (free[item.id] ?? 0) > 0);
      return (
        <Fragment key={row[0].id}>
          <View style={styles.row}>
            {row.map((item) => (
              <View key={item.id} style={[styles.cell, { width: `${100 / columns}%` }]}>
                <ItemCard
                  item={item}
                  availableNow={freeNow ? (freeNow[item.id] ?? 0) : undefined}
                  available={free ? (free[item.id] ?? 0) : undefined}
                  range={range ? { from, to } : null}
                  blockedKey={blockedKey(item)}
                  open={openHere?.id === item.id}
                  onReserve={() => openForm(item.id)}
                />
              </View>
            ))}
          </View>
          {/* The form opens under the item's row: the small cards have no room for it. */}
          {openHere && free ? (
            <View style={styles.formPanel}>
              <ReserveForm
                key={`${openHere.id}|${range}`}
                itemName={openHere.name}
                max={free[openHere.id] ?? 0}
                from={from}
                to={to}
                onSubmit={(qty) => reserve(openHere, qty)}
                onCancel={() => setOpenItem(null)}
              />
            </View>
          ) : null}
        </Fragment>
      );
    });

  return (
    <Screen maxWidth={MAX_WIDTH}>
      <Title aria-level={1}>{t('material.title')}</Title>
      <Body>{t('material.intro')}</Body>

      <SubTabs
        label={t('material.sections.label')}
        value={section}
        onChange={(s) => {
          setSection(s);
          // In the URL too, like the admin page: a reload keeps the tab.
          router.setParams({ s });
        }}
        tabs={[
          { value: 'reservar', label: t('material.sections.reserve') },
          { value: 'reserves', label: openMine > 0 ? `${t('material.mine.title')} (${openMine})` : t('material.mine.title') },
        ]}
      />

      {section === 'reserves' ? (
        mine === undefined ? (
          <Notice>{t('common.loading')}</Notice>
        ) : 'errorKey' in mine ? (
          <View style={styles.block}>
            <Notice tone="error">{t(mine.errorKey)}</Notice>
            <Button label={t('common.retry')} variant="outline" onPress={reloadMine} />
          </View>
        ) : (
          <MyReservations reservations={mine.value} onChanged={reloadAll} />
        )
      ) : (
        <>
          <View style={styles.block}>
            <Title aria-level={2} style={styles.h2}>
              {t('material.dates.heading')}
            </Title>
            <Notice>{t('material.dates.hint')}</Notice>
            <DateRangeField
              label={t('material.dates.range')}
              placeholder={t('material.dates.placeholder')}
              value={{ from, to }}
              min={today ?? undefined}
              onChange={setDates}
            />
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
            <View style={styles.grid}>
              {!range ? <Notice>{t('material.needDates')}</Notice> : null}
              {filter === 'all'
                ? // The whole inventory: one section per category, in the club's order.
                  groupByCategory(list).map((g) => (
                    <View key={g.category} style={styles.section}>
                      <Title aria-level={2} style={styles.sectionTitle}>
                        {t(`material.categories.${g.category}`)}
                      </Title>
                      {renderRows(g.items)}
                    </View>
                  ))
                : renderRows(list)}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.sm },
  h2: { fontSize: 24 },
  section: { gap: CARD_GAP },
  sectionTitle: { fontSize: 20, marginTop: space.sm },
  grid: { gap: CARD_GAP },
  row: { flexDirection: 'row', marginHorizontal: -CARD_GAP / 2 },
  cell: { paddingHorizontal: CARD_GAP / 2 },
  formPanel: {
    backgroundColor: colors.surface,
    borderColor: colors.hairline,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
  },
});
