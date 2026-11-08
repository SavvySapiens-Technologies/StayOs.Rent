// The broadsheet chrome shared by the tenant and landlord overviews: folio strip, masthead, the
// Renting / Listing switch, section links with counts, and the account menu (Admin for the StayOs team).
const Views = (() => {
  // A first name to greet with, or '' when the account name isn't a person's ("My Projects", "Team", an email)
  const NOT_NAMES = new Set(['my', 'the', 'team', 'admin', 'stayos', 'test', 'user', 'info', 'hello', 'contact', 'support', 'office', 'home', 'projects', 'project', 'mr', 'mrs', 'ms', 'dr']);
  const first = n => { const w = String(n || '').trim().split(/\s+/)[0] || ''; return /^[\p{L}][\p{L}'.-]+$/u.test(w) && !NOT_NAMES.has(w.toLowerCase()) ? w.charAt(0).toUpperCase() + w.slice(1) : ''; };
  const hello = (greet, n) => (first(n) ? `${greet}, ${first(n)}` : greet);
  // The greeting as a headline: "Good morning, <i>Anwesh.</i>"
  const headline = (greet, n) => (first(n) ? `${esc(greet)}, <span class="fl-it">${esc(first(n))}.</span>` : `${esc(greet)}.`);
  const dayTile = t => { const d = new Date(t); return `<span class="vw-date"><small class="np-y">${d.toLocaleDateString('en-IN', { weekday: 'short' })}</small><strong>${d.getDate()}</strong><small>${d.toLocaleDateString('en-IN', { month: 'short' })}</small></span>`; };
  const when = t => new Date(t).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const today = () => { try { return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }); } catch { return ''; } };

  // The page-turn on arrival plays once, then gets out of the way
  setTimeout(() => document.getElementById('vwRoot')?.classList.add('leafdone'), 1800);

  let closeMenu = null;
  function shell(view, user, counts = {}) {
    const tenant = view === 'tenant';
    const nav = tenant
      ? [['/tenant', 'Overview'], ['/dashboard?mode=search', 'Find homes'], ['/dashboard?mode=search&view=saved', 'Saved'], ['/dashboard?mode=search&view=visits', 'My visits', counts.visits], ['/dashboard?mode=search&view=messages', 'Messages', counts.messages], ['/blog/', 'Guides']]
      : [['/landlord', 'Overview'], ['/dashboard?mode=list&view=mine', 'My listings'], ['/dashboard?mode=list&view=visits', 'Visit requests', counts.visits], ['/dashboard?mode=list&view=messages', 'Messages', counts.messages], ['/dashboard?mode=list&new=1', 'List a property']];
    const here = location.pathname.replace(/\.html$/, '') || '/tenant';
    const box = document.getElementById('vwChrome') || document.body.insertBefore(Object.assign(document.createElement('div'), { id: 'vwChrome' }), document.body.firstChild);
    box.className = 'vw-top';
    box.innerHTML = `
      <div class="sb-top">
<div class="sb-folio"><span>Vol. I · The Bengaluru Edition</span><span>${esc(today())}</span><span>Live in Bengaluru · more cities soon</span></div>
<div class="sb-row">
<div class="sb-ear"><b>₹0</b><div>StayOs fees, for renters and listers. Always.</div></div>
<a href="/" class="bs-mast sb-word" aria-label="StayOs home">StayOs</a>
<div class="sb-ear"><small>Today’s edition</small><div>Rooms, whole flats and move-out leases — on one map.</div></div>
</div>
<div class="sb-tag"><svg width="120" height="14" viewBox="0 0 120 14" aria-hidden="true"><line x1="0" y1="7" x2="92" y2="7" stroke="#16130F" stroke-width=".8"></line><circle cx="96" cy="7" r="1.2" fill="#16130F"></circle><path d="M100 7 L106 1 L112 7 L106 13 Z" fill="none" stroke="#16130F" stroke-width="1"></path><circle cx="106" cy="7" r="1.8" fill="#A3201C"></circle><circle cx="117" cy="7" r="1.2" fill="#16130F"></circle></svg><span>“All the homes. One map. No fees from us.” — The Bengaluru Rental Register</span><svg width="120" height="14" viewBox="0 0 120 14" aria-hidden="true" style="transform: scaleX(-1)"><line x1="0" y1="7" x2="92" y2="7" stroke="#16130F" stroke-width=".8"></line><circle cx="96" cy="7" r="1.2" fill="#16130F"></circle><path d="M100 7 L106 1 L112 7 L106 13 Z" fill="none" stroke="#16130F" stroke-width="1"></path><circle cx="106" cy="7" r="1.8" fill="#A3201C"></circle><circle cx="117" cy="7" r="1.2" fill="#16130F"></circle></svg></div>
</div>
      <header class="vw-head sb-navrow">
        <nav aria-label="Main">
          <a href="/dashboard?mode=search">Search properties</a>
          <a href="/rent">Neighbourhoods</a>
          <a href="/landlord">List property</a>
        </nav>
        <div class="vw-me">
          <button type="button" aria-haspopup="true" aria-expanded="false"><span class="av"${user.avatar ? ` style="background-image:url('${String(user.avatar).replace(/['"()\\]/g, '')}')"` : ''}>${user.avatar ? '' : esc((user.name || 'G').trim()[0].toUpperCase())}</span>Your account</button>
          <div class="vw-menu" hidden>
            <strong>${esc(user.name)}</strong><small>${esc(user.email || '')}</small>
            <a href="/dashboard?account=1">Your account</a>
            <a href="${tenant ? '/landlord' : '/tenant'}">${tenant ? 'Listing view' : 'Renting view'}</a>
            ${user.isAdmin ? '<a href="/admin">Admin console</a>' : ''}
            <a href="/">StayOs home</a>
            <button type="button" data-logout>Log out</button>
          </div>
        </div>
      </header>
      <div class="vw-rule" aria-hidden="true"><div></div></div>
      <div class="vw-bar">
        <div role="group" aria-label="Mode" class="vw-mode">
          <a href="/tenant"${tenant ? ' aria-current="page"' : ''}>Renting</a>
          <a href="/landlord"${tenant ? '' : ' aria-current="page"'}>Listing</a>
        </div>
        <nav class="vw-nav" aria-label="${tenant ? 'Renting' : 'Listing'}">${nav.map(([href, label, n]) => `<a href="${href}"${href === here ? ' aria-current="page"' : ''}${href === '/blog/' ? ' data-blog-link hidden' : ''}>${label}${n ? `<em>${n}</em>` : ''}</a>`).join('')}</nav>
      </div>`;
    showBlogLinks(box);
    const navEl = box.querySelector('.vw-nav');
    requestAnimationFrame(() => navEl.querySelector('[aria-current]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }));
    const btn = box.querySelector('.vw-me > button'), menu = box.querySelector('.vw-menu');
    btn.addEventListener('click', e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); });
    if (closeMenu) document.removeEventListener('click', closeMenu);
    closeMenu = e => { if (!menu.contains(e.target)) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); } };
    document.addEventListener('click', closeMenu);
    box.querySelector('[data-logout]').addEventListener('click', async () => { await Auth.logout(); location.href = '/'; });
  }

  // Signed-out visitors sign in first; the demo build has no accounts, so it opens the map
  async function gate(view) {
    await Data.ready;
    const user = Auth.current();
    if (user.guest) { Auth.promptSignIn(); return null; }
    if (user.demo) { location.replace(view === 'tenant' ? '/dashboard?mode=search' : '/dashboard?mode=list'); return null; }
    return user;
  }

  return { shell, gate, first, hello, headline, dayTile, when };
})();
