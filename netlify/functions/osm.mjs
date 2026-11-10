// One door to the OpenStreetMap services StayOs uses: nearby places (Overpass), place
// search and reverse lookup (Nominatim) and road routes (OSRM). Answers are cached on
// Netlify's CDN, so each area is fetched once and then served to everyone, which keeps
// StayOs inside the free services' fair-use rules and fast when they're busy.
// Only fixed request shapes are passed on; anything else is refused.

const UA = 'StayOs/1.0 (+https://stayos.rent; rentals map for Bengaluru)';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
const ROUTERS = {
  car: ['https://routing.openstreetmap.de/routed-car/%s/v1/driving/', 'https://router.project-osrm.org/%s/v1/driving/'],
  foot: ['https://routing.openstreetmap.de/routed-foot/%s/v1/foot/'],
};
const GROCERY = ['supermarket', 'convenience', 'greengrocer', 'grocery'];
const DAY = 86400;
// Netlify stops a function after about 10 s and answers 504, so every lookup finishes inside this budget
const BUDGET = 8000;

const coord = v => (Number.isFinite(+v) && Math.abs(+v) <= 180 ? (+v).toFixed(3) : null);
const json = (body, status = 200, ttl = 0, stale = DAY) => new Response(typeof body === 'string' ? body : JSON.stringify(body), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': ttl ? 'public, max-age=3600' : 'no-store',
    ...(ttl ? { 'netlify-cdn-cache-control': `public, durable, s-maxage=${ttl}, stale-while-revalidate=${stale}` } : {}),
  },
});
async function within(url, opts, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctl.signal, headers: { 'User-Agent': UA, ...(opts.headers || {}) } }); }
  finally { clearTimeout(t); }
}
// Ask every server at once and take the first good answer, all inside one time budget
async function first(urls, opts, ms, ok) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await Promise.any(urls.map(async url => {
      const res = await fetch(url, { ...opts, signal: ctl.signal, headers: { 'User-Agent': UA, ...(opts.headers || {}) } });
      if (!res.ok) throw new Error(String(res.status));
      const text = await res.text();
      if (!ok(text)) throw new Error('no data');
      return text;
    }));
  } finally { clearTimeout(t); ctl.abort(); }
}

export default async request => {
  const p = new URL(request.url).searchParams;
  const svc = p.get('svc');

  // Everything StayOs measures within 5 km of a point (rounded to ~100 m so neighbours share the cache)
  if (svc === 'places') {
    const lat = coord(p.get('lat')), lng = coord(p.get('lng'));
    if (!lat || !lng) return json({ error: 'lat and lng' }, 400);
    const a = `(around:5000,${lat},${lng})`;
    const q = `[out:json][timeout:25];(nwr${a}["amenity"~"^(hospital|pharmacy|restaurant|cafe|police|fire_station)$"];nwr${a}["shop"~"^(chemist|mall|${GROCERY.join('|')})$"];);out center tags;`;
    try {
      // Overpass can answer OK with an error note and no places: never keep that
      const body = await first(OVERPASS, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, BUDGET,
        text => !/"remark"/.test(text) && /"elements"\s*:\s*\[\s*\{/.test(text));
      // Shops and hospitals rarely move: keep a found area for 30 days, and serve the old copy for a week
      // while it refreshes, so a busy Overpass doesn't reach visitors (warm-nearby.mjs keeps it filled)
      return json(body, 200, 30 * DAY, 7 * DAY);
    } catch { return json({ error: 'Overpass busy' }, 503); }
  }

  // Place search and reverse lookup, India only
  if (svc === 'nominatim') {
    const path = p.get('path') || '';
    if (!/^(search|reverse)\?[\w=&%.,+:-]{1,600}$/.test(path)) return json({ error: 'path' }, 400);
    const res = await within('https://nominatim.openstreetmap.org/' + path + '&format=jsonv2&accept-language=en', {}, BUDGET).catch(() => null);
    if (!res?.ok) return json({ error: 'Nominatim busy' }, 503);
    return json(await res.text(), 200, path.startsWith('reverse') ? 30 * DAY : 7 * DAY);
  }

  // Road routes and distance tables between rounded points
  if (svc === 'route') {
    const mode = p.get('mode'), service = p.get('service'), points = p.get('points') || '', qs = p.get('qs') || '';
    if (!ROUTERS[mode] || !['route', 'table'].includes(service) || !/^(-?\d{1,3}\.\d{1,6},-?\d{1,3}\.\d{1,6};?){2,26}$/.test(points) || !/^[\w=&,%.-]{0,200}$/.test(qs)) {
      return json({ error: 'route' }, 400);
    }
    try {
      const body = await first(ROUTERS[mode].map(base => base.replace('%s', service) + points + '?' + qs), {}, BUDGET, text => /"code"\s*:\s*"Ok"/.test(text));
      return json(body, 200, 7 * DAY);
    } catch { return json({ error: 'Routing busy' }, 503); }
  }

  return json({ error: 'svc' }, 400);
};

export const config = { path: '/api/osm' };
