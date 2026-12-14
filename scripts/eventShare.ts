// Link-preview text for one event (WhatsApp, Telegram, X...). Used by the Cloudflare Pages
// Function in functions/events/[id].ts, which rewrites the generic tags of events/[id].html
// (see share-meta.mjs) for crawlers that don't run JS. Pure: no Workers or React Native APIs.

export const SITE_URL = 'https://cam9b.pages.dev';
export const COVER_BUCKET = 'event-covers';
const TIME_ZONE = 'Europe/Madrid';

export type ShareEvent = {
  title: string;
  description: string | null;
  starts_at: string;
  cover_path: string | null;
};

export type EventShareMeta = {
  title: string;
  description: string;
  url: string;
  /** Absolute cover URL, or null to keep the site logo. */
  image: string | null;
};

// Any 8-4-4-4-12 hex id: the seed events use ids like 00000000-0000-4000-8000-000000001214.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (s: string) => UUID.test(s);

/**
 * Supabase RPC call for the preview fields of one event, public or private: the security
 * definer function event_share_preview returns only title, description, starts_at, cover_path.
 */
export function eventPreviewRequest(supabaseUrl: string, anonKey: string, id: string): { url: string; init: RequestInit } {
  return {
    url: `${supabaseUrl.replace(/\/+$/, '')}/rest/v1/rpc/event_share_preview`,
    init: {
      method: 'POST',
      headers: {
        apikey: anonKey,
        Authorization: `Bearer ${anonKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ p_id: id }),
    },
  };
}

/** The event from the RPC's JSON rows, or null if there is none or it looks wrong. */
export function parsePreviewRows(rows: unknown): ShareEvent | null {
  const row: unknown = Array.isArray(rows) ? rows[0] : null;
  if (!row || typeof row !== 'object') return null;
  const r = row as Record<string, unknown>;
  if (typeof r.title !== 'string' || typeof r.starts_at !== 'string') return null;
  return {
    title: r.title,
    starts_at: r.starts_at,
    description: typeof r.description === 'string' ? r.description : null,
    cover_path: typeof r.cover_path === 'string' ? r.cover_path : null,
  };
}

const WEEKDAYS = ['diumenge', 'dilluns', 'dimarts', 'dimecres', 'dijous', 'divendres', 'dissabte'];
const MONTHS = [
  'gener', 'febrer', 'març', 'abril', 'maig', 'juny',
  'juliol', 'agost', 'setembre', 'octubre', 'novembre', 'desembre',
];

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** "Dissabte 14 de desembre de 2024 · 19:00" (Madrid time). Names are ours, not ICU's. */
export function formatEventDate(iso: string): string {
  const parts = partsFormatter.formatToParts(new Date(iso));
  const n = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const [year, month, day] = [n('year'), n('month'), n('day')];
  const hour = n('hour') % 24; // some ICU builds print midnight as 24
  const weekday = WEEKDAYS[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const monthName = MONTHS[month - 1];
  const of = /^[aeiou]/.test(monthName) ? 'd’' : 'de ';
  const time = `${String(hour).padStart(2, '0')}:${String(n('minute')).padStart(2, '0')}`;
  return `${weekday[0].toUpperCase()}${weekday.slice(1)} ${day} ${of}${monthName} de ${year} · ${time}`;
}

/** One line, at most `max` characters, cut on a word boundary with an ellipsis. */
export function trimDescription(text: string | null, max = 200): string {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  const head = space > max / 2 ? cut.slice(0, space) : cut;
  return `${head.replace(/[\s.,;:·—–-]+$/, '')}…`;
}

/** Absolute URL of the cover: site paths (/seed/...) and full URLs as-is, else the public bucket. */
export function coverImageUrl(coverPath: string | null, supabaseUrl: string): string | null {
  const path = coverPath?.trim();
  if (!path) return null;
  if (/^https?:\/\//.test(path)) return path;
  if (path.startsWith('/')) return `${SITE_URL}${path}`;
  const encoded = path.split('/').map(encodeURIComponent).join('/');
  return `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/public/${COVER_BUCKET}/${encoded}`;
}

/** Title, "date · description", canonical URL and cover for the preview of one event. */
export function eventShareMeta(event: ShareEvent, opts: { supabaseUrl: string; path: string }): EventShareMeta {
  const date = formatEventDate(event.starts_at);
  const text = trimDescription(event.description);
  return {
    title: event.title.replace(/\s+/g, ' ').trim(),
    description: text ? `${date} · ${text}` : date,
    url: `${SITE_URL}${opts.path}`,
    image: coverImageUrl(event.cover_path, opts.supabaseUrl),
  };
}
