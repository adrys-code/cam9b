// Pure module (no Deno/Node APIs) so it runs in the Edge Function and in Jest.
import { actorFirstName } from './actorName.ts';

// notify-new-event: a new outing, club event or meeting is announced once, by push only, to
// whoever may see it. Who may trigger it, who gets it and what it says are decided here.
export type AnnounceEventType = 'meeting' | 'official_outing' | 'private_outing' | 'event';
type Lang = 'ca' | 'es';

export type AnnounceEvent = {
  type: AnnounceEventType;
  is_public: boolean;
  created_by: string | null;
  starts_at: string;
  announced_at: string | null;
};
export type AnnounceProfile = { id: string; role: string; language: string | null; push_enabled: boolean };
export type AnnounceDecision = 'send' | 'skip' | 'forbidden';

/** Only the creator or an admin may announce; past or already announced events are skipped. */
export function announceDecision(e: AnnounceEvent, callerId: string, callerIsAdmin: boolean, now: Date): AnnounceDecision {
  if (!callerIsAdmin && e.created_by !== callerId) return 'forbidden';
  if (e.announced_at || new Date(e.starts_at).getTime() <= now.getTime()) return 'skip';
  return 'send';
}

const MEMBER_ROLES = ['member', 'admin'];

/**
 * Never the creator, nor anyone with push off. Meetings and members-only events (private
 * outings are always members-only) go to members; public outings and club events to everyone.
 */
export function announceRecipients(e: AnnounceEvent, profiles: AnnounceProfile[]): AnnounceProfile[] {
  const membersOnly = e.type === 'meeting' || e.type === 'private_outing' || !e.is_public;
  return profiles.filter(
    (p) => p.id !== e.created_by && p.push_enabled && (!membersOnly || MEMBER_ROLES.includes(p.role)),
  );
}

export function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

// ---- Text ----

const TIME_ZONE = 'Europe/Madrid';
const LOCALES = { ca: 'ca-ES', es: 'es-ES' } as const;
const dayOptions = { timeZone: TIME_ZONE, weekday: 'short', day: 'numeric', month: 'short' } as const;
const yearFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE, year: 'numeric' });
const timeFormatter = new Intl.DateTimeFormat('en-GB', { timeZone: TIME_ZONE, hourCycle: 'h23', hour: '2-digit', minute: '2-digit' });

const madridYear = (d: Date) => yearFormatter.format(d);

/**
 * "ds. 12 de des. · 08:00" (+ the year when it is not this Madrid year). The same text as
 * formatEventDate in src/events/dates.ts, which Deno does not import: a test keeps them equal.
 */
export function formatNoticeDate(iso: string, lang: Lang, now: Date): string {
  const d = new Date(iso);
  const withYear = madridYear(d) !== madridYear(now);
  const day = new Intl.DateTimeFormat(LOCALES[lang], withYear ? { ...dayOptions, year: 'numeric' } : dayOptions)
    .formatToParts(d)
    .map((p) => (p.type === 'literal' ? p.value.replace(/,/g, '') : p.value))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  // Some ICU builds print midnight as 24 even with h23.
  const time = timeFormatter.format(d).replace(/^24/, '00');
  return `${day} · ${time}`;
}

const KIND_LABEL: Record<Lang, Record<AnnounceEventType, string>> = {
  ca: { official_outing: 'Nova sortida', private_outing: 'Nova sortida', event: 'Nou esdeveniment', meeting: 'Nova reunió' },
  es: { official_outing: 'Nueva salida', private_outing: 'Nueva salida', event: 'Nuevo evento', meeting: 'Nueva reunión' },
};

const CREATED: Record<Lang, Record<AnnounceEventType, string>> = {
  ca: { official_outing: 'ha creat una sortida', private_outing: 'ha creat una sortida', event: 'ha creat un esdeveniment', meeting: 'ha creat una reunió' },
  es: { official_outing: 'ha creado una salida', private_outing: 'ha creado una salida', event: 'ha creado un evento', meeting: 'ha creado una reunión' },
};

/**
 * Push title "Adrian ha creat una sortida: <title>" (the creator's first name; "Nova sortida:
 * <title>" when they have none) and the start date (Madrid) as the body. Only the profile name,
 * never the email: this push can go to the whole club.
 */
export function newEventPushText(
  type: AnnounceEventType,
  lang: Lang,
  p: { title: string; startsAt: string; creatorName?: string | null },
  now: Date,
): { title: string; body: string } {
  const who = p.creatorName?.includes('@') ? '' : actorFirstName(p.creatorName);
  const head = who ? `${who} ${CREATED[lang][type]}` : KIND_LABEL[lang][type];
  return { title: `${head}: ${p.title}`, body: formatNoticeDate(p.startsAt, lang, now) };
}
