export const env = {
  supabaseUrl: process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321',
  supabaseAnonKey: process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ?? '',
  // Google Maps JavaScript API key, restricted by HTTP referrer (public by design, it ships in the
  // bundle). Optional: without it the interactive maps fall back to Leaflet + OpenStreetMap.
  googleMapsKey: process.env.EXPO_PUBLIC_GOOGLE_MAPS_KEY ?? '',
  siteUrl: process.env.EXPO_PUBLIC_SITE_URL ?? 'http://localhost:8081',
};
