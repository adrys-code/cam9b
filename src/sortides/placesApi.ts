import { OUTING_TYPES } from '@/events/types';
import { supabase } from '@/lib/supabase';

import type { OutingPlaceRow } from './places';

/**
 * Every outing the caller can see (RLS: anon gets the public ones), past and upcoming, that has a
 * destination or location pin: the "On hem estat" map. Only columns granted to anon.
 */
export async function listOutingPlaces(): Promise<OutingPlaceRow[]> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, starts_at, type, destination, destination_lat, destination_lng, location, location_lat, location_lng')
    .in('type', OUTING_TYPES)
    .or('destination_lat.not.is.null,location_lat.not.is.null')
    .order('starts_at', { ascending: true })
    .limit(1000);
  if (error) throw new Error(error.message);
  return data ?? [];
}
