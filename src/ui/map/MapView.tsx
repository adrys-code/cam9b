// Native (Android/iOS) map with react-native-maps: Google Maps on Android (key baked in at build
// time, see app.config.js), Apple Maps on iOS. Same props as the web MapView.web.tsx (Google
// Maps JS / Leaflet); keep both exports identical. Without an Android key MAP_SUPPORTED is false
// and callers keep the text-only fallback (the Google Maps SDK would crash without one).
import Constants from 'expo-constants';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import RNMapView, { Marker, Polyline, PROVIDER_GOOGLE } from 'react-native-maps';

import { colors, radius } from '@/theme/tokens';

import { fitRegion, fromNative, nativeMapsSupported, regionAround, toNative } from './nativeMap';
import { DEFAULT_CENTER, DEFAULT_ZOOM, routeLines, type LatLng, type MapMarker, type MapViewProps } from './types';

export const MAP_SUPPORTED = nativeMapsSupported(Platform.OS, Constants.expoConfig?.extra);

/** Same look as the web pins: a mustard (or, upcoming, paper) dot with an ink ring. */
function Dot({ small = false, tone = 'past' }: { small?: boolean; tone?: MapMarker['tone'] }) {
  const s = small ? 16 : 22;
  return <View style={[styles.dot, { width: s, height: s, backgroundColor: tone === 'upcoming' ? colors.paper : colors.mustard }]} />;
}

const CENTRE = { x: 0.5, y: 0.5 };

export function MapView({
  pin = null,
  pins,
  markers,
  onMarkerPress,
  maxZoom,
  line,
  lines,
  center,
  zoom = DEFAULT_ZOOM,
  onPress,
  style,
  accessibilityLabel,
}: MapViewProps) {
  const map = useRef<RNMapView>(null);
  const [ready, setReady] = useState(false);
  const tracks = routeLines(line, lines);
  const points: LatLng[] = [...tracks.flatMap((l) => l.points), ...(pins ?? []), ...(markers ?? []).map((m) => ({ lat: m.lat, lng: m.lng }))];
  const fit = fitRegion(points, { maxZoom, wide: !!markers?.length });
  // The picker's search result or the current pin, when there is nothing else to frame.
  const focus = center ?? (pin && !points.length ? pin : null);
  const [initialRegion] = useState(() => fit ?? regionAround(focus ?? DEFAULT_CENTER, zoom));

  // Frame the pins/line whenever they change.
  const fitKey = JSON.stringify(fit);
  useEffect(() => {
    if (ready && fit) map.current?.animateToRegion(fit, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, fitKey]);

  // Re-centre on a new focus, never zooming out from where the user is.
  const focusKey = focus ? `${focus.lat},${focus.lng},${zoom}` : '';
  useEffect(() => {
    const m = map.current;
    if (!ready || !m || fit) return;
    if (!focus) {
      m.animateToRegion(regionAround(DEFAULT_CENTER, zoom), 0);
      return;
    }
    const target = toNative(focus);
    void m.getCamera().then((cam) => m.animateCamera({ center: target, zoom: Math.max(zoom, cam.zoom ?? zoom) }, { duration: 0 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, focusKey]);

  return (
    <RNMapView
      ref={map}
      provider={Platform.OS === 'android' ? PROVIDER_GOOGLE : undefined}
      style={[styles.map, style]}
      initialRegion={initialRegion}
      accessibilityLabel={accessibilityLabel}
      onMapReady={() => setReady(true)}
      onPress={
        onPress
          ? (e) => {
              // Android also reports marker taps to the map: those are not a picked point.
              if (e.nativeEvent.action === 'marker-press') return;
              onPress(fromNative(e.nativeEvent.coordinate));
            }
          : undefined
      }
      // Every map pans with one finger, read-only ones too (owner's call: a map you can't move
      // felt broken). The page scrolls by swiping outside the map.
      scrollEnabled
      zoomEnabled
      zoomControlEnabled
      rotateEnabled={false}
      pitchEnabled={false}
      toolbarEnabled={false}
      showsPointsOfInterests={false}
      moveOnMarkerPress={false}
    >
      {tracks.map((l, i) => (
        <Fragment key={`l${i}`}>
          <Polyline coordinates={l.points.map(toNative)} strokeColor={l.color} strokeWidth={4} />
          <Marker coordinate={toNative(l.points[0])} anchor={CENTRE} tracksViewChanges={false} tappable={false}>
            <Dot small />
          </Marker>
        </Fragment>
      ))}
      {(pins ?? []).map((p, i) => (
        <Marker key={`p${i}`} coordinate={toNative(p)} anchor={CENTRE} tracksViewChanges={false} tappable={false}>
          <Dot />
        </Marker>
      ))}
      {(markers ?? []).map((p, i) => (
        <Marker
          key={`m${i}`}
          coordinate={toNative(p)}
          anchor={CENTRE}
          tracksViewChanges={false}
          accessibilityLabel={p.label}
          onPress={() => onMarkerPress?.(i)}
        >
          <Dot tone={p.tone} />
        </Marker>
      ))}
      {pin ? (
        <Marker
          coordinate={toNative(pin)}
          anchor={CENTRE}
          tracksViewChanges={false}
          draggable={!!onPress}
          onDragEnd={(e) => onPress?.(fromNative(e.nativeEvent.coordinate))}
        >
          <Dot />
        </Marker>
      ) : null}
    </RNMapView>
  );
}

const styles = StyleSheet.create({
  map: { width: '100%', height: 280, backgroundColor: colors.placeholder, borderRadius: radius.media, overflow: 'hidden' },
  dot: { borderRadius: radius.pill, borderWidth: 3, borderColor: colors.ink },
});
