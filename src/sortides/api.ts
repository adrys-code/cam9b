import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { coverUrl, EVENT_COLUMNS } from '@/events/api';
import { focusFor, type CoverFocus, type FocusPoint } from '@/events/coverFocus';
import { OUTING_TYPES, type EventRow, type EventType } from '@/events/types';

import { photoUrl } from './photos';
import type { PlaceText } from './places';
import { cleanTrackUrls, type TrackDraft } from '@/events/track';

export type OutingReportRow = Database['public']['Tables']['outing_reports']['Row'];
export type Report = OutingReportRow & { event: EventRow };

/** `cover` is a ready-to-use URL: the first report photo or, failing that, the event cover. */
export type ReportSummary = {
  eventId: string;
  title: string;
  startsAt: string;
  cover: string | null;
  /** The cover's important point, when it was set on that very photo. */
  coverFocus: FocusPoint | null;
  type: EventType;
  discipline: string | null;
  photoCount: number;
  /** The start of the crònica, for the featured card. */
  excerpt: string;
};

export type ReportInput = {
  /** The outing's title (events.title), editable from the report editor. */
  title: string;
  body: string;
  /** The outing's Wikiloc links (events.track_urls): one list, shared with the event editor. */
  trackUrls: string[];
  /** The outing's GPX tracks (event_tracks), edited here too; absent = leave them alone. */
  tracks?: TrackDraft[];
  albumUrl: string | null;
  photos: string[];
  attendeeIds: string[];
  guests: string;
  /** The first photo's important point (it heads the crònica page); null = the centre. */
  coverFocus?: FocusPoint | null;
  /**
   * The crònica's own place. Saved as given; null (or absent) = inherit the outing's place, so the
   * editor sends it only when it differs from the outing's. In the form: the effective place.
   */
  place?: PlaceText | null;
};

export type Attendee = { user_id: string; full_name: string; avatar_path: string | null };

export class ReportError extends Error {
  constructor(public readonly key: string) {
    super(key);
    this.name = 'ReportError';
  }
}

function raise(error: { code?: string; message?: string } | null): void {
  if (!error) return;
  if (error.code === '42501' || error.message?.includes('row-level security')) throw new ReportError('sortides.notAllowed');
  throw new ReportError('common.error');
}

type SummaryRow = Pick<EventRow, 'id' | 'title' | 'starts_at' | 'cover_path' | 'cover_focus' | 'type' | 'discipline'> & {
  outing_reports: { photos: string[]; body?: string | null } | { photos: string[]; body?: string | null }[] | null;
};

function excerptOf(body: string): string {
  const text = body.replace(/\s+/g, ' ').trim();
  return text.length > 240 ? `${text.slice(0, 237).trimEnd()}…` : text;
}

const REPORT_KINDS: Record<'outings' | 'events', EventType[]> = {
  outings: OUTING_TYPES,
  // Meetings never get a crònica (they have minutes).
  events: ['event'],
};

/**
 * Events that have a report, newest first. `kind` 'outings' (the /sortides archive) asks only for
 * outing types; 'events' (the /esdeveniments archive) only for club events.
 */
export async function listReports({ kind = 'outings', limit }: { kind?: 'outings' | 'events'; limit?: number } = {}): Promise<ReportSummary[]> {
  let query = supabase
    .from('events')
    .select('id, title, starts_at, cover_path, cover_focus, type, discipline, outing_reports!inner(photos, body)')
    .in('type', REPORT_KINDS[kind])
    .order('starts_at', { ascending: false });
  if (limit) query = query.limit(limit);
  const { data, error } = await query;
  raise(error);
  return ((data ?? []) as unknown as SummaryRow[]).map((e) => {
    // A one-to-one embed may come back as an object or as a one-element array.
    const report = Array.isArray(e.outing_reports) ? e.outing_reports[0] : e.outing_reports;
    const photo = report?.photos?.[0] ?? null;
    return {
      eventId: e.id,
      title: e.title,
      startsAt: e.starts_at,
      cover: photo ? photoUrl(photo) : coverUrl(e.cover_path),
      coverFocus: focusFor(e.cover_focus, photo ?? e.cover_path),
      type: e.type,
      discipline: e.discipline ?? null,
      photoCount: report?.photos?.length ?? 0,
      excerpt: excerptOf(report?.body ?? ''),
    };
  });
}

const PUBLIC_REPORT_COLUMNS = 'event_id, body, wikiloc_url, album_url, photos, updated_at, place, place_lat, place_lng';

/**
 * null when there is no report, the event is not visible to the caller, or the id is not a uuid.
 * Who went (attendee_ids, guests) is members-only: it comes from report_private(), which returns
 * nothing for anyone else, so they get an empty list and no guests.
 */
export async function getReport(eventId: string): Promise<Report | null> {
  const [{ data, error }, priv] = await Promise.all([
    supabase.from('outing_reports').select(`${PUBLIC_REPORT_COLUMNS}, event:events!inner(${EVENT_COLUMNS})`).eq('event_id', eventId).maybeSingle(),
    supabase.rpc('report_private', { p_event: eventId }),
  ]);
  if (error?.code === '22P02') return null;
  raise(error);
  if (!data) return null;
  const extra = (priv.data as { attendee_ids: string[]; guests: string }[] | null)?.[0];
  return { updated_by: null, ...data, attendee_ids: extra?.attendee_ids ?? [], guests: extra?.guests ?? '' } as Report;
}

/** Creates or replaces the report (organizer or admin only, checked by save_report). */
export async function saveReport(eventId: string, input: ReportInput): Promise<void> {
  const place = input.place ?? null;
  const { error } = await supabase.rpc('save_report', {
    p_event: eventId,
    p_body: input.body.trim(),
    // The first link, for older app versions (blank becomes null in save_report).
    p_wikiloc_url: cleanTrackUrls(input.trackUrls)[0] ?? '',
    p_album_url: input.albumUrl?.trim() ?? '',
    p_photos: input.photos,
    p_attendee_ids: input.attendeeIds,
    p_guests: input.guests.trim(),
    // All null: the crònica inherits the outing's place.
    p_place: place ? place.text.trim() : null,
    p_place_lat: place ? place.lat : null,
    p_place_lng: place ? place.lng : null,
  });
  raise(error);
}

/** Who went. The database returns rows only to members; everyone else gets []. */
export async function listAttendees(eventId: string): Promise<Attendee[]> {
  const { data, error } = await supabase.rpc('report_attendees', { p_event: eventId });
  raise(error);
  return (data ?? []) as Attendee[];
}

/**
 * The club's members (member_directory: members and admins, readable by members only), by name:
 * the candidates for a crònica's "Hi van anar". Empty for anyone else.
 */
export async function listMembers(): Promise<{ user_id: string; full_name: string }[]> {
  const { data, error } = await supabase.from('member_directory').select('id, full_name').order('full_name');
  raise(error);
  return (data ?? []).flatMap((m) => (m.id ? [{ user_id: m.id, full_name: m.full_name ?? '' }] : []));
}

/** The cover's important point, tied to the photo it was set on (organizer or admin only; RLS on events). */
export async function setEventCoverFocus(eventId: string, focus: CoverFocus | null): Promise<void> {
  const { error } = await supabase.from('events').update({ cover_focus: focus }).eq('id', eventId);
  raise(error);
}

/** Renames the outing (organizer or admin only; RLS on events). */
/** The outing's Wikiloc links (`events.track_urls`, organizer or admin only; RLS on events). */
export async function setEventTrackUrls(eventId: string, urls: string[]): Promise<void> {
  const { error } = await supabase.from('events').update({ track_urls: urls }).eq('id', eventId);
  raise(error);
}

/** Renames the outing (organizer or admin only; RLS on events). */
export async function renameEvent(eventId: string, title: string): Promise<void> {
  const { error } = await supabase.from('events').update({ title: title.trim() }).eq('id', eventId);
  raise(error);
}
