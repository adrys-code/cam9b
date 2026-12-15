import { calendarFeedRequest, serveCalendarFeed } from '../calendarFeed.ts';

const SUPABASE = 'https://abc.supabase.co';
const ICS = 'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nX-WR-CALNAME:CAM 9B · Activitats\r\nEND:VCALENDAR\r\n';

const upstream = (body: string, status = 200, contentType = 'text/calendar; charset=utf-8') =>
  jest.fn(async (_url: string, _init?: RequestInit) => new Response(body, { status, headers: { 'Content-Type': contentType } }));

const serve = (fetcher: typeof fetch | jest.Mock, method = 'GET', url = `${SUPABASE}/`, key = 'anon-key') =>
  serveCalendarFeed({ method, supabaseUrl: url, anonKey: key, fetch: fetcher as typeof fetch, timeoutMs: 200 });

describe('calendarFeedRequest', () => {
  it('calls the calendar-feed Edge Function with the anon key', () => {
    const { url, init } = calendarFeedRequest(`${SUPABASE}/`, 'anon-key');
    expect(url).toBe(`${SUPABASE}/functions/v1/calendar-feed`);
    expect(init.method).toBe('GET');
    expect(init.headers).toMatchObject({ apikey: 'anon-key', Authorization: 'Bearer anon-key', Accept: 'text/calendar' });
  });

  it('sends no auth headers without a key (the function is deployed with --no-verify-jwt)', () => {
    const { init } = calendarFeedRequest(SUPABASE, '');
    expect(init.headers).not.toHaveProperty('apikey');
    expect(init.headers).not.toHaveProperty('Authorization');
  });
});

describe('serveCalendarFeed', () => {
  it('passes the calendar through with its type, a short cache and a filename', async () => {
    const fetcher = upstream(ICS);
    const res = await serve(fetcher);
    expect(fetcher).toHaveBeenCalledWith(`${SUPABASE}/functions/v1/calendar-feed`, expect.objectContaining({ method: 'GET' }));
    expect(res.status).toBe(200);
    expect(await res.text()).toBe(ICS);
    expect(res.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('Cache-Control')).toBe('public, max-age=900');
    expect(res.headers.get('Content-Disposition')).toBe('inline; filename="cam9b.ics"');
    expect(res.headers.get('Access-Control-Allow-Origin')).toBe('*');
  });

  it('answers HEAD with the headers only', async () => {
    const res = await serve(upstream(ICS), 'HEAD');
    expect(res.status).toBe(200);
    expect(res.headers.get('Content-Type')).toBe('text/calendar; charset=utf-8');
    expect(await res.text()).toBe('');
  });

  it('rejects other methods', async () => {
    const fetcher = upstream(ICS);
    const res = await serve(fetcher, 'POST');
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET, HEAD');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it.each([
    ['an upstream error', upstream('internal error', 500, 'text/plain')],
    ['a non-calendar answer', upstream('<html></html>', 200, 'text/html')],
    ['a network failure', jest.fn(async () => Promise.reject(new Error('down')))],
    ['a timeout', jest.fn((_u: string, init?: RequestInit) => new Promise<Response>((_, reject) => init?.signal?.addEventListener('abort', () => reject(new Error('aborted')))))],
  ])('returns 502 with a short text, never an empty calendar, on %s', async (_label, fetcher) => {
    const res = await serve(fetcher);
    expect(res.status).toBe(502);
    expect(res.headers.get('Content-Type')).toBe('text/plain; charset=utf-8');
    expect(res.headers.get('Cache-Control')).toBe('no-store');
    expect(await res.text()).not.toContain('BEGIN:VCALENDAR');
  });

  it('returns 502 when Supabase is not configured', async () => {
    const fetcher = upstream(ICS);
    const res = await serve(fetcher, 'GET', '', '');
    expect(res.status).toBe(502);
    expect(fetcher).not.toHaveBeenCalled();
  });
});
