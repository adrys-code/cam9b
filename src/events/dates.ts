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

const LOCALES = { ca: 'ca-ES', es: 'es-ES' } as const;
const dayFormatters = {
  ca: new Intl.DateTimeFormat(LOCALES.ca, { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' }),
  es: new Intl.DateTimeFormat(LOCALES.es, { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' }),
};

// "ds. 12 de des." / "sáb 12 dic": built from parts so the punctuation is ours, not ICU's.
function formatDay(iso: string, lang: 'ca' | 'es'): string {
  return dayFormatters[lang]
    .formatToParts(new Date(iso))
    .map((p) => (p.type === 'literal' ? p.value.replace(/,/g, '') : p.value))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
}

/** e.g. ca "ds. 12 de des. · 08:00", "ds. 12 de des. · 08:00–14:00", "ds. 12 de des. · 08:00 – dg. 13 de des. · 18:00". */
export function formatEventDate(startsAt: string, endsAt: string | null, lang: 'ca' | 'es'): string {
  const start = `${formatDay(startsAt, lang)} · ${utcToMadridParts(startsAt).time}`;
  if (!endsAt) return start;
  const s = utcToMadridParts(startsAt);
  const e = utcToMadridParts(endsAt);
  if (s.date === e.date) return `${start}–${e.time}`;
  return `${start} – ${formatDay(endsAt, lang)} · ${e.time}`;
}

export function isPast(iso: string, now: Date = new Date()): boolean {
  return new Date(iso).getTime() < now.getTime();
}
