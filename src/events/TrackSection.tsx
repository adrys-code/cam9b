import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { useHydrated, useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, radius } from '@/theme/tokens';
import { Block } from '@/ui/Detail';
import { ExternalLink } from '@/ui/ExternalLink';
import { MapView, MAP_SUPPORTED } from '@/ui/map/MapView';
import { MonoLabel } from '@/ui/MonoLabel';
import { WikilocLink } from '@/ui/WikilocLink';

import { parseGpx, trackColorAt, trackView, wikilocTitle, type LatLngPoint } from './track';
import { gpxDownloadUrl, loadGpx, type EventTrack } from './trackApi';
import type { EventRow } from './types';

/**
 * The event's Wikiloc links (one list, edited from the event and from its crònica), else the
 * crònica's own older link. `track_url` alone: a row from before the list.
 */
export function trackUrlsOf(event: Partial<Pick<EventRow, 'track_url' | 'track_urls'>>, reportWikiloc: string | null | undefined): string[] {
  if (event.track_urls?.length) return event.track_urls;
  const one = event.track_url || reportWikiloc;
  return one ? [one] : [];
}

/** Whether "Track" has anything to show: a GPX or a Wikiloc link (decide before numbering the block). */
export function hasTrackSection(tracks: EventTrack[], trackUrls: readonly string[]): boolean {
  return trackView({ hasGpx: tracks.length > 0, gpxPoints: 0, trackUrl: trackUrls[0] ?? null }) !== null;
}

type Loaded = { track: EventTrack; color: string; points: LatLngPoint[]; distanceKm: number; url: string | null };

/**
 * "(0N) Track": every GPX track of the event on one map, each in its own colour (`trackColorAt`),
 * with a legend (colour, name, distance, download); else a Wikiloc link card. Never the place pins
 * (that is "Com arribar", `RouteSection`). The GPX files are read client-side and drawn on the
 * interactive map (Google Maps JS / Leaflet on web, the native map in the app; the free Google
 * embed can't draw a line), loaded only after hydration.
 */
export function TrackSection({ label, tracks, trackUrls }: { label: string; tracks: EventTrack[]; trackUrls: readonly string[] }) {
  const { t } = useTranslation();
  const trackUrl = trackUrls[0] ?? null;
  // One link: "Veure el track a Wikiloc"; several: each named after its trail.
  const linkLabel = (url: string) =>
    trackUrls.length > 1 ? `Wikiloc · ${wikilocTitle(url) ?? t('events.track.wikiloc')} →` : `${t('events.track.wikiloc')} →`;
  const links = (filled: boolean) => trackUrls.map((url) => <WikilocLink key={url} url={url} label={linkLabel(url)} filled={filled} />);
  const width = useViewportWidth();
  const hydrated = useHydrated();
  const key = tracks.map((tr) => `${tr.id}:${tr.path}:${tr.name}`).join('|');
  const fetcher = useCallback(async (): Promise<Loaded[]> => {
    return Promise.all(
      tracks.map(async (track, i) => {
        const [text, url] = await Promise.all([loadGpx(track.path), gpxDownloadUrl(track.path, track.name)]);
        const gpx = text ? parseGpx(text) : { points: [], distanceKm: 0 };
        return { track, color: trackColorAt(i), points: gpx.points, distanceKm: gpx.distanceKm, url };
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const { data } = useLoader(fetcher);
  const loading = tracks.length > 0 && data === undefined;
  const drawable = MAP_SUPPORTED ? (data ?? []).filter((d) => d.points.length >= 2) : [];
  const view = trackView({ hasGpx: tracks.length > 0, gpxPoints: Math.max(0, ...drawable.map((d) => d.points.length)), trackUrl });
  if (!view) return null;
  const height = clamp(260, 26, 380, width);

  return (
    <Block label={label}>
      {loading ? (
        <View style={[styles.mapBox, styles.center, { height }]}>
          <MonoLabel size={11} tone="muted">
            {t('events.track.loading')}
          </MonoLabel>
        </View>
      ) : view === 'gpx' ? (
        <View style={[styles.mapBox, { height }]}>
          {hydrated ? (
            <MapView lines={drawable.map((d) => ({ points: d.points, color: d.color }))} style={{ height: '100%' }} accessibilityLabel={t('events.track.mapLabel')} />
          ) : null}
        </View>
      ) : view === 'wikiloc' ? (
        <View style={styles.card}>
          <MonoLabel size={11} tone="muted">
            Wikiloc
          </MonoLabel>
          {links(true)}
        </View>
      ) : null}
      {data?.length ? (
        <View style={styles.legend}>
          {data.map((d) => (
            <View key={d.track.id} style={styles.legendRow}>
              {d.points.length >= 2 && MAP_SUPPORTED ? (
                <View testID="track-swatch" style={[styles.swatch, { backgroundColor: d.color }]} accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />
              ) : null}
              <Text style={styles.trackName}>{d.track.name}</Text>
              {d.distanceKm >= 0.1 ? <Text style={styles.meta}>{t('events.track.distance', { km: d.distanceKm.toFixed(1).replace('.', ',') })}</Text> : null}
              {d.url ? (
                <ExternalLink url={d.url} style={styles.download}>
                  {t('events.track.download', { name: d.track.name })}
                </ExternalLink>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}
      {trackUrl && view !== 'wikiloc' ? (
        <View style={styles.links}>
          {links(false)}
        </View>
      ) : null}
    </Block>
  );
}

const styles = StyleSheet.create({
  mapBox: { backgroundColor: colors.placeholder, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.media, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderColor: colors.ink, borderRadius: radius.panel, backgroundColor: colors.paperRaised, padding: 24, gap: 14, alignItems: 'flex-start' },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  legend: { gap: 14 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 6 },
  swatch: { width: 24, height: 4, borderRadius: radius.pill },
  trackName: { fontFamily: fonts.bodySemiBold, fontSize: 15, color: colors.ink },
  download: {
    fontFamily: fonts.mono,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.ink,
    textDecorationLine: 'underline',
    // A 40 px tap target that takes no more room than the text.
    paddingVertical: 12,
    marginVertical: -12,
  },
  meta: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.muted },
});
