// sitemap.xml: the main pages, every neighbourhood page, and one page per live home read from Supabase.
// The Supabase URL and publishable key come from assets/config.js (or Netlify env vars).

import areas from '../lib/areas.mjs';
import { areaFor } from '../lib/area-match.mjs';
import '../../assets/blog-posts.js';
import { supabasePublic } from '../lib/supabase-public.mjs';

// Main pages, the Bengaluru overview and one page per neighbourhood
// "live: true" pages change with the listings, so they take the newest listing's date as lastmod.
// The map (/dashboard) is an app screen, so the neighbourhood pages are the hub for crawlers instead.
const PAGES = [
  { loc: '/', priority: '1.0', changefreq: 'daily', live: true },
  { loc: '/rent/', priority: '0.9', changefreq: 'daily', live: true },
  ...areas.map(a => ({ loc: `/rent/${a.slug}`, priority: '0.8', changefreq: 'daily', live: true })),
  { loc: '/rent/all', priority: '0.7', changefreq: 'daily', live: true },
  { loc: '/blog/', priority: '0.7', changefreq: 'weekly', blog: true },
  { loc: '/dashboard', priority: '0.5', changefreq: 'daily', live: true },
  { loc: '/about', priority: '0.5', changefreq: 'monthly' },
  { loc: '/resources', priority: '0.5', changefreq: 'monthly' },
  { loc: '/contact', priority: '0.4', changefreq: 'monthly' },
  { loc: '/legal', priority: '0.3', changefreq: 'monthly' },
];

export default async request => {
  const origin = new URL(request.url).origin;
  const urls = PAGES.map(p => ({ ...p, loc: origin + p.loc }));
  let newestListing;
  const { url: base, key, from } = await supabasePublic(origin);
  // x-stayos-db says whether the homes came from Supabase (no secrets in it)
  let db = base && key ? `pending,from:${from}` : 'missing';
  if (base && key) {
    try {
      const res = await fetch(`${base}/rest/v1/listings?select=id,updated_at,consent_status,status:data->>status,updated:data->>updated,created:data->>created,sample:data->>sample,moveOut:data->>moveOut,area:data->>area,pincode:data->>pincode&limit=5000`, { headers: { apikey: key } });
      db = `status:${res.status},from:${from}`;
      const rows = await res.json();
      if (Array.isArray(rows)) db += `,rows:${rows.length}`;
      // Only homes renters can actually take: live, not expired (30 days, as in assets/data.js), not a sample,
      // and not a move-out the landlord declined. The rest return their own "not available" page.
      const cutoff = Date.now() - 30 * 864e5;
      const live = (Array.isArray(rows) ? rows : []).filter(r => (!r.status || r.status === 'live') && r.sample !== 'true'
        && !(r.moveOut === 'true' && r.consent_status === 'declined') && (+r.updated || +r.created || Date.parse(r.updated_at) || 0) > cutoff);
      db += `,live:${live.length}`;
      // lastmod is when the lister last changed the home (data.updated), not the database row's
      // updated_at, which bulk maintenance can touch for every row at once
      const day = r => { const t = +r.updated || +r.created || Date.parse(r.updated_at); return Number.isFinite(t) && t > 0 ? new Date(t).toISOString().slice(0, 10) : undefined; };
      for (const r of live) urls.push({ loc: `${origin}/home?id=${encodeURIComponent(r.id)}`, lastmod: day(r), priority: '0.6', changefreq: 'weekly' });
      newestListing = live.map(day).filter(Boolean).sort().pop();
      // A neighbourhood page with no live homes is noindex (rent-area.js), so it leaves the sitemap too
      const busy = new Set(live.map(r => areaFor(r)?.slug).filter(Boolean));
      for (let i = urls.length - 1; i >= 0; i--) { const m = urls[i].loc.match(/\/rent\/([a-z-]+)$/); if (m && m[1] !== 'all' && !busy.has(m[1])) urls.splice(i, 1); }
    } catch (e) { db = 'error:' + String(e.message || e).slice(0, 60); }
    // Published blog posts
    try {
      const res = await fetch(`${base}/rest/v1/blog_posts?select=slug,updated_at&status=eq.published&order=published_at.desc&limit=1000`, { headers: { apikey: key } });
      const posts = await res.json();
      if (Array.isArray(posts)) for (const p of posts) urls.push({ loc: `${origin}/blog/${encodeURIComponent(p.slug)}`, lastmod: p.updated_at?.slice(0, 10), priority: '0.6', changefreq: 'monthly' });
    } catch {}
  }
  // The guides that ship with the site, unless the database already listed the same post
  for (const p of globalThis.STAYOS_POSTS || []) {
    const loc = `${origin}/blog/${encodeURIComponent(p.slug)}`;
    if (!urls.some(u => u.loc === loc)) urls.push({ loc, lastmod: p.updated_at?.slice(0, 10), priority: '0.6', changefreq: 'monthly' });
  }
  // Pages that change with the listings or the posts get the newest date among them
  const newestPost = urls.filter(u => u.loc.includes('/blog/') && u.lastmod).map(u => u.lastmod).sort().pop();
  for (const u of urls) {
    if (u.live && newestListing) u.lastmod = newestListing;
    if (u.blog && newestPost) u.lastmod = newestPost;
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(u => `  <url><loc>${u.loc.replace(/&/g, '&amp;')}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}${u.changefreq ? `<changefreq>${u.changefreq}</changefreq>` : ''}${u.priority ? `<priority>${u.priority}</priority>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-stayos-db': db } });
};

export const config = { path: '/sitemap.xml' };
