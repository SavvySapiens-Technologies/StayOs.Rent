// Address lookup and nearby places from OpenStreetMap: Nominatim for addresses,
// Overpass for hospitals, medical stores, malls, restaurants, grocery stores, police and fire stations.
// Both are free public services with fair-use limits, so requests are spaced out
// and results are cached in this browser. Move to a paid or self-hosted provider
// before real traffic. Load after auth.js (Store) and shared.js (ICONS, icon).

Object.assign(ICONS, {
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  train: '<rect x="4" y="3" width="16" height="16" rx="2"/><path d="M4 11h16M12 3v8M8 19l-2 3M18 22l-2-3"/><path d="M8 15h.01M16 15h.01"/>',
  cross: '<path d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7z"/>',
  pill: '<path d="m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z"/><path d="m8.5 8.5 7 7"/>',
  bag: '<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18M16 10a4 4 0 0 1-8 0"/>',
  cart: '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>',
  police: '<path d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5z"/><path d="m12 8 1.2 2.5 2.8.4-2 2 .5 2.8-2.5-1.3-2.5 1.3.5-2.8-2-2 2.8-.4z"/>',
  flame: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z"/>',
  utensils: '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2M7 2v20M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
});

const Nearby = (() => {
  // What we look for around a point, and how far out
  // Only places within RADIUS of the home count as nearby
  const RADIUS = 5000;
  const GROCERY = ['supermarket', 'convenience', 'greengrocer', 'grocery'];
  const CATS = [
    { key: 'hospital', label: 'Hospital', icon: 'cross', color: '#FF2D4B', radius: RADIUS, test: t => t.amenity === 'hospital' },
    { key: 'pharmacy', label: 'Medical store', icon: 'pill', color: '#1AFF8C', radius: RADIUS, test: t => t.amenity === 'pharmacy' || t.shop === 'chemist' },
    { key: 'mall', label: 'Mall', icon: 'bag', color: '#FFE81A', radius: RADIUS, test: t => t.shop === 'mall' },
    { key: 'food', label: 'Food', icon: 'utensils', color: '#FF7A1A', radius: RADIUS, test: t => t.amenity === 'restaurant' || t.amenity === 'cafe' },
    { key: 'grocery', label: 'Grocery store', icon: 'cart', color: '#B06BFF', radius: RADIUS, test: t => GROCERY.includes(t.shop) },
    { key: 'police', label: 'Police station', icon: 'police', color: '#2E9BFF', radius: RADIUS, test: t => t.amenity === 'police' },
    { key: 'fire', label: 'Fire station', icon: 'flame', color: '#FF2E93', radius: RADIUS, test: t => t.amenity === 'fire_station' },
  ];

  const wait = ms => new Promise(r => setTimeout(r, ms));
  const rad = d => d * Math.PI / 180;

  // Straight-line distance in metres
  function distance(lat1, lng1, lat2, lng2) {
    const dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }
  const fmtDist = m => (m < 1000 ? `${Math.max(10, Math.round(m / 10) * 10)} m` : `${(m / 1000).toFixed(m < 10000 ? 1 : 0)} km`);
  // About 80 metres a minute on foot, on a straight line; an estimate, not a route
  const walkMins = m => Math.max(1, Math.round(m / 80));

  // ---- Cached proxy (/api/osm on Netlify) ----
  // On the live site every lookup goes through StayOs's own function first: answers are
  // cached on the CDN, so an area is fetched once for everyone. Locally, or if the proxy
  // fails, the public services are called directly as before.
  const PROXY = (window.STAYOS_CONFIG || {}).mapProxy !== false && !/^(localhost|127\.|\[::1\]$)/.test(location.hostname) && location.protocol === 'https:';
  async function viaProxy(params, ms = 10000) {
    if (!PROXY) throw new Error('No proxy');
    const res = await fetchWithin('/api/osm?' + new URLSearchParams(params), {}, ms);
    if (!res.ok) throw new Error('Proxy ' + res.status);
    return res.json();
  }

  // ---- Overpass (complete data, but the public servers are often busy) ----
  const ENDPOINTS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://maps.mail.ru/osm/tools/overpass/api/interpreter'];
  const OVERPASS_TIMEOUT = 25000;
  // After Overpass fails, skip it for a few minutes so the fallbacks answer quickly
  let overpassDownUntil = 0;
  let lastOverpass = 0;
  const inflight = new Map();

  // fetch that gives up after `ms`
  async function fetchWithin(url, opts, ms) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), ms);
    try { return await fetch(url, { ...opts, signal: ctl.signal }); }
    finally { clearTimeout(timer); }
  }

  function query(lat, lng) {
    const a = r => `(around:${r},${lat},${lng})`;
    return `[out:json][timeout:25];(
nwr${a(RADIUS)}["amenity"~"^(hospital|pharmacy|restaurant|cafe|police|fire_station)$"];
nwr${a(RADIUS)}["shop"~"^(chemist|mall|${GROCERY.join('|')})$"];
);out center tags;`;
  }

  // Asks both Overpass servers at once and takes whichever answers first
  async function overpass(q) {
    if (Date.now() < overpassDownUntil) throw new Error('Overpass resting');
    const gap = 1100 - (Date.now() - lastOverpass);
    if (gap > 0) await wait(gap);
    lastOverpass = Date.now();
    return Promise.any(ENDPOINTS.map(async url => {
      const res = await fetchWithin(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'Content-Type': 'application/x-www-form-urlencoded' } }, OVERPASS_TIMEOUT);
      if (!res.ok) throw new Error('Overpass ' + res.status);
      return res.json();
    })).catch(err => { overpassDownUntil = Date.now() + 180000; throw err; });
  }

  // ---- Nominatim (second choice): one bounded search per category ----
  // Slower (one request a second); used when Overpass is busy.
  const NOMI = [
    { key: 'hospital', q: 'hospital', ok: r => r.type === 'hospital' },
    { key: 'pharmacy', q: 'pharmacy', ok: r => r.type === 'pharmacy' || r.type === 'chemist' },
    { key: 'mall', q: 'mall', ok: r => r.type === 'mall' },
    { key: 'food', q: 'restaurant', ok: r => r.type === 'restaurant' || r.type === 'cafe' },
    { key: 'grocery', q: 'supermarket', ok: r => GROCERY.includes(r.type) },
    { key: 'police', q: 'police', ok: r => r.type === 'police' },
    { key: 'fire', q: 'fire station', ok: r => r.type === 'fire_station' },
  ];
  async function nominatimPlaces(lat, lng) {
    const rows = [];
    let ok = 0;
    // Better to show most of the list now than make someone wait for the last few kinds of place
    const stopAt = Date.now() + 16000;
    for (const n of NOMI) {
      if (ok && Date.now() > stopAt) return rows;
      // Results are capped, so look close by first and widen to the full radius only if needed
      for (const r of [1500, RADIUS]) {
        const [w, s, e, nn] = box(lat, lng, r).split(',');
        try {
          const found = (await nominatim(`search?q=${encodeURIComponent(n.q)}&limit=30&extratags=1&viewbox=${w},${nn},${e},${s}&bounded=1`)).filter(n.ok);
          found.forEach(f => rows.push({ key: n.key, tags: { name: f.name }, lat: +f.lat, lng: +f.lon }));
          ok++;
          if (found.length) break;
        } catch (e) {
          // Refused or offline: stop here and let the next source answer, instead of 13 more failing calls
          if (Date.now() < nomiPausedUntil) { if (!ok) throw e; return rows; }
          break; /* one missing category shouldn't hide the rest */
        }
      }
    }
    if (!ok) throw new Error('Nominatim unavailable');
    return rows;
  }

  // ---- Photon (fast search; the fallback when Overpass is busy) ----
  // It finds places by name within a box, so it can't count everything.
  const PHOTON = [
    { key: 'hospital', q: 'hospital', tag: 'amenity:hospital' },
    { key: 'pharmacy', q: 'pharmacy', tag: 'amenity:pharmacy' },
    { key: 'mall', q: 'mall', tag: 'shop:mall' },
    { key: 'food', q: 'restaurant', tag: 'amenity:restaurant' },
    { key: 'food', q: 'cafe', tag: 'amenity:cafe' },
    { key: 'grocery', q: 'supermarket', tag: 'shop:supermarket' },
    { key: 'grocery', q: 'store', tag: 'shop:convenience' },
    { key: 'police', q: 'police', tag: 'amenity:police' },
    { key: 'fire', q: 'fire station', tag: 'amenity:fire_station' },
  ];
  function box(lat, lng, r) {
    const dLat = r / 111320, dLng = r / (111320 * Math.cos(rad(lat)));
    return [lng - dLng, lat - dLat, lng + dLng, lat + dLat].map(v => v.toFixed(5)).join(',');
  }
  // One query at a time, a little apart: Photon refuses bursts
  let photonQueue = Promise.resolve(), photonLatest = 0;
  async function photon(lat, lng) {
    // Clicking through homes shouldn't queue up searches for the ones already left behind
    const mine = ++photonLatest;
    const run = photonQueue.then(async () => {
      const rows = [];
      let ok = 0;
      for (const p of PHOTON) {
        if (mine !== photonLatest) throw new Error('A newer search took over');
        const r = CATS.find(c => c.key === p.key).radius;
        try {
          const res = await fetchWithin(`https://photon.komoot.io/api/?q=${p.q}&lat=${lat}&lon=${lng}&location_bias_scale=0&zoom=16&bbox=${box(lat, lng, r)}&osm_tag=${p.tag}&limit=15&lang=en`, {}, 8000);
          if (!res.ok) throw new Error('Photon ' + res.status);
          (await res.json()).features.forEach(f => {
            const [x, y] = f.geometry.coordinates, pr = f.properties;
            rows.push({ key: p.key, tags: { [pr.osm_key]: pr.osm_value, name: pr.name }, lat: y, lng: x });
          });
          ok++;
        } catch { /* keep going; one missing category shouldn't hide the rest */ }
        await wait(250);
      }
      if (!ok) throw new Error('Photon unavailable');
      return rows;
    });
    photonQueue = run.catch(() => {});
    return run;
  }

  function group(lat, lng, rows) {
    const lists = Object.fromEntries(CATS.map(c => [c.key, []]));
    const seen = new Set();
    rows.forEach(({ key, tags: t, lat: y, lng: x }) => {
      const cat = key ? CATS.find(c => c.key === key) : CATS.find(c => c.test(t));
      if (!cat || y == null || x == null) return;
      const name = t['name:en'] || t.name || '';
      const id = `${cat.key}|${name.toLowerCase()}|${y.toFixed(3)}|${x.toFixed(3)}`;
      if (seen.has(id)) return;
      seen.add(id);
      const dist = distance(lat, lng, y, x);
      if (dist > cat.radius) return;
      lists[cat.key].push({ name: name || `Unnamed ${cat.label.toLowerCase()}`, named: !!name, lat: y, lng: x, dist });
    });
    const counts = {};
    CATS.forEach(c => {
      // Nearest first, named places first among equals
      lists[c.key].sort((a, b) => a.dist - b.dist || b.named - a.named);
      counts[c.key] = lists[c.key].length;
      lists[c.key] = lists[c.key].slice(0, 30);
    });
    return { lists, counts };
  }

  // Places around a point, grouped by category and sorted nearest first.
  // Returns { lists: { hospital: [{name, lat, lng, dist}], ... }, counts, approx }.
  // approx is true when a fallback answered and counts are partial.
  function places(lat, lng, { fresh = false } = {}) {
    const key = `stayos.nearby.v3.${lat.toFixed(3)},${lng.toFixed(3)}`;
    const cached = Store.get(key, null);
    if (!fresh && cached && Date.now() - cached.at < (cached.data.approx ? 36e5 : 7 * 864e5)) return Promise.resolve(cached.data);
    if (inflight.has(key)) return inflight.get(key);
    // Overpass can answer "OK" with an error note and nothing in it: that isn't an answer
    const toData = json => {
      if (json.remark || !(json.elements || []).length) throw new Error('Overpass gave no data');
      return { ...group(lat, lng, json.elements.map(el => ({ tags: el.tags || {}, lat: el.lat ?? el.center?.lat, lng: el.lon ?? el.center?.lon }))), approx: false };
    };
    const save = data => { Store.set(key, { at: Date.now(), data }); return data; };
    // The public Overpass servers are often busy for minutes at a time, so a failure is remembered in this browser
    const busy = () => Date.now() < (+Store.get('stayos.overpass.busyUntil', 0) || 0);
    // The cached copy on our own server is always worth asking; the public servers only when they aren't resting
    const full = Promise.any([
      viaProxy({ svc: 'places', lat: lat.toFixed(3), lng: lng.toFixed(3) }).then(toData),
      busy() ? Promise.reject(new Error('Overpass busy')) : overpass(query(lat.toFixed(5), lng.toFixed(5))).then(toData),
    ]);
    let shownQuick = false;
    full.then(data => {
      save(data);
      // The page is showing the quick answer: let it swap in the complete one
      if (shownQuick) dispatchEvent(new CustomEvent('stayos:nearby-full', { detail: { lat, lng } }));
    }, () => { if (!busy()) Store.set('stayos.overpass.busyUntil', Date.now() + 5 * 60e3); });
    // A quick name search starts soon after, so a slow Overpass never holds the page up; a complete answer that
    // arrives later is still saved for next time
    const quick = (busy() ? Promise.resolve() : wait(1500))
      .then(() => photon(lat, lng))
      .then(rows => {
        const data = { ...group(lat, lng, rows), approx: true };
        if (!rows.length) throw new Error('Nothing from Photon');
        return data;
      })
      .catch(async () => ({ ...group(lat, lng, await nominatimPlaces(lat, lng)), approx: true }));
    const limit = new Promise((_, no) => setTimeout(() => no(new Error('Nearby timed out')), 30000));
    const job = Promise.race([Promise.any([full, quick]), limit])
      .then(data => { shownQuick = !!data.approx; return data.approx === false || !Store.get(key, null) ? save(data) : data; })
      .finally(() => inflight.delete(key));
    inflight.set(key, job);
    return job;
  }

  // ---- Nominatim ----
  let lastNominatim = 0;
  // Nominatim allows about one request a second, from everyone on this page together: requests wait
  // in one queue, and after a refusal we leave it alone for a minute instead of piling on
  let nomiQueue = Promise.resolve(), nomiPausedUntil = 0;
  async function nominatim(path) {
    try { return await viaProxy({ svc: 'nominatim', path }, 9000); } catch { /* straight to Nominatim below */ }
    if (Date.now() < nomiPausedUntil) throw new Error('Nominatim paused');
    const turn = nomiQueue.then(async () => {
      const gap = 1100 - (Date.now() - lastNominatim);
      if (gap > 0) await wait(gap);
      lastNominatim = Date.now();
    });
    nomiQueue = turn.catch(() => {});
    await turn;
    if (Date.now() < nomiPausedUntil) throw new Error('Nominatim paused');
    let res;
    try { res = await fetch('https://nominatim.openstreetmap.org/' + path + '&format=jsonv2&accept-language=en'); }
    catch (e) { nomiPausedUntil = Date.now() + 60e3; throw e; }
    if (res.status === 429 || res.status === 403) nomiPausedUntil = Date.now() + 60e3;
    if (!res.ok) throw new Error('Nominatim ' + res.status);
    return res.json();
  }
  const shortName = r => r.name || (r.display_name || '').split(',')[0] || 'Pinned spot';

  // Type-ahead place search (Photon): handles partial words and mixed queries,
  // nudged towards the city being browsed, limited to India
  let photonSearchAt = 0, photonDownUntil = 0;
  // Fixes common misspellings first, then: Photon → Nominatim → Photon with the last word
  // dropped, so a slip in one word still finds the place. Results come back ranked.
  async function search(q, near) {
    const fixed = fixPlaceQuery(q);
    let rows = [];
    if (Date.now() >= photonDownUntil) {
      try { rows = await searchPhoton(fixed, near); }
      catch { photonDownUntil = Date.now() + 120000; } // unreachable: use Nominatim for a couple of minutes
    }
    if (!rows.length) { try { rows = await searchNominatim(fixed, near); } catch { /* try fewer words next */ } }
    const words = fixed.split(/\s+/);
    if (!rows.length && words.length > 1 && Date.now() >= photonDownUntil) {
      try { rows = await searchPhoton(words.slice(0, -1).join(' '), near); } catch { /* nothing more to try */ }
    }
    return rankPlaces(rows, fixed);
  }

  // Closest name match first, neighbourhoods ahead of shops and streets with the same
  // name; the same place listed twice (different case, a few metres apart) shows once
  const AREA_KINDS = ['district', 'locality', 'suburb', 'city', 'county', 'neighbourhood', 'quarter', 'city_district', 'town', 'village', 'postcode'];
  function rankPlaces(rows, q) {
    const n = normPlace(q), words = n.split(' ').filter(w => w.length > 1);
    const score = o => {
      const L = normPlace(o.label);
      let s = L === n ? 6 : L.startsWith(n) ? 4 : L.includes(n) ? 3 : 0;
      if (!s && n.length >= 5 && editDistance(L.slice(0, n.length), n, 2) <= 2) s = 2.5;
      s += words.length ? (2 * words.filter(w => L.includes(w)).length) / words.length : 0;
      if (AREA_KINDS.includes(o.kind)) s += s >= 3 ? 1.5 : 0.5;
      return s;
    };
    const ranked = rows.map((o, i) => ({ o, i, s: score(o) })).sort((a, b) => b.s - a.s || a.i - b.i).map(r => r.o);
    const kept = [];
    ranked.forEach(o => {
      const k = normPlace(o.label);
      // A long road comes back in pieces: keep one per name
      const road = ['street', 'highway', 'primary', 'secondary', 'tertiary', 'trunk', 'road'].includes(o.kind);
      if (!kept.some(x => normPlace(x.label) === k && (road || distance(x.lat, x.lng, o.lat, o.lng) < 1500))) kept.push(o);
    });
    return kept;
  }
  async function searchPhoton(q, near) {
    const gap = 250 - (Date.now() - photonSearchAt);
    if (gap > 0) await wait(gap);
    photonSearchAt = Date.now();
    const [lat, lng] = near || [20.6, 78.9];
    const res = await fetchWithin(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lat=${lat}&lon=${lng}&limit=8&lang=en&bbox=77.3,12.7,77.95,13.25`, {}, 6000);
    if (!res.ok) throw new Error('Photon ' + res.status);
    const seen = new Set();
    return (await res.json()).features.map(f => {
      const pr = f.properties, [x, y] = f.geometry.coordinates;
      const where = [...new Set([pr.district || pr.locality || pr.suburb, pr.city || pr.county, pr.state].filter(Boolean))];
      const name = pr.name || [pr.housenumber, pr.street].filter(Boolean).join(' ') || where[0] || '';
      // area: the neighbourhood a place sits in (the place itself when it is one)
      const area = ['district', 'locality', 'city', 'county'].includes(pr.type) ? name : pr.district || pr.locality || pr.suburb || name;
      return { type: 'place', kind: pr.type === 'house' ? pr.osm_value : pr.type, label: name, short: name, sub: where.filter(w => w !== name).slice(0, 2).join(', ') || 'India', area, city: pr.city, lat: y, lng: x, extent: pr.extent };
    }).filter(o => {
      const k = `${o.label}|${o.sub}`.toLowerCase();
      if (!o.label || seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  // Nominatim fallback, kept near the city. It needs whole words, so for a mixed
  // query like "wipro sarjapur" it retries with fewer words and ranks results that
  // mention the dropped words first.
  async function searchNominatim(q, near) {
    const [lat, lng] = near || [12.97, 77.59];
    const vb = `&viewbox=${lng - 0.45},${lat + 0.45},${lng + 0.45},${lat - 0.45}&bounded=1`;
    const words = q.trim().split(/\s+/);
    let rows = [], dropped = [];
    for (let n = words.length; n > 0 && !rows.length; n--) {
      rows = await nominatim(`search?q=${encodeURIComponent(words.slice(0, n).join(' '))}&countrycodes=in&limit=8&addressdetails=1${vb}`);
      dropped = words.slice(n).map(w => w.toLowerCase());
    }
    const hits = r => dropped.filter(w => r.display_name.toLowerCase().includes(w)).length;
    const seen = new Set();
    return rows.sort((a, b) => hits(b) - hits(a)).map(r => {
      const ad = r.address || {}, name = shortName(r);
      const where = [...new Set([ad.suburb || ad.neighbourhood || ad.city_district, ad.city || ad.town || ad.county, ad.state].filter(Boolean))];
      const [s, n, w, e] = (r.boundingbox || []).map(Number);
      const area = ['suburb', 'neighbourhood', 'quarter', 'city_district', 'city', 'town', 'village'].includes(r.addresstype) ? name : ad.suburb || ad.neighbourhood || ad.city_district || name;
      return { type: 'place', kind: r.addresstype, label: name, short: name, sub: where.filter(x => x !== name).slice(0, 2).join(', ') || 'India', area, city: ad.city || ad.town, lat: +r.lat, lng: +r.lon, extent: r.boundingbox ? [w, n, e, s] : null };
    }).filter(o => {
      const k = `${o.label}|${o.sub}`.toLowerCase();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }

  // Addresses matching a search: the type-ahead search first, then Nominatim
  async function geocode(q, near) {
    try {
      const found = await search(q, near);
      if (found.length) return found.slice(0, 5).map(r => ({ label: `${r.short}, ${r.sub}`, short: r.short, lat: r.lat, lng: r.lng }));
    } catch { /* fall through to Nominatim */ }
    const vb = near ? `&viewbox=${near[1] - 0.45},${near[0] + 0.45},${near[1] + 0.45},${near[0] - 0.45}` : '';
    const rows = await nominatim(`search?q=${encodeURIComponent(q)}&countrycodes=in&limit=5${vb}`);
    return rows.map(r => ({ label: r.display_name, short: shortName(r), lat: +r.lat, lng: +r.lon }));
  }

  async function reverse(lat, lng) {
    try {
      const r = await nominatim(`reverse?lat=${lat}&lon=${lng}&zoom=17`);
      return r && !r.error ? { label: r.display_name, short: shortName(r), postcode: r.address?.postcode || '', area: r.address?.suburb || r.address?.neighbourhood || r.address?.city_district || '' } : null;
    } catch { return null; }
  }

  // ---- Road distances and routes (OSRM over OpenStreetMap roads) ----
  const ROUTERS = {
    car: ['https://routing.openstreetmap.de/routed-car/%s/v1/driving/', 'https://router.project-osrm.org/%s/v1/driving/'],
    foot: ['https://routing.openstreetmap.de/routed-foot/%s/v1/foot/'],
  };
  // Trips this short by road are shown as walks; longer ones as drives
  const WALK_MAX = 1500;
  const pt = p => `${(+p.lng).toFixed(5)},${(+p.lat).toFixed(5)}`;
  async function osrm(mode, service, points, qs) {
    let err;
    try {
      const json = await viaProxy({ svc: 'route', mode, service, points: points.map(pt).join(';'), qs }, 10000);
      if (json.code === 'Ok') return json;
    } catch (e) { err = e; }
    for (const base of ROUTERS[mode]) {
      try {
        const res = await fetchWithin(base.replace('%s', service) + points.map(pt).join(';') + '?' + qs, {}, 8000);
        const json = await res.json();
        if (json.code === 'Ok') return json;
        err = new Error('OSRM ' + json.code);
      } catch (e) { err = e; }
    }
    throw err;
  }
  // Travel by road from one point to several, in one request: [{ dist, mins, mode }]
  async function roads(from, dests) {
    if (!dests.length) return [];
    const key = 'stayos.roads.' + [from, ...dests].map(pt).join(';');
    const hit = Store.get(key);
    if (hit && Date.now() - hit.at < 7 * 864e5) return hit.data;
    const json = await osrm('car', 'table', [from, ...dests], 'sources=0&annotations=distance,duration');
    const data = dests.map((_, i) => {
      const dist = json.distances[0][i + 1], secs = json.durations[0][i + 1];
      if (dist == null) return null;
      return dist <= WALK_MAX ? { dist, mins: walkMins(dist), mode: 'walk' } : { dist, mins: Math.max(1, Math.round(secs / 60)), mode: 'drive' };
    });
    Store.set(key, { at: Date.now(), data });
    return data;
  }
  // The road route itself, walked or driven: { coords: [[lat, lng]...], dist, mins, mode }
  const routes = new Map();
  async function route(from, to, mode) {
    mode ||= distance(from.lat, from.lng, to.lat, to.lng) <= WALK_MAX * 0.75 ? 'walk' : 'drive';
    const key = `${mode}|${pt(from)}|${pt(to)}`;
    if (!routes.has(key)) {
      const job = osrm(mode === 'walk' ? 'foot' : 'car', 'route', [from, to], 'overview=full&geometries=geojson').then(json => {
        const r = json.routes[0];
        return { coords: r.geometry.coordinates.map(([x, y]) => [y, x]), dist: r.distance, mins: mode === 'walk' ? walkMins(r.distance) : Math.max(1, Math.round(r.duration / 60)), mode };
      });
      routes.set(key, job);
      job.catch(() => routes.delete(key));
    }
    return routes.get(key);
  }
  const fmtTrip = t => `${fmtDist(t.dist)} · ${t.mins} min ${t.mode === 'walk' ? 'walk' : 'drive'}`;

  // Draws a route as if travelling it: the line grows from the start with a glowing
  // head, then keeps a slow flowing dash. Options: delay (ms before setting off) and
  // end ({ icon, label }) for a marker at the destination that shows the distance.
  // The returned layer can stop(), replay(), dim(on), fade() (fade out and remove) and bounds().
  function animateRoute(map, coords, color, { delay = 0, end } = {}) {
    const group = L.layerGroup().addTo(map);
    const opts = { interactive: false, lineCap: 'round', lineJoin: 'round', className: 'route-path' };
    const casing = L.polyline([], { ...opts, color: '#000', weight: 8, opacity: 0.75 }).addTo(group);
    const line = L.polyline([], { ...opts, color, weight: 4.5 }).addTo(group);
    const pin = (html, z) => L.marker(coords[0], { icon: L.divIcon({ className: 'pin-wrap route-mark', iconSize: [0, 0], html }), interactive: false, keyboard: false, zIndexOffset: z });
    const head = pin(`<div class="route-head" style="--c:${color}"></div>`, 900);
    const goal = end && pin(`<div class="route-end" style="--c:${color}">${icon(end.icon)}</div>`, 700).setLatLng(coords[coords.length - 1]);
    let flow = null;
    const cum = [0];
    for (let i = 1; i < coords.length; i++) cum.push(cum[i - 1] + distance(...coords[i - 1], ...coords[i]));
    const total = cum[cum.length - 1] || 1;
    const ms = MOTION ? Math.min(2400, 1000 + total / 2.5) : 0;
    let raf, timer;
    function run(wait) {
      cancelAnimationFrame(raf);
      clearTimeout(timer);
      flow?.remove();
      flow = null;
      casing.setLatLngs([]);
      line.setLatLngs([]);
      goal?.unbindTooltip();
      let start, i = 1;
      const step = now => {
        start ??= now;
        const k = ms ? Math.min(1, (now - start) / ms) : 1;
        const d = (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2) * total;
        while (i < coords.length - 1 && cum[i] < d) i++;
        const f = Math.min(1, Math.max(0, (d - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1)));
        const a = coords[i - 1], b = coords[i], p = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        const pts = coords.slice(0, i).concat([p]);
        casing.setLatLngs(pts);
        line.setLatLngs(pts);
        head.setLatLng(p);
        if (k < 1) { raf = requestAnimationFrame(step); return; }
        head.remove();
        flow = L.polyline(coords, { ...opts, className: 'route-path route-flow', color: '#fff', weight: 2 }).addTo(group);
        if (goal && end.label) goal.bindTooltip(end.label, { permanent: true, direction: 'right', offset: [16, 0], className: 'route-tip' }).openTooltip();
      };
      timer = setTimeout(() => {
        head.setLatLng(coords[0]).addTo(group);
        goal?.addTo(group);
        raf = requestAnimationFrame(step);
      }, MOTION ? wait : 0);
    }
    run(delay);
    group.stop = () => { cancelAnimationFrame(raf); clearTimeout(timer); };
    group.replay = () => run(0);
    group.bounds = () => L.latLngBounds(coords);
    group.dim = on => {
      group.eachLayer(l => (l.getElement?.() || l._path)?.classList.toggle('route-dim', on));
      if (on) goal?.closeTooltip(); else if (flow) goal?.openTooltip();
    };
    group.fade = () => {
      group.stop();
      group.eachLayer(l => (l.getElement?.() || l._path)?.classList.add('route-gone'));
      goal?.closeTooltip();
      setTimeout(() => group.remove(), 350);
    };
    return group;
  }

  // ---- A society's outline (OpenStreetMap, via Nominatim), cached for a month ----
  async function societyShape(name, lat, lng) {
    const key = `stayos.society.${name.toLowerCase()}|${(+lat).toFixed(3)},${(+lng).toFixed(3)}`;
    const hit = Store.get(key);
    if (hit && Date.now() - hit.at < 30 * 864e5) return hit.data;
    const d = 0.02;
    let data = null;
    try {
      const rows = await nominatim(`search?q=${encodeURIComponent(name)}&polygon_geojson=1&limit=5&viewbox=${lng - d},${+lat + d},${+lng + d},${lat - d}&bounded=1`);
      const shapes = rows.filter(r => /Polygon/.test(r.geojson?.type))
        .map(r => ({ geojson: r.geojson, name: r.name, dist: distance(lat, lng, +r.lat, +r.lon) }))
        .sort((a, b) => a.dist - b.dist);
      data = shapes[0] && shapes[0].dist < 1500 ? { geojson: shapes[0].geojson, name: shapes[0].name } : null;
    } catch { return null; }
    Store.set(key, { at: Date.now(), data });
    return data;
  }
  // Satellite imagery with place names on top
  function satellite(map) {
    const opts = { maxZoom: 19, maxNativeZoom: 18 };
    return [
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', { ...opts, attribution: 'Imagery &copy; Esri, Maxar, Earthstar Geographics' }).addTo(map),
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}', { ...opts, pane: 'overlayPane' }).addTo(map),
    ];
  }

  // Small square map marker for a category
  const catIcon = cat => L.divIcon({ className: 'pin-wrap', iconSize: [0, 0], html: `<div class="amen" style="--c:${cat.color}">${icon(cat.icon, 13)}</div>` });

  return { CATS, places, search, geocode, reverse, distance, fmtDist, walkMins, roads, route, fmtTrip, animateRoute, catIcon, societyShape, satellite };
})();
