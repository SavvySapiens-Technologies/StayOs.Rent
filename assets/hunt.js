/* StayOs · The hunt: a scroll-driven property tour on the front page.
   One number, p (0 → 1), says how far through the tour you are; render(p) draws every frame from it. */
(() => {
  const sec = document.getElementById('tour');
  if (!sec) return;
  const MOVE = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const $ = s => sec.querySelector(s), $$ = s => [...sec.querySelectorAll(s)];
  const stage = $('.hunt-stage'), world = $('.hunt-world'), layers = $$('.hz');
  const depth = layers.map(l => parseFloat(l.dataset.d || '1'));
  const cityLayer = $('.hz-city'), citySvg = $('.hc-svg');
  citySvg.setAttribute('preserveAspectRatio', 'none');
  let CB = null; // how the city drawing maps onto its layer, so it can be zoomed as vectors (sharp at any zoom)
  const door = $('#huntDoor'), pin = $('#huntPin'), tag = $('#huntTag'), ring = $('.hp-ring');
  const room = $('.hunt-room'), rsvg = $('.hr-svg'), spots = $$('.hr-svg .hs');
  const doorBox = $('.hunt-door'), frame = $('.hunt-frame'), deal = $('.hunt-deal');
  const caps = $$('.hc'), hudN = $('.hh-n b'), hud = $('.hunt-hud'), auto = $('.hs-auto');
  $$('.hd-chips li').forEach((li, i) => li.style.setProperty('--i', i));

  // windows light up in a fixed shuffled order (seeded, so it is the same every visit)
  const wins = $$('.hc-svg .w');
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = wins.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [wins[i], wins[j]] = [wins[j], wins[i]]; }
  const pinY0 = parseFloat(/translate\(800 ([-\d.]+)\)/.exec(pin.getAttribute('transform'))[1]);

  const cl = v => Math.max(0, Math.min(1, v));
  const seg = (p, a, b) => cl((p - a) / (b - a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const eio = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  const eout = t => 1 - Math.pow(1 - t, 3);
  const bounce = t => { const n = 7.5625, d = 2.75; if (t < 1 / d) return n * t * t; if (t < 2 / d) return n * (t -= 1.5 / d) * t + .75; if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + .9375; return n * (t -= 2.625 / d) * t + .984375; };

  let W = 0, H = 0, F = { x: 0, y: 0 }, D0 = null, DF = null, Smax = 8, card = null, panel = null;
  function measure() {
    layers.forEach(l => { l.style.transform = 'none'; });
    citySvg.setAttribute('viewBox', '0 0 1600 640');
    citySvg.setAttribute('preserveAspectRatio', 'xMidYMax slice');
    W = stage.clientWidth; H = stage.clientHeight;
    const sr = stage.getBoundingClientRect(), dr = door.getBoundingClientRect();
    D0 = { x: dr.left - sr.left, y: dr.top - sr.top, w: dr.width, h: dr.height };
    F = { x: D0.x + D0.w / 2, y: D0.y + D0.h / 2 };
    Smax = (H * .74) / D0.h;
    DF = { w: D0.w * Smax, h: D0.h * Smax }; DF.x = F.x - DF.w / 2; DF.y = F.y - DF.h / 2;
    // the city: work out the slice mapping, then take over the viewBox ourselves
    {
      const lr = cityLayer.getBoundingClientRect(), lw = lr.width, lh = lr.height;
      const k = Math.max(lw / 1600, lh / 640), x0 = (lw - 1600 * k) / 2, y0 = lh - 640 * k;
      const fx = F.x - (lr.left - sr.left), fy = F.y - (lr.top - sr.top);
      CB = { lw, lh, k, ux: (fx - x0) / k, uy: (fy - y0) / k, fx, fy };
      citySvg.setAttribute('preserveAspectRatio', 'none');
    }
    // each layer scales about the door, measured in that layer's own box
    layers.forEach(l => { const r = l.getBoundingClientRect(); l.style.transformOrigin = `${(F.x - (r.left - sr.left)).toFixed(1)}px ${(F.y - (r.top - sr.top)).toFixed(1)}px`; });
    Object.entries({ '--dx': DF.x, '--dy': DF.y, '--dw': DF.w, '--dh': DF.h }).forEach(([k, v]) => doorBox.style.setProperty(k, v + 'px'));
    const wide = W / H > 1.05;
    if (wide) {
      const cw = Math.min(W * .5, H * .7 * 1.42);
      card = { x: W * .06, y: (H - cw / 1.42) / 2 + H * .03, w: cw, h: cw / 1.42 };
      const px = card.x + card.w + Math.max(32, W * .045);
      panel = { x: px, y: card.y + 10, w: Math.min(520, W - px - W * .05) };
    } else {
      const cw = W * .88;
      card = { x: W * .06, y: H * .1, w: cw, h: Math.min(cw / 1.2, H * .36) };
      panel = { x: W * .06, y: card.y + card.h + 30, w: cw };
    }
    Object.entries({ '--cx': card.x, '--cy': card.y, '--cw': card.w, '--ch': card.h }).forEach(([k, v]) => frame.style.setProperty(k, v + 'px'));
    Object.entries({ '--px': panel.x, '--py': panel.y, '--pw': panel.w }).forEach(([k, v]) => deal.style.setProperty(k, v + 'px'));
  }

  let lit = 0, lastStep = 0;
  function render(p) {
    // 1 · the camera drifts in over the street, then flies to the door
    const drift = 1 - eout(seg(p, 0, .2));
    const z = eio(seg(p, .29, .5));
    const S = Math.pow(Smax, z);
    layers.forEach((l, i) => {
      const d = depth[i];
      const s = Math.pow(S, d) * (1 + .06 * drift * d);
      const tx = `translate3d(${(drift * W * .05 * d).toFixed(1)}px,0,0)`;
      if (l === cityLayer) {
        const ks = CB.k * s;
        citySvg.setAttribute('viewBox', `${(CB.ux - CB.fx / ks).toFixed(3)} ${(CB.uy - CB.fy / ks).toFixed(3)} ${(CB.lw / ks).toFixed(3)} ${(CB.lh / ks).toFixed(3)}`);
        l.style.transform = tx;
      } else l.style.transform = `${tx} scale(${s.toFixed(4)})`;
    });
    world.style.opacity = (1 - seg(p, .68, .73)).toFixed(3);
    world.style.visibility = p > .74 ? 'hidden' : 'visible';

    // windows come on as the evening sets in
    const want = Math.round(seg(p, .01, .34) * wins.length);
    while (lit < want) wins[lit++].classList.add('on');
    while (lit > want) wins[--lit].classList.remove('on');
    if (auto) auto.style.setProperty('--ax', `${lerp(-0.3 * W, 1.1 * W, seg(p, 0, .3)).toFixed(0)}px`);

    // 2 · the pin drops onto the green building
    const t = seg(p, .14, .25);
    pin.style.opacity = t > 0 ? 1 : 0;
    pin.setAttribute('transform', `translate(800 ${(pinY0 - 760 * (1 - bounce(t))).toFixed(1)})`);
    const k = eout(seg(p, .24, .29));
    tag.setAttribute('transform', `translate(44 -46) scale(${k.toFixed(3)})`);
    tag.style.opacity = k;
    const r = seg(p, .235, .33);
    ring.setAttribute('transform', `translate(0 66) scale(${(1 + r * 3).toFixed(2)}) translate(0 -66)`);
    ring.style.opacity = r > 0 && r < 1 ? (1 - r).toFixed(2) : 0;

    // 3 · the door: the real one takes over from the drawing, then swings open
    const doorOn = p >= .485 && p < .74;
    doorBox.style.visibility = doorOn ? 'visible' : 'hidden';
    const o = eio(seg(p, .52, .62));
    doorBox.style.setProperty('--open', `${(-112 * o).toFixed(1)}deg`);
    doorBox.style.setProperty('--shade', (1 - o * .35).toFixed(3));

    // 4 · inside: the doorway grows until you are standing in the room, then the room becomes a listing
    const inside = p >= .5;
    room.style.visibility = inside ? 'visible' : 'hidden';
    if (inside) {
      const g = eio(seg(p, .62, .73)), c = eio(seg(p, .82, .93));
      let top = lerp(DF.y, 0, g), right = lerp(W - DF.x - DF.w, 0, g), bottom = lerp(H - DF.y - DF.h, 0, g), left = lerp(DF.x, 0, g);
      let rad = lerp(DF.w / 2, 0, g), rb = 0;
      if (c > 0) {
        top = lerp(top, card.y, c); left = lerp(left, card.x, c);
        right = lerp(right, W - card.x - card.w, c); bottom = lerp(bottom, H - card.y - card.h, c);
        rad = lerp(rad, 18, c); rb = 18 * c;
      }
      room.style.clipPath = `inset(${top.toFixed(1)}px ${right.toFixed(1)}px ${bottom.toFixed(1)}px ${left.toFixed(1)}px round ${rad.toFixed(1)}px ${rad.toFixed(1)}px ${rb.toFixed(1)}px ${rb.toFixed(1)}px)`;
      // as the room becomes a listing, keep the window and sofa centred in the card
      const fit = Math.max(card.w / W, card.h / H) * 1.08;
      const sc = lerp(lerp(1.3, 1, g), fit, c);
      const tx = (card.x + card.w / 2 - W / 2) * c, ty = (card.y + card.h / 2 - H / 2) * c;
      rsvg.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) scale(${sc.toFixed(4)})`;
    }
    spots.forEach((s, i) => s.classList.toggle('on', p > .735 + i * .018 && p < .835));
    frame.style.opacity = seg(p, .9, .94).toFixed(3);
    deal.classList.toggle('on', p > .885);

    // captions and the tour counter
    const ranges = [[-1, .15], [.165, .315], [.33, .5], [.55, .81]];
    caps.forEach((cap, i) => cap.classList.toggle('on', p > ranges[i][0] && p < ranges[i][1]));
    const step = p < .16 ? 1 : p < .325 ? 2 : p < .52 ? 3 : p < .83 ? 4 : 5;
    if (step !== lastStep) { lastStep = step; hudN.textContent = '0' + step; }
    hud.style.setProperty('--hp', p.toFixed(3));
    hud.style.opacity = p > .88 && W < 700 ? 0 : 1;
  }

  if (!MOVE) {
    // Reduced motion: no scroll journey, just the finished listing on one screen
    measure(); render(1);
    addEventListener('resize', () => { measure(); render(1); });
    return;
  }
  sec.classList.add('hunt-on');
  let target = 0, cur = 0, running = false, visible = false;
  const read = () => {
    const rect = sec.getBoundingClientRect();
    target = cl(-rect.top / Math.max(1, rect.height - H));
  };
  const loop = () => {
    cur += (target - cur) * .16;
    if (Math.abs(target - cur) < .0004) cur = target;
    render(cur);
    if (cur !== target && visible) requestAnimationFrame(loop); else running = false;
  };
  const kick = () => { read(); if (!running) { running = true; requestAnimationFrame(loop); } };
  new IntersectionObserver(es => { visible = es[0].isIntersecting; if (visible) kick(); }, { rootMargin: '200px 0px' }).observe(sec);
  addEventListener('scroll', () => { if (visible) kick(); }, { passive: true });
  addEventListener('resize', () => { measure(); read(); cur = target; render(cur); });
  // fonts and masks can shift the drawing a little after load
  const ready = () => { measure(); read(); cur = target; render(cur); };
  ready();
  (document.fonts?.ready || Promise.resolve()).then(ready);
  addEventListener('load', ready);
})();
