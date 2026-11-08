// The map's address bar shows /dashboard?listing=<id> while a home is open, and people copy
// and paste that too. Give those links the same standard preview as /home?id=<id>, with the
// canonical pointing at the home's own page so search engines keep one address per home.

import { cleanId, fetchListing, preview, applyPreview } from '../lib/listing-meta.mjs';

export default async (request, context) => {
  const url = new URL(request.url);
  const id = cleanId(url.searchParams.get('listing') || url.searchParams.get('focus'));
  if (!id) return;  // an ordinary visit to the map: serve the page untouched
  const page = await context.next();
  const { listing: l, error } = await fetchListing(url.origin, id);
  if (!l) { const r = new Response(page.body, page); r.headers.set('x-stayos-meta', error); return r; }

  const html = applyPreview(await page.text(), preview(l, url.origin, id));
  const headers = new Headers(page.headers);
  headers.delete('content-length');
  headers.set('cache-control', 'public, max-age=300');
  headers.set('x-stayos-meta', 'ok');
  return new Response(html, { status: page.status, headers });
};

export const config = { path: '/dashboard' };
