// Interactive map, web. Google Maps JavaScript API when EXPO_PUBLIC_GOOGLE_MAPS_KEY is set
// (GoogleMapView.web.tsx); Leaflet + OpenStreetMap (LeafletMapView.web.tsx) when there is no key,
// or as soon as the Google script fails to load or Google rejects the key. Both render the same
// placeholder box until their JS loads after hydration. Native: MapView.tsx (keep exports equal).
import { useState } from 'react';

import { env } from '@/lib/env';

import { GoogleMapView } from './GoogleMapView.web';
import { googleFailed, pickProvider } from './googleMap';
import { LeafletMapView } from './LeafletMapView.web';
import type { MapViewProps } from './types';

export const MAP_SUPPORTED = true;

export function MapView(props: MapViewProps) {
  const [provider, setProvider] = useState(() => pickProvider(env.googleMapsKey, googleFailed()));
  return provider === 'google' ? <GoogleMapView {...props} onFail={() => setProvider('leaflet')} /> : <LeafletMapView {...props} />;
}
