// sitemap.xml: the main pages, every neighbourhood page, and one page per live home read from Supabase.
// Needs SUPABASE_URL and SUPABASE_ANON_KEY in Netlify's environment variables;
// without them it lists the main pages only.

import areas from '../lib/areas.mjs';

// Main pages, the Bengaluru overview and one page per neighbourhood
const PAGES = [
  { loc: '/', priority: '1.0', changefreq: 'daily' },
  { loc: '/dashboard.html', priority: '0.9', changefreq: 'hourly' },
  { loc: '/rent/', priority: '0.8', changefreq: 'weekly' },
  ...areas.map(a => ({ loc: `/rent/${a.slug}.html`, priority: '0.8', changefreq: 'daily' })),
  { loc: '/legal.html', priority: '0.3', changefreq: 'monthly' },
];

export default async request => {
  const origin = new URL(request.url).origin;
  const urls = PAGES.map(p => ({ ...p, loc: origin + p.loc }));
  const base = Netlify.env.get('SUPABASE_URL'), key = Netlify.env.get('SUPABASE_ANON_KEY');
  // x-stayos-db says whether the homes came from Supabase (no secrets in it)
  let db = base && key ? 'pending' : `missing:${base ? '' : 'url'}${base || key ? '' : '+'}${key ? '' : 'key'}`;
  if (base && key) {
    try {
      const res = await fetch(`${base}/rest/v1/listings?select=id,updated_at,data->>status&limit=5000`, { headers: { apikey: key } });
      db = `status:${res.status}`;
      const rows = await res.json();
      if (Array.isArray(rows)) db += `,rows:${rows.length}`;
      for (const r of Array.isArray(rows) ? rows : []) {
        if (!r.status || r.status === 'live') urls.push({ loc: `${origin}/home.html?id=${encodeURIComponent(r.id)}`, lastmod: r.updated_at?.slice(0, 10), priority: '0.6', changefreq: 'weekly' });
      }
    } catch (e) { db = 'error:' + String(e.message || e).slice(0, 60); }
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(u => `  <url><loc>${u.loc.replace(/&/g, '&amp;')}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}${u.changefreq ? `<changefreq>${u.changefreq}</changefreq>` : ''}${u.priority ? `<priority>${u.priority}</priority>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600', 'x-stayos-db': db } });
};

export const config = { path: '/sitemap.xml' };
