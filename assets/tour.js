/* StayOs · the property-tour layer for the front page (see tour.css). */
(() => {
  const root = document.documentElement;
  const MOVE = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  root.classList.add('tour');
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];

  // ---------- Reveals: each room is "entered" as it scrolls in ----------
  // Clipped headlines have no visible area until revealed, so they are watched through their container.
  const waiting = new Map();
  const io = 'IntersectionObserver' in window && MOVE ? new IntersectionObserver(es => es.forEach(e => {
    if (!e.isIntersecting) return;
    (waiting.get(e.target) || []).forEach(el => {
      el.classList.add('in');
      if (el.classList.contains('fp-stat')) count(el);
    });
    waiting.delete(e.target);
    io.unobserve(e.target);
  }), { rootMargin: '0px 0px -12% 0px', threshold: .01 }) : null;
  const tag = (el, i = 0) => {
    if (!io || !el || el.classList.contains('tv')) return;
    el.classList.add('tv');
    el.style.setProperty('--i', i);
    const watch = el.matches('.h2') ? el.parentElement : el;
    if (!waiting.has(watch)) { waiting.set(watch, []); io.observe(watch); }
    waiting.get(watch).push(el);
  };
  const groups = [
    ['.fp-sec .kick, .fp-mapband .kick', false],
    ['.fp-sec .h2, .fp-mapband .h2', false],
    ['.fp-sec .lede, .fp-mapband .lede', false],
    ['.fp-stats .fp-stat', true],
    ['.ft-sec .ft, #features .ft, #how .hw-side', true],
    ['.fp-slip .cheque', false],
    ['.fp-mapband .key li, .fp-mapband .map-frame', true],
    ['.fp-faq .fq-list > *', true],
    ['#neighbourhoods .wrap > *:not(.head), #moving-out .wrap > *:not(.head), .fp-alert, .fp-spot', true],
    ['.grid-foot, .fp-foot .wrap > *', true],
  ];
  if (io) groups.forEach(([sel, stagger]) => {
    const byParent = new Map();
    $$(sel).forEach(el => {
      if (el.closest('.fp-hero')) return;
      const k = el.parentElement; const n = byParent.get(k) || 0;
      byParent.set(k, n + 1);
      tag(el, stagger ? Math.min(n, 6) : 0);
    });
  });

  // ---------- Listing cards: flip in, then tilt under the cursor ----------
  const grid = $('#grid');
  const canHover = matchMedia('(hover: hover) and (pointer: fine)').matches;
  const prepCards = () => {
    let i = 0;
    $$('.rn', grid).forEach(card => {
      if (!card.querySelector('.tour-glare')) card.insertAdjacentHTML('beforeend', '<i class="tour-glare" aria-hidden="true"></i>');
      if (!card.classList.contains('tv')) tag(card, Math.min(i++, 5));
    });
  };
  if (grid) {
    prepCards();
    new MutationObserver(prepCards).observe(grid, { childList: true });
    if (MOVE && canHover) {
      grid.addEventListener('pointermove', e => {
        const card = e.target.closest('.rn'); if (!card) return;
        const r = card.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
        card.classList.add('tilt');
        card.style.setProperty('--ax', (-y).toFixed(3));
        card.style.setProperty('--ay', x.toFixed(3));
        card.style.setProperty('--ang', (Math.hypot(x, y) * 14).toFixed(2) + 'deg');
        card.style.setProperty('--mx', ((x + .5) * 100).toFixed(1) + '%');
        card.style.setProperty('--my', ((y + .5) * 100).toFixed(1) + '%');
      });
      grid.addEventListener('pointerout', e => {
        const card = e.target.closest('.rn');
        if (card && !card.contains(e.relatedTarget)) { card.classList.remove('tilt'); card.style.removeProperty('--ang'); }
      });
    }
  }
  $$('.lead-strip > *').forEach((el, i) => el.style.setProperty('--i', Math.min(i, 6)));

  // ---------- Counters ----------
  function count(stat) {
    const b = $('.md b', stat); if (!b) return;
    const end = parseInt(b.textContent.replace(/\D/g, ''), 10);
    if (!end || /₹/.test(b.textContent)) return;
    const t0 = performance.now(), dur = 900 + end * 15;
    const step = t => { const k = Math.min(1, (t - t0) / dur); b.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  // ---------- Scroll-linked: doorway wipes and drifting notes ----------
  const hero = $('.fp-hero');
  const wipes = $$('.fp-mapband');
  let ticking = false;
  const frame = () => {
    ticking = false;
    const vh = innerHeight;
    wipes.forEach(el => {
      const top = el.getBoundingClientRect().top;
      const p = Math.max(0, Math.min(1, (vh - top) / (vh * .75)));
      el.style.setProperty('--p', p.toFixed(3));
    });
    if (hero && scrollY < vh * 1.5) hero.style.setProperty('--sy', Math.round(scrollY));
    pill && pill.update();
  };
  const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(frame); } };

  // ---------- The tour guide: stop-by-stop, like a property tour ----------
  const STOPS = [
    ['.fp-hero', 'Entrance'], ['#tour', 'The tour'], ['#homes', 'The homes'], ['#map', 'The map'], ['.fp-slip', 'The rent slip'],
    ['#features', 'Tools'], ['#how', 'How it works'], ['#moving-out', 'Moving out'], ['#neighbourhoods', 'Neighbourhoods'], ['#faq', 'Questions'],
  ].map(([s, name]) => ({ el: $(s), name })).filter(s => s.el);
  const PIN = '<svg class="tp-pin" viewBox="6 6 108 158" aria-hidden="true"><path d="M10 60 A50 50 0 0 1 110 60 V110 C110 121 105 128 97 134 L66 157 Q60 161 54 157 L23 134 C15 128 10 121 10 110 Z" fill="#DEF46E"/><path d="M45 122 V88 A15 15 0 0 1 75 88 V122 Z" fill="#0B3D2A"/></svg>';
  const pill = STOPS.length > 2 ? (() => {
    const nav = document.createElement('nav');
    nav.className = 'tour-pill';
    nav.setAttribute('aria-label', 'Page tour');
    nav.innerHTML = `<button type="button" data-go="-1" aria-label="Previous stop"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg></button>
      <div class="tp-mid"><span class="tp-label" aria-live="polite"><small></small><span></span></span><div class="tp-street">${STOPS.map((s, i) => `<button type="button" class="tp-stop" data-stop="${i}" style="left:${(i / (STOPS.length - 1)) * 100}%" aria-label="Go to ${s.name}"></button>`).join('')}${PIN}</div></div>
      <button type="button" data-go="1" aria-label="Next stop"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg></button>`;
    document.body.appendChild(nav);
    const small = $('small', nav), name = $('.tp-label > span', nav), pin = $('.tp-pin', nav), dots = $$('.tp-stop', nav);
    const prev = $('[data-go="-1"]', nav), next = $('[data-go="1"]', nav);
    let cur = -1;
    const tops = () => STOPS.map(s => s.el.getBoundingClientRect().top + scrollY);
    const go = i => {
      i = Math.max(0, Math.min(STOPS.length - 1, i));
      const y = tops()[i] - 70;
      scrollTo({ top: Math.max(0, y), behavior: MOVE ? 'smooth' : 'auto' });
    };
    nav.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.stop) go(+b.dataset.stop);
      else go(cur + +b.dataset.go);
    });
    return {
      update() {
        const t = tops(), y = scrollY + innerHeight * .35;
        let i = 0; while (i < t.length - 1 && y >= t[i + 1]) i++;
        const seg = i < t.length - 1 ? Math.max(0, Math.min(1, (y - t[i]) / (t[i + 1] - t[i]))) : 0;
        pin.style.left = ((i + seg) / (STOPS.length - 1) * 100).toFixed(2) + '%';
        dots.forEach((d, k) => d.classList.toggle('done', k <= i));
        if (i !== cur) {
          cur = i;
          small.textContent = `Stop ${i + 1} of ${STOPS.length}`;
          name.textContent = STOPS[i].name;
          prev.disabled = i === 0; next.disabled = i === STOPS.length - 1;
        }
        const foot = $('.fp-foot');
        const nearFoot = foot && foot.getBoundingClientRect().top < innerHeight * .8;
        const hunt = $('#tour'), hr = hunt && hunt.getBoundingClientRect();
        const inTour = hr && hr.top < innerHeight * .5 && hr.bottom > innerHeight * .5;
        nav.classList.toggle('on', scrollY > innerHeight * .55 && !nearFoot && !inTour);
      },
    };
  })() : null;


  // ---------- The map tour: scroll from area to area while the map stays put ----------
  const band = $('#map'), jump = $('#mapJump'), copy = $('#map .copy');
  if (band && jump && copy && MOVE && matchMedia('(min-width: 900px)').matches) {
    let built = false;
    const build = () => {
      if (built) return;
      const btns = $$('[data-area]', jump).filter(b => b.dataset.area);
      if (btns.length < 2) return;
      built = true;
      const picks = btns.slice(0, 4);
      const list = document.createElement('ol');
      list.className = 'map-steps';
      list.setAttribute('aria-label', 'A short tour of the map');
      list.innerHTML = picks.map((b, i) => {
        const n = (b.textContent.match(/(\d+)\s*$/) || [])[1];
        const name = b.dataset.area;
        return `<li data-area="${name.replace(/"/g, '&quot;')}"><span class="ms-k">Map tour · stop ${i + 1} of ${picks.length}</span><span class="ms-n">${name.replace(/</g, '&lt;')}</span><p class="ms-s">${n ? `${n} ${n === '1' ? 'home' : 'homes'} pinned here right now.` : 'Homes pinned here right now.'} Pick a pin on the full map to see the nearest hospital, medical store and more, by road.</p></li>`;
      }).join('') + `<li data-area=""><span class="ms-k">Map tour · and the rest</span><span class="ms-n">All of Bengaluru</span><p class="ms-s">Every home on one map, each pinned to its own street.</p></li>`;
      copy.appendChild(list);
      band.classList.add('map-tour');
      const frameEl = $('#mapFrame');
      if (frameEl) (frameEl.parentElement.matches('.wrap') ? frameEl : frameEl.parentElement).classList.add('map-stick');
      let active = null;
      const pick = li => {
        if (li === active) return;
        active = li;
        $$('li', list).forEach(x => x.classList.toggle('on', x === li));
        const b = $$('[data-area]', jump).find(x => x.dataset.area === li.dataset.area);
        if (b) b.click();
      };
      const sio = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) pick(e.target); }), { rootMargin: '-45% 0px -45% 0px' });
      $$('li', list).forEach(li => sio.observe(li));
    };
    build();
    new MutationObserver(build).observe(jump, { childList: true });
  }

  // ---------- The pin cursor ----------
  if (MOVE && canHover) {
    const cur = document.createElement('div');
    cur.className = 'tour-cursor';
    cur.setAttribute('aria-hidden', 'true');
    cur.innerHTML = '<span class="tc-ring"></span><span class="tc-label"></span>' + PIN.replace('class="tp-pin"', 'class="tc-pin"');
    document.body.appendChild(cur);
    const label = $('.tc-label', cur);
    let mx = -100, my = -100, cx = -100, cy = -100, raf = 0;
    const tick = () => {
      cx += (mx - cx) * .22; cy += (my - cy) * .22;
      cur.style.transform = `translate3d(${cx.toFixed(1)}px,${cy.toFixed(1)}px,0)`;
      raf = Math.abs(mx - cx) + Math.abs(my - cy) > .3 ? requestAnimationFrame(tick) : 0;
    };
    addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      mx = e.clientX; my = e.clientY;
      cur.classList.add('on');
      const t = e.target instanceof Element ? e.target : null;
      const card = t && t.closest('.rn, .lead-strip > *');
      const link = t && t.closest('a, button, input, select, textarea, label, [role="button"]');
      const onMap = t && t.closest('#lmap');
      cur.classList.toggle('big', !!card || !!onMap);
      label.textContent = card ? 'View' : onMap ? 'Explore' : '';
      cur.classList.toggle('link', !card && !onMap && !!link);
      cur.classList.toggle('dark', !!(t && t.closest('.fp-mapband, .fp-foot, .hunt-hud, .tour-pill')));
      if (!raf) raf = requestAnimationFrame(tick);
    }, { passive: true });
    document.addEventListener('pointerleave', () => cur.classList.remove('on'));
    // buttons lean towards the pointer, a little
    $$('.pk').forEach(btn => {
      btn.addEventListener('pointermove', e => {
        const r = btn.getBoundingClientRect();
        btn.style.translate = `${((e.clientX - r.left) / r.width - .5) * 8}px ${((e.clientY - r.top) / r.height - .5) * 6}px`;
      });
      btn.addEventListener('pointerleave', () => { btn.style.translate = ''; });
    });
  }

  // the floating navbar firms up once the page moves
  const head = $('.fp-head');
  const headState = () => head && head.classList.toggle('is-scrolled', scrollY > 24);
  addEventListener('scroll', headState, { passive: true }); headState();
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  frame();
})();
