// Share previews for home pages. WhatsApp, Google and social sites read a page's meta tags
// without running its JavaScript, so this fills in /home's title, description, keywords and
// photo from the listing before the page is sent, using the one standard card in
// netlify/lib/listing-meta.mjs. The Supabase URL and publishable key come from
// assets/config.js (or Netlify env vars); without them the page goes out unchanged.

import { esc, cleanId, fetchListing, preview, applyPreview } from '../lib/listing-meta.mjs';

const rupees = n => '₹' + Number(n || 0).toLocaleString('en-IN');

export default async (request, context) => {
  const page = await context.next();
  const url = new URL(request.url);
  const id = cleanId(url.searchParams.get('id'));
  const note = msg => { const r = new Response(page.body, page); r.headers.set('x-stayos-meta', msg); return r; };
  if (!id) return page;

  const { listing: l, error } = await fetchListing(url.origin, id);
  if (!l) return note(error);
  const p = preview(l, url.origin, id);

  let html = applyPreview(await page.text(), p);

  // Structured data and a plain summary in the HTML itself, for crawlers that don't run JavaScript
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'Accommodation', name: l.title, url: p.canonical,
      description: l.description || p.desc,
      address: { '@type': 'PostalAddress', addressLocality: l.area, addressRegion: 'Karnataka', addressCountry: 'IN', postalCode: l.pincode || undefined },
      geo: Number.isFinite(+l.lat) ? { '@type': 'GeoCoordinates', latitude: +l.lat, longitude: +l.lng } : undefined,
      image: p.photos.slice(0, 4),
      offers: { '@type': 'Offer', price: +l.rent || 0, priceCurrency: 'INR', availability: l.status === 'rented' ? 'https://schema.org/SoldOut' : 'https://schema.org/InStock' },
    },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'StayOs', item: url.origin + '/' },
      { '@type': 'ListItem', position: 2, name: l.area || 'Bengaluru', item: url.origin + '/rent/' },
      { '@type': 'ListItem', position: 3, name: l.title, item: p.canonical } ] },
  ];
  html = html.replace('</head>', () => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  html = html.replace(/<main id="home"([^>]*)><\/main>/, (_, attrs) => `<main id="home"${attrs}><h1>${esc(l.title)}</h1><p>${esc(p.kind)} in ${esc(l.area)}, Bengaluru · ${esc(rupees(l.rent))} a month · ${p.by ? `listed by ${esc(p.by)} · ` : ''}free to use.</p>${l.description ? `<p>${esc(l.description)}</p>` : ''}</main>`);

  const headers = new Headers(page.headers);
  headers.delete('content-length');
  headers.set('cache-control', 'public, max-age=300');
  headers.set('x-stayos-meta', 'ok');
  return new Response(html, { status: page.status, headers });
};

export const config = { path: '/home' };
