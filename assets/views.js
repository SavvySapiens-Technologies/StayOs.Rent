// The header shared by the tenant and landlord overviews: role tag, sections, a switch to the
// other view, notifications count, and the account menu (with Admin for the StayOs team).
const Views = (() => {
  // A first name to greet with, or '' when the account name isn't a person's ("My Projects", "Team", an email)
  const NOT_NAMES = new Set(['my', 'the', 'team', 'admin', 'stayos', 'test', 'user', 'info', 'hello', 'contact', 'support', 'office', 'home', 'projects', 'project', 'mr', 'mrs', 'ms', 'dr']);
  const first = n => { const w = String(n || '').trim().split(/\s+/)[0] || ''; return /^[\p{L}][\p{L}'.-]+$/u.test(w) && !NOT_NAMES.has(w.toLowerCase()) ? w.charAt(0).toUpperCase() + w.slice(1) : ''; };
  const hello = (greet, n) => (first(n) ? `${greet}, ${first(n)}` : greet);
  const dayTile = t => { const d = new Date(t); return `<span class="vw-date"><small>${d.toLocaleDateString('en-IN', { weekday: 'short' }).toUpperCase()}</small><strong>${d.getDate()}</strong></span>`; };
  const when = t => new Date(t).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

  function shell(view, user, counts = {}) {
    const tenant = view === 'tenant';
    const nav = tenant
      ? [['tenant.html', 'Overview'], ['dashboard.html?mode=search', 'Find homes'], ['dashboard.html?mode=search&view=saved', 'Saved'], ['dashboard.html?mode=search&view=visits', 'My visits', counts.visits], ['dashboard.html?mode=search&view=messages', 'Messages', counts.messages], ['/blog/', 'Guides']]
      : [['landlord.html', 'Overview'], ['dashboard.html?mode=list&view=mine', 'My listings'], ['dashboard.html?mode=list&view=visits', 'Visit requests', counts.visits], ['dashboard.html?mode=list&view=messages', 'Messages', counts.messages], ['dashboard.html?mode=list&new=1', 'List a property']];
    const here = location.pathname.split('/').pop() || 'tenant.html';
    const top = document.createElement('header');
    top.className = 'vw-top';
    top.style.setProperty('--rc', tenant ? 'var(--neon-lime)' : 'var(--neon-pink)');
    top.innerHTML = `
      <a href="index.html" class="logo-capsule wordmark pk" aria-label="StayOs home">Stay<i>Os</i></a>
      <span class="vw-role">${tenant ? 'Renting' : 'Listing'}</span>
      <nav class="vw-nav" aria-label="${tenant ? 'Renting' : 'Listing'}">${nav.map(([href, label, n]) => `<a href="${href}"${href === here ? ' aria-current="page"' : ''}${href === '/blog/' ? ' data-blog-link hidden' : ''}>${label}${n ? `<em>${n}</em>` : ''}</a>`).join('')}</nav>
      <div class="vw-right">
        <button type="button" class="theme-toggle" data-theme-toggle aria-label="Switch theme"></button>
        <a class="vw-switch" href="${tenant ? 'landlord.html' : 'tenant.html'}">${tenant ? 'Switch to listing →' : 'Switch to renting →'}</a>
        <div class="vw-me">
          <button type="button" aria-haspopup="true" aria-expanded="false" aria-label="Account menu"${user.avatar ? ` style="background-image:url('${String(user.avatar).replace(/['"()\\]/g, '')}')"` : ''}>${user.avatar ? '' : esc((user.name || 'G').trim()[0].toUpperCase())}</button>
          <div class="vw-menu" hidden>
            <strong>${esc(user.name)}</strong><small>${esc(user.email || '')}</small>
            <a href="${tenant ? 'landlord.html' : 'tenant.html'}">${tenant ? 'Listing view' : 'Renting view'}</a>
            <a href="dashboard.html?account=1">Your account</a>
            ${user.isAdmin ? '<a href="admin.html">Admin console</a>' : ''}
            <a href="index.html">StayOs home</a>
            <button type="button" data-logout>Log out</button>
          </div>
        </div>
      </div>`;
    document.body.prepend(top);
    paintThemeToggles(top);
    showBlogLinks(top);
    // Phones: keep the current tab in view, and drop the edge fade once you've scrolled to the end
    const navEl = top.querySelector('.vw-nav');
    const fade = () => navEl.classList.toggle('at-end', navEl.scrollLeft + navEl.clientWidth >= navEl.scrollWidth - 4);
    navEl.addEventListener('scroll', fade, { passive: true });
    requestAnimationFrame(() => { navEl.querySelector('[aria-current]')?.scrollIntoView({ inline: 'nearest', block: 'nearest' }); fade(); });
    const btn = top.querySelector('.vw-me > button'), menu = top.querySelector('.vw-menu');
    btn.addEventListener('click', e => { e.stopPropagation(); menu.hidden = !menu.hidden; btn.setAttribute('aria-expanded', String(!menu.hidden)); });
    document.addEventListener('click', e => { if (!menu.contains(e.target)) { menu.hidden = true; btn.setAttribute('aria-expanded', 'false'); } });
    top.querySelector('[data-logout]').addEventListener('click', async () => { await Auth.logout(); location.href = 'index.html'; });
  }

  // Signed-out visitors sign in first; the demo build has no accounts, so it opens the map
  async function gate(view) {
    await Data.ready;
    const user = Auth.current();
    if (user.guest) { Auth.promptSignIn(); return null; }
    if (user.demo) { location.replace(view === 'tenant' ? 'dashboard.html?mode=search' : 'dashboard.html?mode=list'); return null; }
    return user;
  }

  return { shell, gate, first, hello, dayTile, when };
})();
