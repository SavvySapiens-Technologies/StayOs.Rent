// /about "By the numbers" in the HTML itself. The page's script fills them in the browser, but
// crawlers that don't run JavaScript saw "—". Same counts as about.html: live homes, and the
// number of different localities they're in.

import { supabasePublic } from '../lib/supabase-public.mjs';

const EXPIRE_DAYS = 30; // same rule as listingState in assets/data.js (StayOs-managed homes don't expire)

export default async (request, context) => {
  const page = await context.next();
  if (page.status !== 200 || !(page.headers.get('content-type') || '').includes('text/html')) return page;
  let html = await page.text();
  const out = note => { const h = new Headers(page.headers); h.delete('content-length'); h.delete('etag'); h.set('x-stayos-about', note);
    h.set('netlify-cdn-cache-control', 'public, durable, s-maxage=900, stale-while-revalidate=3600'); return new Response(html, { status: 200, headers: h }); };
  const { url, key } = await supabasePublic(new URL(request.url).origin);
  if (!url || !key) return out('skip');
  try {
    const res = await fetch(`${url}/rest/v1/listings?select=area:data->>area,status:data->>status,sample:data->>sample,updated:data->updated,created:data->created,managed:data->>managed&removed_at=is.null&limit=5000`, { headers: { apikey: key }, signal: AbortSignal.timeout(3000) });
    const rows = res.ok ? await res.json() : null;
    if (!Array.isArray(rows)) return out('no-data');
    const cutoff = Date.now() - EXPIRE_DAYS * 864e5;
    const live = rows.filter(r => (r.status || 'live') === 'live' && r.sample !== 'true' && (r.managed === 'true' || (+r.updated || +r.created || 0) > cutoff));
    const areas = new Set(live.map(r => String(r.area || '').trim().toLowerCase()).filter(Boolean)).size;
    html = html.replace('id="fHomes">—<', `id="fHomes">${live.length.toLocaleString('en-IN')}<`).replace('id="fAreas">—<', `id="fAreas">${areas}<`);
    return out(`ok:${live.length}`);
  } catch { return out('error'); }
};

export const config = { path: '/about', cache: 'manual' };
