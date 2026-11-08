// Neighbourhood page: the homes listed in this area right now, and a few live counts.
// The page's text is already in the HTML for search engines; this adds the live part.
Data.ready.then(() => {
  injectRoomSymbol();
  hydrateIcons();
  const { name, pins } = window.AREA;
  const inArea = l => (l.area || '').toLowerCase().includes(name.toLowerCase()) || pins.includes(l.pincode);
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

  const list = document.getElementById('arList');
  list.innerHTML = homes.length
    ? homes.slice(0, 12).map(l => `<a class="ar-card" href="../home.html?id=${encodeURIComponent(l.id)}">
        <div class="ph">${listingArt(l)}</div>
        <div class="b">
          <div class="meta">${sampleTag(l)}${l.moveOut ? '<span class="tag blush">Move-out</span>' : ''}${l.verified ? '<span class="tag cyan">Verified owner</span>' : ''}</div>
          <h3>${esc(l.title)}</h3>
          <div class="r">${icon('bed')}<span>${esc(kindLabel(l))}${l.furnishing ? ' · ' + esc(l.furnishing) : ''}</span></div>
          <div class="r">${icon('calendar')}<span>${esc(fmtAvail(l.from))}</span></div>
          <div><span class="price">${fmtRent(l.rent)}</span> <span class="unit">/ month</span></div>
        </div></a>`).join('')
    : `<p class="ar-empty">No homes are listed in ${esc(name)} yet. <a href="../dashboard.html?mode=search&amp;view=saved&amp;stab=alerts">Set an alert</a> and StayOs tells you when one goes live, or <a href="../dashboard.html?mode=list&amp;new=1">list yours</a>.</p>`;
  hydrateIcons(list);
  Analytics.track('area_view', { area: name });
});
