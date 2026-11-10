// Share previews for home pages. WhatsApp, Google and social sites read a page's meta tags
// without running its JavaScript, so this fills in /home's title, description, keywords and
// photo from the listing before the page is sent, using the one standard card in
// netlify/lib/listing-meta.mjs. The Supabase URL and publishable key come from
// assets/config.js (or Netlify env vars); without them the page goes out unchanged.

import { esc, cleanId, fetchListing, preview, applyPreview, monthlyCost } from '../lib/listing-meta.mjs';
import { areaFor } from '../lib/area-match.mjs';

const rupees = n => '₹' + Number(n || 0).toLocaleString('en-IN');
const EXPIRE_DAYS = 30; // same rule as listingState in assets/data.js

export default async (request, context) => {
  const page = await context.next();
  const url = new URL(request.url);
  const id = cleanId(url.searchParams.get('id'));
  const note = msg => { const r = new Response(page.body, page); r.headers.set('x-stayos-meta', msg); return r; };
  // No such home: answer 404 and keep it out of search, so made-up ids don't become indexable pages.
  // The browser still draws the page's own "Home not found" message. A Supabase outage or missing
  // config is not a 404, so those go out as before.
  const notFound = async () => {
    const html = (await page.text()).replace('</head>', () => '<meta name="robots" content="noindex">\n</head>');
    const headers = new Headers(page.headers);
    headers.delete('content-length');
    headers.set('cache-control', 'public, max-age=60');
    headers.set('x-robots-tag', 'noindex');
    return new Response(html, { status: 404, headers });
  };
  if (!id) return notFound();

  const { listing: l, error } = await fetchListing(url.origin, id);
  if (!l) return String(error).startsWith('not-found') ? notFound() : note(error);
  const p = preview(l, url.origin, id);
  const cost = monthlyCost(l);
  // The monthly total, spelled out, so assistants that don't run JavaScript can quote the real cost
  const costText = cost.lines.length
    ? `Monthly total ${rupees(cost.total)}: rent ${rupees(cost.rent)}${cost.lines.map(c => ` + ${c.label.toLowerCase()} ${rupees(c.amount)}`).join('')}.`
    : l.charges?.maintenance === 0
      ? `Monthly total ${rupees(cost.total)}, with maintenance included in the rent.`
      : `Monthly total ${rupees(cost.total)} (rent only, no other monthly charges listed).`;

  let html = applyPreview(await page.text(), p);
  const area = areaFor(l);
  const areaUrl = area ? `${url.origin}/rent/${area.slug}` : `${url.origin}/rent/`;

  // Dates and state, by the same 30-day rule as listingState in assets/data.js
  const created = +l.created || 0, updated = +l.updated || created;
  const iso = t => (t ? new Date(t).toISOString() : undefined);
  const day = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
  const expired = updated && Date.now() - updated > EXPIRE_DAYS * 864e5;
  const state = l.status === 'rented' ? 'rented' : (l.status && l.status !== 'live') || expired ? 'unavailable' : 'live';
  const availability = { live: 'https://schema.org/InStock', rented: 'https://schema.org/SoldOut', unavailable: 'https://schema.org/OutOfStock' }[state];
  const bedrooms = (String(l.config || '').match(/^(\d)\s*BHK/i) || [])[1];
  const fromDate = /^\d{4}-\d{2}-\d{2}$/.test(l.from || '') ? l.from : undefined;

  // Structured data and a plain summary in the HTML itself, for crawlers that don't run JavaScript.
  // A listing (RealEstateListing) of a room or flat (Room / Apartment), with a monthly offer.
  const place = {
    '@type': l.kind === 'Full flat' ? 'Apartment' : 'Room', '@id': `${p.canonical}#home`, name: `${p.kind} in ${l.area || 'Bengaluru'}, Bengaluru`,
    numberOfBedrooms: l.kind === 'Full flat' && bedrooms ? +bedrooms : undefined,
    address: { '@type': 'PostalAddress', addressLocality: `${l.area || 'Bengaluru'}, Bengaluru`, addressRegion: 'Karnataka', addressCountry: 'IN', postalCode: l.pincode || undefined },
    // Rounded to ~110 m here too, in case a listing predates the database rounding its public pin
    geo: Number.isFinite(+l.lat) ? { '@type': 'GeoCoordinates', latitude: Math.round(+l.lat * 1000) / 1000, longitude: Math.round(+l.lng * 1000) / 1000 } : undefined,
    containedInPlace: area ? { '@type': 'Place', name: area.name, url: areaUrl } : undefined,
  };
  const ld = [
    {
      '@context': 'https://schema.org', '@type': 'RealEstateListing', '@id': `${p.canonical}#listing`, url: p.canonical, name: l.title,
      description: `${l.description || p.desc} ${costText}`.trim(),
      datePosted: iso(created), dateModified: iso(updated),
      image: p.photos.length ? p.photos.slice(0, 4) : undefined,
      isPartOf: { '@id': `${url.origin}/#website` }, publisher: { '@id': `${url.origin}/#org` },
      mainEntity: place,
      offers: {
        '@type': 'Offer', url: p.canonical, businessFunction: 'http://purl.org/goodrelations/v1#LeaseOut',
        price: cost.rent, priceCurrency: 'INR', availability,
        priceSpecification: [
          { '@type': 'UnitPriceSpecification', name: 'Rent', price: cost.rent, priceCurrency: 'INR', unitCode: 'MON' },
          { '@type': 'UnitPriceSpecification', name: 'Monthly total (rent plus maintenance and other monthly charges)', price: cost.total, priceCurrency: 'INR', unitCode: 'MON' },
        ],
        availabilityStarts: fromDate,
        // The 30-day listing expiry; left out when it would end before the home is even available
        validThrough: state === 'live' && updated && (!fromDate || updated + EXPIRE_DAYS * 864e5 > Date.parse(fromDate)) ? iso(updated + EXPIRE_DAYS * 864e5) : undefined,
        itemOffered: { '@id': `${p.canonical}#home` },
      },
    },
    { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'StayOs', item: url.origin + '/' },
      { '@type': 'ListItem', position: 2, name: area ? area.name : 'Bengaluru', item: areaUrl },
      { '@type': 'ListItem', position: 3, name: l.title, item: p.canonical } ] },
  ];
  html = html.replace('</head>', () => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
  const costRows = `<table class="hm-ledger"><caption>Monthly total</caption><tbody><tr><th scope="row">Rent</th><td>${rupees(cost.rent)}</td></tr>${cost.lines.map(c => `<tr><th scope="row">${esc(c.label)}</th><td>${rupees(c.amount)}</td></tr>`).join('')}<tr class="tot"><th scope="row">Monthly total</th><td>${rupees(cost.total)}</td></tr></tbody></table>`;
  const deposit = l.deposit ? `<p>Deposit (one-time): ${rupees(l.deposit)}.</p>` : '';
  const cover = p.photos[0] ? `<img src="${esc(p.photos[0])}" alt="${esc(p.imageAlt)}" width="800" height="600" fetchpriority="high">` : '';
  const dates = created ? `<p>Listed ${esc(day(created))}${updated > created + 864e5 ? `, updated ${esc(day(updated))}` : ''}.${fromDate ? ` Available from ${esc(day(Date.parse(fromDate)))}.` : ''}${state === 'rented' ? ' This home has been rented.' : state !== 'live' ? ' This listing isn’t taking visits right now.' : ''}</p>` : '';
  // Homes outside the neighbourhood pages link to the full list, which links every live home
  const more = `<p><a href="${area ? `/rent/${esc(area.slug)}` : '/rent/all'}">More homes for rent in ${esc(area ? area.name : 'Bengaluru')}</a></p>`;
  html = html.replace(/<main id="home"([^>]*)><\/main>/, (_, attrs) => `<main id="home"${attrs}><h1>${esc(l.title)}</h1>${cover}<p>${esc(p.kind)} in ${esc(l.area)}, Bengaluru · ${esc(rupees(l.rent))} a month · ${p.by ? `listed by ${esc(p.by)} · ` : ''}free to use.</p>${dates}<p>${esc(costText)}</p>${costRows}${deposit}${l.description ? `<p>${esc(l.description)}</p>` : ''}${more}</main>`);

  const headers = new Headers(page.headers);
  headers.delete('content-length');
  headers.set('cache-control', 'public, max-age=300');
  headers.set('x-stayos-meta', 'ok');
  return new Response(html, { status: page.status, headers });
};

export const config = { path: '/home' };
