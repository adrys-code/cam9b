import { supabase } from '@/lib/supabase';

import { EventError } from './api';
import { randomSuffix, trackNameOf, trackStoragePath, type EventTrack, type TrackDraft } from './track';

const BUCKET = 'tracks';

export type { EventTrack, TrackDraft } from './track';

/** The GPX tracks of an event, in order (RLS: whoever can see the event). */
export async function listTracks(eventId: string): Promise<EventTrack[]> {
  const { data, error } = await supabase.from('event_tracks').select('id, path, name, position').eq('event_id', eventId).order('position').order('created_at');
  if (error) throw new EventError('common.error');
  return (data ?? []) as EventTrack[];
}

/**
 * After the event is saved (so a new event has its id): removes the tracks taken out of the list
 * (and their files, best effort), uploads each newly picked GPX to its own file and adds it,
 * stores renames and the new order, and mirrors the first track into events.track_path for
 * older app versions (which read only that column).
 */
export async function saveTracks(eventId: string, drafts: TrackDraft[], previous: EventTrack[]): Promise<void> {
  const kept = new Set(drafts.map((d) => d.id).filter(Boolean));
  const removed = previous.filter((t) => !kept.has(t.id));
  if (removed.length) {
    const { error } = await supabase.from('event_tracks').delete().in('id', removed.map((t) => t.id));
    if (error) throw new EventError('common.error');
    await supabase.storage.from(BUCKET).remove(removed.map((t) => t.path)).catch(() => undefined);
  }
  const before = new Map(previous.map((t) => [t.id, t]));
  const paths: string[] = [];
  for (const [position, d] of drafts.entries()) {
    if (d.file) {
      const path = trackStoragePath(eventId, d.file.name, randomSuffix());
      const body = await (await fetch(d.file.uri)).arrayBuffer();
      const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: 'application/gpx+xml', upsert: false });
      if (error) throw new EventError('common.error');
      const name = d.name.trim() || trackNameOf(d.file.name);
      const { error: insertError } = await supabase.from('event_tracks').insert({ event_id: eventId, path, name, position });
      if (insertError) throw new EventError('common.error');
      paths.push(path);
    } else if (d.id && d.path) {
      const old = before.get(d.id);
      const name = d.name.trim() || old?.name || trackNameOf(d.path);
      if (!old || old.name !== name || old.position !== position) {
        const { error } = await supabase.from('event_tracks').update({ name, position }).eq('id', d.id);
        if (error) throw new EventError('common.error');
      }
      paths.push(d.path);
    }
  }
  const { error } = await supabase.from('events').update({ track_path: paths[0] ?? null }).eq('id', eventId);
  if (error) throw new EventError('common.error');
}

/** The GPX text, for drawing the route; null when it cannot be read. */
export async function loadGpx(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).download(path);
  if (error || !data) return null;
  return data.text();
}

/**
 * A one-hour download link for the GPX (the bucket is private: RLS decides who gets one), saved
 * as "<name>.gpx" when the track has a name, else under its stored file name.
 */
export async function gpxDownloadUrl(path: string, trackName?: string): Promise<string | null> {
  const safe = trackName?.replace(/[\\/:*?"<>|]+/g, ' ').trim();
  const name = safe ? `${safe}.gpx` : (path.split('/').pop() ?? 'track.gpx');
  const { data } = await supabase.storage.from(BUCKET).createSignedUrl(path, 3600, { download: name });
  return data?.signedUrl ?? null;
}
