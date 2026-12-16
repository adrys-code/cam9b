import { z } from 'zod';

import type { Database } from '@/lib/database.types';
import { isValidIsoDate } from '@/profile/schema';

import { madridToUtc, utcToMadridParts } from './dates';
import { placeFormValues } from './places';
import { itineraryItems } from './presentation';
import { cleanTrackUrls, isWikilocUrl, trackDrafts, type EventTrack } from './track';
import { isOuting, type EventRow } from './types';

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

// Typed as text in the form; stored as numeric(6,1) km and int metres. Never negative.
const DISTANCE = /^\d{1,5}([.,]\d)?$/; // numeric(6,1): up to 99999,9
const METRES = /^\d{1,5}$/;

/** One itinerary row: a free time ("07:00", "Matí") and the step. A time without text is an error. */
const itineraryRow = z
  .object({ time: z.string(), text: z.string() })
  .refine((r) => !r.time.trim() || !!r.text.trim(), { message: 'events.errors.itineraryText', path: ['text'] });
export type ItineraryRow = z.infer<typeof itineraryRow>;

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
    // Outing details (Sortida page). Empty itinerary rows are dropped on save.
    distanceKm: z.string().refine((v) => !v.trim() || DISTANCE.test(v.trim()), { message: 'events.errors.distance' }),
    elevationGainM: z.string().refine((v) => !v.trim() || METRES.test(v.trim()), { message: 'events.errors.elevation' }),
    durationText: z.string(),
    levelNotes: z.string(),
    itinerary: z.array(itineraryRow),
    priceMember: z.string(),
    priceGuest: z.string(),
    transport: z.string(),
    guide: z.string(),
    locationLat: lat,
    locationLng: lng,
    meetingLat: lat,
    meetingLng: lng,
    destinationLat: lat,
    destinationLng: lng,
    /** The Wikiloc links, in order; empty fields are dropped on save. */
    trackUrls: z.array(
      z
        .string()
        .trim()
        .refine((v) => !v || isWikilocUrl(v), { message: 'events.errors.trackUrl' }),
    ).optional(),
    /** The GPX tracks, in order: saved ones (id, path) and files picked in this form (uploaded after saving). */
    tracks: z.array(
      z.object({
        key: z.string(),
        id: z.string().optional(),
        path: z.string().optional(),
        name: z.string(),
        file: z.object({ uri: z.string(), name: z.string() }).optional(),
      }),
    )
    .optional(),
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
export type EventInput = Omit<EventInsert, 'created_by' | 'announced_at'> & { whatsapp_url: string | null };

// The end is optional; an end time without end date means the same day as the start.
function endIso(v: Pick<EventFormValues, 'date' | 'endDate' | 'endTime'>): string | null {
  if (!v.endTime || !TIME.test(v.endTime)) return null;
  const day = v.endDate || v.date;
  return isValidIsoDate(day) ? madridToUtc(day, v.endTime) : null;
}

const orNull = (v: string | undefined) => (v && v.trim() ? v.trim() : null);
const numberOrNull = (v: string) => (v.trim() ? Number(v.trim().replace(',', '.')) : null);

/** The Sortida-only columns: meetings and events never store them. */
function outingDetails(v: EventFormValues) {
  if (!isOuting(v.type)) {
    return {
      distance_km: null, elevation_gain_m: null, duration_text: null, level_notes: null, itinerary: [],
      price_member: null, price_guest: null, transport: null, guide: null,
    };
  }
  return {
    distance_km: numberOrNull(v.distanceKm),
    elevation_gain_m: numberOrNull(v.elevationGainM),
    duration_text: orNull(v.durationText),
    level_notes: orNull(v.levelNotes),
    itinerary: v.itinerary
      .map((r) => ({ time: r.time.trim(), text: r.text.trim() }))
      .filter((r) => r.text),
    price_member: orNull(v.priceMember),
    price_guest: orNull(v.priceGuest),
    transport: orNull(v.transport),
    guide: orNull(v.guide),
  };
}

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
    // Same rule as the events_before_write trigger: a private outing is always members-only;
    // every other type keeps the creator's toggle (new events start private).
    is_public: v.type === 'private_outing' ? false : v.isPublic,
    whatsapp_url: orNull(v.whatsappUrl),
    location_lat: v.locationLat ?? null,
    location_lng: v.locationLng ?? null,
    meeting_lat: v.meetingLat ?? null,
    meeting_lng: v.meetingLng ?? null,
    destination_lat: v.destinationLat ?? null,
    destination_lng: v.destinationLng ?? null,
    // track_url follows the first link in the database (for older app versions).
    track_urls: cleanTrackUrls(v.trackUrls ?? []),
    ...outingDetails(v),
  };
}

/** A stored event as form values, for the edit screen (inverse of toEventInsert). */
/** `tracks`: the event's saved GPX tracks (event_tracks), in order. */
export function toEventFormValues(e: EventRow, whatsappUrl: string | null, tracks: EventTrack[] = []): EventFormValues {
  const start = utcToMadridParts(e.starts_at);
  const end = e.ends_at ? utcToMadridParts(e.ends_at) : null;
  const discipline = DISCIPLINES.find((d) => d === e.discipline) ?? '';
  return {
    type: e.type,
    title: e.title,
    description: e.description,
    date: start.date,
    time: start.time,
    endDate: end?.date ?? '',
    endTime: end?.time ?? '',
    location: e.location,
    destination: e.destination,
    meetingPoint: e.meeting_point,
    gear: e.gear,
    difficulty: e.difficulty,
    maxPlaces: e.max_places ?? undefined,
    discipline,
    isPublic: e.is_public,
    whatsappUrl: whatsappUrl ?? '',
    distanceKm: e.distance_km === null ? '' : String(e.distance_km).replace('.', ','),
    elevationGainM: e.elevation_gain_m === null ? '' : String(e.elevation_gain_m),
    durationText: e.duration_text ?? '',
    levelNotes: e.level_notes ?? '',
    itinerary: itineraryItems(e.itinerary),
    priceMember: e.price_member ?? '',
    priceGuest: e.price_guest ?? '',
    transport: e.transport ?? '',
    guide: e.guide ?? '',
    ...placeFormValues(e),
    tracks: trackDrafts(tracks),
  };
}
