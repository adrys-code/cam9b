import { supabase } from '@/lib/supabase';
import { compressImage, pickPhotos } from '@/sortides/photos';

import { EventError } from './api';

/**
 * The event's photo (one, optional), shown in the page body under the description. Stored as
 * <eventId>/<timestamp>.jpg in the private `event-photos` bucket: only the event's organizer or an
 * admin writes it (storage policies), whoever can see the event reads it through a signed URL.
 * Same picker (no crop) and compression (long side 1600 px, JPEG 0.7) as the crònica photos.
 */

const BUCKET = 'event-photos';
const SIGNED_URL_SECONDS = 60 * 60;

/** What the form asks for: keep the saved photo, put a newly picked one, or take it away. */
export type PhotoChange = { kind: 'keep' } | { kind: 'set'; uri: string } | { kind: 'remove' };

export const KEEP_PHOTO: PhotoChange = { kind: 'keep' };

/** One photo from the gallery (the same picker as the crònica photos). null when cancelled. */
export async function pickEventPhoto(): Promise<string | null> {
  const [uri] = await pickPhotos(1);
  return uri ?? null;
}

async function removeObject(path: string): Promise<void> {
  try {
    await supabase.storage.from(BUCKET).remove([path]);
  } catch {
    // Best effort: an orphaned object is never linked from any page.
  }
}

async function setPhotoPath(eventId: string, path: string | null): Promise<void> {
  const { error } = await supabase.from('events').update({ photo_path: path }).eq('id', eventId);
  if (error) throw new EventError(error.message?.includes('not allowed') ? 'events.errors.notAllowed' : 'common.error');
}

/**
 * After the event is saved (a new event needs its id first): uploads the new photo and points the
 * event at it, or clears it; then deletes the file it replaced. Nothing happens for 'keep'.
 */
export async function saveEventPhoto(eventId: string, change: PhotoChange, previous: string | null): Promise<void> {
  if (change.kind === 'keep') return;
  if (change.kind === 'remove') {
    if (!previous) return;
    await setPhotoPath(eventId, null);
    await removeObject(previous);
    return;
  }
  const body = await compressImage(change.uri);
  const path = `${eventId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg' });
  if (error) throw new EventError('events.form.photoUploadError');
  try {
    await setPhotoPath(eventId, path);
  } catch (e) {
    await removeObject(path);
    throw e;
  }
  if (previous && previous !== path) await removeObject(previous);
}

/** Signed URL (1 hour) for the event's photo; null without a photo or when the caller may not read it. */
export async function eventPhotoUrl(path: string | null): Promise<string | null> {
  if (!path) return null;
  try {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
    if (error) return null;
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}
