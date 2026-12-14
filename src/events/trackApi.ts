import { supabase } from '@/lib/supabase';

import { EventError } from './api';
import type { EventFormValues } from './schema';
import { gpxStoragePath } from './track';

const BUCKET = 'tracks';

/**
 * After the event is saved: uploads a newly picked GPX to tracks/<eventId>/ and stores its path,
 * and removes the old file when it was replaced or removed (best effort).
 */
export async function saveTrack(eventId: string, values: Pick<EventFormValues, 'trackFile' | 'trackPath'>, previousPath: string | null): Promise<void> {
  let current = values.trackPath ?? null;
  if (values.trackFile) {
    const path = gpxStoragePath(eventId, values.trackFile.name);
    const body = await (await fetch(values.trackFile.uri)).arrayBuffer();
    const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: 'application/gpx+xml', upsert: true });
    if (error) throw new EventError('common.error');
    const { error: updateError } = await supabase.from('events').update({ track_path: path }).eq('id', eventId);
    if (updateError) throw new EventError('common.error');
    current = path;
  }
  if (previousPath && previousPath !== current) {
    await supabase.storage.from(BUCKET).remove([previousPath]).catch(() => undefined);
  }
}

/** The GPX text, for drawing the route; null when it cannot be read. */
export async function loadGpx(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) return null;
  return data.text();
}

/** A one-hour download link for the GPX (the bucket is private: RLS decides who gets one). */
export async function gpxDownloadUrl(path: string): Promise<string | null> {
  const name = path.split('/').pop() ?? 'track.gpx';
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600, { download: name });
  return data?.signedUrl ?? null;
}
