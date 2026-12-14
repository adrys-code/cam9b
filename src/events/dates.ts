const TIME_ZONE = 'Europe/Madrid';

const partsFormatter = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE,
  hourCycle: 'h23',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

type WallClock = { year: number; month: number; day: number; hour: number; minute: number; second: number };

function madridWallClock(ms: number): WallClock {
  const parts = partsFormatter.formatToParts(new Date(ms));
  const value = (type: Intl.DateTimeFormatPartTypes) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: value('year'),
    month: value('month'),
    day: value('day'),
    // Some ICU builds print midnight as 24 even with h23.
    hour: value('hour') % 24,
    minute: value('minute'),
    second: value('second'),
  };
}

// Offset (ms) of Madrid from UTC at the given instant.
function madridOffset(ms: number): number {
  const w = madridWallClock(ms);
  const asUtc = Date.UTC(w.year, w.month - 1, w.day, w.hour, w.minute, w.second);
  return asUtc - Math.floor(ms / 1000) * 1000;
}

const pad = (n: number) => String(n).padStart(2, '0');

/** Madrid wall-clock date (YYYY-MM-DD) and time (HH:MM) to an ISO UTC instant. DST-safe. */
export function madridToUtc(date: string, time: string): string {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  const guess = wall - madridOffset(wall);
  // The offset at the real instant can differ from the guess near a DST change: correct once.
  return new Date(wall - madridOffset(guess)).toISOString();
}

export function utcToMadridParts(iso: string): { date: string; time: string } {
  const w = madridWallClock(new Date(iso).getTime());
  return { date: `${w.year}-${pad(w.month)}-${pad(w.day)}`, time: `${pad(w.hour)}:${pad(w.minute)}` };
}

/** The Madrid calendar year at the given instant (ms). */
export function madridYear(ms: number): number {
  return madridWallClock(ms).year;
}

const LOCALES = { ca: 'ca-ES', es: 'es-ES' } as const;
const dayOptions = { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' } as const;
const dayFormatters = {
  ca: new Intl.DateTimeFormat(LOCALES.ca, dayOptions),
  es: new Intl.DateTimeFormat(LOCALES.es, dayOptions),
};
const dayYearFormatters = {
  ca: new Intl.DateTimeFormat(LOCALES.ca, { ...dayOptions, year: 'numeric' }),
  es: new Intl.DateTimeFormat(LOCALES.es, { ...dayOptions, year: 'numeric' }),
};

// "ds. 12 de des." / "sáb 12 dic" (+ " 2025"): built from parts so the punctuation is ours, not ICU's.
function formatDay(iso: string, lang: 'ca' | 'es', withYear: boolean): string {
  return (withYear ? dayYearFormatters : dayFormatters)[lang]
    .formatToParts(new Date(iso))
    .map((p) => (p.type === 'literal' ? p.value.replace(/,/g, '') : p.value))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * e.g. ca "ds. 12 de des. · 08:00", "ds. 12 de des. · 08:00–14:00", "ds. 12 de des. · 08:00 – dg. 13 de des. · 18:00".
 * The year is shown unless the event is within `nowYear` (Madrid). Leave `nowYear` undefined while
 * pre-rendering (no client clock yet): the year is then always shown, so the static HTML is stable.
 */
export function formatEventDate(startsAt: string, endsAt: string | null, lang: 'ca' | 'es', nowYear?: number): string {
  const s = utcToMadridParts(startsAt);
  const e = endsAt ? utcToMadridParts(endsAt) : null;
  const withYear = nowYear === undefined || s.date.slice(0, 4) !== String(nowYear) || (!!e && e.date.slice(0, 4) !== String(nowYear));
  const start = `${formatDay(startsAt, lang, withYear)} · ${s.time}`;
  if (!endsAt || !e) return start;
  if (s.date === e.date) return `${start}–${e.time}`;
  return `${start} – ${formatDay(endsAt, lang, withYear)} · ${e.time}`;
}

export function isPast(iso: string, now: Date = new Date()): boolean {
  return new Date(iso).getTime() < now.getTime();
}
