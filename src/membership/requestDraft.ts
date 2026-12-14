import { requestFieldsSchema, type RequestFieldsInput } from './requestSchema';

// Google sign-up from the join form can't carry the request fields through OAuth, so on web
// they wait in sessionStorage (same tab) and /membership starts prefilled with them.
const KEY = 'cam9b.joinDraft';

function storage(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

export function saveRequestDraft(fields: RequestFieldsInput): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(fields));
  } catch {
    // best-effort
  }
}

/** Reads the draft (pure, safe in a state initializer); anything malformed is dropped. */
export function readRequestDraft(): Partial<RequestFieldsInput> {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return {};
    const parsed = requestFieldsSchema.partial().safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function clearRequestDraft(): void {
  try {
    storage()?.removeItem(KEY);
  } catch {
    // best-effort
  }
}
