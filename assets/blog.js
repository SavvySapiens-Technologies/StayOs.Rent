// The public blog: the list of published posts, and one post. On Netlify the edge function
// has already put the content in the HTML for search engines; this draws the live version.
(async () => {
  hydrateIcons();
  const sb = Auth.client;
  const list = document.getElementById('blogList'), postBox = document.getElementById('post');
  const date = t => new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
  const card = p => `<a class="bl-card" href="/blog/${esc(p.slug)}">
      <div class="cover">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || '')}" loading="lazy">` : ''}</div>
      <div class="b"><div class="bl-meta"><span>${date(p.published_at)}</span>${p.body ? `<span>${Markdown.readingMins(p.body)} min read</span>` : ''}</div>
        <h2>${esc(p.title)}</h2>${p.excerpt ? `<p>${esc(p.excerpt)}</p>` : ''}
        ${p.tags?.length ? `<div class="bl-tags">${p.tags.slice(0, 3).map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}</div></a>`;
  // Posts from the database plus the guides that ship with the site (a database post with the same slug wins)
  const SHIPPED = window.STAYOS_POSTS || [];
  const withShipped = (rows, limit = 60) => {
    const db = rows || [], have = new Set(db.map(p => p.slug));
    return [...db, ...SHIPPED.filter(p => !have.has(p.slug))].sort((a, b) => new Date(b.published_at) - new Date(a.published_at)).slice(0, limit);
  };
  const COLS = 'slug, title, excerpt, cover_url, cover_alt, tags, published_at, body';

  if (list) {
    const { data, error } = sb ? await sb.from('blog_posts').select(COLS).eq('status', 'published').order('published_at', { ascending: false }).limit(60) : { data: [] };
    const posts = withShipped(data);
    list.innerHTML = posts.length ? posts.map(card).join('')
      : error ? '<p class="bl-empty">Couldn’t load the blog. Try again in a moment.</p>' : '<p class="bl-empty">The first posts are on their way.</p>';
    return;
  }

  // One post: /blog/<slug>, or /blog/post.html?slug=<slug>
  const slug = (new URLSearchParams(location.search).get('slug') || location.pathname.replace(/^\/blog\/?/, '').replace(/\/$/, '').replace(/\.html$/, '')).replace(/[^a-z0-9-]/g, '');
  const { data: fromDb } = sb && slug && slug !== 'post' ? await sb.from('blog_posts').select('*').eq('slug', slug).eq('status', 'published').maybeSingle() : { data: null };
  const p = fromDb || SHIPPED.find(x => x.slug === slug);
  if (!p) {
    document.title = 'Post not found — StayOs';
    postBox.innerHTML = `<h1 class="mh mh-left"><span class="a">This post</span><span class="b">isn’t here</span></h1><p class="lead" style="text-align:left">It may have been moved or unpublished.</p><p><a class="btn btn-primary" href="/blog/">All posts</a></p>`;
    return;
  }
  document.title = `${p.seo_title || p.title} — StayOs`;
  postBox.innerHTML = `
    <nav class="post-crumbs" aria-label="Breadcrumb"><a href="/">StayOs</a> / <a href="/blog/">Blog</a></nav>
    <div class="bl-meta"><span>${date(p.published_at)}</span>${p.updated_at && Date.parse(p.updated_at) - Date.parse(p.published_at) > 864e5 ? `<span>Updated ${date(p.updated_at)}</span>` : ''}<span>${Markdown.readingMins(p.body)} min read</span>${p.author_name ? `<span>By ${esc(p.author_name)}</span>` : ''}</div>
    <h1>${esc(p.title)}</h1>
    ${p.excerpt ? `<p class="post-excerpt">${esc(p.excerpt)}</p>` : ''}
    ${p.tags?.length ? `<div class="bl-tags">${p.tags.map(t => `<span>${esc(t)}</span>`).join('')}</div>` : ''}
    ${p.cover_url ? `<figure class="post-cover"><img src="${esc(p.cover_url)}" alt="${esc(p.cover_alt || '')}"></figure>` : ''}
    <article class="prose">${Markdown.render(p.body)}</article>
    <div class="post-foot"><b>Looking for a home in Bengaluru?</b><a class="btn btn-dark" href="/dashboard" data-icon="map">See every home on the map</a></div>`;
  hydrateIcons(postBox);
  Analytics.track('blog_view', { slug });

  const { data: moreDb } = sb ? await sb.from('blog_posts').select(COLS).eq('status', 'published').neq('slug', slug).order('published_at', { ascending: false }).limit(3) : { data: [] };
  const more = withShipped(moreDb).filter(x => x.slug !== slug).slice(0, 3);
  if (more.length) { document.getElementById('more').hidden = false; document.getElementById('moreList').innerHTML = more.map(card).join(''); }
})();
