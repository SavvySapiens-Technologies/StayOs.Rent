// sitemap.xml: the main pages plus one page per live home, read from Supabase.
// Needs SUPABASE_URL and SUPABASE_ANON_KEY in Netlify's environment variables;
// without them it lists the main pages only.

const PAGES = ['/', '/dashboard.html', '/legal.html'];

export default async request => {
  const origin = new URL(request.url).origin;
  const urls = PAGES.map(p => ({ loc: origin + p }));
  const base = Netlify.env.get('SUPABASE_URL'), key = Netlify.env.get('SUPABASE_ANON_KEY');
  if (base && key) {
    try {
      const res = await fetch(`${base}/rest/v1/listings?select=id,updated_at,data->>status&limit=5000`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
      for (const r of await res.json()) {
        if (!r.status || r.status === 'live') urls.push({ loc: `${origin}/home.html?id=${encodeURIComponent(r.id)}`, lastmod: r.updated_at?.slice(0, 10) });
      }
    } catch {}
  }
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls
    .map(u => `  <url><loc>${u.loc.replace(/&/g, '&amp;')}</loc>${u.lastmod ? `<lastmod>${u.lastmod}</lastmod>` : ''}</url>`)
    .join('\n')}\n</urlset>\n`;
  return new Response(xml, { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
};

export const config = { path: '/sitemap.xml' };
