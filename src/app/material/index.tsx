import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { hasRole, useAuth } from '@/auth/AuthProvider';
import { useLoader } from '@/lib/useLoader';
import { GearError, getAvailability, listItems, listMyReservations, reserveGearMany } from '@/material/api';
import { BookingPanel } from '@/material/BookingPanel';
import {
  addOne,
  bookingLines,
  categoryCounts,
  filterItems,
  reconcile,
  step,
  totalPieces,
  type CategoryFilter,
  type Selection,
} from '@/material/booking';
import { formatDockRange, isValidDay, useMadridToday } from '@/material/dates';
import { GearRow, GearRowFiller } from '@/material/GearRow';
import { GearTile, GearTileFiller } from '@/material/GearTile';
import { groupByCategory } from '@/material/group';
import { MyReservations } from '@/material/MyReservations';
import { OPEN_STATUSES, type GearItem } from '@/material/types';
import { useViewportWidth } from '@/public/useWide';
import { CategoryChips } from '@/shop/CategoryChips';
import { clamp, colors, fonts, layout as siteLayout, radius, space } from '@/theme/tokens';
import { Button } from '@/ui/Button';
import { rowsOf } from '@/ui/cardGrid';
import { SegmentedChoice } from '@/ui/Choice';
import { toLang } from '@/ui/dateFormat';
import { DateRangeField, type DateRange } from '@/ui/DateRangeField';
import { Page } from '@/ui/Screen';
import { SectionContainer } from '@/ui/Section';
import { EditablePageHeader } from '@/sections/EditablePageHeader';
import { SubTabs } from '@/ui/SubTabs';
import { CategoryList } from '@/ui/CategoryList';
import { Pager } from '@/ui/Pager';
import { pageOf, pageSize } from '@/ui/paging';
import { StableHeight } from '@/ui/StableHeight';
import { Body, Notice } from '@/ui/Text';
import { TextField } from '@/ui/TextField';

type Loaded<T> = { value: T } | { errorKey: string };
type View_ = 'cards' | 'list';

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

/** The page column: wide, so the sidebar, the catalogue and «La teva reserva» sit side by side. */
const MAX_WIDTH = 1320;
/** From this page width: sidebar + catalogue + «La teva reserva»; below WITH_SIDEBAR, filters on top. */
const THREE_COLUMNS = 1100;
const WITH_SIDEBAR = 900;
const SIDEBAR_W = 240;
const PANEL_W = 300;
const COLUMN_GAP = 28;

/** Sticky columns on the web (native scroll views have no `position: sticky`). */
const sticky: ViewStyle = Platform.OS === 'web' ? ({ position: 'sticky', top: 24 } as unknown as ViewStyle) : {};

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
      <MaterialShell>
        <Notice>{t('common.loading')}</Notice>
      </MaterialShell>
    );
  }

  if (!hasRole(role, 'member')) {
    return (
      <MaterialShell>
        <View style={styles.gate}>
          <Body>{t('material.membersOnly')}</Body>
          {role === 'anon' ? (
            <Button label={t('material.login')} variant="accent" onPress={() => router.push('/login')} />
          ) : (
            <Button label={t('material.becomeMember')} variant="accent" onPress={() => router.push('/membership')} />
          )}
        </View>
      </MaterialShell>
    );
  }

  // Mounted only for members, so non-members never query the inventory.
  return <MemberMaterial />;
}

/**
 * The page frame, as on the other section pages: the club's editable header band
 * (`material/capcalera`, admins get «Editar»), then the page's own content in a wide column.
 */
function MaterialShell({ children }: { children: ReactNode }) {
  const width = useViewportWidth();
  const gutter = clamp(siteLayout.gutter[0], siteLayout.gutter[1], siteLayout.gutter[2], width);
  return (
    <Page>
      <EditablePageHeader address="material/capcalera" />
      <SectionContainer innerStyle={{ maxWidth: MAX_WIDTH + 2 * gutter, paddingTop: space.lg, paddingBottom: 72, gap: space.lg }}>{children}</SectionContainer>
    </Page>
  );
}

function MemberMaterial() {
  const { t, i18n } = useTranslation();
  // An outing's "El club en presta" link opens /material?item=…&from=…&to=… with that item picked.
  const params = useLocalSearchParams<{ item?: string; from?: string; to?: string; s?: string }>();
  // Reserving first; «Les meves reserves» one tab away (/material?s=reserves opens on it).
  const [section, setSection] = useState<Section>(() => parseSection(params.s));
  const [{ from, to }, setDates] = useState(() => initialDates(params.from, params.to));
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<View_>('cards');
  const [picked, setPicked] = useState<Selection>({});
  const [linkItem, setLinkItem] = useState<string | null>(typeof params.item === 'string' ? params.item : null);
  const [busy, setBusy] = useState(false);
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // The catalogue page, for one set of filters: new filters start again at page 1.
  const [paging, setPaging] = useState({ key: '', page: 0 });

  const today = useMadridToday();
  const width = useViewportWidth();
  const layout = width >= THREE_COLUMNS ? 'wide' : width >= WITH_SIDEBAR ? 'sidebar' : 'narrow';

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

  // What is picked, derived (no effects): the outing link's item until the member changes anything,
  // then their own picks; always trimmed to what is free for the dates (new dates may have fewer).
  const seed = linkItem && free ? addOne({}, linkItem, free[linkItem] ?? 0) : picked;
  const sel = reconcile(seed, free);

  const openMine = mine && 'value' in mine ? mine.value.filter((r) => OPEN_STATUSES.includes(r.status)).length : 0;

  const all = items && 'value' in items ? items.value : [];
  // The catalogue's order (club categories, legacy ones last): «La teva reserva» lists them so.
  const ordered = groupByCategory(all).flatMap((g) => g.items);
  const total = totalPieces(sel);
  const freeOf = (id: string) => (free ? (free[id] ?? 0) : 0);

  const reloadAll = () => {
    reloadAvailability();
    reloadToday();
    reloadMine();
  };

  // Functional updates, so quick taps in a row all count. The outing link's item becomes a real
  // pick on the first change (read from a ref: two taps in one tick must not both seed it).
  const linkRef = useRef(linkItem);
  const change = (next: (s: Selection) => Selection) => {
    setSuccess(false);
    setErrorKey(null);
    const link = linkRef.current;
    linkRef.current = null;
    setLinkItem(null);
    setPicked((p) => next(reconcile(link && free ? addOne({}, link, free[link] ?? 0) : p, free)));
  };
  const add = (item: GearItem) => change((s) => addOne(s, item.id, freeOf(item.id)));
  const stepItem = (id: string, delta: number) => change((s) => step(s, id, delta, freeOf(id)));
  const removeItem = (id: string) => change((s) => step(s, id, -(s[id] ?? 0), freeOf(id)));

  const reserve = async () => {
    const lines = bookingLines(sel, ordered);
    if (!range || lines.length === 0) return;
    setBusy(true);
    setErrorKey(null);
    try {
      await reserveGearMany(lines, from, to);
      setPicked({});
      linkRef.current = null;
      setLinkItem(null);
      setSuccess(true);
      setSheetOpen(false);
      reloadAll();
    } catch (e) {
      setErrorKey(errorKeyOf(e));
    } finally {
      setBusy(false);
    }
  };

  const blockedKey = (item: GearItem): string | null => {
    if (!range || !free) return 'material.needDates';
    if (freeOf(item.id) < 1) return 'material.noneAvailable';
    return null;
  };

  const rangeValue = range ? { from, to } : null;
  const counts = categoryCounts(all);
  const categories: { value: CategoryFilter; label: string; count: number }[] = [
    { value: 'all', label: t('material.all'), count: counts.all ?? 0 },
    ...groupByCategory(all).map((g) => ({ value: g.category, label: t(`material.categories.${g.category}`), count: g.items.length })),
  ];
  // One flat list in the club's order, paged: «Tot» labels each item with its category.
  const shown = groupByCategory(filterItems(all, category, query)).flatMap((g) => g.items);
  const showCategory = category === 'all';
  const panelLines = bookingLines(sel, ordered).map((l) => ({ item: all.find((i) => i.id === l.itemId)!, qty: l.qty, free: freeOf(l.itemId) }));

  // Cards per row in the catalogue column: as many of at least `min` px as fit, never fewer than two.
  const gutter = clamp(siteLayout.gutter[0], siteLayout.gutter[1], siteLayout.gutter[2], width);
  const content = Math.min(Math.max(width - 2 * gutter, 0), MAX_WIDTH);
  const mainWidth =
    layout === 'wide' ? content - SIDEBAR_W - PANEL_W - 2 * COLUMN_GAP : layout === 'sidebar' ? content - SIDEBAR_W - COLUMN_GAP : content;
  const tileGap = layout === 'narrow' ? space.sm : 10;
  // Wide enough for «Treure» and the − N + stepper: two cards per row on phones.
  const tileMin = layout === 'narrow' ? 140 : 128;
  const columns = Math.max(2, Math.floor((mainWidth + tileGap) / (tileMin + tileGap)));

  const pageKey = `${category}|${query}|${range}|${view}`;
  const size = pageSize(view, columns);
  const pg = pageOf(shown, paging.key === pageKey ? paging.page : 0, size);
  const goTo = (page: number) => setPaging({ key: pageKey, page });
  const fillers = size - pg.items.length;

  const dateField = (
    <DateRangeField
      label={t('material.dates.range')}
      placeholder={t('material.dates.placeholder')}
      value={{ from, to }}
      min={today ?? undefined}
      onChange={setDates}
    />
  );
  const search = (
    <TextField label={t('material.search')} placeholder={t('material.searchPlaceholder')} value={query} onChangeText={setQuery} autoCorrect={false} />
  );
  const viewChoice = (
    <SegmentedChoice
      label={t('material.view.label')}
      options={[
        { value: 'cards', label: t('material.view.cards') },
        { value: 'list', label: t('material.view.list') },
      ]}
      value={view}
      onChange={setView}
      inline={layout === 'narrow'}
    />
  );

  const catalogue = (
    <View style={styles.catalogue}>
      {success ? <Notice tone="success">{t('material.reserved')}</Notice> : null}
      {!range ? <Notice>{t('material.needDates')}</Notice> : null}
      {current && 'errorKey' in current ? <Notice tone="error">{t(current.errorKey)}</Notice> : null}
      {/* Never shorter than a full page: a short page, a small category or no match keep the footer put. */}
      <StableHeight resetKey={`${view}|${columns}|${layout}`} testID="catalogue-page">
        {items === undefined ? (
          <Notice>{t('common.loading')}</Notice>
        ) : 'errorKey' in items ? (
          <View style={styles.block}>
            <Notice tone="error">{t(items.errorKey)}</Notice>
            <Button label={t('common.retry')} variant="outline" onPress={reloadItems} />
          </View>
        ) : all.length === 0 ? (
          <Notice>{t('material.empty')}</Notice>
        ) : shown.length === 0 ? (
          <Notice>{t('material.noMatch')}</Notice>
        ) : view === 'cards' ? (
          <View style={{ gap: tileGap }}>
            {rowsOf([...pg.items, ...Array<null>(fillers).fill(null)], columns).map((row, r) => (
              <View key={r} style={[styles.tileRow, { marginHorizontal: -tileGap / 2 }]}>
                {row.map((item, c) => (
                  <View key={item?.id ?? `filler-${c}`} style={{ width: `${100 / columns}%`, paddingHorizontal: tileGap / 2 }}>
                    {item ? (
                      <GearTile
                        item={item}
                        picked={sel[item.id] ?? 0}
                        free={free ? freeOf(item.id) : undefined}
                        freeNow={freeNow ? (freeNow[item.id] ?? 0) : undefined}
                        range={rangeValue}
                        blockedKey={blockedKey(item)}
                        showCategory={showCategory}
                        onAdd={() => add(item)}
                        onRemove={() => removeItem(item.id)}
                        onStep={(d) => stepItem(item.id, d)}
                      />
                    ) : (
                      <GearTileFiller showCategory={showCategory} />
                    )}
                  </View>
                ))}
              </View>
            ))}
          </View>
        ) : (
          <View style={styles.list}>
            {pg.items.map((item) => (
              <GearRow
                key={item.id}
                item={item}
                picked={sel[item.id] ?? 0}
                free={free ? freeOf(item.id) : undefined}
                freeNow={freeNow ? (freeNow[item.id] ?? 0) : undefined}
                range={rangeValue}
                blockedKey={blockedKey(item)}
                showCategory={showCategory}
                narrow={layout === 'narrow'}
                onAdd={() => add(item)}
                onRemove={() => removeItem(item.id)}
                onStep={(d) => stepItem(item.id, d)}
              />
            ))}
            {Array.from({ length: fillers }, (_, i) => (
              <GearRowFiller key={`filler-${i}`} narrow={layout === 'narrow'} />
            ))}
          </View>
        )}
      </StableHeight>
      <Pager page={pg.page} pageCount={pg.pageCount} onChange={goTo} />
    </View>
  );

  const panel = (bare: boolean) => (
    <BookingPanel
      lines={panelLines}
      total={total}
      busy={busy}
      errorKey={errorKey}
      onStep={stepItem}
      onReserve={reserve}
      bare={bare}
    />
  );

  let body: ReactNode;
  if (layout === 'narrow') {
    body = (
      <View style={styles.block}>
        <View style={styles.topFilters}>
          {dateField}
          <CategoryChips
            compact
            label={t('material.filterLabel')}
            chips={categories.map((c) => ({ value: c.value, label: c.label, count: c.count }))}
            chipLabel={(c) => t('material.categoryChip', { name: c.label, count: c.count })}
            value={category}
            onChange={(v) => setCategory((v ?? 'all') as CategoryFilter)}
          />
          {search}
          {viewChoice}
        </View>
        {catalogue}
      </View>
    );
  } else {
    body = (
      <View style={styles.columns}>
        <View style={[styles.sidebar, sticky]}>
          {dateField}
          {search}
          <CategoryList label={t('material.filterLabel')} options={categories} value={category} onChange={setCategory} />
          {viewChoice}
        </View>
        <View style={styles.main}>{catalogue}</View>
        {layout === 'wide' ? <View style={[styles.panelColumn, sticky]}>{panel(false)}</View> : null}
      </View>
    );
  }

  // Phones and medium widths: «La teva reserva» is a bar pinned to the bottom, opening a sheet.
  const dock =
    layout !== 'wide' && section === 'reservar' && total > 0 ? (
      <SafeAreaView edges={['bottom']} style={styles.dockSafe}>
        <View style={styles.dock} testID="booking-dock">
          <Text style={styles.dockText} numberOfLines={1}>
            {range
              ? t('material.booking.summary', { pieces: t('material.booking.pieces', { count: total }), dates: formatDockRange(from, to, toLang(i18n.language)) })
              : t('material.booking.pieces', { count: total })}
          </Text>
          <Button variant="accent" compact label={t('material.booking.reserve')} onPress={() => setSheetOpen(true)} />
        </View>
      </SafeAreaView>
    ) : null;

  return (
    <View style={styles.page}>
      <MaterialShell>
        <SubTabs
          variant="page"
          label={t('material.sections.label')}
          value={section}
          onChange={(s) => {
            setSection(s);
            // In the URL too, like the admin page: a reload keeps the tab.
            router.setParams({ s });
          }}
          tabs={[
            { value: 'reservar', label: t('material.sections.reserve') },
            {
              value: 'reserves',
              label: t('material.mine.title'),
              badge: openMine,
              badgeLabel: `${t('material.mine.title')} (${openMine})`,
            },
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
          body
        )}
      </MaterialShell>
      {dock}
      <Modal visible={sheetOpen && layout !== 'wide'} transparent animationType="fade" onRequestClose={() => setSheetOpen(false)}>
        <View style={styles.sheetLayer}>
          <Pressable
            accessibilityLabel={t('material.booking.close')}
            focusable={false}
            onPress={() => setSheetOpen(false)}
            style={StyleSheet.flatten([StyleSheet.absoluteFill, styles.scrim])}
          />
          <SafeAreaView edges={['bottom']} style={styles.sheet} accessibilityViewIsModal>
            <View style={styles.sheetClose}>
              <Button variant="ghost" compact label={t('material.booking.close')} onPress={() => setSheetOpen(false)} />
            </View>
            <ScrollView>{panel(true)}</ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: colors.bg },
  gate: { gap: space.md, alignItems: 'flex-start' },
  block: { gap: space.md },
  topFilters: { gap: space.sm },
  columns: { flexDirection: 'row', alignItems: 'flex-start', gap: COLUMN_GAP },
  sidebar: {
    width: SIDEBAR_W,
    gap: space.md,
    padding: space.md,
    borderWidth: 1,
    borderColor: colors.hairline,
    borderRadius: radius.panel,
    backgroundColor: colors.surface,
  },
  main: { flex: 1, minWidth: 0 },
  panelColumn: { width: PANEL_W },
  catalogue: { gap: 22 },
  tileRow: { flexDirection: 'row' },
  list: { borderTopWidth: 1, borderTopColor: colors.ink },
  dockSafe: { backgroundColor: colors.ink },
  dock: { flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingHorizontal: space.md, paddingVertical: space.sm + 4 },
  dockText: { flex: 1, minWidth: 0, fontFamily: fonts.bodySemiBold, fontSize: 15, lineHeight: 20, color: colors.paper },
  sheetLayer: { flex: 1, justifyContent: 'flex-end' },
  scrim: { backgroundColor: colors.scrim },
  sheet: {
    maxHeight: '85%',
    backgroundColor: colors.paper,
    borderTopLeftRadius: radius.panel,
    borderTopRightRadius: radius.panel,
    paddingHorizontal: space.lg,
    paddingBottom: space.lg,
  },
  sheetClose: { alignItems: 'flex-end', paddingTop: space.sm },
});
