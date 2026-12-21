// The home page's lead photograph, in the HTML itself. The page used to draw it only after
// JavaScript had loaded Supabase and the listings, which made it the slowest thing on the page
// (Largest Contentful Paint about 9 s on a phone). This picks the same home the page would,
// the first live one with photos from HERO_PICKS in index.html, and its cover photo, and puts it
// in place of the engraving. The page's script keeps it when it agrees, and swaps it if not.

import { esc } from '../lib/listing-meta.mjs';
import { supabasePublic } from '../lib/supabase-public.mjs';

const EXPIRE_DAYS = 30; // same rule as listingState in assets/data.js
// Same as coverIndex in index.html: the living room, else a bedroom, else the kitchen, else the first photo
const coverIndex = l => { const c = l.photoCats || []; const i = ['living', 'bedroom', 'kitchen'].map(k => c.indexOf(k)).find(i => i >= 0); return i >= 0 && i < (l.photos || []).length ? i : 0; };

export default async (request, context) => {
  const page = await context.next();
  if (page.status !== 200 || !(page.headers.get('content-type') || '').includes('text/html')) return page;
  let html = await page.text();
  const out = note => { const h = new Headers(page.headers); h.delete('content-length'); h.delete('etag'); h.set('x-stayos-hero', note);
    h.set('netlify-cdn-cache-control', 'public, durable, s-maxage=300, stale-while-revalidate=600'); return new Response(html, { status: 200, headers: h }); };

  const picks = (html.match(/const HERO_PICKS = \[([^\]]*)\]/)?.[1] || '').match(/[A-Za-z0-9_-]{1,40}/g) || [];
  const { url, key } = await supabasePublic(new URL(request.url).origin);
  if (!picks.length || !url || !key) return out('skip');
  let rows;
  try {
    const res = await fetch(`${url}/rest/v1/listings?select=id,title:data->>title,area:data->>area,status:data->>status,updated:data->updated,created:data->created,photos:data->photos,photoCats:data->photoCats,managed:data->>managed&removed_at=is.null&id=in.(${picks.join(',')})`, { headers: { apikey: key }, signal: AbortSignal.timeout(2500) });
    rows = res.ok ? await res.json() : null;
  } catch { rows = null; }
  if (!Array.isArray(rows)) return out('no-data');

  const cutoff = Date.now() - EXPIRE_DAYS * 864e5;
  const live = l => (l.status || 'live') === 'live' && (l.managed === 'true' || (+l.updated || +l.created || 0) > cutoff) && Array.isArray(l.photos) && l.photos.length;
  const lead = picks.map(id => rows.find(r => r.id === id)).find(r => r && live(r));
  const photo = lead && lead.photos[coverIndex(lead)];
  if (!lead || typeof photo !== 'string' || !photo.startsWith('https://')) return out('none');

  const label = `${lead.title}, ${lead.area}`;
  const img = `<a href="/home?id=${encodeURIComponent(lead.id)}" data-lead="${esc(lead.id)}" aria-label="${esc(label)}"><img src="${esc(photo)}" alt="${esc(label)}" width="1280" height="720" fetchpriority="high" decoding="async"></a>`;
  const before = html;
  html = html.replace(/(<div class="plate fl-photo" id="leadPlate"[^>]*>\s*)<svg viewBox="0 0 640 300"[\s\S]*?<\/svg>/, (_, open) => open + img);
  if (html === before) return out('no-plate');
  html = html.replace('</head>', () => `<link rel="preload" as="image" href="${esc(photo)}" fetchpriority="high">\n</head>`);
  return out('ok');
};

export const config = { path: '/', cache: 'manual' };
