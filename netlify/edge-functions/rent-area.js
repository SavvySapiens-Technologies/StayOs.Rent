// Neighbourhood pages for crawlers: /rent/<slug> gets its live homes in the HTML itself.
// The page's own script (assets/area.js) still draws the live board in the browser and replaces
// these cards, but search engines and AI assistants that don't run JavaScript now see the homes,
// a dated summary of what they cost, a link to every one, and an ItemList of them.
// /rent/ gets the rent-by-neighbourhood table, and /rent/all a link to every live home by locality.
// Without the Supabase URL and key (assets/config.js) the pages go out unchanged.

import { esc, monthlyCost } from '../lib/listing-meta.mjs';
import { supabasePublic } from '../lib/supabase-public.mjs';
import { hoodTerms, areaFor } from '../lib/area-match.mjs';
import areas from '../lib/areas.mjs';

const rupees = n => '₹' + Math.round(Number(n || 0)).toLocaleString('en-IN');
const EXPIRE_DAYS = 30; // same rule as listingState in assets/data.js
const MIN = 3;          // fewer homes than this and a median says too little to show
const median = xs => { const s = [...xs].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const kindOf = l => (l.kind === 'Full flat' ? l.config || 'Full flat' : l.config ? `${l.kind} in a ${l.config}` : l.kind || 'Home');
const fmtFrom = d => { const t = Date.parse(d); return Number.isFinite(t) ? (t <= Date.now() ? 'Available now' : 'From ' + new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' })) : ''; };
const today = () => new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' });
const ldTag = ld => `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`;
const ORG = origin => ({ '@type': 'Organization', '@id': `${origin}/#org`, name: 'StayOs', url: `${origin}/` });

// Only the fields these pages use (not descriptions or photo lists), so the query stays small
const FIELDS = ['area', 'pincode', 'kind', 'config', 'title', 'rent', 'charges', 'furnishing', 'moveOut', 'from', 'status', 'sample', 'updated', 'created', 'managed'];
const SELECT = ['id', 'consent_status', ...FIELDS.map(f => `${f}:data->${f}`), 'photo:data->photos->>0'].join(',');

// Live homes in one neighbourhood, or across Bengaluru when name is empty
async function liveHomes(origin, name, pins = []) {
  const { url, key } = await supabasePublic(origin);
  if (!url || !key) return null;
  const clean = t => String(t).replace(/[%,()"*]/g, '');
  const or = name ? [...hoodTerms(name).map(t => `data->>area.ilike."*${clean(t)}*"`), ...(pins.length ? [`data->>pincode.in.(${pins.map(p => String(p).replace(/\D/g, '')).join(',')})`] : [])].join(',') : '';
  try {
    const res = await fetch(`${url}/rest/v1/listings?select=${SELECT}&removed_at=is.null${or ? `&or=${encodeURIComponent(`(${or})`)}` : ''}&limit=5000`, { headers: { apikey: key } });
    if (!res.ok) return null;
    const cutoff = Date.now() - EXPIRE_DAYS * 864e5;
    return (await res.json())
      .map(r => ({ ...r, photos: r.photo ? [r.photo] : [], declined: r.consent_status === 'declined' }))
      .filter(l => (l.status || 'live') === 'live' && !l.sample && !(l.moveOut && l.declined) && +l.rent > 0 && (l.managed === true || l.managed === 'true' || (+l.updated || +l.created || 0) > cutoff))
      .sort((a, b) => (+b.updated || +b.created || 0) - (+a.updated || +a.created || 0));
  } catch { return null; }
}

// The same HTML for everyone, so Netlify's CDN keeps it for 5 minutes instead of asking Supabase on
// every visit. The static file's ETag doesn't describe this page any more, so it goes.
function respond(page, body, note, { noindex = false } = {}) {
  const h = new Headers(page.headers);
  h.delete('content-length');
  h.delete('etag');
  h.set('x-stayos-area', note);
  h.set('cache-control', 'public, max-age=300');
  h.set('netlify-cdn-cache-control', 'public, durable, s-maxage=300, stale-while-revalidate=600');
  if (noindex) h.set('x-robots-tag', 'noindex');
  return new Response(body, { status: 200, headers: h });
}

export default async (request, context) => {
  const url = new URL(request.url);
  // Old .html links are redirected by clean-urls.js
  if (url.pathname.endsWith('.html')) return;
  const page = await context.next();
  if (page.status !== 200 || !(page.headers.get('content-type') || '').includes('text/html')) return page;
  let html = await page.text();
  if (/^\/rent\/?$/.test(url.pathname)) return rentTable(url, page, html);
  if (url.pathname === '/rent/all') return allHomes(url, page, html);
  const area = (() => { try { return JSON.parse(html.match(/window\.AREA = (\{.*?\});<\/script>/)?.[1] || 'null'); } catch { return null; } })();
  if (!area?.name) return respond(page, html, 'no-area');

  const homes = await liveHomes(url.origin, area.name, area.pins || []);
  if (!homes) return respond(page, html, 'no-data');
  const name = esc(area.name), canonical = `${url.origin}${url.pathname.replace(/\/+$/, '')}`;

  // No homes right now: say so with the date, and keep the empty page out of search until there are some
  if (!homes.length) {
    html = html.replace(/<p class="ar-empty">Loading homes…<\/p>/, `<p class="ar-empty">No homes are listed in ${name} right now (checked ${today()}). <a href="/rent/all">See every home in Bengaluru</a>.</p>`)
      .replace('</head>', () => '<meta name="robots" content="noindex, follow">\n</head>');
    return respond(page, html, 'ok:0', { noindex: true });
  }

  // A dated, plain summary that can be quoted: count, lowest, median rent and median monthly total
  const rents = homes.map(l => +l.rent), totals = homes.map(l => monthlyCost(l).total);
  const moves = homes.filter(l => l.moveOut).length, flats = homes.filter(l => l.kind === 'Full flat'), rooms = homes.filter(l => l.kind !== 'Full flat');
  const by = (xs, label) => (xs.length >= MIN ? `${label} ${rupees(median(xs.map(l => monthlyCost(l).total)))} (${xs.length} homes)` : '');
  const split = [by(rooms, 'rooms in shared flats'), by(flats, 'whole flats')].filter(Boolean).join('; ');
  // A whole flat can be a 1 RK, so it can cost less than a room in a big shared flat; say so where it happens
  const flatCheaper = rooms.length >= MIN && flats.length >= MIN && median(flats.map(l => monthlyCost(l).total)) < median(rooms.map(l => monthlyCost(l).total));
  const priced = homes.length >= MIN
    ? ` Rents run from ${rupees(Math.min(...rents))} to ${rupees(Math.max(...rents))} a month; the median rent is ${rupees(median(rents))} and the median monthly total, with maintenance and other monthly charges, is ${rupees(median(totals))}.${split ? ` Median monthly total by type: ${split}.` : ''}${flatCheaper ? ' Whole flats here are mostly small (1 RK to 1 BHK), so they come out cheaper than rooms in larger shared flats.' : ''}`
    : ` With so few homes listed, a typical rent would say little; see each home below.`;
  const summary = `As of ${today()}, ${homes.length} ${homes.length === 1 ? 'home is' : 'homes are'} listed for rent in ${name} on StayOs${moves ? `, ${moves} of them move-outs from tenants leaving early` : ''}.${priced} Figures come from the live listings on this page and change as homes are listed and rented.`;

  const stats = [[homes.length, homes.length === 1 ? 'home listed' : 'homes listed'], [rupees(Math.min(...rents)), 'lowest rent'], moves ? [moves, moves === 1 ? 'move-out' : 'move-outs'] : homes.length >= MIN ? [rupees(median(rents)), 'typical rent'] : null]
    .filter(Boolean).map(([n, t]) => `<span><b>${n}</b>${t}</span>`).join('');
  html = html.replace('<div class="ar-stats" id="arStats" aria-live="polite"></div>', `<div class="ar-stats" id="arStats" aria-live="polite">${stats}</div><p class="ar-ssr ar-summary">${summary}</p>`);

  // Cards for the newest homes; area.js removes everything marked ar-ssr and draws its own
  const card = l => {
    const photo = (l.photos || []).find(p => typeof p === 'string' && p.startsWith('https://'));
    const href = `/home?id=${encodeURIComponent(l.id)}`, cost = monthlyCost(l);
    return `<article class="ar-card ar-ssr">
<div class="plate ar-ph">${photo ? `<img src="${esc(photo)}" alt="${esc(kindOf(l))} in ${esc(l.area)}: photo from the listing" loading="lazy" width="400" height="300">` : ''}</div>
<div class="ar-k">${esc(kindOf(l))}${l.furnishing ? ' · ' + esc(l.furnishing) : ''}${l.moveOut ? ' · Move-out' : ''}</div>
<h3><a href="${href}">${esc(l.title || kindOf(l))}</a></h3>
<div class="ar-pr"><span><b>${rupees(l.rent)}</b> <span class="u">/ month</span>${cost.lines.length ? ` <span class="u">· ${rupees(cost.total)} monthly total</span>` : ''}</span><span class="w">${esc(fmtFrom(l.from))}</span></div>
</article>`;
  };
  html = html.replace(/<article class="ar-card ar-none" id="arList"><p class="ar-empty">Loading homes…<\/p><\/article>/, m => homes.slice(0, 12).map(card).join('\n') + '\n' + m.replace('Loading homes…', 'Loading the live board…'));

  // Every live home as a plain link, so all of them can be found from this page
  const all = `<section class="bs-sec ar-ssr" aria-labelledby="allHomes"><h2 id="allHomes">All ${homes.length} ${homes.length === 1 ? 'home' : 'homes'} in ${name}</h2><ul class="ar-all-list">${homes.map(item).join('')}</ul><p class="ar-summary"><a href="/rent/all">Every home in Bengaluru, by locality →</a></p></section>`;
  html = html.replace(/(<section aria-labelledby="now" class="bs-sec">[\s\S]*?<\/section>)/, m => m + '\n' + all);

  // One FAQ answer from this area's own live numbers, in the visible FAQ and in its FAQPage markup alike,
  // so the questions aren't the same template on every neighbourhood page
  if (homes.length >= MIN) {
    const q = `What does it cost to rent in ${area.name} right now?`;
    const parts = [rooms.length >= MIN ? `${rupees(median(rooms.map(l => monthlyCost(l).total)))} for a room in a shared flat (${rooms.length} homes)` : '', flats.length >= MIN ? `${rupees(median(flats.map(l => monthlyCost(l).total)))} for a whole flat (${flats.length} homes)` : ''].filter(Boolean);
    const ans = `On ${today()}, ${homes.length} homes were listed in ${area.name} on StayOs, with a median monthly total of ${rupees(median(totals))}${parts.length ? `: ${parts.join(' and ')}` : ''}. The monthly total is the rent plus maintenance and any other monthly charge the lister adds; the deposit is separate.${moves ? ` ${moves} of them are move-outs from tenants leaving before their lease ends.` : ''}`;
    html = html.replace('<div class="ar-qas">', () => `<div class="ar-qas"><div class="ar-qa"><h3>${esc(q)}</h3><p>${esc(ans)}</p></div>`);
    html = html.replace(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g, (m, json) => {
      if (!json.includes('"FAQPage"')) return m;
      try {
        const data = JSON.parse(json), nodes = Array.isArray(data) ? data : [data];
        const faq = nodes.find(n => n['@type'] === 'FAQPage');
        faq.mainEntity.unshift({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: ans } });
        return `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
      } catch { return m; }
    });
  }

  html = html.replace('</head>', () => ldTag(itemList(url, `${canonical}#homes`, `Homes for rent in ${area.name}, Bengaluru`, homes)));
  return respond(page, html, `ok:${homes.length}`);
};

const item = l => { const t = l.title || kindOf(l), k = t.toLowerCase().includes(kindOf(l).toLowerCase()) ? '' : ` · ${esc(kindOf(l))}`; return `<li><a href="/home?id=${encodeURIComponent(l.id)}">${esc(t)}</a>${k} · ${rupees(l.rent)}/month</li>`; };
const itemList = (url, id, name, homes) => ({
  '@context': 'https://schema.org', '@type': 'ItemList', '@id': id, name, numberOfItems: homes.length,
  itemListElement: homes.slice(0, 1000).map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: `${url.origin}/home?id=${l.id}` })),
});

// /rent/: what homes cost in each neighbourhood, from every live listing, as a dated table
async function rentTable(url, page, html) {
  const homes = await liveHomes(url.origin, '');
  if (!homes?.length) return respond(page, html, homes ? 'ok:0' : 'no-data');
  const groups = new Map(areas.map(a => [a.slug, []])), other = [];
  for (const l of homes) { const a = areaFor(l); (a ? groups.get(a.slug) : other).push(l); }
  const cell = xs => (xs.length >= MIN ? rupees(median(xs.map(l => monthlyCost(l).total))) : '—');
  const typed = (xs, flat) => cell(xs.filter(l => (l.kind === 'Full flat') === flat));
  const count = (xs, flat) => xs.filter(l => (l.kind === 'Full flat') === flat).length;
  const row = (label, xs) => `<tr><td>${label}</td><td>${xs.length}</td><td>${xs.length >= MIN ? rupees(median(xs.map(l => +l.rent))) : '—'}</td><td>${cell(xs)}</td><td>${typed(xs, false)} <small>(${count(xs, false)})</small></td><td>${typed(xs, true)} <small>(${count(xs, true)})</small></td></tr>`;
  const rows = areas.map(a => [a, groups.get(a.slug)]).filter(([, xs]) => xs.length).sort((x, y) => y[1].length - x[1].length)
    .map(([a, xs]) => row(`<a href="/rent/${esc(a.slug)}">${esc(a.name)}</a>`, xs)).join('');
  const date = today();
  const table = `<p class="ar-summary">Medians from the ${homes.length} homes live on StayOs on ${date}. The monthly total adds maintenance and any other monthly charge the lister enters to the rent; deposits and one-time costs are left out. Numbers in brackets are how many homes of that type; a dash means fewer than ${MIN}. A whole flat can be anything from a 1 RK to a 4 BHK, so where most flats listed are small it can cost less than a room in a large shared flat. Figures change as homes are listed and rented.</p>
<div class="ar-rent-wrap"><table class="ar-rent-tbl"><caption>Median monthly cost of homes for rent on StayOs, by neighbourhood, ${date}</caption>
<thead><tr><th scope="col">Neighbourhood</th><th scope="col">Homes</th><th scope="col">Median rent</th><th scope="col">Median monthly total</th><th scope="col">Room in a shared flat</th><th scope="col">Whole flat</th></tr></thead>
<tbody>${rows}${other.length ? row('<a href="/rent/all">Elsewhere in Bengaluru</a>', other) : ''}</tbody>
<tfoot>${row('All of Bengaluru', homes)}</tfoot></table></div>`;
  html = html.replace(/(<section class="bs-sec ar-rents" id="arRents"[^>]*>\s*<h2[\s\S]*?<\/h2>)\s*<p class="ar-summary">[^<]*<\/p>/, (_, head) => `${head}\n${table}`);
  html = html.replace('</head>', () => ldTag({
    '@context': 'https://schema.org', '@type': 'Dataset', '@id': `${url.origin}/rent/#rents`, url: `${url.origin}/rent/#arRents`,
    name: 'Rents for homes listed on StayOs in Bengaluru, by neighbourhood',
    description: `Median rent and median monthly total (rent plus maintenance and other monthly charges) for rooms in shared flats and whole flats listed on StayOs, by Bengaluru neighbourhood, from ${homes.length} live listings on ${date}.`,
    creator: ORG(url.origin), publisher: ORG(url.origin), isAccessibleForFree: true,
    dateModified: new Date().toISOString().slice(0, 10), temporalCoverage: new Date().toISOString().slice(0, 10),
    spatialCoverage: { '@type': 'City', name: 'Bengaluru' },
    variableMeasured: ['Number of homes listed', 'Median monthly rent (INR)', 'Median monthly total (INR)'],
  }));
  return respond(page, html, `ok:${homes.length}`);
}

// /rent/all: every live home as a link, grouped by the locality its lister gave, biggest first
async function allHomes(url, page, html) {
  const homes = await liveHomes(url.origin, '');
  if (!homes?.length) return respond(page, html, homes ? 'ok:0' : 'no-data');
  const norm = s => String(s || 'Bengaluru').trim().replace(/\s+/g, ' ');
  const byPlace = new Map();
  for (const l of homes) { const k = norm(l.area).toLowerCase(); if (!byPlace.has(k)) byPlace.set(k, { name: norm(l.area), homes: [] }); byPlace.get(k).homes.push(l); }
  const places = [...byPlace.values()].sort((a, b) => b.homes.length - a.homes.length || a.name.localeCompare(b.name));
  const section = p => {
    const page = areaFor(p.homes[0]);
    return `<section class="ar-locality"><h3>${esc(p.name)} <small>${p.homes.length} ${p.homes.length === 1 ? 'home' : 'homes'}${page ? ` · <a href="/rent/${esc(page.slug)}">${esc(page.name)} page</a>` : ''}</small></h3><ul class="ar-all-list">${p.homes.map(item).join('')}</ul></section>`;
  };
  const body = `<p class="ar-summary">${homes.length} homes live on StayOs in ${places.length} localities on ${today()}, by the locality each lister gave.</p>\n${places.map(section).join('\n')}`;
  html = html.replace(/(<section class="bs-sec" id="arAll"[^>]*>\s*<h2[\s\S]*?<\/h2>)\s*<p class="ar-summary">[\s\S]*?<\/p>/, (_, head) => `${head}\n${body}`);
  html = html.replace('</head>', () => ldTag(itemList(url, `${url.origin}/rent/all#homes`, 'Every home for rent on StayOs in Bengaluru', homes)));
  return respond(page, html, `ok:${homes.length}`);
}

// cache: 'manual' lets Netlify's CDN keep these responses, by the cache headers above
export const config = { path: ['/rent/', '/rent/*'], cache: 'manual' };
