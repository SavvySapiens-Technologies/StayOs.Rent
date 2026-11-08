// Community map data, shared by the map, the renter and lister overviews and the admin console:
// - Rent pins: anyone signed in shares what they pay, so others see real rents nearby.
//   The public map only gets them blurred to about 100 m, never with a name.
// - To-Let boards: snap a board on the street; the phone's location is attached automatically.
// Load after auth.js and shared.js. Leaflet loads on demand where the page doesn't have it.
const Community = (() => {
  const sb = () => Auth.client;
  const CONFIGS = ['Room', '1 RK', '1 BHK', '2 BHK', '3 BHK', '4 BHK+'];
  const FURNISH = ['Fully furnished', 'Semi-furnished', 'Unfurnished'];
  const KINDS = ['Flat', 'Room', 'House', 'Shop or office', 'Not sure'];
  const CENTER = [12.9716, 77.5946];
  const inBlr = (lat, lng) => lat > 12.6 && lat < 13.4 && lng > 77.2 && lng < 78.0;
  const changed = () => dispatchEvent(new Event('stayos:community'));
  const ago = t => fmtAgo(new Date(t).getTime(), '').trim();
  const money = n => (n ? fmtRent(n) : '');
  const median = xs => { const s = xs.filter(Boolean).sort((a, b) => a - b); if (!s.length) return 0; const m = s.length >> 1; return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2); };
  const km = (a, b) => { const R = 6371, dLat = (b.lat - a.lat) * Math.PI / 180, dLng = (b.lng - a.lng) * Math.PI / 180; const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * Math.PI / 180) * Math.cos(b.lat * Math.PI / 180) * Math.sin(dLng / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(h)); };

  // ---------- Leaflet, only when a page needs a small map ----------
  let leafletReady = null;
  function ensureLeaflet() {
    if (window.L) return Promise.resolve();
    leafletReady ||= new Promise((ok, fail) => {
      const css = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.css' });
      const js = Object.assign(document.createElement('script'), { src: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.min.js', onload: ok, onerror: fail });
      document.head.append(css, js);
    });
    return leafletReady;
  }

  // ---------- Location ----------
  function locate({ timeout = 15000 } = {}) {
    return new Promise((ok, fail) => {
      if (!navigator.geolocation) return fail(new Error('This browser can’t share its location.'));
      navigator.geolocation.getCurrentPosition(
        p => ok({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.round(p.coords.accuracy || 0) }),
        e => fail(new Error(e.code === 1 ? 'Location is blocked for this site. Allow it in the browser, or drag the pin.' : 'Couldn’t find your location. Drag the pin to the spot.')),
        { enableHighAccuracy: true, timeout, maximumAge: 30000 });
    });
  }
  // Neighbourhood name for a point, from OpenStreetMap
  async function areaName(lat, lng) {
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=16&lat=${lat}&lon=${lng}`, { headers: { 'Accept-Language': 'en' } });
      const a = (await r.json()).address || {};
      return (a.suburb || a.neighbourhood || a.quarter || a.village || a.town || a.city_district || '').slice(0, 80);
    } catch { return ''; }
  }

  // ---------- Photos: shrink on the phone before upload ----------
  async function shrink(file, max = 1600) {
    const bmp = await createImageBitmap(file).catch(() => null);
    if (!bmp) return file;
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = Object.assign(document.createElement('canvas'), { width: Math.round(bmp.width * s), height: Math.round(bmp.height * s) });
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const blob = await new Promise(r => c.toBlob(r, 'image/webp', 0.78));
    return blob && blob.size < file.size ? blob : file;
  }

  // ---------- Reading ----------
  async function load(bounds) {
    if (!sb()) return { rent: [], tolet: [] };
    const { south, west, north, east } = bounds || { south: 12.6, west: 77.2, north: 13.4, east: 78.0 };
    const q = v => sb().from(v).select('*').gte('lat', south).lte('lat', north).gte('lng', west).lte('lng', east).order('created_at', { ascending: false }).limit(800);
    const [r, t] = await Promise.all([q('rent_pins_public'), q('tolet_boards_public')]);
    return { rent: r.data || [], tolet: t.data || [] };
  }
  async function latest({ tolet = 8, rent = 400 } = {}) {
    if (!sb()) return { rent: [], tolet: [] };
    const [r, t] = await Promise.all([
      sb().from('rent_pins_public').select('*').order('created_at', { ascending: false }).limit(rent),
      sb().from('tolet_boards_public').select('*').order('created_at', { ascending: false }).limit(tolet),
    ]);
    return { rent: r.data || [], tolet: t.data || [] };
  }
  async function mine() {
    if (!sb() || Auth.isGuest()) return { rent: [], tolet: [] };
    const me = Auth.current().id;
    const [r, t] = await Promise.all([
      sb().from('rent_pins').select('*').eq('user_id', me).order('created_at', { ascending: false }),
      sb().from('tolet_boards').select('*').eq('user_id', me).order('created_at', { ascending: false }),
    ]);
    return { rent: r.data || [], tolet: t.data || [] };
  }
  async function getOne(kind, id) {
    const { data } = await sb().from(kind === 'tolet' ? 'tolet_boards_public' : 'rent_pins_public').select('*').eq('id', id).maybeSingle();
    return data;
  }
  async function remove(kind, id) {
    const table = kind === 'tolet' ? 'tolet_boards' : 'rent_pins';
    if (kind === 'tolet') {
      const { data } = await sb().from(table).select('photo_url').eq('id', id).maybeSingle();
      const path = data?.photo_url?.split('/tolet-photos/')[1];
      if (path) await sb().storage.from('tolet-photos').remove([decodeURIComponent(path)]);
    }
    const { error } = await sb().from(table).delete().eq('id', id);
    if (error) throw error;
    changed();
  }
  // What people pay, by configuration, from a set of pins
  function medians(pins) {
    return CONFIGS.map(c => { const xs = pins.filter(p => p.config === c); return { config: c, n: xs.length, rent: median(xs.map(p => p.rent)), total: median(xs.map(p => p.rent + (p.maintenance || 0) + (p.bills || 0))) }; }).filter(r => r.n);
  }

  // ---------- Sheets ----------
  function sheet(html) {
    const el = document.createElement('div');
    el.className = 'cm-sheet';
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = `<div class="cm-card"><button type="button" class="cm-x" aria-label="Close">${icon('x', 18)}</button>${html}</div>`;
    document.body.append(el);
    requestAnimationFrame(() => el.classList.add('open'));
    const close = () => { el.classList.remove('open'); setTimeout(() => el.remove(), 260); removeEventListener('keydown', esc_); };
    const esc_ = e => { if (e.key === 'Escape') close(); };
    addEventListener('keydown', esc_);
    el.addEventListener('click', e => { if (e.target === el || e.target.closest('.cm-x')) close(); });
    hydrateIcons(el);
    return { el, close };
  }
  const chips = (name, list, checked) => `<div class="cm-chips">${list.map(v => `<label><input type="radio" name="${name}" value="${v}"${v === checked ? ' checked' : ''}><span>${v}</span></label>`).join('')}</div>`;

  // A small map with a draggable pin; returns a getter for the pin's position
  async function pickerMap(el, start, onMove) {
    await ensureLeaflet();
    const m = L.map(el, { zoomControl: false, attributionControl: false }).setView([start.lat, start.lng], start.exact ? 17 : 12);
    addTiles(m);
    const pin = L.marker([start.lat, start.lng], { draggable: true, autoPan: true }).addTo(m);
    pin.on('dragend', () => onMove?.(pin.getLatLng(), true));
    m.on('click', e => { pin.setLatLng(e.latlng); onMove?.(e.latlng, true); });
    setTimeout(() => m.invalidateSize(), 250);
    return { get: () => pin.getLatLng(), set: (ll, z) => { pin.setLatLng(ll); m.setView(ll, z || 17); } };
  }

  function needAccount() {
    if (!sb()) { showToast('This needs the live site.', 'warning'); return true; }
    if (Auth.isGuest()) { showToast('Sign in first. It keeps the map free of spam.', 'info'); setTimeout(() => Auth.promptSignIn(), 900); return true; }
    return false;
  }

  // ----- Share what you pay -----
  async function openRentForm(at) {
    if (needAccount()) return;
    const { el, close } = sheet(`
      <h3>Share what you <em>pay</em></h3>
      <p class="cm-sub">Help others see real rents nearby. Your pin shows on the map within about 100 m of your home, never with your name.</p>
      <form novalidate>
        <div class="cm-map" id="cmRentMap"></div>
        <p class="cm-loc" id="cmRentLoc">${icon('locate', 14)}<span>Finding your location… or tap the map where you live.</span></p>
        <div class="cm-field"><span>Home</span>${chips('config', CONFIGS, '2 BHK')}</div>
        <div class="cm-field"><span>Monthly rent (₹)</span><input type="number" name="rent" inputmode="numeric" min="1000" max="500000" placeholder="e.g. 28000" required></div>
        <div class="cm-row">
          <label class="cm-field"><span>Maintenance <i>(optional)</i></span><input type="number" name="maintenance" inputmode="numeric" min="0" max="100000" placeholder="₹ / month"></label>
          <label class="cm-field"><span>Bills <i>(power, water, Wi-Fi)</i></span><input type="number" name="bills" inputmode="numeric" min="0" max="100000" placeholder="₹ / month"></label>
          <label class="cm-field"><span>Deposit <i>(optional)</i></span><input type="number" name="deposit" inputmode="numeric" min="0" max="5000000" placeholder="₹"></label>
        </div>
        <div class="cm-field"><span>Furnishing <i>(optional)</i></span>${chips('furnishing', FURNISH, '')}</div>
        <p class="cm-err" hidden></p>
        <div class="cm-actions"><button class="btn btn-primary btn-lg" type="submit">${icon('pin')}Pin my rent</button></div>
      </form>`);
    const locLine = el.querySelector('#cmRentLoc');
    let exact = false;
    const start = at && inBlr(at.lat, at.lng) ? { ...at, exact: true } : { lat: CENTER[0], lng: CENTER[1] };
    const picker = await pickerMap(el.querySelector('#cmRentMap'), start, () => { exact = true; locLine.className = 'cm-loc ok'; locLine.lastElementChild.textContent = 'Pin placed. Drag it if it’s off.'; });
    if (start.exact) { exact = true; locLine.className = 'cm-loc ok'; locLine.lastElementChild.textContent = 'Pin placed where you were looking. Drag it onto your home.'; }
    else locate({ timeout: 10000 }).then(p => {
      if (!inBlr(p.lat, p.lng)) { locLine.lastElementChild.textContent = 'You seem to be outside Bengaluru. Tap the map where your home is.'; return; }
      if (exact) return;
      picker.set([p.lat, p.lng]); exact = true; locLine.className = 'cm-loc ok'; locLine.lastElementChild.textContent = 'Using your current location. Drag the pin if you’re not at home.';
    }).catch(e => { locLine.lastElementChild.textContent = e.message; });
    const form = el.querySelector('form'), err = el.querySelector('.cm-err');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const f = form.elements, n = k => (f[k].value ? Math.round(+f[k].value) : null);
      const fail = m => { err.textContent = m; err.hidden = false; };
      const { lat, lng } = picker.get();
      if (!exact) return fail('Tap the map where your home is.');
      if (!inBlr(lat, lng)) return fail('The pin needs to be in Bengaluru.');
      if (!(n('rent') >= 1000 && n('rent') <= 500000)) return fail('Enter your monthly rent, between ₹1,000 and ₹5,00,000.');
      const btn = form.querySelector('[type=submit]'); btn.disabled = true; err.hidden = true;
      const row = { lat, lng, rent: n('rent'), config: f.config.value, furnishing: f.furnishing.value || null, maintenance: n('maintenance'), bills: n('bills'), deposit: n('deposit'), area: await areaName(lat, lng) };
      const { error } = await sb().from('rent_pins').insert(row);
      btn.disabled = false;
      if (error) return fail(/daily_limit/.test(error.message) ? 'You’ve shared 5 rents today. Try again tomorrow.' : 'Couldn’t save it. ' + error.message);
      close(); showToast('Thanks! Your rent is on the map.'); (typeof Analytics !== 'undefined' ? Analytics : { track() {} }).track('rent_pin_added', { config: row.config }); changed();
    });
  }

  // ----- Spotted a To-Let board -----
  // Opens the camera on phones (file picker on computers); the location is read at the same moment
  function openToLet() {
    if (needAccount()) return;
    const input = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
    input.setAttribute('capture', 'environment');
    const where = locate({ timeout: 20000 }).catch(e => ({ error: e.message }));
    input.addEventListener('change', () => { if (input.files[0]) toLetForm(input.files[0], where); });
    input.click();
  }
  async function toLetForm(file, where) {
    const preview = URL.createObjectURL(file);
    const { el, close } = sheet(`
      <h3>Spotted a <em>To-Let</em></h3>
      <p class="cm-sub">Pinned where you’re standing, so anyone can walk straight to it.</p>
      <form novalidate>
        <div class="cm-photo"><img src="${preview}" alt="Your photo of the To-Let board"><button type="button" class="btn btn-sm" data-retake>${icon('camera')}Retake</button></div>
        <div class="cm-map" id="cmTlMap"></div>
        <p class="cm-loc" id="cmTlLoc">${icon('locate', 14)}<span>Getting your location…</span></p>
        <div class="cm-field"><span>What’s it for?</span>${chips('kind', KINDS, 'Not sure')}</div>
        <label class="cm-field"><span>Note <i>(optional)</i></span><textarea name="note" maxlength="200" placeholder="e.g. 2 BHK, 3rd floor, board on the gate"></textarea></label>
        <p class="cm-note">Phone numbers on the board show in the photo. Please don’t add anyone’s number by hand.</p>
        <p class="cm-err" hidden></p>
        <div class="cm-actions"><button class="btn btn-primary btn-lg" type="submit">${icon('send')}Post To-Let</button></div>
      </form>`);
    el.querySelector('[data-retake]').addEventListener('click', () => { close(); openToLet(); });
    const locLine = el.querySelector('#cmTlLoc');
    let pos = null, accuracy = null;
    const picker = await pickerMap(el.querySelector('#cmTlMap'), { lat: CENTER[0], lng: CENTER[1] }, ll => { pos = ll; locLine.className = 'cm-loc ok'; locLine.lastElementChild.textContent = 'Pin moved by hand.'; });
    where.then(p => {
      if (p.error) { locLine.lastElementChild.textContent = p.error; return; }
      if (!inBlr(p.lat, p.lng)) { locLine.lastElementChild.textContent = 'You seem to be outside Bengaluru. Drag the pin to the board.'; return; }
      if (pos) return;
      pos = { lat: p.lat, lng: p.lng }; accuracy = p.accuracy;
      picker.set([p.lat, p.lng], 18);
      locLine.className = 'cm-loc ok';
      locLine.lastElementChild.textContent = `Located${p.accuracy ? ` within ${p.accuracy} m` : ''}. Drag the pin if the board is across the road.`;
    });
    const form = el.querySelector('form'), err = el.querySelector('.cm-err');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const fail = m => { err.textContent = m; err.hidden = false; };
      const ll = pos || null;
      if (!ll) return fail('Waiting for your location. Or drag the pin to where the board is.');
      if (!inBlr(ll.lat, ll.lng)) return fail('The board needs to be in Bengaluru.');
      const btn = form.querySelector('[type=submit]'); btn.disabled = true; btn.textContent = 'Posting…'; err.hidden = true;
      try {
        const me = (await sb().auth.getUser()).data.user.id;
        const blob = await shrink(file);
        const ext = blob.type === 'image/webp' ? 'webp' : blob.type === 'image/png' ? 'png' : 'jpg';
        const path = `${me}/${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${ext}`;
        const up = await sb().storage.from('tolet-photos').upload(path, blob, { contentType: blob.type || 'image/jpeg', cacheControl: '31536000' });
        if (up.error) throw up.error;
        const photo_url = sb().storage.from('tolet-photos').getPublicUrl(path).data.publicUrl;
        const f = form.elements;
        const { error } = await sb().from('tolet_boards').insert({ lat: ll.lat, lng: ll.lng, accuracy, photo_url, kind: f.kind.value, note: f.note.value.trim() || null, area: await areaName(ll.lat, ll.lng) });
        if (error) { await sb().storage.from('tolet-photos').remove([path]); throw error; }
        close(); URL.revokeObjectURL(preview); showToast('Posted! The To-Let is on the map.'); (typeof Analytics !== 'undefined' ? Analytics : { track() {} }).track('tolet_added', { kind: f.kind.value }); changed();
      } catch (ex) {
        btn.disabled = false; btn.innerHTML = `${icon('send')}Post To-Let`;
        fail(/daily_limit/.test(ex.message || '') ? 'You’ve posted 30 To-Let boards today. Thank you! Try again tomorrow.' : 'Couldn’t post it. ' + (ex.message || 'Try again.'));
      }
    });
  }

  // ---------- Popups and markers ----------
  function rentPopup(p, nearby = []) {
    const same = nearby.filter(q => q.config === p.config && km(p, q) <= 1.5);
    const med = same.length >= 3 ? `<p class="med">${p.config} within 1.5 km: typically <b>${fmtRent(median(same.map(q => q.rent)))}</b> (${same.length} people)</p>` : '';
    const rows = [['Maintenance', money(p.maintenance)], ['Bills', money(p.bills)], ['Deposit', money(p.deposit)], ['Furnishing', p.furnishing || '']].filter(r => r[1]);
    return `<div class="cm-pop"><div class="k">Someone pays${p.area ? ` · ${esc(p.area)}` : ''}</div>
      <div class="v">${fmtRent(p.rent)} <small>/ month · ${esc(p.config)}</small></div>
      ${rows.length ? `<ul>${rows.map(([k, v]) => `<li><span>${k}</span><b>${esc(v)}</b></li>`).join('')}</ul>` : ''}
      ${med}<div class="muted">Shared ${esc(ago(p.created_at))} · location blurred for privacy</div></div>`;
  }
  function toletPopup(t) {
    return `<div class="cm-pop"><div class="k">To-Let · ${esc(t.kind)}${t.area ? ` · ${esc(t.area)}` : ''}</div>
      <img src="${esc(t.photo_url)}" alt="Photo of a To-Let board" data-cm-zoom loading="lazy">
      ${t.note ? `<div>${esc(t.note)}</div>` : ''}
      <div class="muted">Spotted ${esc(ago(t.created_at))}</div>
      <div class="acts"><a href="https://www.google.com/maps/dir/?api=1&destination=${t.lat},${t.lng}" target="_blank" rel="noopener">${icon('map', 13)}Directions</a></div></div>`;
  }
  // Tap a photo in a popup to see it full screen
  document.addEventListener('click', e => {
    const img = e.target.closest('[data-cm-zoom]');
    if (!img) return;
    const lb = Object.assign(document.createElement('div'), { className: 'cm-lightbox' });
    lb.innerHTML = `<img src="${esc(img.src)}" alt="${esc(img.alt)}">`;
    lb.addEventListener('click', () => lb.remove());
    document.body.append(lb);
  });

  // Layers on a Leaflet map, refreshed as the map moves and whenever someone adds a pin
  function attach(map, { container, show = { rent: true, tolet: true } } = {}) {
    const rentLayer = L.layerGroup(), toletLayer = L.layerGroup();
    if (show.rent) rentLayer.addTo(map);
    if (show.tolet) toletLayer.addTo(map);
    let data = { rent: [], tolet: [] }, timer;
    const rentIcon = p => L.divIcon({ className: '', html: `<span class="cm-rent-pin">${fmtRentShort(p.rent)}</span>`, iconSize: [0, 0] });
    const toletIcon = L.divIcon({ className: '', html: '<span class="cm-tolet-pin"><b>TO LET</b><i></i></span>', iconSize: [0, 0] });
    async function refresh() {
      const b = map.getBounds().pad(0.25);
      data = await load({ south: b.getSouth(), west: b.getWest(), north: b.getNorth(), east: b.getEast() });
      rentLayer.clearLayers(); toletLayer.clearLayers();
      data.rent.forEach(p => L.marker([p.lat, p.lng], { icon: rentIcon(p), zIndexOffset: -800, keyboard: false })
        .bindPopup(() => rentPopup(p, data.rent), { maxWidth: 270 }).addTo(rentLayer));
      data.tolet.forEach(t => L.marker([t.lat, t.lng], { icon: toletIcon, zIndexOffset: 400, title: 'To-Let board' })
        .bindPopup(() => toletPopup(t), { maxWidth: 270 }).addTo(toletLayer));
    }
    const schedule = () => { clearTimeout(timer); timer = setTimeout(refresh, 350); };
    map.on('moveend', schedule);
    addEventListener('stayos:community', schedule);
    map.whenReady(refresh);
    if (container) {
      const ctrl = document.createElement('div');
      ctrl.className = 'cm-ctrl';
      ctrl.innerHTML = `
        <div class="cm-add"><button type="button" data-cm="rent">${icon('rupee', 14)}Share my rent</button><button type="button" class="tl" data-cm="tolet">${icon('camera', 14)}Spotted a To-Let</button></div>
        <div class="cm-layers" role="group" aria-label="Show on the map">
          <label><input type="checkbox" data-layer="rent"${show.rent ? ' checked' : ''}>What people pay</label>
          <label><input type="checkbox" data-layer="tolet"${show.tolet ? ' checked' : ''}>To-Let boards</label>
        </div>`;
      container.append(ctrl);
      hydrateIcons(ctrl);
      L.DomEvent.disableClickPropagation(ctrl); L.DomEvent.disableScrollPropagation(ctrl);
      ctrl.addEventListener('click', e => {
        const b = e.target.closest('[data-cm]');
        if (b?.dataset.cm === 'rent') openRentForm(map.getZoom() >= 15 ? map.getCenter() : null);
        else if (b?.dataset.cm === 'tolet') openToLet();
      });
      ctrl.addEventListener('change', e => {
        const k = e.target.dataset.layer, layer = k === 'rent' ? rentLayer : toletLayer;
        e.target.checked ? layer.addTo(map) : layer.remove();
      });
    }
    // Open one pin from a link (?tolet=<id> or ?rentpin=<id>)
    async function focus(kind, id) {
      const p = await getOne(kind, id);
      if (!p) return showToast('That pin isn’t on the map any more.', 'info');
      (kind === 'tolet' ? toletLayer : rentLayer).addTo(map);
      map.setView([p.lat, p.lng], 17);
      L.popup({ maxWidth: 270 }).setLatLng([p.lat, p.lng]).setContent(kind === 'tolet' ? toletPopup(p) : rentPopup(p, data.rent)).openOn(map);
    }
    return { refresh, focus, data: () => data };
  }

  // ---------- The section on the renter and lister overviews ----------
  let cache = null, cacheAt = 0;
  async function section(box, { role = 'tenant' } = {}) {
    if (!box) return;
    if (!cache || Date.now() - cacheAt > 60000) {
      const [l, m] = await Promise.all([latest({ tolet: 8, rent: 500 }), mine()]);
      cache = { ...l, mine: m }; cacheAt = Date.now();
    }
    const { tolet, rent, mine: my } = cache;
    const meds = medians(rent);
    const cta = `<div class="cm-cta">
        <button type="button" class="btn ${role === 'landlord' ? 'btn-primary' : ''}" data-cm="tolet">${icon('camera')}Spotted a To-Let? Post it</button>
        <button type="button" class="btn ${role === 'landlord' ? '' : 'btn-primary'}" data-cm="rent">${icon('rupee')}Share what I pay</button></div>`;
    const boards = tolet.length
      ? `<div class="cm-grid">${tolet.map(t => `<a class="cm-board" href="/dashboard?mode=search&tolet=${encodeURIComponent(t.id)}"><img src="${esc(t.photo_url)}" alt="To-Let board${t.area ? ' in ' + esc(t.area) : ''}" loading="lazy"><b>${esc(t.area || 'Bengaluru')}</b><small>${esc(t.kind)} · ${esc(ago(t.created_at))}</small></a>`).join('')}</div>`
      : `<p class="vw-empty">No boards posted yet. Seen one on your street? Snap it and it goes on the map with its location.</p>`;
    const table = meds.length
      ? `<table class="cm-medians"><thead><tr><th>Home</th><th class="num">Typical rent</th><th class="num">With maintenance & bills</th><th class="num">People</th></tr></thead><tbody>${meds.map(r => `<tr><td>${r.config}</td><td class="num">${fmtRent(r.rent)}</td><td class="num">${fmtRent(r.total)}</td><td class="num">${r.n}</td></tr>`).join('')}</tbody></table>`
      : `<p class="vw-empty">No rents shared yet. Add yours and help the next person negotiate.</p>`;
    const posts = [...my.tolet.map(t => ({ ...t, type: 'tolet' })), ...my.rent.map(p => ({ ...p, type: 'rent' }))].sort((a, b) => b.created_at.localeCompare(a.created_at));
    const mineHtml = posts.length ? `<section class="vw-sec"><div class="vw-sec-h"><h2>Your <em>posts</em></h2></div><div class="vw-panel">${posts.map(p => `
        <div class="vw-row"><span class="vw-ph">${p.type === 'tolet' ? `<img src="${esc(p.photo_url)}" alt="">` : ''}</span>
          <span><b>${p.type === 'tolet' ? `To-Let · ${esc(p.area || 'Bengaluru')}` : `${fmtRent(p.rent)} · ${esc(p.config)}`}</b><small>${p.type === 'tolet' ? `${esc(p.kind)} board you spotted` : `Rent you shared${p.area ? ' · ' + esc(p.area) : ''}`} · ${esc(ago(p.created_at))}${p.removed_at ? ` · Removed by moderators${p.removed_reason ? ': ' + esc(p.removed_reason) : ''}` : ''}</small></span>
          <span class="acts"><a class="btn btn-sm" href="/dashboard?mode=search&${p.type === 'tolet' ? 'tolet' : 'rentpin'}=${encodeURIComponent(p.id)}">Map</a><button type="button" class="btn btn-sm btn-red" data-cm-del="${p.type}:${p.id}">Delete</button></span></div>`).join('')}</div></section>` : '';
    const boardsSec = `<section class="vw-sec"><div class="vw-sec-h"><h2>To-Let <em>boards</em></h2><a class="text-link" href="/dashboard?mode=search">On the map →</a></div><div class="vw-panel">${boards}</div></section>`;
    const rentsSec = `<section class="vw-sec"><div class="vw-sec-h"><h2>What people <em>pay</em></h2><span class="muted" style="font-size:12px">${rent.length ? `${rent.length} rents shared` : ''}</span></div><div class="vw-panel">${table}</div></section>`;
    box.innerHTML = `<section class="vw-sec"><div class="vw-sec-h"><h2>${role === 'landlord' ? 'Help the <em>neighbourhood</em>' : 'Spot it, <em>share it</em>'}</h2></div><div class="vw-panel">${cta}</div></section>`
      + (role === 'landlord' ? rentsSec + boardsSec : boardsSec + rentsSec) + mineHtml;
    hydrateIcons(box);
    if (!box.dataset.wired) {
      box.dataset.wired = '1';
      box.addEventListener('click', async e => {
        const b = e.target.closest('[data-cm]'), del = e.target.closest('[data-cm-del]');
        if (b) b.dataset.cm === 'rent' ? openRentForm() : openToLet();
        if (del && confirm('Delete this post? It comes off the map for everyone.')) {
          const [k, id] = del.dataset.cmDel.split(':');
          try { await remove(k, id); showToast('Deleted.', 'info'); } catch (ex) { showToast('Couldn’t delete it. ' + ex.message, 'error'); }
        }
      });
    }
    shown = { box, role };
  }
  // One listener for whichever section is on screen: redraw it after anyone adds or deletes
  let shown = null;
  addEventListener('stayos:community', () => { cache = null; if (shown?.box.isConnected) section(shown.box, { role: shown.role }); });

  return { CONFIGS, openRentForm, openToLet, load, latest, mine, remove, medians, attach, section, rentPopup, toletPopup, ago, ensureLeaflet };
})();
