// The renter's overview: what's new for them, their visits, saved homes and conversations,
// with the map one click away.
(async () => {
  const user = await Views.gate('tenant');
  if (!user) return;
  // Straight back from Google sign-in: owners and outgoing tenants start on the listing view
  const qs = new URLSearchParams(location.search);
  if (qs.get('auto') && Auth.homeFor(user) !== '/tenant') { location.replace(Auth.homeFor(user)); return; }
  if (qs.get('auto')) history.replaceState(null, '', '/tenant');

  const main = document.getElementById('main');
  const HOODS = [['Koramangala', 'koramangala'], ['Indiranagar', 'indiranagar'], ['HSR Layout', 'hsr-layout'], ['Whitefield', 'whitefield'], ['Bellandur', 'bellandur'], ['Sarjapura Road', 'sarjapura-road'], ['BTM Layout', 'btm-layout'], ['Electronic City', 'electronic-city'], ['Jayanagar', 'jayanagar'], ['Marathahalli', 'marathahalli'], ['Hebbal', 'hebbal'], ['MG Road', 'mg-road']];
  const card = l => `<a class="vw-card" href="/home?id=${encodeURIComponent(l.id)}">
      <div class="ph">${listingArt(l)}</div>
      <div class="b"><div class="tags">${sampleTag(l)}<span class="vw-st">${esc(kindLabel(l))}</span></div>
        <h3>${esc(l.title)}</h3><small class="r"><b>${fmtRent(l.rent)}</b>/month · ${esc(l.area)}</small><small class="r">${esc(fmtAvail(l.from))}</small></div></a>`;
  const empty = (text, href, cta) => `<p class="vw-empty">${text}${href ? ` <a href="${href}">${cta}</a>` : ''}</p>`;

  function render() {
    const all = Data.listings(user.key);
    const byId = new Map(all.map(l => [l.id, l]));
    const now = Date.now();

    const savedIds = Data.saved();
    const saved = savedIds.map(id => byId.get(id)).filter(Boolean);
    const alerts = Data.alerts(user.key).filter(a => a.on);
    const fresh = new Map();
    alerts.forEach(a => all.filter(l => !l.mine && Data.alertMatches(a, l) && Data.liveSince(l) >= a.seen).forEach(l => fresh.set(l.id, l)));
    const myVisits = Data.visits(user.key).filter(v => v.visitor === user.key);
    const upcoming = myVisits.filter(v => (v.status === 'pending' || v.status === 'accepted') && v.start + v.mins * 60e3 > now);
    const threads = Data.threads(user.key).filter(t => t.renter === user.key);
    const unread = threads.filter(t => Data.isUnread(t, user.key)).length;
    const newest = all.filter(l => !l.mine && Data.isLive(l)).sort((a, b) => Data.liveSince(b) - Data.liveSince(a)).slice(0, 6);

    document.querySelector('.vw-top')?.remove();
    Views.shell('tenant', user, { visits: upcoming.length, messages: unread });

    const hour = new Date().getHours();
    main.removeAttribute('aria-busy');
    main.innerHTML = `
      <section class="vw-hero">
        <div>
          <h1 class="mh"><span class="a">${esc(Views.hello(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening', user.name))}</span><span class="b">let’s find your home</span></h1>
          <p class="lead">Every room, flat and move-out in Bengaluru, on one map. StayOs is free to use.</p>
          <form class="vw-search" id="search" role="search">
            <label class="input"><span data-icon="search"></span><input name="q" placeholder="A neighbourhood, society or pincode" aria-label="Search homes" autocomplete="off"></label>
            <button class="btn btn-primary" data-icon="map">Search the map</button>
          </form>
        </div>
      </section>

      <section class="vw-tiles" aria-label="At a glance">
        <a class="vw-tile" href="/dashboard?mode=search&view=saved"><small>Saved homes</small><b>${saved.length}</b><span>${saved.length ? 'Ready to compare' : 'Tap the heart on any home'}</span></a>
        <a class="vw-tile${fresh.size ? ' hot' : ''}" style="--tc:var(--neon-lime)" href="/dashboard?mode=search&view=saved&stab=alerts"><small>New for your alerts</small><b>${fresh.size}</b><span>${alerts.length ? `${alerts.length} alert${alerts.length === 1 ? '' : 's'} on` : 'Save a search to get alerts'}</span></a>
        <a class="vw-tile${upcoming.length ? ' hot' : ''}" style="--tc:var(--neon-cyan)" href="/dashboard?mode=search&view=visits"><small>Upcoming visits</small><b>${upcoming.length}</b><span>${upcoming.filter(v => v.status === 'accepted').length} confirmed</span></a>
        <a class="vw-tile${unread ? ' hot' : ''}" style="--tc:var(--neon-pink)" href="/dashboard?mode=search&view=messages"><small>Unread messages</small><b>${unread}</b><span>${threads.length} conversation${threads.length === 1 ? '' : 's'}</span></a>
      </section>

      <div class="vw-cols">
        <div>
          <section class="vw-sec">
            <div class="vw-sec-h"><h2>Your <em>visits</em></h2><a class="text-link" href="/dashboard?mode=search&view=visits">All visits →</a></div>
            <div class="vw-panel">${upcoming.length ? upcoming.slice(0, 5).map(v => `
              <a class="vw-row" href="/dashboard?mode=search&view=visits">${Views.dayTile(v.start)}
                <span><b>${esc(v.listingTitle || 'A home')}</b><small>${esc(Views.when(v.start))} · ${esc(v.area || '')} · with ${esc(v.ownerName || 'the owner')}</small></span>
                <span class="vw-st ${v.status}">${v.status === 'accepted' ? 'Confirmed' : 'Waiting'}</span></a>`).join('')
              : empty('No visits booked yet. Open any home and pick a time the owner is free.', '/dashboard?mode=search', 'Find a home')}</div>
          </section>

          ${fresh.size ? `<section class="vw-sec">
            <div class="vw-sec-h"><h2>New for your <em>alerts</em></h2><a class="text-link" href="/dashboard?mode=search&view=saved&stab=alerts">Manage alerts →</a></div>
            <div class="vw-grid">${[...fresh.values()].slice(0, 6).map(card).join('')}</div>
          </section>` : ''}

          <section class="vw-sec">
            <div class="vw-sec-h"><h2>Saved <em>homes</em></h2>${saved.length ? '<a class="text-link" href="/dashboard?mode=search&view=saved">See all →</a>' : ''}</div>
            ${saved.length ? `<div class="vw-grid">${saved.slice(0, 6).map(card).join('')}</div>` : `<div class="vw-panel">${empty('Homes you save show up here, so you can come back and compare them.', '/dashboard?mode=search', 'Explore the map')}</div>`}
          </section>

          <section class="vw-sec">
            <div class="vw-sec-h"><h2>Just <em>listed</em></h2><a class="text-link" href="/dashboard?mode=search">Open the map →</a></div>
            ${newest.length ? `<div class="vw-grid">${newest.map(card).join('')}</div>` : `<div class="vw-panel">${empty('No homes are live right now. Save an alert and we’ll tell you when one is.', '/dashboard?mode=search&view=saved&stab=alerts', 'Set an alert')}</div>`}
          </section>

          <div id="community"></div>
        </div>

        <aside>
          <section class="vw-sec">
            <div class="vw-sec-h"><h2>Messages</h2><a class="text-link" href="/dashboard?mode=search&view=messages">Inbox →</a></div>
            <div class="vw-panel">${threads.length ? threads.slice(0, 5).map(t => { const last = t.messages[t.messages.length - 1]; const u = Data.isUnread(t, user.key); return `
              <a class="vw-row" href="/dashboard?mode=search&view=messages&thread=${encodeURIComponent(t.id)}"><span class="vw-ph">${byId.get(t.listingId) ? listingArt(byId.get(t.listingId)) : ''}</span>
                <span><b>${esc(t.listingTitle || 'A home')}</b><small>${last.from === user.key ? 'You: ' : ''}${esc(String(last.text || '').slice(0, 70))}</small></span>
                ${u ? '<span class="vw-dot" aria-label="Unread"></span>' : `<small>${esc(fmtAgo(last.at, '').trim())}</small>`}</a>`; }).join('')
              : empty('Ask an owner anything from their listing. Your number stays private.')}</div>
          </section>

          <section class="vw-sec">
            <div class="vw-sec-h"><h2>Before you <em>rent</em></h2></div>
            <ul class="vw-panel vw-tips">
              <li class="${alerts.length ? 'done' : ''}"><span data-icon="${alerts.length ? 'check' : 'bellRing'}"></span><span><b>Save a search.</b> Get told the moment a matching home goes live.</span></li>
              <li class="${myVisits.length ? 'done' : ''}"><span data-icon="${myVisits.length ? 'check' : 'calendar'}"></span><span><b>Visit before you pay.</b> The owner’s number unlocks once they accept your visit.</span></li>
              <li><span data-icon="shield"></span><span><b>Check the monthly total.</b> Rent, maintenance and other charges are added up on every home.</span></li>
              <li><span data-icon="key"></span><span><b>Taking over a lease?</b> Look for the “Landlord approved” badge on move-outs.</span></li>
            </ul>
          </section>

          <section class="vw-sec">
            <div class="vw-sec-h"><h2>Neighbourhoods</h2><a class="text-link" href="rent/">All →</a></div>
            <div class="vw-hoods">${HOODS.map(([n, s]) => `<a class="chip" href="rent/${s}.html">${n}</a>`).join('')}</div>
          </section>

          <section class="vw-sec" id="guides" hidden>
            <div class="vw-sec-h"><h2>Renting <em>guides</em></h2><a class="text-link" href="/blog/">Blog →</a></div>
            <div class="vw-panel" id="guideList"></div>
          </section>
        </aside>
      </div>`;
    hydrateIcons(main);
    document.getElementById('search').addEventListener('submit', e => {
      e.preventDefault();
      const q = e.target.q.value.trim();
      location.href = '/dashboard?mode=search' + (q ? '&q=' + encodeURIComponent(q) : '');
    });
    guides();
    Community.section(document.getElementById('community'), { role: 'tenant' });
  }

  let posts = null;
  async function guides() {
    if (!Auth.client) return;
    posts ||= (await Auth.client.from('blog_posts').select('slug, title, published_at').eq('status', 'published').order('published_at', { ascending: false }).limit(3)).data || [];
    if (!posts.length) return;
    document.getElementById('guides').hidden = false;
    document.getElementById('guideList').innerHTML = posts.map(p => `<a class="vw-row" href="/blog/${esc(p.slug)}"><span data-icon="edit"></span><span><b>${esc(p.title)}</b><small>${new Date(p.published_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}</small></span><span>→</span></a>`).join('');
    hydrateIcons(document.getElementById('guideList'));
  }

  render();
  Analytics.track('overview_view', { view: 'tenant' });
  // Signed up to pin a To-Let board: bring the post button into view and make it obvious
  // (phones only open the camera from a tap, so it can't open by itself)
  if (qs.get('tolet')) {
    history.replaceState(null, '', '/tenant');
    const wait = setInterval(() => {
      const b = document.querySelector('#community [data-cm="tolet"]');
      if (!b) return;
      clearInterval(wait);
      b.scrollIntoView({ block: 'center', behavior: 'smooth' });
      b.classList.add('cm-pulse');
      b.focus({ preventScroll: true });
      showToast('Tap “Post it” to open your camera and pin the board.', 'info');
    }, 200);
    setTimeout(() => clearInterval(wait), 10000);
  }
  // Realtime changes (a visit accepted, a new message) redraw the page
  let t;
  window.addEventListener('stayos:data', () => { clearTimeout(t); t = setTimeout(render, 250); });
})();
