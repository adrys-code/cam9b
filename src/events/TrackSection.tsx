import { useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { useLoader } from '@/lib/useLoader';
import { useHydrated, useViewportWidth } from '@/public/useWide';
import { clamp, colors, fonts, radius } from '@/theme/tokens';
import { Block } from '@/ui/Detail';
import { ExternalLink } from '@/ui/ExternalLink';
import { EMBED_SUPPORTED, GoogleMapEmbed } from '@/ui/map/GoogleMapEmbed';
import { pinsTarget } from '@/ui/map/googleEmbed';
import { MapView, MAP_SUPPORTED } from '@/ui/map/MapView';
import { MonoLabel } from '@/ui/MonoLabel';

import { placePins } from './places';
import { parseGpx, trackView } from './track';
import { gpxDownloadUrl, loadGpx } from './trackApi';
import type { EventRow } from './types';

/** The event's planned route, else the crònica's Wikiloc link. */
export function trackUrlOf(event: EventRow, reportWikiloc: string | null | undefined): string | null {
  return event.track_url || reportWikiloc || null;
}

/** Whether "Mapa i track" has anything to show (decide before numbering the block). */
export function hasTrackSection(event: EventRow, reportWikiloc: string | null | undefined): boolean {
  return trackView({ hasGpx: !!event.track_path, gpxPoints: 0, trackUrl: trackUrlOf(event, reportWikiloc), pins: EMBED_SUPPORTED ? placePins(event) : [] }) !== null;
}

/**
 * "(04) Mapa i track": the GPX route on the map (with download), else a Wikiloc link card, else
 * the meeting/destination pins on a Google map (the route between them when both exist). The GPX
 * is read client-side and drawn with Leaflet (the free Google embed can't draw a line), loaded
 * only after hydration.
 */
export function TrackSection({ label, event, reportWikiloc }: { label: string; event: EventRow; reportWikiloc?: string | null }) {
  const { t } = useTranslation();
  const width = useViewportWidth();
  const hydrated = useHydrated();
  const path = event.track_path;
  const fetcher = useCallback(async () => {
    if (!path) return null;
    const [text, url] = await Promise.all([loadGpx(path), gpxDownloadUrl(path)]);
    return { gpx: text ? parseGpx(text) : { points: [], distanceKm: 0 }, url };
  }, [path]);
  const { data } = useLoader(fetcher);
  const trackUrl = trackUrlOf(event, reportWikiloc);
  const pins = EMBED_SUPPORTED ? placePins(event) : [];
  const loading = !!path && data === undefined;
  const view = trackView({ hasGpx: !!path, gpxPoints: MAP_SUPPORTED ? (data?.gpx.points.length ?? 0) : 0, trackUrl, pins });
  if (!view) return null;
  const height = clamp(260, 26, 380, width);
  const map = (props: Parameters<typeof MapView>[0]) => (
    <View style={[styles.mapBox, { height }]}>{hydrated ? <MapView {...props} style={{ height: '100%' }} accessibilityLabel={t('events.track.mapLabel')} /> : null}</View>
  );

  return (
    <Block label={label}>
      {loading ? (
        <View style={[styles.mapBox, styles.center, { height }]}>
          <MonoLabel size={11} tone="muted">
            {t('events.track.loading')}
          </MonoLabel>
        </View>
      ) : view === 'gpx' ? (
        map({ line: data!.gpx.points })
      ) : view === 'pins' ? (
        <GoogleMapEmbed target={pinsTarget(pins)} height={height} title={t('events.track.mapLabel')} bordered />
      ) : view === 'wikiloc' ? (
        <View style={styles.card}>
          <MonoLabel size={11} tone="muted">
            Wikiloc
          </MonoLabel>
          <ExternalLink url={trackUrl!} style={styles.cardLink}>
            {`${t('events.track.wikiloc')} →`}
          </ExternalLink>
        </View>
      ) : null}
      <View style={styles.links}>
        {view === 'gpx' && data!.gpx.distanceKm >= 0.1 ? (
          <Text style={styles.meta}>{t('events.track.distance', { km: data!.gpx.distanceKm.toFixed(1).replace('.', ',') })}</Text>
        ) : null}
        {data?.url ? (
          <ExternalLink url={data.url} style={styles.button}>
            {t('events.track.download')}
          </ExternalLink>
        ) : null}
        {trackUrl && view !== 'wikiloc' ? (
          <ExternalLink url={trackUrl} style={styles.button}>
            {`${t('events.track.wikiloc')} →`}
          </ExternalLink>
        ) : null}
      </View>
    </Block>
  );
}

const button = {
  fontFamily: fonts.monoMedium,
  fontSize: 13,
  letterSpacing: 1.3,
  textTransform: 'uppercase',
  color: colors.ink,
  borderWidth: 1,
  borderColor: colors.ink,
  borderRadius: 2,
  paddingVertical: 14,
  paddingHorizontal: 20,
} as const;

const styles = StyleSheet.create({
  mapBox: { backgroundColor: colors.placeholder, borderWidth: 1, borderColor: colors.ink, borderRadius: radius.media, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center' },
  card: { borderWidth: 1, borderColor: colors.ink, backgroundColor: colors.paperRaised, padding: 24, gap: 14, alignItems: 'flex-start' },
  cardLink: { ...button, backgroundColor: colors.ink, color: colors.paper, borderColor: colors.ink },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, alignItems: 'center' },
  button: { ...button },
  meta: { fontFamily: fonts.mono, fontSize: 12, letterSpacing: 1.2, textTransform: 'uppercase', color: colors.muted },
});
