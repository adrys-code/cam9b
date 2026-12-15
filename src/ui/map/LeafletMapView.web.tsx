// Leaflet + OpenStreetMap tiles, web only: the fallback of MapView.web.tsx when there is no Google
// Maps key or the Google script fails. Leaflet touches `window` when it loads, so the JS is
// imported lazily inside an effect (after hydration, never during the static pre-render); the
// pre-rendered HTML and the first client render are just the placeholder box. The CSS is plain
// CSS and safe to bundle statically.
import 'leaflet/dist/leaflet.css';

import type * as Leaflet from 'leaflet';
import { useEffect, useRef, useState, type ComponentRef, type Ref } from 'react';
import { View } from 'react-native';

import { colors, radius } from '@/theme/tokens';

import { DEFAULT_CENTER, DEFAULT_ZOOM, roundCoord as round, routeLines, type LatLng, type MapMarker, type MapViewProps } from './types';

type L = typeof Leaflet;
let leafletPromise: Promise<L> | null = null;
function loadLeaflet(): Promise<L> {
  leafletPromise ??= import('leaflet').then((m) => ((m as unknown as { default?: L }).default ?? m) as L);
  return leafletPromise;
}

const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';

function pinIcon(L: L, small = false, tone: MapMarker['tone'] = 'past') {
  const s = small ? 16 : 22;
  const fill = tone === 'upcoming' ? colors.paper : colors.mustard;
  return L.divIcon({
    className: '',
    iconSize: [s, s],
    iconAnchor: [s / 2, s / 2],
    html: `<div style="width:${s}px;height:${s}px;box-sizing:border-box;border-radius:50%;background:${fill};border:3px solid ${colors.ink}"></div>`,
  });
}

export function LeafletMapView({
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
  const box = useRef<HTMLElement | null>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const lib = useRef<L | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const press = useRef(onPress);
  const markerPress = useRef(onMarkerPress);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    press.current = onPress;
    markerPress.current = onMarkerPress;
  }, [onPress, onMarkerPress]);

  // Create the map once, after mount.
  useEffect(() => {
    let alive = true;
    let observer: ResizeObserver | null = null;
    loadLeaflet().then((L) => {
      const el = box.current;
      if (!alive || !el) return;
      // Read-only maps on phones: no one-finger drag, so a swipe scrolls the page (pinch still
      // zooms and pans), as Google's 'cooperative'. The picker keeps dragging.
      const m = L.map(el, { scrollWheelZoom: false, dragging: !!press.current || !L.Browser.mobile, attributionControl: true });
      m.attributionControl.setPrefix(false);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: ATTRIBUTION }).addTo(m);
      m.on('click', (e: Leaflet.LeafletMouseEvent) => press.current?.({ lat: round(e.latlng.lat), lng: round(e.latlng.lng) }));
      lib.current = L;
      map.current = m;
      layer.current = L.layerGroup().addTo(m);
      // Inside a modal the box may still be 0×0 here: re-measure when it gets its size.
      observer = new ResizeObserver(() => m.invalidateSize());
      observer.observe(el);
      setReady(true);
    });
    return () => {
      alive = false;
      observer?.disconnect();
      map.current?.remove();
      map.current = null;
    };
  }, []);

  // Draw pins/line and frame them.
  const key = JSON.stringify([pin, pins, markers, line, lines, maxZoom]);
  useEffect(() => {
    const L = lib.current;
    const m = map.current;
    const g = layer.current;
    if (!ready || !L || !m || !g) return;
    g.clearLayers();
    const points: LatLng[] = [];
    for (const l of routeLines(line, lines)) {
      L.polyline(l.points.map((p) => [p.lat, p.lng] as [number, number]), { color: l.color, weight: 4, opacity: 0.9 }).addTo(g);
      L.marker([l.points[0].lat, l.points[0].lng], { icon: pinIcon(L, true), keyboard: false }).addTo(g);
      points.push(...l.points);
    }
    for (const p of pins ?? []) {
      L.marker([p.lat, p.lng], { icon: pinIcon(L), keyboard: false }).addTo(g);
      points.push(p);
    }
    (markers ?? []).forEach((p, i) => {
      // Tappable and focusable (Enter opens it), named by its label.
      L.marker([p.lat, p.lng], { icon: pinIcon(L, false, p.tone), keyboard: true, title: p.label ?? '', alt: p.label ?? '' })
        .on('click', () => markerPress.current?.(i))
        .addTo(g);
      points.push(p);
    });
    if (pin) {
      L.marker([pin.lat, pin.lng], { icon: pinIcon(L), keyboard: false }).addTo(g);
    }
    if (points.length > 1) m.fitBounds(L.latLngBounds(points.map((p) => [p.lat, p.lng] as [number, number])), { padding: markers?.length ? [48, 48] : [24, 24], maxZoom: maxZoom ?? 15 });
    else if (points.length === 1) m.setView([points[0].lat, points[0].lng], maxZoom ?? 14);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, key]);

  // Centre: the picker's search result or the current pin; only when it changes.
  const c = center ?? (pin && !pins?.length && !markers?.length && !line?.length && !lines?.length ? pin : null);
  const cKey = c ? `${c.lat},${c.lng},${zoom}` : '';
  useEffect(() => {
    const m = map.current;
    if (!ready || !m) return;
    if (c) m.setView([c.lat, c.lng], Math.max(zoom, m.getZoom() || zoom));
    else if (!pins?.length && !markers?.length && !line?.length && !lines?.length) m.setView([DEFAULT_CENTER.lat, DEFAULT_CENTER.lng], zoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, cKey]);

  return (
    <View
      ref={box as unknown as Ref<ComponentRef<typeof View>>}
      accessibilityLabel={accessibilityLabel}
      style={{ width: '100%', height: 280, backgroundColor: colors.placeholder, borderRadius: radius.media, overflow: 'hidden', cursor: onPress ? 'crosshair' : undefined, ...style } as object}
    />
  );
}
