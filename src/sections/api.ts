import type { Json } from '@/lib/database.types';
import { siteAsset } from '@/lib/siteAsset';
import { supabase } from '@/lib/supabase';
import { compressImage } from '@/sortides/photos';
import { parseSectionRow, type SectionRow } from './model';

const BUCKET = 'section-photos';
/** Never select('*'): visitors may read only these columns (column-level grants). */
const COLUMNS = 'address, texts, cols, bg, photos';

/** Every saved section (a handful of rows): the pages resolve their own. */
export async function listSections(): Promise<SectionRow[]> {
  const { data, error } = await supabase.from('page_sections').select(COLUMNS);
  if (error) throw error;
  return (data ?? []).map(parseSectionRow).filter((r): r is SectionRow => !!r);
}

/** Saves (insert or replace) one section. Admins only (RLS). */
export async function saveSection(row: SectionRow): Promise<void> {
  const { error } = await supabase.from('page_sections').upsert({
    address: row.address,
    texts: row.texts as Json,
    cols: row.cols,
    bg: row.bg,
    photos: row.photos as Json,
  });
  if (error) throw error;
}

/** "Tornar a l'original": deletes the row, then its uploaded photos, best-effort. */
export async function resetSection(address: string, uploaded: string[]): Promise<void> {
  const { error } = await supabase.from('page_sections').delete().eq('address', address);
  if (error) throw error;
  await removeSectionPhotos(uploaded);
}

/** Removes photos from storage, best-effort: an orphaned photo is harmless. Site paths are skipped. */
export async function removeSectionPhotos(paths: string[]): Promise<void> {
  const own = paths.filter((p) => !isSitePath(p));
  if (own.length === 0) return;
  try {
    await supabase.storage.from(BUCKET).remove(own);
  } catch {
    // ignore
  }
}

/** Compresses (long side ≤ 1600 px, JPEG 0.7) and uploads under <userId>/ in section-photos (admins only). */
export async function uploadSectionPhoto(userId: string, uri: string, index = 0): Promise<string> {
  const body = await compressImage(uri);
  // `index` keeps paths unique when several photos go up in the same millisecond.
  const path = `${userId}/${Date.now()}-${index}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

const isSitePath = (p: string) => p.startsWith('/') || /^https?:\/\//.test(p);

/** Public URL of a section photo. Site paths (/seed/…) and absolute URLs are returned as they are. */
export function sectionPhotoUrl(path: string): string {
  if (isSitePath(path)) return siteAsset(path);
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}
