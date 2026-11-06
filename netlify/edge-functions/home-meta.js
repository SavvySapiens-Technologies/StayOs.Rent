// Share previews for home pages. WhatsApp, Google and social sites read a page's meta tags
// without running its JavaScript, so this fills in home.html's title, description and
// photo from the listing before the page is sent. Needs SUPABASE_URL and SUPABASE_ANON_KEY
// set in Netlify's environment variables; without them the page goes out unchanged.

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rupees = n => '₹' + Number(n || 0).toLocaleString('en-IN');

export default async (request, context) => {
  const page = await context.next();
  const id = (new URL(request.url).searchParams.get('id') || '').replace(/[^\w-]/g, '').slice(0, 40);
  const base = Netlify.env.get('SUPABASE_URL'), key = Netlify.env.get('SUPABASE_ANON_KEY');
  if (!id || !base || !key) return page;

  let l;
  try {
    const res = await fetch(`${base}/rest/v1/listings?id=eq.${id}&select=data`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    l = (await res.json())?.[0]?.data;
  } catch { return page; }
  if (!l || l.status === 'removed') return page;

  const kind = l.kind === 'Full flat' ? l.config || 'Full flat' : l.config ? `${l.kind} in a ${l.config}` : l.kind;
  const title = `${l.title}, ${l.area} · ${rupees(l.rent)}/month`;
  const desc = `${kind} in ${l.area}, Bengaluru, listed by the ${l.moveOut ? 'tenant moving out' : 'owner'}. ${rupees(l.rent)} a month, zero brokerage. See the monthly total, house rules and visiting hours on StayOs.`;
  const photo = (l.photos || []).find(p => typeof p === 'string' && p.startsWith('https://'));
  const url = new URL(request.url);

  let html = await page.text();
  const set = (re, tag) => { html = re.test(html) ? html.replace(re, tag) : html.replace('</head>', tag + '\n</head>'); };
  set(/<title>[^<]*<\/title>/, `<title>${esc(title)} — StayOs</title>`);
  set(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}">`);
  set(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(title)}">`);
  set(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(desc)}">`);
  if (photo) set(/<meta property="og:image"[^>]*>/, `<meta property="og:image" content="${esc(photo)}">`);
  set(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(url.origin + url.pathname + '?id=' + id)}">`);

  const headers = new Headers(page.headers);
  headers.delete('content-length');
  headers.set('cache-control', 'public, max-age=300');
  return new Response(html, { status: page.status, headers });
};

export const config = { path: '/home.html' };
