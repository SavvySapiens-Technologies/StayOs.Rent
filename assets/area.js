// Neighbourhood page: the homes listed in this area right now, and a few live counts.
// The page's text is already in the HTML for search engines; this adds the live part.
// The first load brings only the newest homes, so ask for all of this neighbourhood's
Data.ready.then(() => Data.loadNamed(window.AREA.name, window.AREA.pins)).catch(() => 0).then(() => {
  injectRoomSymbol();
  hydrateIcons();
  const { name, pins } = window.AREA;

  // Signed-in visitors: the header points to their overview, and list links go straight to the form
  if (!Auth.isGuest()) {
    document.querySelector('[data-nav-login]')?.remove();
    const su = document.querySelector('[data-nav-signup]');
    if (su) Object.assign(su, { textContent: 'My overview', href: Auth.homeFor() });
    document.querySelectorAll('[data-signed-in-href]').forEach(a => { a.href = a.dataset.signedInHref; });
  }

  const inArea = l => inHood(l.area, name) || pins.includes(l.pincode);
  const all = Data.listings(Auth.current().key).filter(l => Data.isLive(l) && inArea(l));
  const real = all.filter(l => !l.sample);
  const homes = real.length ? real : all;

  const stats = document.getElementById('arStats');
  if (real.length) {
    const low = Math.min(...real.map(l => l.rent));
    const moves = real.filter(l => l.moveOut).length;
    const rents = real.map(l => l.rent).sort((a, b) => a - b), mid = rents[rents.length >> 1];
    // A zero reads as "nothing here", so move-outs only show once there are some
    stats.innerHTML = [[real.length, real.length === 1 ? 'home listed' : 'homes listed'], [fmtRentShort(low), 'lowest rent'], moves ? [moves, moves === 1 ? 'move-out' : 'move-outs'] : [fmtRentShort(mid), 'typical rent']]
      .map(([n, t]) => `<span><b>${n}</b>${t}</span>`).join('');
  }

  // Cards the server put in the HTML for crawlers (netlify/edge-functions/rent-area.js) give way to the live board.
  // The dated summary and the full list of links stay: they're useful to people too.
  document.querySelectorAll('article.ar-ssr').forEach(el => el.remove());
  // The first card on the board is a placeholder; homes replace it, or it says there are none yet
  const list = document.getElementById('arList');
  if (homes.length) {
    list.insertAdjacentHTML('beforebegin', homes.slice(0, 12).map(l => {
      const tags = `${sampleTag(l)}${l.moveOut ? '<span class="tag blush">Move-out</span>' : ''}${l.verified ? '<span class="tag cyan">Verified</span>' : ''}`;
      return `<article class="ar-card">
        <div class="plate ar-ph">${listingArt(l)}</div>
        <div class="ar-k">${esc(kindLabel(l))}${l.furnishing ? ' · ' + esc(l.furnishing) : ''}</div>
        ${tags ? `<div class="ar-tags">${tags}</div>` : ''}
        <h3><a href="/home?id=${encodeURIComponent(l.id)}">${esc(l.title)}</a></h3>
        <div class="ar-pr"><span><b>${fmtRent(l.rent)}</b> <span class="u">/ month</span></span><span class="w">${esc(fmtAvail(l.from))}</span></div>
      </article>`;
    }).join(''));
    list.remove();
  } else {
    list.innerHTML = `<div class="bs-kick">Nothing listed yet</div><p class="ar-empty">No homes are listed in ${esc(name)} yet. <a href="/dashboard?mode=search&amp;view=saved&amp;stab=alerts">Set an alert</a> and StayOs tells you when one goes live, or <a href="${Auth.isGuest() ? '/signup?role=landlord' : '/dashboard?mode=list&amp;new=1&amp;as=landlord'}">list yours</a>.</p>`;
  }
  hydrateIcons(document.querySelector('.ar-room'));
  Analytics.track('area_view', { area: name });
});
