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
  const SIZE_LABEL = { any: 'Any home', room: 'Room', '3 BHK+': '3 BHK+' };
  const alertLabel = a => `${SIZE_LABEL[a.size] || a.size}${a.area ? ` in ${a.area}` : ' anywhere'}${a.maxRent ? ` under ${fmtRentShort(a.maxRent)}` : ''}`;
  const home = l => `/home?id=${encodeURIComponent(l.id)}`;
  // A home as a row of the ruled list: photo plate, area, title, monthly total, compare box
  const row = (l, { cmp, isNew } = {}) => `<article>
      <a class="plate" href="${home(l)}" tabindex="-1" aria-hidden="true">${listingArt(l)}</a>
      <div class="b">
        <div class="k"><span class="fl-pill fl-blush">${esc(l.area)}</span>${isNew ? '<span class="tag">● New</span>' : `<span>${esc(kindLabel(l))}</span>`}</div>
        <h3><a href="${home(l)}">${esc(l.title)}</a>${sampleTag(l)}</h3>
        <div class="p"><span class="r">${fmtRent(monthlyTotal(l))} <small>monthly total · ${esc(fmtAvail(l.from))}</small></span>
          ${cmp ? `<label class="cmp"><input type="checkbox" data-cmp="${esc(l.id)}"${cmp.includes(l.id) ? ' checked' : ''}>Compare</label>` : ''}</div>
      </div></article>`;
  const empty = (text, href, cta) => `<p class="vw-empty">${text}${href ? ` <a href="${href}">${cta}</a>` : ''}</p>`;
  const sec = (id, title, more, body) => `<section${id ? ` id="${id}"` : ''} class="vw-sec"><div class="vw-sec-h"><h2>${title}</h2>${more || ''}</div>${body}</section>`;
  const more = (href, label) => `<a class="vw-more-link" href="${href}">${label}</a>`;
  let formOpen = false;

  function render() {
    const all = Data.listings(user.key);
    const byId = new Map(all.map(l => [l.id, l]));
    const now = Date.now();

    const savedIds = Data.saved();
    const saved = savedIds.map(id => byId.get(id)).filter(Boolean);
    const cmp = Data.compareIds().filter(id => byId.has(id));
    const allAlerts = Data.alerts(user.key);
    const alerts = allAlerts.filter(a => a.on);
    const alertNew = a => all.filter(l => !l.mine && Data.alertMatches(a, l) && Data.liveSince(l) >= a.seen);
    const fresh = new Map();
    alerts.forEach(a => alertNew(a).forEach(l => fresh.set(l.id, l)));
    const myVisits = Data.visits(user.key).filter(v => v.visitor === user.key);
    const upcoming = myVisits.filter(v => (v.status === 'pending' || v.status === 'accepted') && v.start + v.mins * 60e3 > now).sort((a, b) => a.start - b.start);
    const confirmed = upcoming.filter(v => v.status === 'accepted');
    const threads = Data.threads(user.key).filter(t => t.renter === user.key);
    const unread = threads.filter(t => Data.isUnread(t, user.key)).length;
    const newest = all.filter(l => !l.mine && Data.isLive(l)).sort((a, b) => Data.liveSince(b) - Data.liveSince(a)).slice(0, 5);

    Views.shell('tenant', user, { visits: upcoming.length, messages: unread });

    const hour = new Date().getHours();
    const next = upcoming[0], nextL = next && byId.get(next.listingId);
    const n = (k, one, many) => (k === 1 ? one : `${k} ${many}`);
    const summary = [
      fresh.size ? `${n(fresh.size, 'One new home matches', 'new homes match')} your alert${alerts.length === 1 ? '' : 's'}` : alerts.length ? 'Nothing new for your alerts yet' : '',
      confirmed.length ? `${n(confirmed.length, 'one visit is', 'visits are')} confirmed${confirmed.length === 1 ? ` for ${new Date(confirmed[0].start).toLocaleDateString('en-IN', { weekday: 'long' })}` : ''}` : upcoming.length ? `${n(upcoming.length, 'one visit is', 'visits are')} waiting on the lister` : '',
      unread ? `${n(unread, 'one message is', 'messages are')} unread` : '',
    ].filter(Boolean);
    const lead = summary.length ? summary.join(', ').replace(/^./, c => c.toUpperCase()) + '.' : 'Every room, flat and move-out in Bengaluru, on one map. StayOs never charges a fee.';
    main.removeAttribute('aria-busy');
    main.innerHTML = `
      <section class="vw-hero">
        <div>
          <span class="vw-kick">Your personal edition</span>
          <h1>${Views.headline(hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening', user.name)}</h1>
        </div>
        <div class="vw-hero-r">
          <p class="vw-lead">${esc(lead)}</p>
          <form class="vw-search" id="search" role="search">
            <input name="q" placeholder="Area, society or pincode" aria-label="Search homes" autocomplete="off">
            <button class="vw-b dark pk">Search the map</button>
          </form>
        </div>
      </section>

      <div class="vw-cols">
        <div class="vw-col">
          ${sec('saved', 'Saved homes', saved.length ? more('/dashboard?mode=search&view=saved', cmp.length > 1 ? `Compare ${cmp.length} →` : 'See all →') : '',
            saved.length ? `<div class="vw-list">${saved.slice(0, 6).map(l => row(l, { cmp, isNew: fresh.has(l.id) })).join('')}</div>${saved.length > 6 ? `<p class="vw-note">${more('/dashboard?mode=search&view=saved', `${saved.length - 6} more saved →`)}</p>` : ''}`
              : empty('Homes you save show up here, so you can come back and compare them. Tap the heart on any home.', '/dashboard?mode=search', 'Explore the map'))}

          <section id="alerts" class="vw-sec">
            <div class="vw-sec-h"><h2>Your alerts</h2>${allAlerts.length ? more('/dashboard?mode=search&view=saved&stab=alerts', 'Manage →') : ''}</div>
            ${allAlerts.map(a => { const k = a.on ? alertNew(a).length : 0; return `<div class="vw-alert pk-c${a.on ? '' : ' off'}">
              <div><div class="t">${esc(alertLabel(a))}</div>
                <div class="s">${a.on ? (k ? `<a class="hot" href="/dashboard?mode=search&view=saved&stab=alerts">${k} new match${k === 1 ? '' : 'es'}</a>` : 'No new matches yet') : 'Paused'} · ${a.notify ? 'Browser notifications on' : 'Shown inside StayOs'}</div></div>
              <div class="acts"><button type="button" class="vw-b" data-atoggle="${esc(a.id)}">${a.on ? 'Pause' : 'Resume'}</button><button type="button" class="vw-b" data-adel="${esc(a.id)}">Delete</button></div></div>`; }).join('')}
            ${formOpen || !allAlerts.length ? `<form class="fl-coupon vw-coupon" id="alertForm">
              <div class="h">Alert me about new homes</div>
              <div class="f">
                <label class="w2">Area, society or pincode<input type="text" name="area" placeholder="e.g. 560034" autocomplete="off"></label>
                <label>Home type<select name="size"><option value="any">Any home</option><option value="room">Room in a shared flat</option><option>1 RK</option><option>1 BHK</option><option>2 BHK</option><option value="3 BHK+">3 BHK or bigger</option></select></label>
                <label class="w1">Rent up to ₹<input type="number" name="maxRent" min="0" step="500" placeholder="25000" inputmode="numeric"></label>
              </div>
              <label class="chk"><input type="checkbox" name="notify">Also notify me in this browser</label>
              <p class="vw-err" id="alertErr" hidden></p>
              <div class="acts"><button class="vw-b dark pk">Create alert</button>${allAlerts.length ? '<button type="button" class="vw-b ghost" data-acancel>Cancel</button>' : ''}</div>
            </form>` : `<p class="vw-note"><button type="button" class="vw-b" data-anew>+ New alert</button></p>`}
          </section>

          ${fresh.size ? sec('', 'New for your alerts', more('/dashboard?mode=search&view=saved&stab=alerts', 'See them all →'), `<div class="vw-list">${[...fresh.values()].slice(0, 5).map(l => row(l, { isNew: true })).join('')}</div>`) : ''}

          ${sec('', 'Just listed', more('/dashboard?mode=search', 'Open the map →'),
            newest.length ? `<div class="vw-list">${newest.map(l => row(l)).join('')}</div>` : empty('No homes are live right now. Save an alert and we’ll tell you when one is.'))}
        </div>

        <div class="vw-col vw-side" id="visits">
          ${sec('', 'My visits', more('/dashboard?mode=search&view=visits', 'All visits →'), next ? `
            <div class="popband fl-ticket vw-ticket"><div class="in">
              ${Views.dayTile(next.start)}
              <div class="b">
                <div class="k">${esc(new Date(next.start).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }))} · ${next.status === 'accepted' ? 'Confirmed' : 'Waiting for the lister'}</div>
                <div class="t"><a href="${nextL ? home(nextL) : '/dashboard?mode=search&view=visits'}">${esc(next.listingTitle || 'A home')}</a></div>
                <div class="s">${esc(next.area || '')}${next.ownerName ? ` · with ${esc(Views.first(next.ownerName) || next.ownerName)}` : ''}${next.status === 'accepted' ? ' <span>· number unlocked</span>' : ''}</div>
                <div class="acts">${nextL && nextL.lat ? `<a href="https://www.google.com/maps/dir/?api=1&destination=${nextL.lat},${nextL.lng}" target="_blank" rel="noopener">Route</a>` : ''}<a href="/dashboard?mode=search&view=messages">Message</a><a href="/dashboard?mode=search&view=visits">Details</a></div>
              </div></div></div>
            ${upcoming.slice(1, 5).map(v => `<a class="vw-line" href="/dashboard?mode=search&view=visits"><span class="d">${esc(new Date(v.start).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }))} · ${esc(new Date(v.start).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }))}</span><span class="x">${esc(v.listingTitle || 'A home')} <small>· ${v.status === 'accepted' ? 'Confirmed' : 'Awaiting owner'}</small></span></a>`).join('')}`
            : empty('No visits booked yet. Open any home and pick a time the lister is free.', '/dashboard?mode=search', 'Find a home'))}

          ${sec('messages', 'Messages', more('/dashboard?mode=search&view=messages', 'Inbox →'), threads.length ? `<div class="vw-panel">${threads.slice(0, 5).map(t => { const last = t.messages[t.messages.length - 1]; const u = Data.isUnread(t, user.key); return `
              <a class="vw-row" href="/dashboard?mode=search&view=messages&thread=${encodeURIComponent(t.id)}"><span class="vw-ph">${byId.get(t.listingId) ? listingArt(byId.get(t.listingId)) : ''}</span>
                <span><b>${esc(t.listingTitle || 'A home')}</b><small>${last.from === user.key ? 'You: ' : ''}${esc(String(last.text || '').slice(0, 70))}</small></span>
                ${u ? '<span class="vw-dot" aria-label="Unread"></span>' : `<small>${esc(fmtAgo(last.at, '').trim())}</small>`}</a>`; }).join('')}</div>`
            : empty('Ask an owner anything from their listing. Your number stays private.'))}

          ${sec('', 'Before you rent', '', `<ul class="vw-tips">
              <li class="${alerts.length ? 'done' : ''}"><span data-icon="${alerts.length ? 'check' : 'bellRing'}"></span><span><b>Save a search.</b> Get told the moment a matching home goes live.</span></li>
              <li class="${myVisits.length ? 'done' : ''}"><span data-icon="${myVisits.length ? 'check' : 'calendar'}"></span><span><b>Visit before you pay.</b> The owner’s number unlocks once they accept your visit.</span></li>
              <li><span data-icon="shield"></span><span><b>Check the monthly total.</b> Rent, maintenance and other charges are added up on every home. If any brokerage applies, it’s between you and the lister, so agree on it before you pay.</span></li>
              <li><span data-icon="key"></span><span><b>Taking over a lease?</b> Look for the “Landlord approved” badge on move-outs.</span></li>
            </ul>`)}

          ${sec('', 'Neighbourhoods', more('/rent', 'All →'), `<div class="vw-hoods fl-chips">${HOODS.map(([nm, s]) => `<a href="/rent/${s}">${nm}</a>`).join('')}</div>`)}

          <section class="vw-sec" id="guides" hidden>
            <div class="vw-sec-h"><h2>Renting guides</h2>${more('/blog/', 'Blog →')}</div>
            <div class="vw-panel" id="guideList"></div>
          </section>
        </div>
      </div>

      <div class="vw-band" id="communityBand">
        <div class="vw-band-h"><span class="fl-pill fl-mint">From the street</span><h2>To-Let boards &amp; what people pay</h2></div>
        <div id="community"></div>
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

  // Alerts and compare, right here on the overview
  main.addEventListener('click', e => {
    const t = s => e.target.closest(s);
    if (t('[data-anew]')) { formOpen = true; render(); document.querySelector('#alertForm [name=area]')?.focus(); }
    else if (t('[data-acancel]')) { formOpen = false; render(); }
    else if (t('[data-atoggle]')) {
      const id = t('[data-atoggle]').dataset.atoggle, a = Data.alerts(user.key).find(x => x.id === id);
      if (!a) return;
      Data.updateAlert(user.key, id, { on: !a.on, seen: a.on ? a.seen : Date.now() });
      showToast(a.on ? 'Alert paused.' : 'Alert back on.', 'info'); render();
    } else if (t('[data-adel]')) {
      if (!confirm('Delete this alert?')) return;
      Data.removeAlert(user.key, t('[data-adel]').dataset.adel); showToast('Alert deleted.', 'info'); render();
    }
  });
  main.addEventListener('change', e => {
    const box = e.target.closest('[data-cmp]');
    if (!box) return;
    let ids = Data.compareIds().filter(id => id !== box.dataset.cmp);
    if (box.checked) {
      if (ids.length >= 3) { box.checked = false; return showToast('You can compare up to three homes. Untick one first.', 'info'); }
      ids.push(box.dataset.cmp);
    }
    Data.setCompare(user.key, ids);
    render();
  });
  main.addEventListener('submit', async e => {
    if (e.target.id !== 'alertForm') return;
    e.preventDefault();
    const f = e.target.elements, area = f.area.value.trim(), size = f.size.value, maxRent = +f.maxRent.value > 0 ? Math.round(+f.maxRent.value) : null;
    const err = document.getElementById('alertErr');
    if (!area && size === 'any' && !maxRent) { err.textContent = 'Add an area, a home size or a budget, so we only tell you about homes that fit.'; err.hidden = false; return; }
    let notify = f.notify.checked;
    if (notify && 'Notification' in window && Notification.permission === 'default') notify = (await Notification.requestPermission()) === 'granted';
    if (notify && (!('Notification' in window) || Notification.permission !== 'granted')) { notify = false; showToast('Browser notifications are blocked, so alerts show inside StayOs only.', 'warning'); }
    const a = Data.addAlert(user.key, { area, size, maxRent, notify });
    if (!a) return showToast('Couldn’t save the alert. Your browser is blocking storage.', 'error');
    formOpen = false;
    showToast(`Alert set for “${alertLabel(a)}”. New homes show up in Saved → Alerts.`);
    render();
  });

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
  // (but not while you're halfway through typing a new alert)
  const redraw = () => { clearTimeout(t); t = setTimeout(() => (document.activeElement?.closest('#alertForm') ? redraw() : render()), 250); };
  window.addEventListener('stayos:data', redraw);
})();
