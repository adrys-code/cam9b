// Google Maps JavaScript API map, web only (MapView.web.tsx picks it when there is a key). The
// script is loaded lazily inside an effect (after hydration, never during the static pre-render);
// before that it is the same placeholder box as the Leaflet map. If the script fails or Google
// rejects the key, `onFail` hands over to the Leaflet fallback.
import i18next from 'i18next';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { View } from 'react-native';

import { env } from '@/lib/env';
import { colors, radius } from '@/theme/tokens';

import { buildMapOptions, loadGoogleMaps, onGoogleAuthFailure, toLatLng, type GoogleLibs } from './googleMap';
import { DEFAULT_CENTER, DEFAULT_ZOOM, routeLines, type LatLng, type MapMarker, type MapViewProps } from './types';

/**
 * Same look as the Leaflet pins: a mustard dot with an ink ring (SVG circle centred on 0,0); an
 * 'upcoming' marker is a paper dot with the same ring.
 */
function pinIcon(small = false, tone: MapMarker['tone'] = 'past'): google.maps.Symbol {
  const r = small ? 6.5 : 9;
  return {
    path: `M ${-r},0 a ${r},${r} 0 1,0 ${2 * r},0 a ${r},${r} 0 1,0 ${-2 * r},0`,
    fillColor: tone === 'upcoming' ? colors.paper : colors.mustard,
    fillOpacity: 1,
    strokeColor: colors.ink,
    strokeWeight: 3,
    scale: 1,
  };
}

type Overlay = { setMap(map: google.maps.Map | null): void };

export function GoogleMapView({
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
  onFail,
}: MapViewProps & { onFail: () => void }) {
  const box = useRef<HTMLElement | null>(null);
  const map = useRef<google.maps.Map | null>(null);
  const lib = useRef<GoogleLibs | null>(null);
  const overlays = useRef<Overlay[]>([]);
  const press = useRef(onPress);
  const markerPress = useRef(onMarkerPress);
  const fail = useRef(onFail);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    press.current = onPress;
    markerPress.current = onMarkerPress;
    fail.current = onFail;
  }, [onPress, onMarkerPress, onFail]);

  // Create the map once, after mount.
  useEffect(() => {
    let alive = true;
    const off = onGoogleAuthFailure(() => alive && fail.current());
    loadGoogleMaps(env.googleMapsKey, i18next.language)
      .then((g) => {
        const el = box.current;
        if (!alive || !el) return;
        const m = new g.maps.Map(el, buildMapOptions({ center: DEFAULT_CENTER, zoom, interactive: !!press.current }));
        m.addListener('click', (e: google.maps.MapMouseEvent) => {
          const p = toLatLng(e.latLng);
          if (p) press.current?.(p);
        });
        lib.current = g;
        map.current = m;
        setReady(true);
      })
      .catch(() => {
        if (alive) fail.current();
      });
    return () => {
      alive = false;
      off();
      for (const o of overlays.current) o.setMap(null);
      overlays.current = [];
      if (map.current) lib.current?.core.event.clearInstanceListeners(map.current);
      map.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Draw pins/line and frame them.
  const key = JSON.stringify([pin, pins, markers, line, lines, !!onPress, maxZoom]);
  useEffect(() => {
    const g = lib.current;
    const m = map.current;
    if (!ready || !g || !m) return;
    for (const o of overlays.current) o.setMap(null);
    const drawn: Overlay[] = [];
    const points: LatLng[] = [];
    const marker = (p: LatLng, small = false, draggable = false) => {
      const mk = new g.marker.Marker({ map: m, position: p, icon: pinIcon(small), clickable: draggable, draggable });
      drawn.push(mk);
      return mk;
    };
    for (const l of routeLines(line, lines)) {
      drawn.push(new g.maps.Polyline({ map: m, path: l.points, strokeColor: l.color, strokeWeight: 4, strokeOpacity: 0.9, clickable: false }));
      marker(l.points[0], true);
      points.push(...l.points);
    }
    for (const p of pins ?? []) {
      marker(p);
      points.push(p);
    }
    (markers ?? []).forEach((p, i) => {
      const mk = new g.marker.Marker({ map: m, position: { lat: p.lat, lng: p.lng }, icon: pinIcon(false, p.tone), clickable: true, draggable: false, title: p.label });
      mk.addListener('click', () => markerPress.current?.(i));
      drawn.push(mk);
      points.push({ lat: p.lat, lng: p.lng });
    });
    if (pin) {
      // In the picker the pin can also be dragged.
      const mk = marker(pin, false, !!onPress);
      if (onPress) {
        mk.addListener('dragend', (e: google.maps.MapMouseEvent) => {
          const p = toLatLng(e.latLng);
          if (p) press.current?.(p);
        });
      }
    }
    overlays.current = drawn;
    if (points.length > 1) {
      const bounds = new g.core.LatLngBounds();
      for (const p of points) bounds.extend(p);
      // Tappable markers keep clear of the edges and the zoom buttons.
      m.fitBounds(bounds, markers?.length ? 48 : 24);
      // fitBounds has no maxZoom: clamp like Leaflet (15) once it settles.
      const most = maxZoom ?? 15;
      g.core.event.addListenerOnce(m, 'idle', () => {
        if ((m.getZoom() ?? 0) > most) m.setZoom(most);
      });
    } else if (points.length === 1) {
      m.setCenter({ lat: points[0].lat, lng: points[0].lng });
      m.setZoom(maxZoom ?? 14);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);

  // Centre: the picker's search result or the current pin; only when it changes.
  const c = center ?? (pin && !pins?.length && !markers?.length && !line?.length && !lines?.length ? pin : null);
  const cKey = c ? `${c.lat},${c.lng},${zoom}` : '';
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    if (c) {
      m.setCenter(c);
      m.setZoom(Math.max(zoom, m.getZoom() ?? zoom));
    } else if (!pins?.length && !markers?.length && !line?.length && !lines?.length) {
      m.setCenter(DEFAULT_CENTER);
      m.setZoom(zoom);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, cKey]);

  return (
    <View
      ref={box as unknown as Ref<ComponentRef<typeof View>>}
      accessibilityLabel={accessibilityLabel}
      style={{ width: '100%', height: 280, backgroundColor: colors.placeholder, borderRadius: radius.media, overflow: 'hidden', ...style } as object}
    />
  );
}
