// Keeps the "nearest hospital, grocery store…" lookups ready before anyone opens a home.
// The public Overpass servers are often at capacity for hours. /api/osm caches every area it
// finds on Netlify's CDN, but only after someone asks for it while Overpass happens to be up.
// This runs every 15 minutes and asks /api/osm for the area around live homes that aren't
// cached yet, through the same URL the listing page uses, so the cached copy is the one
// visitors get. It stops early when Overpass is busy and stays well inside fair use:
// a few lookups per run, one at a time.

import { supabasePublic } from '../lib/supabase-public.mjs';

const SITE = 'https://stayos.rent';
const RUN_MS = 20000;   // scheduled functions get about 30 s
const MAX_FETCHES = 4;  // fresh Overpass lookups per run

// Same key as Nearby.places in assets/nearby.js: svc, lat, lng, each rounded to 3 decimals
const placesUrl = (lat, lng) => `${SITE}/api/osm?` + new URLSearchParams({ svc: 'places', lat: (+lat).toFixed(3), lng: (+lng).toFixed(3) });
const cached = res => /;\s*hit/i.test(res.headers.get('cache-status') || '');

export default async () => {
  const started = Date.now();
  const { url, key } = await supabasePublic(SITE);
  if (!url || !key) return new Response('no supabase config', { status: 200 });
  const res = await fetch(`${url}/rest/v1/listings?select=lat,lng&removed_at=is.null&status=eq.live&lat=not.is.null&limit=5000`, { headers: { apikey: key } });
  if (!res.ok) return new Response('listings ' + res.status, { status: 200 });
  // One lookup per ~100 m cell, in a different order each run so no area waits behind a slow one
  const cells = [...new Set((await res.json()).map(r => `${(+r.lat).toFixed(3)},${(+r.lng).toFixed(3)}`))].sort(() => Math.random() - 0.5);

  let hits = 0, fetched = 0, failed = 0;
  for (const cell of cells) {
    if (Date.now() - started > RUN_MS || fetched + failed >= MAX_FETCHES) break;
    const [lat, lng] = cell.split(',');
    try {
      const r = await fetch(placesUrl(lat, lng), { signal: AbortSignal.timeout(9500) });
      await r.arrayBuffer();
      if (cached(r)) { hits++; continue; }
      if (r.ok) fetched++;
      else { failed++; break; } // Overpass is busy: try again next run
    } catch { failed++; break; }
  }
  const note = `cells ${cells.length}, already cached ${hits}, fetched ${fetched}, failed ${failed}`;
  console.log('warm-nearby:', note);
  return new Response(note, { status: 200 });
};

export const config = { schedule: '*/15 * * * *' };
