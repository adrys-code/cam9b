import { Link, type Href } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { shortDate } from '@/events/dates';
import { useNowYear } from '@/events/useNowYear';
import { useLoader } from '@/lib/useLoader';
import { useNow } from '@/lib/useNow';
import { useHydrated, useViewportWidth } from '@/public/useWide';
import { EditableSection } from '@/sections/EditableSection';
import type { Background } from '@/sections/model';
import { DataPanel, SectionBand, SectionIntro, SectionPhotos } from '@/sections/parts';
import { clamp, colors, fonts, radius, space } from '@/theme/tokens';
import { MapView, MAP_SUPPORTED } from '@/ui/map/MapView';
import { MonoLabel } from '@/ui/MonoLabel';

import { buildPlaces, placesView, type MapPlace } from './places';
import { listOutingPlaces } from './placesApi';

const noPlaces = () => Promise.resolve([]);

/**
 * "On hem estat": every place the club's outings went (destination pin), past ones as mustard pins
 * and upcoming ones as paper pins. Tapping a pin lists its outings under the map, linking to the
 * crònica (or the outing). Built from the data, so new outings appear on their own. Client-only map
 * (web after hydration, native map in the app); hidden where maps are not supported (Android build
 * without a key), while loading, and when no outing has a pin.
 */
export function PlacesMap({ reportIds, above }: { reportIds?: readonly string[]; /** Background of the section above, for the rule between paper sections. */ above?: Background }) {
  const { t, i18n } = useTranslation();
  const width = useViewportWidth();
  const hydrated = useHydrated();
  const now = useNow();
  const nowYear = useNowYear();
  const lang = i18n.language === 'es' ? 'es' : 'ca';
  const { data } = useLoader(MAP_SUPPORTED ? listOutingPlaces : noPlaces);
  const reportKey = (reportIds ?? []).join(',');
  const places = useMemo(
    () => (data && now !== null ? buildPlaces(data, reportKey ? reportKey.split(',') : [], new Date(now)) : []),
    [data, now, reportKey],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const markers = useMemo(() => places.map((p) => ({ lat: p.lat, lng: p.lng, tone: p.tone, label: p.name })), [places]);
  const onMarkerPress = useCallback((i: number) => setSelectedId(places[i]?.id ?? null), [places]);
  const view = placesView(places);
  if (!MAP_SUPPORTED || !view) return null;

  const selected = places.find((p) => p.id === selectedId) ?? null;
  const tones = new Set(places.map((p) => p.tone));
  const height = clamp(320, 40, 520, width);
  const maxZoom = view.kind === 'single' ? view.zoom : view.maxZoom;

  // An editable section ("On hem estat"): the head is the admin's, the map and its pins stay automatic.
  return (
    <EditableSection address="sortides/mapa">
      {(c) => (
        <SectionBand c={c} testID="places-map" rule above={above} innerStyle={{ paddingVertical: clamp(56, 7, 104, width), gap: space.lg }}>
          <View style={styles.head}>
            <SectionIntro c={c} />
            <SectionPhotos c={c} style={{ maxWidth: 420 }} />
            <View style={styles.legend}>
              {(['past', 'upcoming'] as const)
                .filter((tone) => tones.has(tone))
                .map((tone) => (
                  <View key={tone} style={styles.legendItem}>
                    <View style={[styles.swatch, tone === 'upcoming' ? styles.swatchUpcoming : null, c.tone === 'ink' ? styles.swatchOnInk : null]} />
                    <MonoLabel size={11} tone={c.tone === 'ink' ? 'paper' : 'ink'}>
                      {t(`placesMap.${tone}`)}
                    </MonoLabel>
                  </View>
                ))}
            </View>
          </View>
          <View style={[styles.mapBox, { height }]}>
            {hydrated ? (
              <MapView
                markers={markers}
                onMarkerPress={onMarkerPress}
                maxZoom={maxZoom}
                style={{ height: '100%' }}
                accessibilityLabel={t('placesMap.mapLabel', { count: places.length })}
              />
            ) : null}
          </View>
          <DataPanel c={c}>
            <View accessibilityLiveRegion="polite" aria-live="polite">
              {selected ? (
                <PlaceCard place={selected} lang={lang} nowYear={nowYear} />
              ) : (
                <MonoLabel tone="muted" size={11}>
                  {t('placesMap.hint', { count: places.length })}
                </MonoLabel>
              )}
            </View>
          </DataPanel>
        </SectionBand>
      )}
    </EditableSection>
  );
}

function PlaceCard({ place, lang, nowYear }: { place: MapPlace; lang: 'ca' | 'es'; nowYear: number | undefined }) {
  const { t } = useTranslation();
  return (
    <View style={styles.card} testID="places-map-card">
      <MonoLabel tone="muted" size={11}>
        {t('sortides.yearCount', { count: place.visits.length })}
      </MonoLabel>
      <Text style={styles.placeName} accessibilityRole="header" aria-level={3}>
        {place.name}
      </Text>
      {place.visits.map((v) => (
        <View key={v.eventId} style={styles.visit}>
          <MonoLabel tone={v.upcoming ? 'mustard' : 'muted'} size={11}>
            {(v.upcoming ? `${t('placesMap.upcomingOne')} · ` : '') + shortDate(v.startsAt, lang, nowYear)}
          </MonoLabel>
          <Link href={v.href as Href} style={visitLink}>
            {v.title}
          </Link>
        </View>
      ))}
    </View>
  );
}

// One style object, not an array: expo-router's Link writes web styles straight to the <a>.
const visitLink = {
  fontFamily: fonts.bodySemiBold,
  fontSize: 16,
  lineHeight: 22,
  color: colors.ink,
  textDecorationLine: 'underline',
  alignSelf: 'flex-start',
} as const;

const styles = StyleSheet.create({
  head: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'flex-end', gap: space.lg },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: space.lg, alignItems: 'center' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  swatch: { width: 16, height: 16, borderRadius: radius.pill, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.mustard },
  swatchUpcoming: { backgroundColor: colors.paper },
  swatchOnInk: { borderColor: colors.paper },
  mapBox: { backgroundColor: colors.placeholder, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.media, overflow: 'hidden' },
  card: { borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel, backgroundColor: colors.paperRaised, padding: space.lg, gap: 12, maxWidth: 640 },
  placeName: { fontFamily: fonts.serifItalic, fontSize: 32, lineHeight: 36, color: colors.ink },
  visit: { gap: 2, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.hairline },
});
