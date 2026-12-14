import type { Database } from '@/lib/database.types';
import { supabase } from '@/lib/supabase';
import { coverUrl } from '@/events/api';
import type { EventRow, EventType } from '@/events/types';

import { photoUrl } from './photos';

export type OutingReportRow = Database['public']['Tables']['outing_reports']['Row'];
export type Report = OutingReportRow & { event: EventRow };

/** `cover` is a ready-to-use URL: the first report photo or, failing that, the event cover. */
export type ReportSummary = {
  eventId: string;
  title: string;
  startsAt: string;
  cover: string | null;
  type: EventType;
};

export type ReportInput = {
  body: string;
  wikilocUrl: string | null;
  albumUrl: string | null;
  photos: string[];
  attendeeIds: string[];
  guests: string;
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

type SummaryRow = Pick<EventRow, 'id' | 'title' | 'starts_at' | 'cover_path' | 'type'> & {
  outing_reports: { photos: string[] } | { photos: string[] }[] | null;
};

/** Events that have a report, newest first. Includes past `event`s too, not only outings. */
export async function listReports(limit?: number): Promise<ReportSummary[]> {
  let query = supabase
    .from('events')
    .select('id, title, starts_at, cover_path, type, outing_reports!inner(photos)')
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
      type: e.type,
    };
  });
}

/** null when there is no report, the event is not visible to the caller, or the id is not a uuid. */
export async function getReport(eventId: string): Promise<Report | null> {
  const { data, error } = await supabase
    .from('outing_reports')
    .select('*, event:events!inner(*)')
    .eq('event_id', eventId)
    .maybeSingle();
  if (error?.code === '22P02') return null;
  raise(error);
  return (data as Report | null) ?? null;
}

function blankToNull(v: string | null): string | null {
  const t = v?.trim();
  return t ? t : null;
}

/** Creates or replaces the report (organizer or admin only; RLS). */
export async function saveReport(eventId: string, input: ReportInput): Promise<void> {
  // Only the granted columns: updated_by/updated_at are set by the trigger.
  const { error } = await supabase.from('outing_reports').upsert({
    event_id: eventId,
    body: input.body.trim(),
    wikiloc_url: blankToNull(input.wikilocUrl),
    album_url: blankToNull(input.albumUrl),
    photos: input.photos,
    attendee_ids: input.attendeeIds,
    guests: input.guests.trim(),
  });
  raise(error);
}

/** Who went. The database returns rows only to members; everyone else gets []. */
export async function listAttendees(eventId: string): Promise<Attendee[]> {
  const { data, error } = await supabase.rpc('report_attendees', { p_event: eventId });
  raise(error);
  return (data ?? []) as Attendee[];
}
