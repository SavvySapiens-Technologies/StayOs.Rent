// Share previews for home pages. WhatsApp, Google and social sites read a page's meta tags
// without running its JavaScript, so this fills in /home's title, description and
// photo from the listing before the page is sent. The Supabase URL and publishable key come
// from assets/config.js (or Netlify env vars); without them the page goes out unchanged.

import { supabasePublic } from '../lib/supabase-public.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupees = n => '₹' + Number(n || 0).toLocaleString('en-IN');

export default async (request, context) => {
  const page = await context.next();
  const id = (new URL(request.url).searchParams.get('id') || '').replace(/[^\w-]/g, '').slice(0, 40);
  const { url: base, key } = await supabasePublic(new URL(request.url).origin);
  const note = msg => { const r = new Response(page.body, page); r.headers.set('x-stayos-meta', msg); return r; };
  if (!id) return page;
  if (!base || !key) return note(`missing:${base ? '' : 'url '}${key ? '' : 'key'}`.trim());

  let l, status = 0;
  try {
    const res = await fetch(`${base}/rest/v1/listings?id=eq.${id}&select=data`, { headers: { apikey: key } });
    status = res.status;
    l = (await res.json())?.[0]?.data;
  } catch (e) { return note('error:' + String(e.message || e).slice(0, 60)); }
  if (!l || l.status === 'removed') return note(`not-found:${status}`);

  const kind = l.kind === 'Full flat' ? l.config || 'Full flat' : l.config ? `${l.kind} in a ${l.config}` : l.kind;
  const title = `${l.title}${String(l.title).toLowerCase().includes(String(l.area).toLowerCase()) ? '' : ', ' + l.area} · ${rupees(l.rent)}/month`;
  const who = l.ownerName ? String(l.ownerName).trim().split(/\s+/)[0] : '';
  const desc = `${kind} in ${l.area}, Bengaluru${who ? `, listed by ${who}` : ''}. ${rupees(l.rent)} a month, free to use. See the monthly total, house rules and visiting hours on StayOs.`;
  const photo = (l.photos || []).find(p => typeof p === 'string' && p.startsWith('https://'));
  const url = new URL(request.url);

  let html = await page.text();
  // Function replacers: a listing's text must never be read as a replacement pattern ($&, $`)
  const set = (re, tag) => { html = re.test(html) ? html.replace(re, () => tag) : html.replace('</head>', () => tag + '\n</head>'); };
  set(/<title>[^<]*<\/title>/, `<title>${esc(title)} — StayOs</title>`);
  set(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}">`);
  set(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}">`);
  set(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(desc)}">`);
  if (photo) set(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(photo)}">`);
  const canonical = url.origin + url.pathname + '?id=' + id;
  set(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(canonical)}">`);

  // Structured data and a plain summary in the HTML itself, for crawlers that don't run JavaScript
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'Accommodation', name: l.title, url: canonical,
      description: l.description || desc,
      address: { '@type': 'PostalAddress', addressLocality: l.area, addressRegion: 'Karnataka', addressCountry: 'IN', postalCode: l.pincode || undefined },
      geo: Number.isFinite(+l.lat) ? { '@type': 'GeoCoordinates', latitude: +l.lat, longitude: +l.lng } : undefined,
      image: (l.photos || []).filter(p => typeof p === 'string' && p.startsWith('https://')).slice(0, 4),
      offers: { '@type': 'Offer', price: +l.rent || 0, priceCurrency: 'INR', availability: l.status === 'rented' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock' },
    },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'StayOs', item: url.origin + '/' },
      { '@type': 'ListItem', position: 2, name: l.area || 'Bengaluru', item: url.origin + '/rent/' },
      { '@type': 'ListItem', position: 3, name: l.title, item: canonical } ] },
  ];
  html = html.replace('</head>', () => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  html = html.replace(/<main id="home"([^>]*)><\/main>/, (_, attrs) => `<main id="home"${attrs}><h1>${esc(l.title)}</h1><p>${esc(kind)} in ${esc(l.area)}, Bengaluru · ${esc(rupees(l.rent))} a month · ${who ? `listed by ${esc(who)} · ` : ''}free to use.</p>${l.description ? `<p>${esc(l.description)}</p>` : ''}</main>`);

  const headers = new Headers(page.headers);
  headers.delete('content-length');
  headers.set('cache-control', 'public, max-age=300');
  headers.set('x-stayos-meta', 'ok');
  return new Response(html, { status: page.status, headers });
};

export const config = { path: '/home' };
