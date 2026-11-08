// sitemap.xml: the main pages, every neighbourhood page, and one page per live home read from Supabase.
// The Supabase URL and publishable key come from assets/config.js (or Netlify env vars).

import areas from '../lib/areas.mjs';
import '../../assets/blog-posts.js';
import { supabasePublic } from '../lib/supabase-public.mjs';

// Main pages, the Bengaluru overview and one page per neighbourhood
const PAGES = [
  { loc: '/', priority: '1.0', changefreq: 'daily' },
  { loc: '/dashboard', priority: '0.9', changefreq: 'hourly' },
  { loc: '/rent/', priority: '0.8', changefreq: 'weekly' },
  { loc: '/blog/', priority: '0.7', changefreq: 'weekly' },
  ...areas.map(a => ({ loc: `/rent/${a.slug}`, priority: '0.8', changefreq: 'daily' })),
  { loc: '/about', priority: '0.5', changefreq: 'monthly' },
  { loc: '/resources', priority: '0.5', changefreq: 'monthly' },
  { loc: '/contact', priority: '0.4', changefreq: 'monthly' },
  { loc: '/legal', priority: '0.3', changefreq: 'monthly' },
];

export default async request => {
  const origin = new URL(request.url).origin;
  const urls = PAGES.map(p => ({ ...p, loc: origin + p.loc }));
  const { url: base, key, from } = await supabasePublic(origin);
  // x-stayos-db says whether the homes came from Supabase (no secrets in it)
  let db = base && key ? `pending,from:${from}` : 'missing';
  if (base && key) {
    try {
      const res = await fetch(`${base}/rest/v1/listings?select=id,updated_at,data->>status&limit=5000`, { headers: { apikey: key } });
      db = `status:${res.status},from:${from}`;
      const rows = await res.json();
      if (Array.isArray(rows)) db += `,rows:${rows.length}`;
      for (const r of Array.isArray(rows) ? rows : []) {
        if (!r.status || r.status === 'live') urls.push({ loc: `${origin}/home?id=${encodeURIComponent(r.id)}`, lastmod: r.updated_at?.slice(0, 10), priority: '0.6', changefreq: 'weekly' });
      }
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
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(u => `  <url><loc>${u.loc.replace(/&/g, '&amp;')}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}${u.changefreq ? `<changefreq>${u.changefreq}</changefreq>` : ''}${u.priority ? `<priority>${u.priority}</priority>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-stayos-db': db } });
};

export const config = { path: '/sitemap.xml' };
