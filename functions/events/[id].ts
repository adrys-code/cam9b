// Link previews for /events/<id> (and /sortides/<id>, which re-exports this). The static
// export has a single events/[id].html with generic tags, filled client-side, and crawlers
// (WhatsApp, Telegram...) don't run JS. Here we swap in the event's title, date, description
// and cover. Anything unexpected (bad id, private or missing event, Supabase down or slow)
// returns the page untouched, so the generic preview is the worst case.
import { eventQueryUrl, eventShareMeta, isUuid, type EventShareMeta, type ShareEvent } from '../../scripts/eventShare.ts';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from '../../scripts/functionsConfig';

type Env = { ASSETS: Fetcher; SUPABASE_URL?: string; SUPABASE_ANON_KEY?: string };

const TIMEOUT_MS = 1500;

async function fetchEvent(url: string, key: string, id: string): Promise<ShareEvent | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(eventQueryUrl(url, id), {
      headers: { apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as ShareEvent[];
    const row = rows[0];
    return row && typeof row.title === 'string' && typeof row.starts_at === 'string' ? row : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

// setAttribute escapes only `"`: escape `&` too so "&amp;" in a title isn't read as an entity.
const attr = (s: string) => s.replaceAll('&', '&amp;');

function rewrite(page: Response, meta: EventShareMeta): Response {
  const content = (value: string): HTMLRewriterElementContentHandlers => ({
    element: (el) => {
      el.setAttribute('content', attr(value));
    },
  });
  const remove: HTMLRewriterElementContentHandlers = {
    element: (el) => {
      el.remove();
    },
  };
  let rewriter = new HTMLRewriter()
    .on('title', { element: (el) => void el.setInnerContent(meta.title) })
    .on('meta[name="description"]', content(meta.description))
    .on('meta[property="og:url"]', content(meta.url))
    .on('meta[property="og:title"]', content(meta.title))
    .on('meta[property="og:description"]', content(meta.description))
    .on('meta[name="twitter:title"]', content(meta.title))
    .on('meta[name="twitter:description"]', content(meta.description));
  if (meta.image) {
    // The logo's type/size/alt don't describe the cover: drop them, crawlers fetch the image.
    rewriter = rewriter
      .on('meta[property="og:image"]', content(meta.image))
      .on('meta[name="twitter:image"]', content(meta.image))
      .on('meta[name="twitter:card"]', content('summary_large_image'))
      .on('meta[property="og:image:type"]', remove)
      .on('meta[property="og:image:width"]', remove)
      .on('meta[property="og:image:height"]', remove)
      .on('meta[property="og:image:alt"]', content(meta.title));
  }
  const res = rewriter.transform(page);
  const headers = new Headers(res.headers);
  headers.delete('ETag');
  headers.delete('Content-Length');
  headers.set('Cache-Control', 'public, max-age=300');
  return new Response(res.body, { status: res.status, headers });
}

export const onRequest: PagesFunction<Env, 'id'> = async ({ request, env, params, next }) => {
  const id = String(params.id);
  if (!isUuid(id)) return next();
  let page = await next();
  if (page.status !== 200) {
    // Normally _redirects serves events/[id].html here; fall back to the template directly.
    const section = new URL(request.url).pathname.split('/')[1];
    page = await env.ASSETS.fetch(new URL(`/${section}/[id]`, request.url));
  }
  if (page.status !== 200 || !page.headers.get('content-type')?.includes('text/html')) return page;
  try {
    const url = env.SUPABASE_URL || SUPABASE_URL;
    const key = env.SUPABASE_ANON_KEY || SUPABASE_ANON_KEY;
    if (!url || !key) return page;
    const event = await fetchEvent(url, key, id);
    if (!event) return page;
    const path = new URL(request.url).pathname.replace(/\/+$/, '');
    return rewrite(page, eventShareMeta(event, { supabaseUrl: url, path }));
  } catch {
    return page;
  }
};
