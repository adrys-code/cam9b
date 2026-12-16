import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

import { siteAsset } from '@/lib/siteAsset';
import { supabase } from '@/lib/supabase';

import type { AdminMeeting } from './meetings';
import type { EventInput } from './schema';
import { OUTING_TYPES, type EventCounts, type EventRow, type Organizer, type Participant, type ParticipantStatus } from './types';

export class EventError extends Error {
  constructor(public readonly key: string) {
    super(key);
    this.name = 'EventError';
  }
}

type NotifyKind = 'signup' | 'accepted' | 'rejected' | 'left' | 'going' | 'not_going';

// Notices (email + push) are best-effort and go out in the background: the database state is
// the source of truth, so the screen doesn't wait for the Edge Function (several seconds).
async function notify(eventId: string, userId: string, kind: NotifyKind): Promise<void> {
  try {
    void supabase.functions.invoke('notify-event', { body: { eventId, userId, kind } }).catch(() => undefined);
  } catch {
    // ignore
  }
}

// A new event is announced once, by push, to whoever may see it. The function checks the caller,
// the date and that it was not announced yet; editing an event never calls it.
async function announceNewEvent(eventId: string): Promise<void> {
  try {
    void supabase.functions.invoke('notify-new-event', { body: { eventId } }).catch(() => undefined);
  } catch {
    // ignore
  }
}

function raise(error: { code?: string; message?: string } | null): void {
  if (!error) return;
  if (error.message?.includes('not allowed')) throw new EventError('events.errors.notAllowed');
  if (error.message?.includes('event closed')) throw new EventError('events.errors.closed');
  throw new EventError('common.error');
}

async function currentUserId(): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

async function requireUserId(): Promise<string> {
  const id = await currentUserId();
  if (!id) throw new EventError('common.error');
  return id;
}

// ---- Events ----

/** Every readable column: the minutes are members-only and come from event_minutes(). */
// prettier-ignore
export const EVENT_COLUMNS = 'id, type, title, description, cover_path, cover_focus, starts_at, ends_at, location, destination, meeting_point, gear, difficulty, max_places, discipline, is_public, created_by, created_at, updated_at, distance_km, elevation_gain_m, duration_text, level_notes, itinerary, price_member, price_guest, transport, guide, location_lat, location_lng, meeting_lat, meeting_lng, destination_lat, destination_lng, track_url, track_urls, track_path';
const NO_MINUTES = { minutes_text: null, minutes_path: null, minutes_updated_at: null } as const;

export async function listEvents(from: Date, to: Date): Promise<EventRow[]> {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .gte('starts_at', from.toISOString())
    .lt('starts_at', to.toISOString())
    .order('starts_at', { ascending: true });
  raise(error);
  return (data ?? []).map((e) => ({ ...e, ...NO_MINUTES }));
}

export async function listUpcoming(limit: number, kind?: 'outings' | 'gatherings'): Promise<EventRow[]> {
  let query = supabase.from('events').select(EVENT_COLUMNS).gte('starts_at', new Date().toISOString());
  // Filtered by the server, so the limit counts only the kind asked for.
  if (kind === 'outings') query = query.in('type', OUTING_TYPES);
  if (kind === 'gatherings') query = query.not('type', 'in', `(${OUTING_TYPES.join(',')})`);
  const { data, error } = await query.order('starts_at', { ascending: true }).limit(limit);
  raise(error);
  return (data ?? []).map((e) => ({ ...e, ...NO_MINUTES }));
}

/** Events that already started, newest first (the club's history). */
export async function listPast(limit: number): Promise<EventRow[]> {
  const { data, error } = await supabase
    .from('events')
    .select(EVENT_COLUMNS)
    .lt('starts_at', new Date().toISOString())
    .order('starts_at', { ascending: false })
    .limit(limit);
  raise(error);
  return (data ?? []).map((e) => ({ ...e, ...NO_MINUTES }));
}

/** Every past outing the caller can see (RLS), newest first: the /sortides archive, crònica or not. */
export async function listPastOutings(): Promise<Pick<EventRow, 'id' | 'title' | 'starts_at' | 'type' | 'discipline' | 'cover_path' | 'cover_focus'>[]> {
  const { data, error } = await supabase
    .from('events')
    .select('id, title, starts_at, type, discipline, cover_path, cover_focus')
    .in('type', OUTING_TYPES)
    .lt('starts_at', new Date().toISOString())
    .order('starts_at', { ascending: false })
    .limit(500);
  raise(error);
  return data ?? [];
}

/**
 * null when it does not exist, is not visible to the caller, or the id is not a uuid.
 * minutes_text/minutes_path are filled only for members (event_minutes returns nothing otherwise).
 */
export async function getEvent(id: string): Promise<EventRow | null> {
  const [{ data, error }, minutes] = await Promise.all([
    supabase.from('events').select(EVENT_COLUMNS).eq('id', id).maybeSingle(),
    supabase.rpc('event_minutes', { p_event: id }),
  ]);
  if (error?.code === '22P02') return null; // invalid uuid in the URL
  raise(error);
  if (!data) return null;
  const m = (minutes.data as { minutes_text: string | null; minutes_path: string | null; minutes_updated_at: string | null }[] | null)?.[0];
  return {
    ...data,
    minutes_text: m?.minutes_text ?? null,
    minutes_path: m?.minutes_path ?? null,
    minutes_updated_at: m?.minutes_updated_at ?? null,
  };
}

function splitInput(input: EventInput) {
  const { whatsapp_url, ...event } = input;
  return { event, whatsappUrl: whatsapp_url };
}

export async function createEvent(input: EventInput): Promise<string> {
  const userId = await requireUserId();
  const { event, whatsappUrl } = splitInput(input);
  const { data, error } = await supabase
    .from('events')
    .insert({ ...event, created_by: userId })
    .select('id')
    .single();
  raise(error);
  if (!data) throw new EventError('common.error');
  if (whatsappUrl) {
    const { error: linkError } = await supabase.from('event_links').insert({ event_id: data.id, whatsapp_url: whatsappUrl });
    raise(linkError);
  }
  await announceNewEvent(data.id);
  return data.id;
}

export async function updateEvent(id: string, input: EventInput): Promise<void> {
  const { event, whatsappUrl } = splitInput(input);
  // id/created_at/updated_at are not updatable columns; the trigger sets updated_at.
  const { id: _id, created_at: _createdAt, updated_at: _updatedAt, ...patch } = event;
  const { error } = await supabase.from('events').update(patch).eq('id', id);
  raise(error);
  const { error: linkError } = whatsappUrl
    ? await supabase.from('event_links').upsert({ event_id: id, whatsapp_url: whatsappUrl })
    : await supabase.from('event_links').delete().eq('event_id', id);
  raise(linkError);
}

export async function deleteEvent(id: string): Promise<void> {
  const { error } = await supabase.from('events').delete().eq('id', id);
  raise(error);
}

/** Only the organizer, admins and accepted participants get a value (RLS); everyone else null. */
export async function getWhatsappLink(id: string): Promise<string | null> {
  const { data } = await supabase.from('event_links').select('whatsapp_url').eq('event_id', id).maybeSingle();
  return data?.whatsapp_url ?? null;
}

// ---- Participation ----

/** null without a session (anon cannot read event_participants) or when not signed up. */
export async function getMyStatus(id: string): Promise<ParticipantStatus | null> {
  const userId = await currentUserId();
  if (!userId) return null;
  const { data } = await supabase
    .from('event_participants')
    .select('status')
    .eq('event_id', id)
    .eq('user_id', userId)
    .maybeSingle();
  return data?.status ?? null;
}

export async function getCounts(id: string): Promise<EventCounts> {
  const { data, error } = await supabase.rpc('event_counts', { p_event: id });
  raise(error);
  return data?.[0] ?? { accepted: 0, pending: 0, going: 0 };
}

/**
 * Requires a session: event_participant_list is not executable by anon, so callers must
 * check the role before calling. Organizer/admin see everyone; members see accepted/going.
 */
export async function listParticipants(id: string): Promise<Participant[]> {
  const { data, error } = await supabase.rpc('event_participant_list', { p_event: id });
  raise(error);
  return data ?? [];
}

/** Who created the event: name and photo. Members only (null for anyone else, or a seeded event). */
export async function getOrganizer(id: string): Promise<Organizer | null> {
  const { data, error } = await supabase.rpc('event_organizer', { p_event: id });
  raise(error);
  return data?.[0] ?? null;
}

export async function joinOuting(id: string): Promise<ParticipantStatus> {
  const { data, error } = await supabase.rpc('join_outing', { p_event: id });
  raise(error);
  if (!data) throw new EventError('common.error');
  // join_outing returns the existing status on a repeat join: only a pending row is a new sign-up.
  if (data === 'pending') {
    const userId = await currentUserId();
    if (userId) await notify(id, userId, 'signup');
  }
  return data;
}

export async function rsvp(id: string, going: boolean): Promise<ParticipantStatus> {
  const { data, error } = await supabase.rpc('rsvp', { p_event: id, p_going: going });
  raise(error);
  if (!data) throw new EventError('common.error');
  // Tells the organizer; the server sends it only when rsvp recorded a real change of answer.
  if (data === 'going' || data === 'not_going') {
    const userId = await currentUserId();
    if (userId) await notify(id, userId, data);
  }
  return data;
}

export async function leaveEvent(id: string): Promise<void> {
  const { data, error } = await supabase.rpc('leave_event', { p_event: id });
  raise(error);
  if (data === 'accepted') {
    const userId = await currentUserId();
    if (userId) await notify(id, userId, 'left');
  }
}

export async function decideParticipant(id: string, userId: string, accept: boolean): Promise<void> {
  const { error } = await supabase.rpc('decide_participant', { p_event: id, p_user: userId, p_accept: accept });
  raise(error);
  await notify(id, userId, accept ? 'accepted' : 'rejected');
}

// ---- Storage ----

/** Compresses (width 1600 px, JPEG 0.7) and uploads under <userId>/ in event-covers. Returns the path. */
export async function uploadEventCover(userId: string, uri: string): Promise<string> {
  const context = ImageManipulator.manipulate(uri).resize({ width: 1600 });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  const body = await (await fetch(saved.uri)).arrayBuffer();
  // Unique per upload so a second event never overwrites the first one's cover.
  const path = `${userId}/${Date.now()}.jpg`;
  const { error } = await supabase.storage.from('event-covers').upload(path, body, { contentType: 'image/jpeg' });
  raise(error);
  return path;
}

/** Public URL of a cover. Absolute URLs and site paths (e.g. /seed/...) are returned as they are. */
export function coverUrl(path: string | null): string | null {
  if (!path) return null;
  if (path.startsWith('/') || /^https?:\/\//.test(path)) return siteAsset(path);
  return supabase.storage.from('event-covers').getPublicUrl(path).data.publicUrl;
}

/** Admin "Reunions": every meeting, newest first, with its minutes. Admins only (the function refuses anyone else). */
export async function listAdminMeetings(): Promise<AdminMeeting[]> {
  const { data, error } = await supabase.rpc('admin_meetings');
  if (error) throw new EventError(error.code === '42501' ? 'events.errors.notAllowed' : 'common.error');
  return (data ?? []) as AdminMeeting[];
}

/** Saves the minutes text (the file goes through ./minutes.ts). Blank clears it. */
export async function saveMinutes(id: string, input: { text: string }): Promise<void> {
  const { error } = await supabase.from('events').update({ minutes_text: input.text.trim() || null }).eq('id', id);
  raise(error);
}

/** The caller's personal calendar-feed token (created on first call); null unless member or admin. */
export async function myCalendarToken(): Promise<string | null> {
  const { data, error } = await supabase.rpc('my_calendar_token');
  if (error) throw error;
  return data ?? null;
}
