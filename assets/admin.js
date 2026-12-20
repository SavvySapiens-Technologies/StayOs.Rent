// Admin console: who's on StayOs, which homes and where, moderation, and the blog.
// Moderators are the accounts in public.admins; the database enforces every permission,
// this page only draws the controls.
Data.ready.then(async () => {
  hydrateIcons();
  const sb = Auth.client, me = Auth.current();
  const app = document.getElementById('app'), main = document.getElementById('main'), gate = document.getElementById('gate');
  const showGate = (a, b, text, cta = '') => {
    gate.hidden = false;
    gate.innerHTML = `<a href="/" aria-label="StayOs home"><img class="ad-gate-logo" src="/assets/logo.svg?v=91" alt="StayOs" width="99" height="142"></a><h1 class="mh"><span class="a">${a}</span><span class="b">${b}</span></h1><p class="lead">${text}</p>${cta}`;
    hydrateIcons(gate);
  };
  if (!sb) return showGate('Admin needs', 'the live site', 'The admin console runs on Supabase. Connect the project in assets/config.js.', '<a class="btn btn-primary" href="/dashboard">Back to the map</a>');
  if (Auth.isGuest()) {
    showGate('Sign in to', 'manage StayOs', 'The admin console is for the StayOs team.', '<button class="btn btn-google btn-lg" id="signin">Sign in with Google</button>');
    return document.getElementById('signin').addEventListener('click', () => Auth.promptSignIn());
  }
  const { data: isAdmin } = await sb.rpc('is_admin');
  if (!isAdmin) return showGate('Admins', 'only', 'Your account isn’t on the StayOs team. Ask an admin to add you.', '<a class="btn btn-primary" href="/dashboard">Back to the map</a>');
  app.hidden = false;
  document.getElementById('whoami').textContent = `Signed in as ${me.name}`;

  const num = n => Number(n || 0).toLocaleString('en-IN');
  const ago = t => (t ? fmtAgo(new Date(t).getTime(), '').trim() : '—');
  const toast = (m, k) => showToast(m, k);
  let stats = null, users = [], listings = [], flags = [], posts = [];

  async function loadAll() {
    const [s, u, l, f] = await Promise.all([
      sb.rpc('admin_stats'),
      sb.rpc('admin_users'),
      sb.from('listings').select('id, owner_id, data, status, owner_verified, consent_status, removed_at, removed_reason, updated_at').order('updated_at', { ascending: false }).limit(2000),
      sb.from('flags').select('listing_id, reason, data, at'),
    ]);
    [s, u, l, f].forEach(r => r.error && console.error(r.error));
    stats = s.data || {};
    users = u.data || [];
    listings = (l.data || []).map(r => ({ ...cleanListing({ ...r.data, id: r.id }), owner: r.owner_id, state: r.removed_at ? 'removed' : r.status, verified: r.owner_verified, consent: r.consent_status, removedAt: r.removed_at, removedReason: r.removed_reason, updatedAt: r.updated_at }));
    flags = f.data || [];
    document.getElementById('nFlags').textContent = listings.filter(x => !x.removedAt && flagsOf(x.id).length).length || '';
  }
  async function loadPosts() {
    const { data, error } = await sb.from('blog_posts').select('*').order('updated_at', { ascending: false });
    if (error) toast('Couldn’t load posts: ' + error.message, 'error');
    posts = data || [];
  }
  const flagsOf = id => flags.filter(f => f.listing_id === id);
  const userOf = id => users.find(u => u.id === id);
  // Homes StayOs lists carry the lister's name; others show the account that posted them
  const ownerOf = l => (l.managed && l.ownerName ? { name: l.ownerName, email: '' } : userOf(l.owner));

  // ---------- Hover tooltips for chart marks (data-tip) ----------
  const tip = Object.assign(document.createElement('div'), { className: 'tip', hidden: true });
  document.body.append(tip);
  main.addEventListener('mousemove', e => {
    const t = e.target.closest('[data-tip]');
    if (!t) { tip.hidden = true; return; }
    tip.textContent = t.dataset.tip;
    tip.hidden = false;
    tip.style.left = Math.min(innerWidth - tip.offsetWidth - 8, e.clientX + 12) + 'px';
    tip.style.top = (e.clientY - tip.offsetHeight - 10) + 'px';
  });
  main.addEventListener('mouseleave', () => { tip.hidden = true; });

  const head = (a, b, sub = '', right = '') => `<div class="ad-head"><div><h1>${a} <em>${b}</em></h1>${sub ? `<p>${sub}</p>` : ''}</div>${right}</div>`;
  const bars = (rows, unit = '') => {
    const max = Math.max(1, ...rows.map(r => r.n));
    return rows.length ? `<div class="bars">${rows.map(r => `<div class="bar"><span title="${esc(r.label)}">${esc(r.label)}</span><i style="width:${(r.n / max) * 100}%" data-tip="${esc(r.label)}: ${num(r.n)}${unit}${r.extra ? ' · ' + esc(r.extra) : ''}"></i><b>${num(r.n)}${r.note ? ` <small>${esc(r.note)}</small>` : ''}</b></div>`).join('')}</div>` : '<p class="ad-empty">Nothing yet.</p>';
  };
  const ROLE = { seeker: 'Renters', landlord: 'Owners', tenant: 'Tenants moving out' };
  const STATUS = { live: 'Live', paused: 'Paused', rented: 'Rented', removed: 'Removed', expired: 'Expired' };

  // ---------- Overview ----------
  function overview() {
    const s = stats;
    const tiles = [
      ['Users', s.users, `${num(s.users_by_role?.landlord || 0)} owners · ${num(s.users_by_role?.tenant || 0)} moving out`],
      ['Live homes', s.listings_live, `${num(s.listings)} listed in all · ${num(s.move_outs)} move-outs`],
      ['Visits', s.visits, `${num(s.visits_by_status?.accepted || 0)} accepted`],
      ['Conversations', s.conversations, `${num(s.messages)} messages`],
      ['Reviews', s.reviews, `${num(s.flags)} flags`],
      ['Alerts', s.alerts, 'saved searches'],
      ['Blog posts', s.posts_published, `${num(s.posts)} incl. drafts`],
    ];
    const signups = s.signups_30d || [];
    const maxS = Math.max(1, ...signups.map(d => d.n));
    const totalS = signups.reduce((t, d) => t + d.n, 0);
    main.innerHTML = head('StayOs', 'at a glance', 'Live numbers from the database.') + `
      <div class="ad-tiles">${tiles.map(([k, v, sub]) => `<div class="ad-tile"><small>${k}</small><b>${num(v)}</b><span>${sub}</span></div>`).join('')}</div>
      <div class="ad-grid">
        <section class="ad-card"><h2>Homes by locality</h2><p>All listings by neighbourhood, with how many are live and the average rent.</p>
          ${bars((s.listings_by_area || []).map(a => ({ label: a.area, n: a.n, note: `${a.live} live`, extra: a.avg_rent ? `avg ₹${num(a.avg_rent)}/month` : '' })))}</section>
        <section class="ad-card"><h2>Sign-ups, last 30 days</h2><p>${num(totalS)} new account${totalS === 1 ? '' : 's'}.</p>
          <div class="cols">${signups.map(d => `<i style="height:${(d.n / maxS) * 100}%" data-tip="${new Date(d.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}: ${d.n} sign-up${d.n === 1 ? '' : 's'}"></i>`).join('')}</div>
          <div class="cols-axis"><span>${signups[0] ? new Date(signups[0].day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : ''}</span><span>Today</span></div></section>
        <section class="ad-card"><h2>Users by role</h2><p>What people picked when they joined.</p>
          ${bars(Object.entries(s.users_by_role || {}).map(([k, n]) => ({ label: ROLE[k] || k, n })).sort((a, b) => b.n - a.n))}</section>
        <section class="ad-card"><h2>Homes by status</h2><p>Live, paused, rented and removed.</p>
          ${bars(Object.entries(s.listings_by_status || {}).map(([k, n]) => ({ label: STATUS[k] || k, n })).sort((a, b) => b.n - a.n))}</section>
        <section class="ad-card"><h2>Visits by status</h2><p>Requests renters made and what happened.</p>
          ${bars(Object.entries(s.visits_by_status || {}).map(([k, n]) => ({ label: k[0].toUpperCase() + k.slice(1), n })).sort((a, b) => b.n - a.n))}</section>
      </div>`;
  }

  // ---------- Users ----------
  let userQ = '', userRole = 'all';
  function usersTab() {
    const q = userQ.toLowerCase();
    const list = users.filter(u => (userRole === 'all' || u.role === userRole || (userRole === 'admin' && u.is_admin)) && (!q || [u.name, u.email, u.phone].some(v => (v || '').toLowerCase().includes(q))));
    main.innerHTML = head('Users', `${num(users.length)}`, 'Everyone who has signed in. Verify owners and manage the admin team.') + `
      <div class="ad-tools">
        <label class="input grow" data-icon="search"><input id="uq" type="search" placeholder="Search name, email or phone" value="${esc(userQ)}"></label>
        <div class="chips-row">${[['all', 'All'], ['seeker', 'Renters'], ['landlord', 'Owners'], ['tenant', 'Moving out'], ['admin', 'Admins']].map(([k, l]) => `<button class="chip${userRole === k ? ' on' : ''}" data-urole="${k}">${l}</button>`).join('')}</div>
      </div>
      <div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Person</th><th>Role</th><th class="num">Listings</th><th class="num">Visits</th><th>Phone</th><th>Joined</th><th>Last seen</th><th></th></tr></thead><tbody>
      ${list.map(u => `<tr data-uid="${esc(u.id)}">
        <td class="who"><b>${esc(u.name || 'No name')} ${u.is_admin ? '<span class="pillx admin">Admin</span>' : ''} ${u.verified ? '<span class="pillx ok">Verified</span>' : ''}</b><small>${esc(u.email || '')}</small></td>
        <td>${esc(ROLE[u.role] || u.role)}</td><td class="num">${num(u.listings)}</td><td class="num">${num(u.visits)}</td>
        <td>${u.phone ? esc(u.phone) + (u.phone_verified ? ' ✓' : '') : '—'}</td><td>${ago(u.joined)}</td><td>${ago(u.last_seen)}</td>
        <td class="acts">${u.verified ? '<button class="btn btn-sm" data-uact="unverify">Remove badge</button>' : '<button class="btn btn-sm btn-cyan" data-uact="verify">Verify owner</button>'}
          ${u.id === me.id ? '' : u.is_admin ? '<button class="btn btn-sm" data-uact="unadmin">Remove admin</button>' : '<button class="btn btn-sm btn-brand" data-uact="admin">Make admin</button>'}</td>
      </tr>`).join('') || '<tr><td colspan="8" class="ad-empty">No one matches.</td></tr>'}
      </tbody></table></div>`;
    hydrateIcons(main);
    const box = document.getElementById('uq');
    box.addEventListener('input', () => { userQ = box.value; const pos = box.selectionStart; usersTab(); const b = document.getElementById('uq'); b.focus(); b.setSelectionRange(pos, pos); });
  }

  // ---------- Properties ----------
  let propQ = '', propArea = 'all', propState = 'all', propPage = 0;
  const PROP_PAGE = 50;
  function propertiesTab() {
    const areas = [...new Set(listings.map(l => l.area).filter(Boolean))].sort();
    const q = propQ.toLowerCase();
    const list = listings.filter(l => (propArea === 'all' || l.area === propArea) && (propState === 'all' || l.state === propState) && (!q || [l.title, l.area, l.society, ownerOf(l)?.name, ownerOf(l)?.email].some(v => (v || '').toLowerCase().includes(q))));
    main.innerHTML = head('Properties', `${num(listings.length)}`, 'Every home on StayOs, by locality and status.') + `
      <div class="ad-tools">
        <label class="input grow" data-icon="search"><input id="pq" type="search" placeholder="Search title, society or owner" value="${esc(propQ)}"></label>
        <span class="input"><select id="parea" aria-label="Locality"><option value="all">All localities</option>${areas.map(a => `<option ${a === propArea ? 'selected' : ''}>${esc(a)}</option>`).join('')}</select></span>
        <span class="input"><select id="pstate" aria-label="Status">${[['all', 'Any status'], ['live', 'Live'], ['paused', 'Paused'], ['rented', 'Rented'], ['removed', 'Removed']].map(([k, l]) => `<option value="${k}" ${k === propState ? 'selected' : ''}>${l}</option>`).join('')}</select></span>
        <button type="button" class="btn" id="pimport" data-icon="plus">Import homes</button>
      </div>
      <p class="ad-import" id="importStatus" hidden></p>
      <div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Home</th><th>Locality</th><th class="num">Rent</th><th>Owner</th><th>Status</th><th class="num">Flags</th><th>Updated</th><th></th></tr></thead><tbody>
      ${list.slice(propPage * PROP_PAGE, (propPage + 1) * PROP_PAGE).map(l => { const o = ownerOf(l), fs = flagsOf(l.id).length; return `<tr data-id="${l.id}">
        <td class="who"><b>${esc(l.title)}</b><small>${esc(kindLabel(l))}${l.moveOut ? ' · Move-out' + (l.consent ? ` (${l.consent})` : '') : ''}</small></td>
        <td>${esc(l.area)}</td><td class="num">${fmtRent(l.rent)}</td>
        <td class="who"><b>${esc(o?.name || '—')}${l.verified ? ' <span class="pillx ok">Verified</span>' : ''}</b><small>${esc(o?.email || '')}</small></td>
        <td><span class="pillx ${l.state}">${STATUS[l.state] || l.state}</span></td><td class="num">${fs || '—'}</td><td>${ago(l.updatedAt)}</td>
        <td class="acts"><a class="btn btn-sm" href="/home?id=${l.id}" target="_blank" rel="noopener">View</a>${l.removedAt ? '<button class="btn btn-sm btn-green" data-pact="restore">Restore</button>' : '<button class="btn btn-sm btn-red" data-pact="remove">Remove</button>'}</td>
      </tr>`; }).join('') || '<tr><td colspan="8" class="ad-empty">No homes match.</td></tr>'}
      </tbody></table></div>
      ${list.length > PROP_PAGE ? `<div class="ad-pager"><span>${num(propPage * PROP_PAGE + 1)}–${num(Math.min(list.length, (propPage + 1) * PROP_PAGE))} of ${num(list.length)}</span><button type="button" class="btn btn-sm" data-ppage="-1" ${propPage ? '' : 'disabled'}>← Previous</button><button type="button" class="btn btn-sm" data-ppage="1" ${(propPage + 1) * PROP_PAGE >= list.length ? 'disabled' : ''}>Next →</button></div>` : ''}`;
    hydrateIcons(main);
    enhanceSelects(main);
    const box = document.getElementById('pq');
    main.querySelectorAll('[data-ppage]').forEach(b => b.addEventListener('click', () => { propPage += +b.dataset.ppage; propertiesTab(); window.scrollTo(0, 0); }));
    box.addEventListener('input', () => { propQ = box.value; propPage = 0; const pos = box.selectionStart; propertiesTab(); const b = document.getElementById('pq'); b.focus(); b.setSelectionRange(pos, pos); });
    document.getElementById('parea').addEventListener('change', e => { propArea = e.target.value; propPage = 0; propertiesTab(); });
    document.getElementById('pstate').addEventListener('change', e => { propState = e.target.value; propPage = 0; propertiesTab(); });
    document.getElementById('pimport').addEventListener('click', () => document.getElementById('importPick').click());
  }

  // ---------- Import a prepared folder: listings.json plus <listing id>/<nn>.webp photos ----------
  // Runs as the signed-in admin, so the homes and photos belong to this account.
  document.getElementById('importPick').addEventListener('change', async e => {
    const files = [...e.target.files];
    e.target.value = '';
    const status = msg => { const el = document.getElementById('importStatus'); if (el) { el.hidden = false; el.textContent = msg; } };
    // Works whether they pick the import folder itself or a folder above it
    const pathOf = f => f.webkitRelativePath || f.name;
    const index = files.filter(f => f.name === 'listings.json').sort((x, y) => pathOf(x).length - pathOf(y).length)[0];
    if (!index) return toast(`No listings.json in that folder (${files.length} files). Pick the stayos_import folder.`, 'warning');
    const root = pathOf(index).slice(0, -'listings.json'.length);
    const byPath = new Map(files.filter(f => pathOf(f).startsWith(root)).map(f => [pathOf(f).slice(root.length), f]));
    let homes;
    try { homes = JSON.parse(await index.text()); } catch { return toast('listings.json couldn’t be read.', 'warning'); }
    homes = (Array.isArray(homes) ? homes : []).filter(h => /^[A-Za-z0-9_-]{1,40}$/.test(h.id || '') && h.title && +h.rent > 0 && +h.lat && +h.lng);
    const photoCount = homes.reduce((n, h) => n + (h.photos || []).filter(p => byPath.has(p)).length, 0);
    if (!homes.length) return toast('No homes to import in that folder.', 'warning');
    if (!confirm(`Publish ${num(homes.length)} homes with ${num(photoCount)} photos on StayOs? They go live on the map straight away.`)) return;
    const uid = (await sb.auth.getUser()).data.user.id, bucket = sb.storage.from('listing-photos');
    const jobs = homes.flatMap(h => (h.photos || []).filter(p => byPath.has(p)).map(p => p));
    let doneN = 0, failed = 0;
    const urls = new Map();
    const worker = async () => {
      while (jobs.length) {
        const p = jobs.shift(), path = `${uid}/${p}`;
        let r = await bucket.upload(path, byPath.get(p), { contentType: 'image/webp', upsert: true, cacheControl: '31536000' });
        if (r.error) r = await bucket.upload(path, byPath.get(p), { contentType: 'image/webp', upsert: true, cacheControl: '31536000' });
        if (r.error) failed++; else urls.set(p, bucket.getPublicUrl(path).data.publicUrl);
        if (++doneN % 25 === 0) status(`Uploading photos: ${num(doneN)} of ${num(photoCount)}${failed ? ` · ${failed} failed` : ''}`);
      }
    };
    status(`Uploading photos: 0 of ${num(photoCount)}`);
    await Promise.all(Array.from({ length: 8 }, worker));
    let saved = 0, bad = 0;
    for (let i = 0; i < homes.length; i += 100) {
      const rows = homes.slice(i, i + 100).map(h => {
        const photos = (h.photos || []).filter(p => urls.has(p)).map(p => urls.get(p));
        const { phone, owner, ...data } = { ...h, photos, photoCats: photos.map(() => 'property') };
        return { id: h.id, data };
      });
      const r = await sb.from('listings').upsert(rows);
      if (r.error) { bad += rows.length; console.error(r.error); } else saved += rows.length;
      status(`Publishing homes: ${num(saved)} of ${num(homes.length)}`);
    }
    status(`Done: ${num(saved)} homes live, ${num(urls.size)} photos uploaded${failed ? `, ${failed} photos failed` : ''}${bad ? `, ${bad} homes failed (see console)` : ''}.`);
    toast(`${num(saved)} homes imported.`, bad ? 'warning' : 'info');
    const msg = document.getElementById('importStatus')?.textContent;
    await loadAll(); propertiesTab(); status(msg);
  });

  // ---------- To-Let boards and rent pins ----------
  let cm = null, cmShow = 'live';
  async function loadCommunity() {
    const [t, r] = await Promise.all([
      sb.from('tolet_boards').select('*').order('created_at', { ascending: false }).limit(1000),
      sb.from('rent_pins').select('*').order('created_at', { ascending: false }).limit(2000),
    ]);
    if (t.error || r.error) toast('Couldn’t load To-Let boards or rents: ' + (t.error || r.error).message, 'error');
    cm = { tolet: t.data || [], rent: r.data || [] };
  }
  async function communityTab() {
    if (!cm) { main.innerHTML = '<p class="ad-empty">Loading…</p>'; await loadCommunity(); }
    const pick = xs => xs.filter(x => (cmShow === 'removed' ? !!x.removed_at : !x.removed_at));
    const tl = pick(cm.tolet), rp = pick(cm.rent);
    const day = Date.now() - 864e5, liveT = cm.tolet.filter(x => !x.removed_at), liveR = cm.rent.filter(x => !x.removed_at);
    const who = id => userOf(id)?.email || 'Unknown account';
    const meds = Community.medians(liveR);
    main.innerHTML = head('To-Let &amp;', 'rents', 'Boards people spotted on the street and the rents they shared. Remove anything fake or abusive.',
      `<div class="ad-tools" style="margin:0"><button type="button" class="btn btn-sm" data-cm="tolet">${icon('camera')}Post a To-Let</button><button type="button" class="btn btn-sm" data-cm="rent">${icon('rupee')}Share a rent</button></div>`) + `
      <div class="ad-tiles">
        <div class="ad-tile"><small>To-Let boards</small><b>${num(liveT.length)}</b><span>${num(liveT.filter(x => new Date(x.created_at) > day).length)} in the last day</span></div>
        <div class="ad-tile"><small>Rents shared</small><b>${num(liveR.length)}</b><span>${num(liveR.filter(x => new Date(x.created_at) > day).length)} in the last day</span></div>
        <div class="ad-tile"><small>Contributors</small><b>${num(new Set([...liveT, ...liveR].map(x => x.user_id)).size)}</b><span>accounts that posted</span></div>
        <div class="ad-tile"><small>Removed</small><b>${num(cm.tolet.length + cm.rent.length - liveT.length - liveR.length)}</b><span>by moderators</span></div>
      </div>
      <div class="ad-tools"><span class="input"><select id="cmShow" aria-label="Show">${[['live', 'On the map'], ['removed', 'Removed']].map(([k, l]) => `<option value="${k}" ${k === cmShow ? 'selected' : ''}>${l}</option>`).join('')}</select></span>
        <a class="btn btn-sm" href="/dashboard?mode=search" target="_blank" rel="noopener">${icon('map')}Open the map</a></div>
      <div class="ad-card" style="margin-bottom:22px"><h2>To-Let boards <small class="muted">${num(tl.length)}</small></h2><p>Newest first. Photos open full size.</p>
        ${tl.length ? `<div class="cm-grid" style="padding:0">${tl.map(t => `<div class="cm-board" data-cm-id="tolet:${t.id}">
          <img src="${esc(t.photo_url)}" alt="To-Let board" data-cm-zoom loading="lazy">
          <b>${esc(t.area || 'Bengaluru')} · ${esc(t.kind)}</b>
          <small>${esc(Community.ago(t.created_at))} · ${esc(who(t.user_id))}${t.accuracy ? ` · ±${t.accuracy} m` : ''}</small>
          ${t.note ? `<small>${esc(t.note)}</small>` : ''}${t.removed_reason ? `<small>Removed: ${esc(t.removed_reason)}</small>` : ''}
          <span style="display:flex;gap:6px;margin-top:4px"><a class="btn btn-sm" href="/dashboard?mode=search&tolet=${t.id}" target="_blank" rel="noopener">Map</a>${t.removed_at ? '<button class="btn btn-sm btn-green" data-cm-act="restore">Restore</button>' : '<button class="btn btn-sm btn-red" data-cm-act="remove">Remove</button>'}</span></div>`).join('')}</div>` : '<p class="ad-empty">Nothing here.</p>'}</div>
      <div class="ad-grid">
        <div class="ad-card"><h2>What people pay</h2><p>Typical rent by home size, from ${num(liveR.length)} shared rents.</p>
          ${meds.length ? `<table class="cm-medians"><thead><tr><th>Home</th><th class="num">Typical rent</th><th class="num">With extras</th><th class="num">Pins</th></tr></thead><tbody>${meds.map(m => `<tr><td>${m.config}</td><td class="num">${fmtRent(m.rent)}</td><td class="num">${fmtRent(m.total)}</td><td class="num">${m.n}</td></tr>`).join('')}</tbody></table>` : '<p class="ad-empty">No rents shared yet.</p>'}</div>
      </div>
      <div class="ad-table-wrap" style="margin-top:22px"><table class="ad-table"><thead><tr><th>Rent</th><th>Home</th><th>Area</th><th class="num">Maint.</th><th class="num">Bills</th><th class="num">Deposit</th><th>Shared by</th><th>When</th><th></th></tr></thead><tbody>
        ${rp.map(p => `<tr data-cm-id="rent:${p.id}"><td><b>${fmtRent(p.rent)}</b></td><td>${esc(p.config)}${p.furnishing ? `<small class="muted"> · ${esc(p.furnishing)}</small>` : ''}</td><td>${esc(p.area || '—')}</td>
          <td class="num">${p.maintenance ? fmtRent(p.maintenance) : '—'}</td><td class="num">${p.bills ? fmtRent(p.bills) : '—'}</td><td class="num">${p.deposit ? fmtRent(p.deposit) : '—'}</td>
          <td class="who"><small>${esc(who(p.user_id))}</small></td><td>${esc(Community.ago(p.created_at))}</td>
          <td class="acts"><a class="btn btn-sm" href="/dashboard?mode=search&rentpin=${p.id}" target="_blank" rel="noopener">Map</a>${p.removed_at ? '<button class="btn btn-sm btn-green" data-cm-act="restore">Restore</button>' : '<button class="btn btn-sm btn-red" data-cm-act="remove">Remove</button>'}</td></tr>`).join('') || '<tr><td colspan="9" class="ad-empty">Nothing here.</td></tr>'}
      </tbody></table></div>`;
    hydrateIcons(main);
    enhanceSelects(main);
    document.getElementById('cmShow').addEventListener('change', e => { cmShow = e.target.value; communityTab(); });
  }
  main.addEventListener('click', async e => {
    const add = e.target.closest('[data-cm]'), act = e.target.closest('[data-cm-act]');
    if (add) add.dataset.cm === 'rent' ? Community.openRentForm() : Community.openToLet();
    if (!act) return;
    const [kind, id] = act.closest('[data-cm-id]').dataset.cmId.split(':');
    const table = kind === 'tolet' ? 'tolet_boards' : 'rent_pins';
    let patch = { removed_at: null, removed_reason: null };
    if (act.dataset.cmAct === 'remove') {
      const reason = prompt('Why remove it? (shown to the person who posted it)', kind === 'tolet' ? 'Not a To-Let board' : 'Rent looks wrong');
      if (reason === null) return;
      patch = { removed_at: new Date().toISOString(), removed_reason: reason.slice(0, 200) || 'Removed by moderators' };
    }
    const { error } = await sb.from(table).update(patch).eq('id', id);
    if (error) return toast('Couldn’t update: ' + error.message, 'error');
    toast(patch.removed_at ? 'Removed from the map.' : 'Back on the map.', 'info');
    await loadCommunity(); communityTab();
  });
  addEventListener('stayos:community', async () => { if (location.hash.startsWith('#community')) { await loadCommunity(); communityTab(); } });

  // ---------- Moderation ----------
  function moderationTab() {
    const flagged = listings.filter(l => !l.removedAt && flagsOf(l.id).length).sort((a, b) => flagsOf(b.id).length - flagsOf(a.id).length);
    const removed = listings.filter(l => l.removedAt);
    const item = (l, isRemoved) => { const o = ownerOf(l), fs = flagsOf(l.id); return `<article class="ad-item" data-id="${l.id}">
      <div><div class="ad-where muted">${esc(l.area)}, ${esc(l.city)}</div><h3>${esc(l.title)}</h3>
        <div class="meta"><span>${fmtRent(l.rent)}/month</span><span>${esc(o?.name || 'Owner')} · ${esc(o?.email || '')}</span>${isRemoved ? `<span>Removed ${ago(l.removedAt)}${l.removedReason ? ': ' + esc(l.removedReason) : ''}</span>` : ''}</div></div>
      <div class="acts" style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end"><a class="btn btn-sm" href="/home?id=${l.id}" target="_blank" rel="noopener">View</a>
        ${isRemoved ? '<button class="btn btn-sm btn-green" data-pact="restore">Restore</button>' : `<button class="btn btn-sm btn-red" data-pact="remove">Remove</button><button class="btn btn-sm" data-pact="dismiss">Dismiss flags</button>`}</div>
      ${fs.length ? `<ul class="ad-flags">${fs.map(f => `<li><b>${esc(Data.FLAG_REASONS[f.reason] || f.reason)}</b> · ${esc(f.data?.note || 'No details given')} <span class="muted">· ${ago(f.at)}</span></li>`).join('')}</ul>` : ''}
    </article>`; };
    main.innerHTML = head('Keep it', 'honest', 'Homes visitors flagged, and homes you removed.') + `
      <h2 class="ad-sub">Flagged homes (${flagged.length})</h2><div class="ad-list">${flagged.map(l => item(l)).join('') || '<p class="ad-empty">No flagged homes.</p>'}</div>
      <h2 class="ad-sub" style="margin-top:28px">Removed (${removed.length})</h2><div class="ad-list">${removed.map(l => item(l, true)).join('') || '<p class="ad-empty">Nothing removed.</p>'}</div>`;
  }

  // ---------- Blog: list ----------
  function blogList() {
    main.innerHTML = head('Blog', `${num(posts.length)}`, 'Guides and news for renters and owners. Published posts appear on /blog and in search.', '<a class="btn btn-primary" href="#blog/new" data-icon="plus">New post</a>') + `
      <div class="ad-table-wrap"><table class="ad-table"><thead><tr><th>Post</th><th>Status</th><th>Published</th><th>Updated</th><th></th></tr></thead><tbody>
      ${posts.map(p => `<tr><td class="who"><b>${esc(p.title)}</b><small>/blog/${esc(p.slug)}</small></td><td><span class="pillx ${p.status}">${p.status === 'published' ? 'Published' : 'Draft'}</span></td>
        <td>${p.published_at ? new Date(p.published_at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</td><td>${ago(p.updated_at)}</td>
        <td class="acts">${p.status === 'published' ? `<a class="btn btn-sm" href="blog/${esc(p.slug)}" target="_blank" rel="noopener">View</a>` : ''}<a class="btn btn-sm btn-brand" href="#blog/${p.id}">Edit</a></td></tr>`).join('') || '<tr><td colspan="5" class="ad-empty">No posts yet. Write the first one.</td></tr>'}
      </tbody></table></div>`;
    hydrateIcons(main);
  }

  // ---------- Images: resized in the browser, uploaded to the blog-images bucket ----------
  async function resize(file, max = 1800) {
    if (file.type === 'image/gif') return file;
    const url = URL.createObjectURL(file);
    try {
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; });
      const s = Math.min(1, max / Math.max(img.width, img.height));
      const c = Object.assign(document.createElement('canvas'), { width: Math.round(img.width * s), height: Math.round(img.height * s) });
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise(ok => c.toBlob(ok, 'image/webp', 0.84));
      return blob && blob.type === 'image/webp' ? blob : await new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.85));
    } finally { URL.revokeObjectURL(url); }
  }
  async function uploadImage(file) {
    if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Use a JPG, PNG, WebP or GIF image.');
    if (file.size > 20e6) throw new Error('That image is over 20 MB.');
    const blob = await resize(file);
    if (blob.size > 5e6) throw new Error('Even after resizing, the image is over 5 MB.');
    const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/gif' ? 'gif' : 'jpg';
    const d = new Date(), path = `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from('blog-images').upload(path, blob, { contentType: blob.type, cacheControl: '31536000' });
    if (error) throw error;
    return sb.storage.from('blog-images').getPublicUrl(path).data.publicUrl;
  }
  const pickImage = () => new Promise(ok => {
    const input = document.getElementById('imgPick');
    input.value = '';
    input.onchange = () => ok(input.files[0] || null);
    input.click();
  });

  // ---------- Blog: editor ----------
  let dirty = false;
  addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
  function blogEditor(id) {
    const p = id === 'new' ? { id: null, title: '', slug: '', excerpt: '', body: '', cover_url: '', cover_alt: '', tags: [], seo_title: '', seo_description: '', status: 'draft' } : posts.find(x => x.id === id);
    if (!p) { location.hash = '#blog'; return; }
    let slugTouched = !!p.slug, view = 'write';
    dirty = false;
    main.innerHTML = head(p.id ? 'Edit' : 'New', 'post', p.id ? `Last saved ${ago(p.updated_at)}` : 'Write in Markdown: ## for headings, **bold**, *italic*, - for lists, > for quotes.', '<a class="text-link" href="#blog">← All posts</a>') + `
      <div class="ed">
        <form class="ed-form" id="edForm" novalidate>
          <div class="field ed-title"><label for="eTitle">Title</label><div class="input"><input id="eTitle" maxlength="140" value="${esc(p.title)}" placeholder="e.g. Five things to check before you rent in HSR Layout"></div></div>
          <div class="ed-slug">stayos.rent/blog/<span class="input"><input id="eSlug" maxlength="90" value="${esc(p.slug)}" placeholder="post-address"></span></div>
          <div class="field"><label for="eExcerpt">Summary <small>Shown on the blog list and in search results</small></label><div class="input"><textarea id="eExcerpt" maxlength="300" rows="2" placeholder="One or two sentences on what the reader will learn.">${esc(p.excerpt || '')}</textarea></div><div class="ed-count" data-count="eExcerpt" data-max="300"></div></div>
          <div class="field"><span class="field-label">Cover image <small>1200 × 630 works best; it’s also the share image</small></span>
            <div class="ed-cover">
              <div class="ed-cover-img" id="eCoverBox" tabindex="0" role="button" aria-label="Upload a cover image">${p.cover_url ? `<img src="${esc(p.cover_url)}" alt="">` : 'Click or drop an image here'}</div>
              <div class="ed-cover-row"><button type="button" class="btn btn-sm" id="eCoverUp" data-icon="download">Upload image</button>${p.cover_url ? '<button type="button" class="btn btn-sm" id="eCoverRm">Remove</button>' : ''}</div>
              <div class="input"><input id="eCoverAlt" maxlength="200" value="${esc(p.cover_alt || '')}" placeholder="Describe the image for screen readers and search"></div>
            </div></div>
          <div class="field"><span class="field-label">Article</span>
            <div class="ed-body">
              <div class="ed-bar" role="toolbar" aria-label="Formatting">
                <button type="button" data-md="h2" title="Heading">H2</button><button type="button" data-md="h3" title="Subheading">H3</button>
                <span class="sep"></span><button type="button" data-md="bold" title="Bold"><b>B</b></button><button type="button" data-md="italic" title="Italic"><i>I</i></button>
                <button type="button" data-md="link" title="Link">Link</button><span class="sep"></span>
                <button type="button" data-md="ul" title="Bulleted list">• List</button><button type="button" data-md="ol" title="Numbered list">1. List</button><button type="button" data-md="quote" title="Quote">“ ”</button>
                <span class="sep"></span><button type="button" data-md="image" title="Upload and insert an image">Image</button>
                <div class="tabs" role="tablist"><button type="button" role="tab" data-view="write" aria-selected="true">Write</button><button type="button" role="tab" data-view="preview" aria-selected="false">Preview</button></div>
              </div>
              <textarea class="ed-text" id="eBody" placeholder="Start writing. Paste or drop images straight in.">${esc(p.body || '')}</textarea>
              <div class="ed-preview prose" id="ePreview" hidden></div>
            </div><div class="ed-count" id="eWords"></div></div>
          <div class="field"><label for="eTags">Tags <small>Comma separated</small></label><div class="input"><input id="eTags" value="${esc((p.tags || []).join(', '))}" placeholder="renting tips, HSR Layout"></div></div>
          <details class="ed-seo"${p.seo_title || p.seo_description ? ' open' : ''}><summary>Search engine title and description (optional)</summary>
            <div class="field"><label for="eSeoT">Title for Google</label><div class="input"><input id="eSeoT" maxlength="70" value="${esc(p.seo_title || '')}" placeholder="Defaults to the post title"></div><div class="ed-count" data-count="eSeoT" data-max="60"></div></div>
            <div class="field" style="margin-top:10px"><label for="eSeoD">Description for Google</label><div class="input"><textarea id="eSeoD" maxlength="170" rows="2" placeholder="Defaults to the summary">${esc(p.seo_description || '')}</textarea></div><div class="ed-count" data-count="eSeoD" data-max="155"></div></div>
          </details>
        </form>
        <aside class="ed-side">
          <div class="ad-card">
            <div><span class="pillx ${p.status}" id="eStatus">${p.status === 'published' ? 'Published' : 'Draft'}</span></div>
            <span class="ed-saved" id="eSaved">${p.id ? 'Saved' : 'Not saved yet'}</span>
            <button type="button" class="btn btn-primary" id="eSave" data-icon="check">Save draft</button>
            <button type="button" class="btn ${p.status === 'published' ? '' : 'btn-green'}" id="ePublish">${p.status === 'published' ? 'Unpublish' : 'Publish'}</button>
            <a class="btn" id="eView" href="blog/${esc(p.slug)}" target="_blank" rel="noopener"${p.status === 'published' ? '' : ' hidden'}>View live post</a>
            ${p.id ? '<button type="button" class="btn btn-red" id="eDelete" data-icon="trash">Delete post</button>' : ''}
          </div>
          <p class="muted" style="font-size:14px;line-height:1.5">Drafts are only visible here. Publishing puts the post on the blog, in the sitemap and in share previews.</p>
        </aside>
      </div>`;
    hydrateIcons(main);
    const $ = s => document.getElementById(s);
    const body = $('eBody');
    const markDirty = () => { dirty = true; $('eSaved').textContent = 'Unsaved changes'; };
    main.querySelectorAll('input, textarea').forEach(i => i.addEventListener('input', markDirty));
    const counts = () => {
      main.querySelectorAll('[data-count]').forEach(c => { const n = $(c.dataset.count).value.length, max = +c.dataset.max; c.textContent = `${n} / ${max}`; c.classList.toggle('over', n > max); });
      const words = Markdown.text(body.value).split(' ').filter(Boolean).length;
      $('eWords').textContent = `${words} words · about ${Markdown.readingMins(body.value)} min read`;
    };
    main.addEventListener('input', counts);
    counts();
    $('eTitle').addEventListener('input', () => { if (!slugTouched) $('eSlug').value = Markdown.slugify($('eTitle').value); });
    $('eSlug').addEventListener('input', () => { slugTouched = true; });
    $('eSlug').addEventListener('blur', () => { $('eSlug').value = Markdown.slugify($('eSlug').value); });

    // Cover image
    const setCover = url => {
      p.cover_url = url;
      $('eCoverBox').innerHTML = url ? `<img src="${esc(url)}" alt="">` : 'Click or drop an image here';
      markDirty();
    };
    const coverFrom = async file => {
      if (!file) return;
      $('eCoverBox').textContent = 'Uploading…';
      try { setCover(await uploadImage(file)); toast('Cover image uploaded.'); }
      catch (ex) { setCover(p.cover_url); toast(ex.message || 'Upload failed.', 'error'); }
    };
    $('eCoverUp').addEventListener('click', async () => coverFrom(await pickImage()));
    $('eCoverBox').addEventListener('click', async () => coverFrom(await pickImage()));
    $('eCoverBox').addEventListener('keydown', async e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); coverFrom(await pickImage()); } });
    $('eCoverRm')?.addEventListener('click', () => setCover(''));
    ['dragover', 'dragleave', 'drop'].forEach(ev => $('eCoverBox').addEventListener(ev, e => {
      e.preventDefault();
      $('eCoverBox').classList.toggle('drag', ev === 'dragover');
      if (ev === 'drop') coverFrom(e.dataTransfer.files[0]);
    }));

    // Toolbar and inline images
    const wrap = (before, after = '', placeholder = '') => {
      const s = body.selectionStart, e = body.selectionEnd, sel = body.value.slice(s, e) || placeholder;
      body.setRangeText(before + sel + after, s, e, 'select');
      body.setSelectionRange(s + before.length, s + before.length + sel.length);
      body.focus(); markDirty(); counts();
    };
    const linePrefix = prefix => {
      const s = body.selectionStart, e = body.selectionEnd;
      const start = body.value.lastIndexOf('\n', s - 1) + 1;
      const block = body.value.slice(start, e);
      const out = block.split('\n').map((l, i) => (typeof prefix === 'function' ? prefix(i) : prefix) + l.replace(/^(#{1,4}\s|>\s|[-*]\s|\d+\.\s)/, '')).join('\n');
      body.setRangeText(out, start, e, 'end');
      body.focus(); markDirty(); counts();
    };
    const insertImage = async file => {
      if (!file) return;
      const at = body.selectionStart;
      const marker = `![Uploading ${file.name}…]()`;
      body.setRangeText(`\n${marker}\n`, at, body.selectionEnd, 'end');
      try {
        const url = await uploadImage(file);
        // The alt text is selected so the writer can type over it straight away
        const ALT = 'Describe this image', start = body.value.indexOf(marker);
        body.value = body.value.replace(marker, `![${ALT}](${url})`);
        if (start >= 0) { body.focus(); body.setSelectionRange(start + 2, start + 2 + ALT.length); }
        toast('Image added. Type a short description over the highlighted text.');
      } catch (ex) { body.value = body.value.replace(`\n${marker}\n`, '\n'); toast(ex.message || 'Upload failed.', 'error'); }
      markDirty(); counts();
    };
    main.querySelector('.ed-bar').addEventListener('click', async e => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.view) {
        view = b.dataset.view;
        main.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-selected', String(x === b)));
        body.hidden = view === 'preview';
        $('ePreview').hidden = view !== 'preview';
        if (view === 'preview') $('ePreview').innerHTML = (p.cover_url ? `<img src="${esc(p.cover_url)}" alt="${esc($('eCoverAlt').value)}">` : '') + `<h1 style="font:400 38px/1.15 var(--font-serif)">${esc($('eTitle').value || 'Untitled')}</h1>` + Markdown.render(body.value);
        return;
      }
      const md = b.dataset.md;
      if (md === 'h2') linePrefix('## ');
      else if (md === 'h3') linePrefix('### ');
      else if (md === 'bold') wrap('**', '**', 'bold text');
      else if (md === 'italic') wrap('*', '*', 'italic text');
      else if (md === 'quote') linePrefix('> ');
      else if (md === 'ul') linePrefix('- ');
      else if (md === 'ol') linePrefix(i => `${i + 1}. `);
      else if (md === 'link') {
        // [text](https://) with the address selected, ready to paste over
        wrap('[', '](https://)', 'link text');
        const end = body.selectionEnd + 2;
        body.setSelectionRange(end, end + 8);
      }
      else if (md === 'image') insertImage(await pickImage());
    });
    body.addEventListener('paste', e => { const f = [...(e.clipboardData?.files || [])].find(x => x.type.startsWith('image/')); if (f) { e.preventDefault(); insertImage(f); } });
    ['dragover', 'dragleave', 'drop'].forEach(ev => body.addEventListener(ev, e => {
      if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
      e.preventDefault();
      body.classList.toggle('drag', ev === 'dragover');
      if (ev === 'drop') insertImage([...e.dataTransfer.files].find(x => x.type.startsWith('image/')));
    }));
    body.addEventListener('keydown', e => { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } });

    // Save, publish, delete
    const collect = status => ({
      title: $('eTitle').value.trim(),
      slug: Markdown.slugify($('eSlug').value || $('eTitle').value),
      excerpt: $('eExcerpt').value.trim() || null,
      body: body.value,
      cover_url: p.cover_url || null,
      cover_alt: $('eCoverAlt').value.trim() || null,
      tags: $('eTags').value.split(',').map(t => t.trim()).filter(Boolean).slice(0, 10),
      seo_title: $('eSeoT').value.trim() || null,
      seo_description: $('eSeoD').value.trim() || null,
      status,
      author_name: me.name,
    });
    async function save(status = p.status) {
      const row = collect(status);
      if (row.title.length < 3) { toast('Give the post a title.', 'warning'); $('eTitle').focus(); return false; }
      if (!row.slug) { toast('Add a web address for the post.', 'warning'); $('eSlug').focus(); return false; }
      if (status === 'published' && Markdown.text(row.body).length < 80) { toast('Write a little more before publishing.', 'warning'); return false; }
      main.querySelector('.ed').classList.add('ed-busy');
      const q = p.id ? sb.from('blog_posts').update(row).eq('id', p.id).select().single() : sb.from('blog_posts').insert(row).select().single();
      const { data, error } = await q;
      main.querySelector('.ed').classList.remove('ed-busy');
      if (error) { toast(error.code === '23505' ? 'Another post already uses that web address. Change it and save again.' : 'Couldn’t save: ' + error.message, 'error'); return false; }
      Object.assign(p, data);
      const i = posts.findIndex(x => x.id === data.id);
      if (i >= 0) posts[i] = data; else posts.unshift(data);
      dirty = false;
      if (location.hash !== `#blog/${data.id}`) history.replaceState(null, '', `#blog/${data.id}`);
      blogEditor(data.id);
      return true;
    }
    $('eSave').addEventListener('click', async () => { if (await save()) toast(p.status === 'published' ? 'Saved. The live post is updated.' : 'Draft saved.'); });
    $('ePublish').addEventListener('click', async () => {
      const going = p.status === 'published' ? 'draft' : 'published';
      if (going === 'draft' && !confirm('Unpublish this post? It leaves the blog until you publish it again.')) return;
      if (await save(going)) toast(going === 'published' ? 'Published. It’s live on the blog.' : 'Unpublished. It’s a draft again.');
    });
    $('eDelete')?.addEventListener('click', async () => {
      if (!confirm('Delete this post for good? This can’t be undone.')) return;
      const { error } = await sb.from('blog_posts').delete().eq('id', p.id);
      if (error) return toast('Couldn’t delete: ' + error.message, 'error');
      posts = posts.filter(x => x.id !== p.id);
      dirty = false;
      toast('Post deleted.');
      location.hash = '#blog';
    });
  }

  // ---------- Actions on users and homes ----------
  main.addEventListener('click', async e => {
    const role = e.target.closest('[data-urole]');
    if (role) { userRole = role.dataset.urole; return usersTab(); }
    const ua = e.target.closest('[data-uact]'), pa = e.target.closest('[data-pact]');
    if (ua) {
      const uid = ua.closest('[data-uid]').dataset.uid, act = ua.dataset.uact;
      if (act === 'admin' && !confirm('Give this person full admin access, including the blog and every account?')) return;
      const r = act === 'verify' ? await sb.from('profiles').update({ verified: true }).eq('id', uid)
        : act === 'unverify' ? await sb.from('profiles').update({ verified: false }).eq('id', uid)
        : act === 'admin' ? await sb.from('admins').insert({ user_id: uid })
        : await sb.from('admins').delete().eq('user_id', uid);
      if (r.error) return toast('That didn’t work: ' + r.error.message, 'error');
      toast({ verify: 'Owner verified. Their listings show the badge.', unverify: 'Badge removed.', admin: 'Added to the admin team.', unadmin: 'Removed from the admin team.' }[act]);
      await loadAll(); return route();
    }
    if (pa) {
      const id = pa.closest('[data-id]').dataset.id, act = pa.dataset.pact;
      let r;
      if (act === 'remove') {
        const reason = prompt('Why is this home being removed? The owner sees this.', 'Reported as fake by visitors');
        if (reason === null) return;
        r = await sb.from('listings').update({ removed_at: new Date().toISOString(), removed_reason: reason.slice(0, 200) }).eq('id', id);
      } else if (act === 'restore') r = await sb.from('listings').update({ removed_at: null, removed_reason: null }).eq('id', id);
      else r = await sb.from('flags').delete().eq('listing_id', id);
      if (r.error) return toast('That didn’t work: ' + r.error.message, 'error');
      toast({ remove: 'Removed from StayOs.', restore: 'Restored.', dismiss: 'Flags dismissed.' }[act]);
      await loadAll(); return route();
    }
  });

  // ---------- Routing by hash: #overview, #users, #properties, #moderation, #blog, #blog/<id> ----------
  let here = '', skip = false;
  async function route() {
    if (skip) { skip = false; return; }
    const [tab, sub] = (location.hash.slice(1) || 'overview').split('/');
    // Leaving an editor with unsaved changes: ask, and stay put (edits intact) if they cancel
    if (dirty && location.hash !== here) {
      if (!confirm('Leave without saving your changes?')) { skip = true; location.hash = here; return; }
      dirty = false;
    }
    here = location.hash;
    document.querySelectorAll('.ad-nav [data-tab]').forEach(b => b.classList.toggle('on', b.dataset.tab === tab));
    window.scrollTo(0, 0);
    if (tab === 'users') usersTab();
    else if (tab === 'properties') propertiesTab();
    else if (tab === 'moderation') moderationTab();
    else if (tab === 'community') communityTab();
    else if (tab === 'blog') { if (!posts.length) await loadPosts(); sub ? blogEditor(sub) : blogList(); }
    else overview();
  }
  document.querySelector('.ad-nav').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) location.hash = '#' + b.dataset.tab; });
  addEventListener('hashchange', route);
  main.innerHTML = '<p class="ad-empty">Loading…</p>';
  await Promise.all([loadAll(), loadPosts()]);
  route();
});
