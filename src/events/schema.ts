import { z } from 'zod';

import type { Database } from '@/lib/database.types';
import { isValidIsoDate } from '@/profile/schema';

import { madridToUtc } from './dates';
import { isWikilocUrl } from './track';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const WHATSAPP_PREFIX = 'https://chat.whatsapp.com/';
export const DIFFICULTIES = ['easy', 'moderate', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export const DISCIPLINES = ['hiking', 'trail', 'climbing', 'ski', 'other'] as const;

// Map pins: optional so older callers can omit them; a pair is both set or both empty.
const lat = z.number().min(-90, { message: 'events.errors.coords' }).max(90, { message: 'events.errors.coords' }).nullable().optional();
const lng = z.number().min(-180, { message: 'events.errors.coords' }).max(180, { message: 'events.errors.coords' }).nullable().optional();
const PIN_PAIRS = [
  ['locationLat', 'locationLng'],
  ['meetingLat', 'meetingLng'],
  ['destinationLat', 'destinationLng'],
] as const;

// Input and output types are identical on purpose (no coerce/transform) so the form's
// zodResolver works with EventFormValues directly. maxPlaces is a number: the form converts the text field.
export const eventSchema = z
  .object({
    type: z.enum(['meeting', 'official_outing', 'private_outing', 'event']),
    title: z.string().trim().min(1, { message: 'events.errors.titleRequired' }),
    description: z.string(),
    date: z.string().refine(isValidIsoDate, { message: 'events.errors.date' }),
    time: z.string().regex(TIME, { message: 'events.errors.time' }),
    endDate: z
      .string()
      .optional()
      .refine((v) => !v || isValidIsoDate(v), { message: 'events.errors.date' }),
    endTime: z
      .string()
      .optional()
      .refine((v) => !v || TIME.test(v), { message: 'events.errors.time' }),
    location: z.string(),
    destination: z.string(),
    meetingPoint: z.string(),
    gear: z.string(),
    difficulty: z.string(),
    maxPlaces: z.number().int({ message: 'events.errors.maxPlaces' }).positive({ message: 'events.errors.maxPlaces' }).optional(),
    discipline: z.enum([...DISCIPLINES, '']).optional(),
    isPublic: z.boolean(),
    whatsappUrl: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || (v.startsWith(WHATSAPP_PREFIX) && v.length > WHATSAPP_PREFIX.length), {
        message: 'events.errors.whatsappUrl',
      }),
    locationLat: lat,
    locationLng: lng,
    meetingLat: lat,
    meetingLng: lng,
    destinationLat: lat,
    destinationLng: lng,
    trackUrl: z
      .string()
      .trim()
      .optional()
      .refine((v) => !v || isWikilocUrl(v), { message: 'events.errors.trackUrl' }),
    /** The stored GPX (edit); null once removed. */
    trackPath: z.string().nullable().optional(),
    /** A GPX picked in this form, uploaded after saving. */
    trackFile: z.object({ uri: z.string(), name: z.string() }).nullable().optional(),
  })
  .superRefine((v, ctx) => {
    for (const [a, b] of PIN_PAIRS) {
      if ((v[a] == null) !== (v[b] == null)) ctx.addIssue({ code: 'custom', message: 'events.errors.coords', path: [a] });
    }
  })
  .refine((v) => !v.endDate || !!v.endTime, { message: 'events.errors.endTime', path: ['endTime'] })
  .refine(
    (v) => {
      const end = endIso(v);
      if (end === null || !isValidIsoDate(v.date) || !TIME.test(v.time)) return true;
      return end >= madridToUtc(v.date, v.time);
    },
    { message: 'events.errors.endBeforeStart', path: ['endTime'] },
  );

export type EventFormValues = z.infer<typeof eventSchema>;

type EventInsert = Database['public']['Tables']['events']['Insert'];
export type EventInput = Omit<EventInsert, 'created_by'> & { whatsapp_url: string | null };

// The end is optional; an end time without end date means the same day as the start.
function endIso(v: Pick<EventFormValues, 'date' | 'endDate' | 'endTime'>): string | null {
  if (!v.endTime || !TIME.test(v.endTime)) return null;
  const day = v.endDate || v.date;
  return isValidIsoDate(day) ? madridToUtc(day, v.endTime) : null;
}

const orNull = (v: string | undefined) => (v && v.trim() ? v.trim() : null);

export function toEventInsert(v: EventFormValues): EventInput {
  return {
    type: v.type,
    title: v.title.trim(),
    description: v.description.trim(),
    starts_at: madridToUtc(v.date, v.time),
    ends_at: endIso(v),
    location: v.location.trim(),
    destination: v.destination.trim(),
    meeting_point: v.meetingPoint.trim(),
    gear: v.gear.trim(),
    difficulty: v.difficulty.trim(),
    max_places: v.maxPlaces ?? null,
    discipline: orNull(v.discipline),
    // Same rule as the events_before_write trigger.
    is_public: v.type === 'official_outing' ? true : v.type === 'private_outing' ? false : v.isPublic,
    whatsapp_url: orNull(v.whatsappUrl),
    location_lat: v.locationLat ?? null,
    location_lng: v.locationLng ?? null,
    meeting_lat: v.meetingLat ?? null,
    meeting_lng: v.meetingLng ?? null,
    destination_lat: v.destinationLat ?? null,
    destination_lng: v.destinationLng ?? null,
    track_url: orNull(v.trackUrl),
    track_path: v.trackPath ?? null,
  };
}
