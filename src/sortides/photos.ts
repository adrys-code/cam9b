import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { siteAsset } from '@/lib/siteAsset';
import { supabase } from '@/lib/supabase';

export const MAX_PHOTOS = 6;
const MAX_SIDE = 1600;

/** Public URL of a report photo. Absolute URLs and site paths (e.g. /seed/...) are returned as they are. */
export function photoUrl(p: string): string {
  if (p.startsWith('/') || /^https?:\/\//.test(p)) return siteAsset(p);
  return supabase.storage.from('report-photos').getPublicUrl(p).data.publicUrl;
}

/** Lets the user pick up to `limit` photos (no crop). Returns their local URIs. */
export async function pickPhotos(limit: number): Promise<string[]> {
  if (limit <= 0) return [];
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsMultipleSelection: true,
    selectionLimit: limit,
    quality: 1,
  });
  return result.canceled ? [] : result.assets.slice(0, limit).map((a) => a.uri);
}

/**
 * Compresses an image (long side at most `maxSide` px, JPEG 0.7) and returns its bytes.
 * Response.arrayBuffer (as in avatar.ts): Blob.arrayBuffer is unreliable on React Native.
 */
export async function compressImage(uri: string, maxSide = MAX_SIDE): Promise<ArrayBuffer> {
  const original = await ImageManipulator.manipulate(uri).renderAsync();
  const context = ImageManipulator.manipulate(uri);
  if (Math.max(original.width, original.height) > maxSide) {
    context.resize(original.width >= original.height ? { width: maxSide } : { height: maxSide });
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return (await fetch(saved.uri)).arrayBuffer();
}

/**
 * Compresses (long side at most 1600 px, JPEG 0.7) and uploads under <userId>/ in report-photos.
 * `index` keeps paths unique when several photos are uploaded in the same millisecond. Returns the path.
 */
export async function compressAndUpload(userId: string, uri: string, index = 0): Promise<string> {
  const body = await compressImage(uri);
  const path = `${userId}/${Date.now()}-${index}.jpg`;
  const { error } = await supabase.storage.from('report-photos').upload(path, body, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}
