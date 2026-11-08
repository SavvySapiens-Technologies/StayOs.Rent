// The lister's overview: visit requests to answer, each home's state and reach, move-out
// approvals, and conversations with renters.
(async () => {
  const user = await Views.gate('landlord');
  if (!user) return;
  const main = document.getElementById('main');
  const ST_LABEL = { live: 'Live', paused: 'Paused', rented: 'Rented', expired: 'Expired', removed: 'Removed', declined: 'Landlord said no' };
  const CONSENT = { pending: 'Waiting for your landlord', approved: 'Landlord approved', declined: 'Landlord said no' };
  const empty = (text, href, cta) => `<p class="vw-empty">${text}${href ? ` <a href="${href}">${cta}</a>` : ''}</p>`;

  function actions(l, st) {
    const b = (act, label, cls = '') => `<button type="button" class="btn btn-sm ${cls}" data-act="${act}" data-id="${esc(l.id)}">${label}</button>`;
    const edit = `<a class="btn btn-sm" href="dashboard.html?mode=list&view=mine&edit=${encodeURIComponent(l.id)}">Edit</a>`;
    if (st === 'live') return b('paused', 'Pause') + b('rented', 'Mark rented', 'btn-dark') + edit;
    if (st === 'paused') return b('live', 'Resume', 'btn-primary') + edit;
    if (st === 'expired') return b('live', 'Renew', 'btn-primary') + edit;
    if (st === 'rented') return b('live', 'List again') + edit;
    return edit;
  }

  // Your homes: the newest few, a search box once there are many, and "Show more"
  const HOMES_FIRST = 6, HOMES_STEP = 10;
  let homesShown = HOMES_FIRST, homesQ = '', homeRows = null;
  function fillHomes() {
    const box = document.getElementById('homesList');
    if (!box || !homeRows) return;
    const { mine, threads, state } = homeRows, q = homesQ.trim().toLowerCase();
    const list = q ? mine.filter(l => [l.title, l.area, l.society].some(v => (v || '').toLowerCase().includes(q))) : mine;
    const rows = list.slice(0, homesShown).map(l => {
      const st = state(l);
      const vs = Data.visitsFor(l.id).length, ts = threads.filter(t => t.listingId === l.id).length;
      const sub = st === 'live' ? `${Data.expiresIn(l)} day${Data.expiresIn(l) === 1 ? '' : 's'} left` : st === 'removed' && l.removedReason ? `Removed: ${esc(l.removedReason)}` : '';
      return `<div class="vw-row">
        <a class="vw-ph" href="home.html?id=${encodeURIComponent(l.id)}" aria-label="View ${esc(l.title)}">${listingArt(l)}</a>
        <span><b>${esc(l.title)}</b><small>${fmtRent(l.rent)}/month · ${esc(l.area)} · ${vs} visit${vs === 1 ? '' : 's'} · ${ts} chat${ts === 1 ? '' : 's'}</small>
          <small><span class="vw-st ${st}">${ST_LABEL[st] || st}</span>${sub ? ` ${sub}` : ''}${l.moveOut ? ` · Move-out` : ''}</small></span>
        <span class="acts">${actions(l, st)}</span></div>`;
    }).join('');
    const left = list.length - Math.min(homesShown, list.length);
    box.innerHTML = (rows || `<p class="vw-empty">${q ? 'None of your homes match that.' : 'You haven’t listed a home yet. <a href="dashboard.html?mode=list&new=1">List one</a>'}</p>`)
      + (left > 0 ? `<div class="vw-more"><button type="button" class="btn btn-sm" data-homes-more>Show ${Math.min(HOMES_STEP, left)} more <small>· ${left} left</small></button></div>` : '');
    hydrateIcons(box);
  }
  main.addEventListener('input', e => { if (e.target.id === 'homesQ') { homesQ = e.target.value; homesShown = HOMES_FIRST; fillHomes(); } });
  main.addEventListener('click', e => { if (e.target.closest('[data-homes-more]')) { homesShown += HOMES_STEP; fillHomes(); } });

  function render() {
    const all = Data.listings(user.key);
    const mine = all.filter(l => l.mine).sort((a, b) => (b.updated || b.created || 0) - (a.updated || a.created || 0));
    const byId = new Map(all.map(l => [l.id, l]));
    const now = Date.now();
    const state = l => Data.listingState(l);
    const live = mine.filter(l => state(l) === 'live');
    const expiring = live.filter(l => Data.expiresIn(l) <= 7);
    const asOwner = Data.visits(user.key).filter(v => v.owner === user.key);
    const requests = asOwner.filter(v => v.status === 'pending' && v.start > now);
    const booked = asOwner.filter(v => v.status === 'accepted' && v.start + v.mins * 60e3 > now);
    const threads = Data.threads(user.key).filter(t => t.owner === user.key);
    const unread = threads.filter(t => Data.isUnread(t, user.key)).length;
    const moveOuts = mine.filter(l => l.moveOut);

    document.querySelector('.vw-top')?.remove();
    Views.shell('landlord', user, { visits: requests.length, messages: unread });
    main.removeAttribute('aria-busy');

    if (!mine.length) {
      main.innerHTML = `
        <section class="vw-hero"><div>
          <h1 class="mh"><span class="a">${esc(Views.hello('Welcome', user.name))}</span><span class="b">let’s list your home</span></h1>
          <p class="lead">Pin it on the map, add photos room by room and set your visiting hours. Renters message you directly, and nobody pays brokerage.</p>
          <p style="margin-top:20px"><a class="btn btn-pink" href="dashboard.html?mode=list&new=1" data-icon="plus">List a property</a></p>
        </div></section>
        <section class="vw-tiles">
          <div class="vw-tile"><small>Step 1</small><b>Pin</b><span>Drop the pin on your building so renters see the real commute.</span></div>
          <div class="vw-tile"><small>Step 2</small><b>Show</b><span>Photos by room, the full monthly cost and your house rules.</span></div>
          <div class="vw-tile"><small>Step 3</small><b>Meet</b><span>Accept visit requests in your hours. Your number unlocks only then.</span></div>
          <div class="vw-tile"><small>Moving out?</small><b>Hand over</b><span>Ask your landlord to approve a takeover from a private link.</span></div>
        </section>`;
      hydrateIcons(main);
      return;
    }

    main.innerHTML = `
      <section class="vw-hero">
        <div>
          <h1 class="mh"><span class="a">${esc(Views.hello('Hi', user.name))}</span><span class="b">here’s how your homes are doing</span></h1>
          <p class="lead">${live.length} of ${mine.length} home${mine.length === 1 ? ' is' : 's are'} live on the map.${requests.length ? ` ${requests.length} visit request${requests.length === 1 ? ' needs' : 's need'} an answer.` : ''}</p>
        </div>
        <a class="btn btn-pink" href="dashboard.html?mode=list&new=1" data-icon="plus">List a property</a>
      </section>

      <section class="vw-tiles" aria-label="At a glance">
        <a class="vw-tile" href="dashboard.html?mode=list&view=mine"><small>Live homes</small><b>${live.length}</b><span>${mine.length - live.length ? `${mine.length - live.length} not in search` : 'All in search'}</span></a>
        <a class="vw-tile${requests.length ? ' hot' : ''}" style="--tc:var(--neon-yellow)" href="#requests"><small>Visit requests</small><b>${requests.length}</b><span>${booked.length} visit${booked.length === 1 ? '' : 's'} booked</span></a>
        <a class="vw-tile${unread ? ' hot' : ''}" style="--tc:var(--neon-pink)" href="dashboard.html?mode=list&view=messages"><small>Unread messages</small><b>${unread}</b><span>${threads.length} renter${threads.length === 1 ? '' : 's'} in touch</span></a>
        <a class="vw-tile${expiring.length ? ' hot' : ''}" style="--tc:var(--neon-orange)" href="#homes"><small>Expiring this week</small><b>${expiring.length}</b><span>Live homes expire after ${Data.EXPIRE_DAYS} days</span></a>
      </section>

      <div class="vw-cols">
        <div>
          <section class="vw-sec" id="requests">
            <div class="vw-sec-h"><h2>Visit <em>requests</em></h2><a class="text-link" href="dashboard.html?mode=list&view=visits">All visits →</a></div>
            <div class="vw-panel">${requests.length ? requests.map(v => `
              <div class="vw-row">${Views.dayTile(v.start)}
                <span><b>${esc(v.visitorName || 'A renter')}</b><small>${esc(Views.when(v.start))} · ${v.mins} min · ${esc(v.listingTitle || '')}</small>${v.note ? `<small>“${esc(v.note)}”</small>` : ''}</span>
                <span class="acts"><button type="button" class="btn btn-sm btn-primary" data-visit="accepted" data-id="${esc(v.id)}">Accept</button><button type="button" class="btn btn-sm" data-visit="declined" data-id="${esc(v.id)}">Decline</button></span></div>`).join('')
              : empty('No requests waiting. Renters book inside the visiting hours you set on each home.')}</div>
          </section>

          ${booked.length ? `<section class="vw-sec">
            <div class="vw-sec-h"><h2>Booked <em>visits</em></h2></div>
            <div class="vw-panel">${booked.slice(0, 6).map(v => `
              <a class="vw-row" href="dashboard.html?mode=list&view=visits">${Views.dayTile(v.start)}
                <span><b>${esc(v.visitorName || 'A renter')}</b><small>${esc(Views.when(v.start))} · ${esc(v.listingTitle || '')}</small></span><span class="vw-st accepted">Confirmed</span></a>`).join('')}</div>
          </section>` : ''}

          <section class="vw-sec" id="homes">
            <div class="vw-sec-h"><h2>Your <em>homes</em></h2><a class="text-link" href="dashboard.html?mode=list&view=mine">On the map →</a></div>
            <div class="vw-panel">${mine.length > HOMES_FIRST ? `<label class="input vw-find" data-icon="search"><input id="homesQ" type="search" placeholder="Find one of your ${mine.length} homes by title, area or society" value="${esc(homesQ)}" aria-label="Find a home"></label>` : ''}<div id="homesList"></div></div>
          </section>

          ${moveOuts.length ? `<section class="vw-sec">
            <div class="vw-sec-h"><h2>Landlord <em>approval</em></h2></div>
            <div class="vw-panel">${moveOuts.map(l => {
              const c = Data.consentFor(l.id), status = l.consent?.status || c?.status || '';
              const link = Data.consentLink(l.id);
              return `<div class="vw-row"><span data-icon="key"></span>
                <span><b>${esc(l.title)}</b><small>${status ? (CONSENT[status] || status) : 'You haven’t asked your landlord yet'}${c?.name ? ` · ${esc(c.name)}` : ''}</small></span>
                <span class="acts">${status ? `<span class="vw-st ${status}">${status === 'approved' ? 'Approved' : status === 'declined' ? 'Declined' : 'Pending'}</span>` : ''}
                  ${link && status !== 'approved' ? `<button type="button" class="btn btn-sm" data-copy="${esc(link)}">Copy link</button>` : ''}
                  ${!c ? `<a class="btn btn-sm btn-primary" href="dashboard.html?mode=list&view=mine&edit=${encodeURIComponent(l.id)}">Ask now</a>` : ''}</span></div>`;
            }).join('')}</div>
          </section>` : ''}

          <div id="community"></div>
        </div>

        <aside>
          <section class="vw-sec">
            <div class="vw-sec-h"><h2>Messages</h2><a class="text-link" href="dashboard.html?mode=list&view=messages">Inbox →</a></div>
            <div class="vw-panel">${threads.length ? threads.slice(0, 6).map(t => { const last = t.messages[t.messages.length - 1]; const u = Data.isUnread(t, user.key); return `
              <a class="vw-row" href="dashboard.html?mode=list&view=messages&thread=${encodeURIComponent(t.id)}"><span class="vw-ph">${byId.get(t.listingId) ? listingArt(byId.get(t.listingId)) : ''}</span>
                <span><b>${esc(t.renterName || 'A renter')}</b><small>${esc(t.listingTitle || '')} · ${last.from === user.key ? 'You: ' : ''}${esc(String(last.text || '').slice(0, 60))}</small></span>
                ${u ? '<span class="vw-dot" aria-label="Unread"></span>' : ''}</a>`; }).join('')
              : empty('When renters message you about a home, the conversation shows up here.')}</div>
          </section>

          <section class="vw-sec">
            <div class="vw-sec-h"><h2>Let it <em>faster</em></h2></div>
            <ul class="vw-panel vw-tips">${[
              [mine.every(l => (l.photos || []).length >= 3), 'Add photos of every room.', 'Homes with three or more photos get far more visit requests.'],
              [mine.every(l => l.visitHours?.on), 'Set visiting hours.', 'Renters can only book a visit inside the hours you choose.'],
              [!!user.phoneVerified, 'Verify your phone.', 'Shared with renters only after you accept their visit.'],
              [!!user.verified, 'Get the verified badge.', 'The StayOs team checks owners and marks them verified.'],
            ].map(([done, b, s]) => `<li class="${done ? 'done' : ''}"><span data-icon="${done ? 'check' : 'shield'}"></span><span><b>${b}</b> ${s}</span></li>`).join('')}</ul>
            ${user.phoneVerified ? '' : '<p style="margin-top:10px"><a class="text-link" href="dashboard.html?mode=list&account=1">Open your account →</a></p>'}
          </section>
        </aside>
      </div>`;
    hydrateIcons(main);
    homeRows = { mine, threads, state };
    fillHomes();
    Community.section(document.getElementById('community'), { role: 'landlord' });
  }

  main.addEventListener('click', e => {
    const act = e.target.closest('[data-act]'), visit = e.target.closest('[data-visit]'), copy = e.target.closest('[data-copy]');
    if (act) {
      const st = act.dataset.act;
      if (st === 'rented' && !confirm('Mark this home as rented? It leaves search and upcoming visits are declined.')) return;
      Data.setListingStatus(act.dataset.id, st);
      showToast(st === 'paused' ? 'Paused. It’s hidden from search.' : st === 'rented' ? 'Marked rented. Congratulations!' : 'Live on the map again.', st === 'paused' ? 'info' : 'success');
      render();
    } else if (visit) {
      const { bumped } = Data.setVisit(visit.dataset.id, visit.dataset.visit);
      showToast(visit.dataset.visit === 'accepted' ? `Visit accepted.${bumped.length ? ` ${bumped.length} clashing request${bumped.length === 1 ? ' was' : 's were'} declined.` : ''} The renter can now see your number.` : 'Visit declined.', visit.dataset.visit === 'accepted' ? 'success' : 'info');
      render();
    } else if (copy) {
      copyText(copy.dataset.copy).then(() => showToast('Link copied. Send it to your landlord.', 'success'), () => prompt('Copy this link for your landlord:', copy.dataset.copy));
    }
  });

  render();
  Analytics.track('overview_view', { view: 'landlord' });
  let t;
  window.addEventListener('stayos:data', () => { clearTimeout(t); t = setTimeout(render, 250); });
})();
