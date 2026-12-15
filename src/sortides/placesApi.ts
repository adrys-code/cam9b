import { OUTING_TYPES } from '@/events/types';
import { supabase } from '@/lib/supabase';

import type { OutingPlaceRow, ReportPlace } from './places';

type Fetched = Omit<OutingPlaceRow, 'report'> & { outing_reports?: ReportPlace | ReportPlace[] | null };

/**
 * Every outing the caller can see (RLS: anon gets the public ones), past and upcoming, with the
 * place of its crònica when it has one: the "On hem estat" map. Only columns granted to anon. No
 * pin filter here: a crònica pin alone also puts an outing on the map; buildPlaces skips the rest.
 */
export async function listOutingPlaces(): Promise<OutingPlaceRow[]> {
  const { data, error } = await supabase
    .from('events')
    .select(
      'id, title, starts_at, type, destination, destination_lat, destination_lng, location, location_lat, location_lng, outing_reports(place, place_lat, place_lng)',
    )
    .in('type', OUTING_TYPES)
    .order('starts_at', { ascending: true })
    .limit(1000);
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as Fetched[]).map(({ outing_reports, ...row }) => {
    // A one-to-one embed may come back as an object or as a one-element array.
    const report = Array.isArray(outing_reports) ? outing_reports[0] : outing_reports;
    return { ...row, report: report ?? null };
  });
}
