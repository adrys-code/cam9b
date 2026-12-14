import * as DocumentPicker from 'expo-document-picker';

import { supabase } from '@/lib/supabase';
import { compressImage, pickPhotos } from '@/sortides/photos';

import { EventError } from './api';

/**
 * Meeting minutes file (one PDF or photo per meeting) in the private `minutes` bucket, stored as
 * <eventId>/<timestamp>.<ext>. The database lets only the organizer or an admin write it
 * (storage policies + set_minutes_path) and members read it through a signed URL.
 */

const BUCKET = 'minutes';
/** Long side of an uploaded photo: larger than report photos so the text stays legible. */
const PHOTO_MAX_SIDE = 2000;
const SIGNED_URL_SECONDS = 60 * 60;

export type MinutesFile = {
  uri: string;
  mimeType?: string;
  /** Web only: the picked File, uploaded as it is. */
  file?: Blob;
};

/** PDF or image from the device files (on web, the browser file picker). null when cancelled. */
export async function pickMinutesFile(): Promise<MinutesFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: ['application/pdf', 'image/*'],
    multiple: false,
    copyToCacheDirectory: true,
    // On web the default (true) turns the file into a data URI; keep the File instead.
    base64: false,
  });
  const asset = result.canceled ? null : result.assets[0];
  return asset ? { uri: asset.uri, mimeType: asset.mimeType, file: asset.file } : null;
}

/** One photo from the gallery (the same picker as report photos). null when cancelled. */
export async function pickMinutesPhoto(): Promise<MinutesFile | null> {
  const [uri] = await pickPhotos(1);
  return uri ? { uri, mimeType: 'image/*' } : null;
}

function errorKey(message: string | undefined): string {
  return message?.includes('not allowed') ? 'events.errors.notAllowed' : 'common.error';
}

async function removeObject(path: string): Promise<void> {
  try {
    await supabase.storage.from(BUCKET).remove([path]);
  } catch {
    // Best effort: an orphaned object is harmless (members only, never linked).
  }
}

async function setMinutesPath(eventId: string, path: string | null): Promise<string | null> {
  // The generated Args type marks p_path as non-null; null clears the file.
  const { data, error } = await supabase.rpc('set_minutes_path', { p_event: eventId, p_path: path as string });
  if (error) throw new EventError(errorKey(error.message));
  return (data as string | null) ?? null;
}

async function bodyOf(file: MinutesFile, mime: string): Promise<{ body: ArrayBuffer | Blob; contentType: string; ext: string }> {
  if (mime.startsWith('image/')) {
    return { body: await compressImage(file.uri, PHOTO_MAX_SIDE), contentType: 'image/jpeg', ext: 'jpg' };
  }
  // Response.arrayBuffer (as in avatar.ts): Blob.arrayBuffer is unreliable on React Native.
  const body = file.file ?? (await (await fetch(file.uri)).arrayBuffer());
  return { body, contentType: 'application/pdf', ext: 'pdf' };
}

/**
 * Uploads a PDF or photo (photos are compressed to JPEG) as the meeting's minutes file and removes
 * the one it replaces. Returns the new path.
 */
export async function uploadMinutes(eventId: string, file: MinutesFile): Promise<string> {
  const mime = file.mimeType ?? (/\.pdf(?:[?#].*)?$/i.test(file.uri) ? 'application/pdf' : '');
  if (mime !== 'application/pdf' && !mime.startsWith('image/')) throw new EventError('events.minutes.badType');
  const { body, contentType, ext } = await bodyOf(file, mime);
  // Never the user's file name: accents and spaces break storage keys.
  const path = `${eventId}/${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType });
  if (error) throw new EventError('events.minutes.uploadError');
  let previous: string | null;
  try {
    previous = await setMinutesPath(eventId, path);
  } catch (e) {
    await removeObject(path);
    throw e;
  }
  if (previous && previous !== path) await removeObject(previous);
  return path;
}

/** Clears the meeting's minutes file, then deletes it from storage. */
export async function removeMinutes(eventId: string): Promise<void> {
  const previous = await setMinutesPath(eventId, null);
  if (previous) await removeObject(previous);
}

/** Signed URL (1 hour) for a minutes file; null when the caller may not read it. */
export async function minutesUrl(path: string): Promise<string | null> {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS);
  if (error) return null;
  return data?.signedUrl ?? null;
}
