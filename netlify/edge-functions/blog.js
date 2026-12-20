// The blog for search engines and link previews: /blog/ gets the list of posts in its HTML,
// /blog/<slug> gets the post itself (title, description, cover image, structured data and
// the article), and /blog/rss.xml is the feed. Visitors' browsers then draw the live page.
import '../../assets/markdown.js';
import '../../assets/blog-posts.js';
import { supabasePublic } from '../lib/supabase-public.mjs';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const date = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });

async function query(origin, qs) {
  const { url, key } = await supabasePublic(origin);
  if (!url || !key) return null;
  try {
    const res = await fetch(`${url}/rest/v1/blog_posts?${qs}`, { headers: { apikey: key } });
    return res.ok ? await res.json() : null;
  } catch { return null; }
}
// Posts from the database plus the guides that ship with the site (a database post with the same slug wins)
const withShipped = (rows, limit) => {
  const db = Array.isArray(rows) ? rows : [], have = new Set(db.map(p => p.slug));
  return [...db, ...globalThis.STAYOS_POSTS.filter(p => !have.has(p.slug))]
    .sort((a, b) => new Date(b.published_at) - new Date(a.published_at)).slice(0, limit);
};
// StayOs as publisher: the same @id as the Organization on the home page, with enough to stand alone
const ORG = origin => ({ '@type': 'Organization', '@id': `${origin}/#org`, name: 'StayOs', url: `${origin}/`, logo: { '@type': 'ImageObject', url: `${origin}/assets/apple-touch-icon.png?v=91`, width: 180, height: 180 } });
const swap = (html, re, tag) => (re.test(html) ? html.replace(re, tag) : html.replace('</head>', tag + '\n</head>'));
const respond = (html, page, status = 200, ttl = 300) => {
  const headers = new Headers(page.headers);
  headers.delete('content-length');
  headers.set('content-type', 'text/html; charset=utf-8');
  headers.set('cache-control', `public, max-age=${ttl}`);
  return new Response(html, { status, headers });
};

export default async (request, context) => {
  const url = new URL(request.url), origin = url.origin, path = url.pathname.replace(/\/+$/, '');
  // Edge functions run before netlify.toml redirects, so forward the netlify.app names here too
  if (url.hostname === 'stayosrent.netlify.app' || url.hostname === 'stayos-rent.netlify.app') return Response.redirect('https://stayos.rent' + url.pathname + url.search, 301);
  if (path === '/blog/post.html') return context.next();
  // /blog without the slash: a real permanent redirect. Passing Netlify's own redirect through the
  // list branch below turned it into a 200 with a Location header, which crawlers don't follow.
  if (url.pathname === '/blog') return Response.redirect(`${origin}/blog/${url.search}`, 301);

  // RSS feed
  if (path === '/blog/rss.xml') {
    const posts = withShipped(await query(origin, 'select=slug,title,excerpt,published_at,cover_url&status=eq.published&order=published_at.desc&limit=50'), 50);
    const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>The StayOs blog</title><link>${origin}/blog/</link><description>Renting in Bengaluru, made simpler.</description><language>en-in</language>\n${posts.map(p => `<item><title>${esc(p.title)}</title><link>${origin}/blog/${esc(p.slug)}</link><guid>${origin}/blog/${esc(p.slug)}</guid><pubDate>${new Date(p.published_at).toUTCString()}</pubDate>${p.excerpt ? `<description>${esc(p.excerpt)}</description>` : ''}</item>`).join('\n')}\n</channel></rss>\n`;
    return new Response(xml, { headers: { 'content-type': 'application/rss+xml; charset=utf-8', 'cache-control': 'public, max-age=600' } });
  }

  // The list
  if (path === '/blog' || path === '/blog/index.html') {
    const page = await context.next();
    const posts = withShipped(await query(origin, 'select=slug,title,excerpt,cover_url,cover_alt,tags,published_at&status=eq.published&order=published_at.desc&limit=60'), 60);
    let html = await page.text();
    const cards = posts.map(p => `<a class="bl-card" href="/blog/${esc(p.slug)}"><div class="cover">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || '')}" loading="lazy">` : ''}</div><div class="b"><div class="bl-meta"><span>${date(p.published_at)}</span></div><h2>${esc(p.title)}</h2>${p.excerpt ? `<p>${esc(p.excerpt)}</p>` : ''}</div></a>`).join('');
    html = html.replace(/<div class="bl-grid" id="blogList"([^>]*)><\/div>/, `<div class="bl-grid" id="blogList"$1>${cards || '<p class="bl-empty">The first posts are on their way.</p>'}</div>`);
    const ld = { '@context': 'https://schema.org', '@type': 'Blog', '@id': `${origin}/blog/#blog`, name: 'The StayOs blog', url: `${origin}/blog/`, inLanguage: 'en-IN', publisher: ORG(origin),
      blogPost: posts.slice(0, 20).map(p => ({ '@type': 'BlogPosting', headline: p.title, url: `${origin}/blog/${p.slug}`, datePublished: p.published_at, image: p.cover_url || undefined })) };
    html = html.replace('</head>', `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n</head>`);
    return respond(html, page);
  }

  // One post
  const slug = path.replace(/^\/blog\//, '').replace(/\.html$/, '');
  if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) return context.next();
  const [template, rows] = await Promise.all([
    fetch(`${origin}/blog/post.html`),
    query(origin, `select=*&slug=eq.${slug}&status=eq.published&limit=1`),
  ]);
  let html = await template.text();
  const p = rows?.[0] || globalThis.STAYOS_POSTS.find(x => x.slug === slug);
  if (!p) return respond(html.replace('<title>The StayOs blog</title>', '<title>Post not found — StayOs</title>').replace('</head>', '<meta name="robots" content="noindex">\n</head>'), template, 404, 60);

  const canonical = `${origin}/blog/${p.slug}`;
  const title = p.seo_title || p.title;
  const desc = p.seo_description || p.excerpt || Markdown.text(p.body).slice(0, 155);
  const image = p.cover_url || `${origin}/assets/og.png?v=2`;
  html = swap(html, /<title>[^<]*<\/title>/, `<title>${esc(title)} — StayOs</title>`);
  html = swap(html, /<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}">`);
  html = swap(html, /<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(canonical)}">`);
  html = swap(html, /<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}">`);
  html = swap(html, /<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(desc)}">`);
  html = swap(html, /<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(image)}">`);
  html = swap(html, /<meta property="og:image:alt"[^>]*>/, `<meta property="og:image:alt" content="${esc(p.cover_alt || title)}">`);
  if (p.cover_url) html = html.replace(/<meta property="og:image:(?:width|height)"[^>]*>/g, '');
  html = swap(html, /<meta name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${esc(title)}">`);
  html = swap(html, /<meta name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${esc(desc)}">`);
  html = swap(html, /<meta name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${esc(image)}">`);
  html = swap(html, /<meta name="twitter:image:alt"[^>]*>/, `<meta name="twitter:image:alt" content="${esc(p.cover_alt || title)}">`);
  if (p.tags?.length) html = swap(html, /<meta name="keywords"[^>]*>/, `<meta name="keywords" content="${esc([...p.tags, 'renting in Bangalore', 'Bengaluru rentals', 'StayOs'].join(', '))}">`);
  html = html.replace('</head>', [
    `<meta property="og:url" content="${esc(canonical)}">`,
    `<meta property="article:published_time" content="${esc(p.published_at)}">`,
    `<meta property="article:modified_time" content="${esc(p.updated_at)}">`,
    ...(p.tags || []).map(t => `<meta property="article:tag" content="${esc(t)}">`),
    `<meta name="robots" content="index, follow, max-image-preview:large">`,
    `<script type="application/ld+json">${JSON.stringify([
      { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: p.title, description: desc, image, url: canonical, mainEntityOfPage: canonical,
        datePublished: p.published_at, dateModified: p.updated_at, inLanguage: 'en-IN', keywords: (p.tags || []).join(', ') || undefined,
        // A team byline is StayOs itself; a named writer is a Person who works for it
        author: !p.author_name || /\bteam\b|\bdesk\b|^stayos$/i.test(p.author_name) ? { '@id': `${origin}/#org` } : { '@type': 'Person', name: p.author_name, worksFor: { '@id': `${origin}/#org` } },
        publisher: ORG(origin), isPartOf: { '@id': `${origin}/blog/#blog` },
        speakable: { '@type': 'SpeakableSpecification', cssSelector: ['.post h1', '.post-excerpt'] } },
      { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'StayOs', item: `${origin}/` },
        { '@type': 'ListItem', position: 2, name: 'Blog', item: `${origin}/blog/` },
        { '@type': 'ListItem', position: 3, name: p.title, item: canonical }] },
    ]).replace(/</g, '\\u003c')}</script>`,
  ].join('\n') + '\n</head>');
  html = html.replace(/<main class="post" id="post"([^>]*)><\/main>/, `<main class="post" id="post"$1><nav class="post-crumbs" aria-label="Breadcrumb"><a href="/">StayOs</a> / <a href="/blog/">Blog</a></nav><div class="bl-meta"><span>${date(p.published_at)}</span>${p.updated_at && Date.parse(p.updated_at) - Date.parse(p.published_at) > 864e5 ? `<span>Updated ${date(p.updated_at)}</span>` : ''}${p.author_name ? `<span>By ${esc(p.author_name)}</span>` : ''}</div><h1>${esc(p.title)}</h1>${p.excerpt ? `<p class="post-excerpt">${esc(p.excerpt)}</p>` : ''}${p.cover_url ? `<figure class="post-cover"><img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || '')}"></figure>` : ''}<article class="prose">${Markdown.render(p.body)}</article></main>`);
  return respond(html, template);
};

export const config = { path: ['/blog', '/blog/', '/blog/*'] };
