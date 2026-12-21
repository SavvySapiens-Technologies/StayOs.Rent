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
    const b = (act, label, cls = '') => `<button type="button" class="vw-b ${cls}" data-act="${act}" data-id="${esc(l.id)}">${label}</button>`;
    const edit = `<a class="vw-b" href="/dashboard?mode=list&view=mine&edit=${encodeURIComponent(l.id)}">Edit</a>`;
    if (st === 'live') return b('paused', 'Pause') + b('rented', 'Mark rented', 'dark pk') + (Data.expiresIn(l) <= 7 ? b('live', 'Renew') : '') + edit;
    if (st === 'paused') return b('live', 'Resume', 'dark pk') + edit;
    if (st === 'expired') return b('live', 'Renew', 'dark pk') + edit;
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
      const sub = st === 'live' && l.managed ? 'Managed by StayOs' : st === 'live' ? `${Data.expiresIn(l)} day${Data.expiresIn(l) === 1 ? '' : 's'} left` : st === 'removed' && l.removedReason ? `Removed: ${esc(l.removedReason)}` : '';
      return `<article>
        <a class="plate" href="/home?id=${encodeURIComponent(l.id)}" aria-label="View ${esc(l.title)}">${listingArt(l)}</a>
        <div class="b">
          <div class="k"><span class="fl-pill fl-blush">${esc(l.area)}</span><span><span class="vw-st ${st}">${ST_LABEL[st] || st}</span>${sub ? ` ${sub}` : ''}${l.moveOut ? ' · Move-out' : ''}</span></div>
          <h3><a href="/home?id=${encodeURIComponent(l.id)}">${esc(l.title)}</a></h3>
          <div class="p"><span class="r">${fmtRent(l.rent)} <small>a month · ${vs} visit${vs === 1 ? '' : 's'} · ${ts} chat${ts === 1 ? '' : 's'}</small></span></div>
          <div class="acts">${actions(l, st)}</div>
        </div></article>`;
    }).join('');
    const left = list.length - Math.min(homesShown, list.length);
    box.innerHTML = (rows ? `<div class="vw-list">${rows}</div>` : `<p class="vw-empty">${q ? 'None of your homes match that.' : 'You haven’t listed a home yet. <a href="/dashboard?mode=list&new=1">List one</a>'}</p>`)
      + (left > 0 ? `<div class="vw-more"><button type="button" class="vw-b" data-homes-more>Show ${Math.min(HOMES_STEP, left)} more <small>· ${left} left</small></button></div>` : '');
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

    Views.shell('landlord', user, { visits: requests.length, messages: unread });
    main.removeAttribute('aria-busy');

    const sec = (id, title, more, body) => `<section${id ? ` id="${id}"` : ''} class="vw-sec"><div class="vw-sec-h"><h2>${title}</h2>${more || ''}</div>${body}</section>`;
    const more = (href, label) => `<a class="vw-more-link" href="${href}">${label}</a>`;
    const hm = (t, o) => new Date(t).toLocaleTimeString('en-IN', o || { hour: 'numeric', minute: '2-digit' });

    if (!mine.length) {
      main.innerHTML = `
        <section class="vw-hero">
          <div><span class="vw-kick">Your listing desk</span><h1>${Views.headline('Welcome', user.name)}</h1></div>
          <div class="vw-hero-r"><p class="vw-lead">Pin your home on the map, add photos room by room and set your visiting hours. Renters message you directly. Listing is free, and StayOs never charges a fee.</p>
            <p><a class="vw-b dark pk big" href="/dashboard?mode=list&new=1">+ List a home</a></p></div>
        </section>
        <section class="vw-steps">
          <div><small>Step 1</small><b>Pin</b><span>Drop the pin on your building so renters see the real commute.</span></div>
          <div><small>Step 2</small><b>Show</b><span>Photos by room, the full monthly cost and your house rules.</span></div>
          <div><small>Step 3</small><b>Meet</b><span>Accept visit requests in your hours. Your number unlocks only then.</span></div>
          <div><small>Moving out?</small><b>Hand over</b><span>Ask your landlord to approve a takeover from a private link.</span></div>
        </section>`;
      hydrateIcons(main);
      return;
    }

    const nextB = booked.slice().sort((x, y) => x.start - y.start)[0];
    main.innerHTML = `
      <section class="vw-hero">
        <div>
          <span class="vw-kick">Your listing desk</span>
          <h1>${Views.headline('Hello', user.name)}</h1>
        </div>
        <div class="vw-hero-r">
          <p class="vw-lead">${live.length} of ${mine.length} home${mine.length === 1 ? ' is' : 's are'} live on the map.${requests.length ? ` ${requests.length} visit request${requests.length === 1 ? ' needs' : 's need'} an answer.` : ''}${expiring.length ? ` ${expiring.length} ${expiring.length === 1 ? 'is' : 'are'} due for renewal this week.` : ''}${unread ? ` ${unread} unread message${unread === 1 ? '' : 's'}.` : ''}</p>
          <p><a class="vw-b dark pk big" href="/dashboard?mode=list&new=1">+ List a home</a></p>
        </div>
      </section>

      <div class="vw-cols">
        <div class="vw-col">
          ${sec('requests', 'Visit requests', more('/dashboard?mode=list&view=visits', 'All visits →'), requests.length ? `<div class="vw-table"><table>
              <thead><tr><th scope="col">Renter</th><th scope="col">Listing</th><th scope="col">Slot</th><th scope="col" class="r">Decision</th></tr></thead>
              <tbody>${requests.map(v => `<tr>
                <th scope="row">${esc(v.visitorName || 'A renter')}${v.note ? `<small>“${esc(v.note)}”</small>` : ''}</th>
                <td>${esc(v.listingTitle || '')}</td>
                <td class="slot">${esc(new Date(v.start).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' }))} · ${esc(hm(v.start))} · ${v.mins} min</td>
                <td class="r"><button type="button" class="vw-b dark pk" data-visit="accepted" data-id="${esc(v.id)}">Accept</button> <button type="button" class="vw-b" data-visit="declined" data-id="${esc(v.id)}">Decline</button></td></tr>`).join('')}</tbody></table></div>`
            : empty('No requests waiting. Renters book inside the visiting hours you set on each home.'))}

          ${expiring.length ? sec('renewals', 'Due for renewal', '', expiring.map(l => `<div class="vw-alert">
              <div><div class="t">${esc(l.title)}</div><div class="s">Live · ${Data.expiresIn(l)} day${Data.expiresIn(l) === 1 ? '' : 's'} left · renew to stay in search</div></div>
              <div class="acts"><button type="button" class="vw-b" data-act="paused" data-id="${esc(l.id)}">Pause</button><button type="button" class="vw-b dark pk" data-act="rented" data-id="${esc(l.id)}">Mark rented</button><button type="button" class="vw-b" data-act="live" data-id="${esc(l.id)}">Renew</button></div></div>`).join('')) : ''}

          <section class="vw-sec" id="homes">
            <div class="vw-sec-h"><h2>Your homes</h2>${more('/dashboard?mode=list&view=mine', 'On the map →')}</div>
            ${mine.length > HOMES_FIRST ? `<label class="vw-find"><input id="homesQ" type="search" placeholder="Find one of your ${mine.length} homes by title, area or society" value="${esc(homesQ)}" aria-label="Find a home"></label>` : ''}<div id="homesList"></div>
          </section>

          ${moveOuts.length ? sec('', 'Landlord approval', '', `<div class="vw-panel">${moveOuts.map(l => {
              const c = Data.consentFor(l.id), status = l.consent?.status || c?.status || '';
              const link = Data.consentLink(l.id);
              return `<div class="vw-row"><span data-icon="key"></span>
                <span><b>${esc(l.title)}</b><small>${status ? (CONSENT[status] || status) : 'You haven’t asked your landlord yet'}${c?.name ? ` · ${esc(c.name)}` : ''}</small></span>
                <span class="acts">${status ? `<span class="vw-st ${status}">${status === 'approved' ? 'Approved' : status === 'declined' ? 'Declined' : 'Pending'}</span>` : ''}
                  ${link && status !== 'approved' ? `<button type="button" class="vw-b" data-copy="${esc(link)}">Copy link</button>` : ''}
                  ${!c ? `<a class="vw-b dark pk" href="/dashboard?mode=list&view=mine&edit=${encodeURIComponent(l.id)}">Ask now</a>` : ''}</span></div>`;
            }).join('')}</div>`) : ''}
        </div>

        <div class="vw-col vw-side" id="visits">
          ${sec('', 'Booked visits', more('/dashboard?mode=list&view=visits', 'All →'), nextB ? `
            <div class="popband fl-ticket vw-ticket"><div class="in">
              ${Views.dayTile(nextB.start)}
              <div class="b">
                <div class="k">${esc(hm(nextB.start))} · Confirmed</div>
                <div class="t"><a href="/dashboard?mode=list&view=visits">${esc(nextB.visitorName || 'A renter')}</a></div>
                <div class="s">${esc(nextB.listingTitle || '')} <span>· your number is shared</span></div>
                <div class="acts"><a href="/dashboard?mode=list&view=messages">Message</a><a href="/dashboard?mode=list&view=visits">Details</a></div>
              </div></div></div>
            ${booked.filter(v => v !== nextB).sort((x, y) => x.start - y.start).slice(0, 5).map(v => `<a class="vw-line" href="/dashboard?mode=list&view=visits"><span class="d">${esc(new Date(v.start).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' }))} · ${esc(hm(v.start))}</span><span class="x">${esc(v.visitorName || 'A renter')} <small>· ${esc(v.listingTitle || '')}</small></span></a>`).join('')}`
            : empty('No visits booked yet. Accepted requests show up here.'))}

          ${sec('messages', 'Messages', more('/dashboard?mode=list&view=messages', 'Inbox →'), threads.length ? `<div class="vw-panel">${threads.slice(0, 6).map(t => { const last = t.messages[t.messages.length - 1]; const u = Data.isUnread(t, user.key); return `
              <a class="vw-row" href="/dashboard?mode=list&view=messages&thread=${encodeURIComponent(t.id)}"><span class="vw-ph">${byId.get(t.listingId) ? listingArt(byId.get(t.listingId)) : ''}</span>
                <span><b>${esc(t.renterName || 'A renter')}</b><small>${esc(t.listingTitle || '')} · ${last.from === user.key ? 'You: ' : ''}${esc(String(last.text || '').slice(0, 60))}</small></span>
                ${u ? '<span class="vw-dot" aria-label="Unread"></span>' : ''}</a>`; }).join('')}</div>`
            : empty('When renters message you about a home, the conversation shows up here.'))}

          ${sec('', 'Let it faster', '', `<ul class="vw-tips">${[
              [mine.every(l => (l.photos || []).length >= 3), 'Add photos of every room.', 'Homes with three or more photos get far more visit requests.'],
              [mine.every(l => l.visitHours?.on), 'Set visiting hours.', 'Renters can only book a visit inside the hours you choose.'],
              [!!user.phoneVerified, 'Verify your phone.', 'Shared with renters only after you accept their visit.'],
              [!!user.verified, 'Get the verified badge.', 'The StayOs team checks owners and marks them verified.'],
            ].map(([done, b, s]) => `<li class="${done ? 'done' : ''}"><span data-icon="${done ? 'check' : 'shield'}"></span><span><b>${b}</b> ${s}</span></li>`).join('')}</ul>
            ${user.phoneVerified ? '' : `<p class="vw-note">${more('/dashboard?account=1', 'Open your account →')}</p>`}`)}
        </div>
      </div>

      <div class="vw-band" id="communityBand">
        <div class="vw-band-h"><span class="fl-pill fl-mint">From the street</span><h2>What people pay &amp; To-Let boards</h2></div>
        <div id="community"></div>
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
      const wasLive = Data.listings(user.key).some(l => l.id === act.dataset.id && Data.listingState(l) === 'live');
      Data.setListingStatus(act.dataset.id, st);
      showToast(st === 'paused' ? 'Paused. It’s hidden from search.' : st === 'rented' ? 'Marked rented. Congratulations!' : wasLive ? `Renewed. It stays in search for another ${Data.EXPIRE_DAYS} days.` : 'Live on the map again.', st === 'paused' ? 'info' : 'success');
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
