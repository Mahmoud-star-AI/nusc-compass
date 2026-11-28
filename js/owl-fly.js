/* Home owl: flies a smooth wandering path over the whole slide, flaps, and blows a "Hi" puff now and then. */
(function () {
  /* tap the owl on the home page: play her sound (only on the tap, restarts if it is still playing); her normal click function is untouched */
  const sfx = new Audio("assets/owl-sound.mp3?v=92"); sfx.preload = "auto";
  const fabEl = document.getElementById("owl-fab");
  if (fabEl) fabEl.addEventListener("click", () => { try { sfx.currentTime = 0; const pr = sfx.play(); if (pr && pr.catch) pr.catch(() => {}); } catch (e) {} });
  const fab = document.getElementById("owl-fab"), sky = document.getElementById("owl-sky");
  if (!fab || !sky) return;
  const owl = fab.querySelector(".owl"), flip = fab.querySelector(".flip"), wing = fab.querySelector(".w"), bodyImg = fab.querySelector(".b");
  const phone = () => window.innerWidth <= 700;
  let t = 0, seen = null, c = -1, wasHome = false, handed = false, firstPass = true, perchDone = false, last = 0, face = 1, px = 0, py = 0, vx = 0, vy = 0, puffs = [], nextPuff = 1.2, vs = 0, vStart = 0, side = 1, visitDone = false, blown = false, lastC = -1;
  const home = () => document.body.getAttribute("data-view") === "home" && !document.body.classList.contains("menu-open");
  const emblem = document.querySelector(".hero-emblem");
  const claws = document.createElement("span"); claws.className = "owl-claws";
  claws.innerHTML = '<svg viewBox="0 0 60 18" width="100%" height="100%"><g fill="none" stroke="#b8862b" stroke-width="3.4" stroke-linecap="round"><path d="M8 4 C6 10 6 13 9 16"/><path d="M17 4 C16 10 16 13 19 16"/><path d="M26 4 C25 10 25 13 28 16"/><path d="M36 4 C35 10 35 13 38 16"/><path d="M45 4 C44 10 44 13 47 16"/><path d="M54 4 C53 10 53 13 56 16"/></g></svg>';
  owl.appendChild(claws);
  /* ONE-LINE SWITCH: true = the 10 s carry scene (cycle 26 s), false = the v109 behaviour exactly (cycle 21 s). Backup of the old file: js/owl-fly.v109-backup.js */
  const CARRY = true;
  const CYC = CARRY ? 26 : 21, SPIN = 16, APP = 11, W0 = 1800 / 14;
  const ss = (x) => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
  function angle(cc) { /* 3 turns in 10 s: ease in, steady, ease out, ends on the front face */
    if (cc >= SPIN) return 0;
    if (cc < 1) return W0 * cc * cc / 2;
    if (cc < 13) return W0 * (0.5 + (cc - 1));
    const v = cc - 13; return W0 * (12.5 + v - v * v / 6);
  }
  function angleF(cc) { /* first pass after home appears: continues the CSS coin speed (112.5 deg/s), eases down, stops on the front face */
    if (cc < 10) return 0; const q = cc - 10;
    if (q < 3) return 112.5 * q - 8.125 * q * q;
    const u = Math.min(3, q - 3); return 264.375 + 63.75 * u - 63.75 * u * u / 6;
  }
  /* carry scene: after the spin ends (logo still, front face) she grabs it, lifts it with effort, reaches the top, it trembles, slips, falls and lands; 10 s = the old 5 s steady hold, extended */
  let carryOn = false, base = null, sweats = [], sweatIdx = 0, CAR = null;
  const SWEAT_AT = [1.9, 2.6, 3.2, 3.8];
  const clamp01 = (x) => Math.max(0, Math.min(1, x));
  function carryAt(q, Lm, S) {
    let L = 0, r = 0, dx = 0, dxo = 0, Lowl = 0, ef = 0.4, dip = 0, claw = 1, follow = 1;
    if (q < 1.5) { ef = 0.4 + 0.2 * Math.sin(Math.PI * q / 1.5); dip = 3 * Math.sin(Math.PI * q / 1.5); }
    else if (q < 5) { const p = (q - 1.5) / 3.5, g = clamp01(ss(p) + 0.035 * Math.sin(p * 16) * p * (1 - p) * 4); L = Lm * g; r = 3 * Math.sin(q * 5) * (1 - 0.5 * p); dx = S * g + 1.5 * Math.sin(q * 9); ef = 1; dip = 1.2 * Math.sin(q * 9); }
    else if (q < 6.5) { L = Lm + 2 * Math.sin(q * 3); dx = S; r = 1.2 * Math.sin(q * 2.5); ef = 0.7; }
    else if (q < 8) { const s2 = (q - 6.5) / 1.5, env = 0.4 + 0.6 * s2, w = (q - 6.5) * 14; r = 10 * env * Math.sin(w); dx = S + 7 * env * Math.sin(w + 1); L = Lm - 5 * env * Math.abs(Math.sin(q * 7)); ef = 0.8; }
    else { /* released at q = 8 */
      follow = 0; claw = 0;
      const L0 = Lm - 3, f = clamp01((q - 8) / 1.0);
      if (q < 9) { L = L0 * (1 - f * f); r = 26 * f * f; dx = S * (1 - ss(f)) + 6 * f; }
      else { const b = clamp01((q - 9) / 0.5); L = 7 * Math.sin(Math.PI * b) * (1 - b); const k = 1 - ss(b); r = 26 * k; dx = 6 * k; }
      Lowl = q < 9 ? Lm : Lm * (1 - ss(clamp01(q - 9))); dxo = q < 9 ? S : S * (1 - ss(clamp01(q - 9)));
      ef = q < 9 ? 1 : 1 - 0.7 * ss(clamp01(q - 9)); if (q >= 9.7) claw = 1;
    }
    if (follow) { Lowl = L; dxo = dx; }
    return { L, r, dx, dxo, Lowl, ef, dip, claw, follow };
  }
  function addSweat(x, y) { const el = document.createElement("span"); el.className = "owl-sweat"; sky.appendChild(el); sweats.push({ el, x, y, t0: t }); }
  function clearSweat() { sweats.forEach((d) => d.el.remove()); sweats = []; }
  function resetHome() { clearSweat(); carryOn = false; CAR = null; sweatIdx = 0; vs = 0; visitDone = false; blown = false; side = 1; lastC = -1; if (emblem && handed) { emblem.style.animation = ""; emblem.style.transform = ""; } handed = false; seen = null; c = -1; firstPass = true; }
  window.__owlC = () => c;
  /* the owl's playground (the red box): around the logo, title and tag line */
  let aC = null, aT = -9;
  function area() { if (aC && t - aT < 0.25) return aC; aC = area0(); aT = t; return aC; }
  function area0() {
    const W = window.innerWidth, H = window.innerHeight, tr = (document.querySelector(".hero-title") || {}).getBoundingClientRect, gr = (document.querySelector(".hero-tag") || {}).getBoundingClientRect;
    const T = document.querySelector(".hero-title"), G = document.querySelector(".hero-tag");
    if (!T || !G || !emblem) return null;
    const a = T.getBoundingClientRect(), g = G.getBoundingClientRect(), e = emblem.getBoundingClientRect();
    if (!a.width || !g.width) return null;
    const tw = a.width;
    return { L: Math.max(6, a.left - 0.19 * tw), R: Math.min(W - 6, a.right + 0.26 * tw), T: Math.max(74, e.top - 50), B: Math.min(H - 6, g.bottom + 34), tl: a.left, tr: a.right, tw, band: (a.bottom + g.top) / 2 };
  }
  let tcache = [0, 0];
  function lineW() { const fs = getComputedStyle(document.documentElement).fontSize + "|" + window.innerWidth; if (tcache[0] !== fs) { const m = document.createElement("span"); m.className = "owl-puff"; m.style.visibility = "hidden"; m.textContent = TXT; sky.appendChild(m); tcache = [fs, m.offsetWidth]; m.remove(); } return tcache[1]; }
  function lineC() { const g = document.querySelector(".hero-tag"); if (!g) return null; const rg = document.createRange(); rg.selectNodeContents(g); const r = rg.getBoundingClientRect(); return r.width ? r.left + r.width / 2 : null; }
  function pointPos(side, w, h, A) { /* the owl stands right beside the centered line: green (side 1, left) faces right, blue (side 0, right) faces left; her beak sits at the start of the line */
    const W = window.innerWidth, C = lineC() === null ? (A.tl + A.tr) / 2 : lineC(), tw = lineW(), GAP = w * 0.2, f = side === 0 ? -1 : 1;
    const bx = side === 0 ? C + tw / 2 + GAP : C - tw / 2 - GAP;
    return [bx - w * (0.5 + 0.155 * f), A.band + 10 - 0.85 * h];
  }
  function pos(tt) {
    const W = window.innerWidth, H = window.innerHeight, top = 78, w = owl.offsetWidth || 100, h = w * 408 / 360, A = null; /* whole screen as before; the box is only for the blow points */
    let ax, ay, cx, cy;
    if (A) { ax = Math.max(0, A.R - A.L - w) / 2; ay = Math.max(0, A.B - A.T - h) / 2; cx = (A.L + A.R) / 2 - w / 2; cy = (A.T + A.B) / 2 - h / 2; }
    else { ax = Math.max(0, W - w - 24) / 2; ay = Math.max(0, H - top - h - 24) / 2; cx = W / 2 - w / 2; cy = top + 12 + ay; }
    const x = cx + ax * (0.62 * Math.sin(tt * 0.23 + 0.5) + 0.38 * Math.sin(tt * 0.51 + 2.1));
    const y = cy + ay * (0.64 * Math.sin(tt * 0.19 + 1.7) + 0.36 * Math.sin(tt * 0.43 + 0.3));
    return [x, y, w, h];
  }
  function mouth(w, h) { /* where the breath leaves, in screen px relative to the owl box */
    return [(face > 0 ? 0.74 : 0.26) * w, 0.84 * h];
  }
  const TXT = "Welcome to our community", LIFE = 6.6, RISE = 18, STEP = 0.05;
  const beakOf = (x, y, w, h) => [x + w * (0.5 + 0.155 * face), y + 0.85 * h]; /* the V of the beak in the owl art */
  function tryPuff(nowX, nowY, w, h, force) {
    const [ox, oy] = beakOf(nowX, nowY, w, h), dir = face > 0 ? 1 : -1, GAP = w * 0.2; /* starts just outside her face, the letters travel out of the beak to there */
    const el = document.createElement("span"); el.className = "owl-puff"; sky.appendChild(el);
    const msg = TXT, letters = []; el.style.textAlign = dir > 0 ? "left" : "right";
    for (let i = 0; i < msg.length; i++) { if (msg[i] === "\n") { el.appendChild(document.createElement("br")); continue; } const l = document.createElement("span"); l.textContent = msg[i]; l.style.cssText = "display:inline-block;opacity:0"; el.appendChild(l); letters.push(l); }
    const tw = el.offsetWidth, lh = el.offsetHeight, W = window.innerWidth, H = window.innerHeight;
    let x0 = dir > 0 ? ox + GAP : ox - GAP - tw, yc = oy, centered = false;
    if (force) { const g = document.querySelector(".hero-tag"); if (g) { const rg = document.createRange(); rg.selectNodeContents(g); const rr = rg.getBoundingClientRect(); if (rr.width) { x0 = rr.left + rr.width / 2 - tw / 2; centered = true; } } }
    letters.forEach((l) => { l.tx = centered ? (dir > 0 ? ox - x0 - l.offsetLeft : ox - x0 - l.offsetLeft - l.offsetWidth) : dir > 0 ? -(l.offsetLeft + GAP) : (tw - l.offsetLeft - l.offsetWidth + GAP); l.ty = -(l.offsetTop + l.offsetHeight / 2 - lh / 2); });
    /* the line must stay clear of the logo, title and screen edges now and while she keeps flying for the next 1.5 s */
    let ok = true; const rects = ["hero-emblem", "hero-title"].map((c) => document.querySelector("." + c)).filter(Boolean).map((n) => n.getBoundingClientRect());
    [0, 0.5, 1, 1.5].forEach((dt) => {
      const [fx, fy] = pos(t + dt), [bx, by] = dt ? [fx + w * (0.5 + 0.155 * dir), fy + 0.85 * h] : [ox, oy];
      const l = dir > 0 ? bx + GAP : bx - GAP - tw, box = { l: l - 6, r: l + tw + 6, t: by - RISE - lh / 2 - 6, b: by + lh / 2 + 6 };
      if (box.l < 8 || box.r > W - 8 || box.t < 72 || box.b > H - 8) ok = false;
      rects.forEach((r) => { if (r.width && box.l < r.right && box.r > r.left && box.t < r.bottom && box.b > r.top) ok = false; });
    });
    if (force) ok = true;
    if (!ok) { el.remove(); return false; }
    el.style.left = x0 + "px";
    const dots = []; for (let i = 0; i < 5; i++) { const d = document.createElement("span"); d.className = "owl-dot"; sky.appendChild(d); dots.push({ el: d, a: Math.random() * 1.2 - 0.6, s: 0.6 + Math.random() * 0.9 }); }
    puffs.push({ el, letters, dots, born: t, ox, oy, yc, dir, fx: 0, fy: 0, lbx: ox, lby: oy, fixed: centered });
    return true;
  }
  function drawPuffs(bx, by) {
    puffs = puffs.filter((p) => {
      const age = t - p.born;
      if (age > LIFE) { p.el.remove(); p.dots.forEach((d) => d.el.remove()); return false; }
      const wgt = p.fixed ? 0 : age < 1.5 ? 1 : Math.max(0, 1 - (age - 1.5) / 1.0); /* the centered line stays put over the tagline; only free puffs follow the beak */ /* glued to the beak while it comes out, then it is left floating */
      p.fx += (bx - p.lbx) * wgt; p.fy += (by - p.lby) * wgt; p.lbx = bx; p.lby = by;
      const y = p.yc + p.fy - RISE * ss(age / LIFE);
      p.el.style.transform = "translate3d(" + p.fx.toFixed(1) + "px," + y.toFixed(1) + "px,0) translateY(-50%)";
      p.el.style.opacity = age > LIFE - 1.2 ? Math.max(0, (LIFE - age) / 1.2) : 1;
      const n = p.letters.length;
      p.letters.forEach((l, i) => {
        const k = p.dir > 0 ? i : n - 1 - i, q = Math.max(0, Math.min(1, (age - 0.05 - k * STEP) / 0.6)), e = q * q * (3 - 2 * q), m = 1 - Math.pow(1 - q, 3);
        l.style.opacity = Math.min(1, e * 1.6).toFixed(3); l.style.filter = e < 1 ? "blur(" + ((1 - e) * 3).toFixed(1) + "px)" : "none";
        l.style.transform = "translate(" + (l.tx * (1 - m)).toFixed(1) + "px," + (l.ty * (1 - m)).toFixed(1) + "px) scale(" + (0.45 + 0.55 * m).toFixed(3) + ")";
        l.style.textShadow = e > 0 ? "0 4px 16px rgba(0,0,0,.55), 0 0 " + (10 + 8 * (1 - e)).toFixed(1) + "px rgba(255,214,90," + (0.35 + 0.5 * (1 - e)).toFixed(2) + "), 0 0 3px rgba(255,236,160," + (0.25 + 0.4 * (1 - e)).toFixed(2) + ")" : "none";
      });
      p.dots.forEach((d) => {
        const k = Math.min(1, age / 0.9), o = age < 0.9 ? 1 - k : 0;
        const dx = p.ox + p.fx + p.dir * (4 + 46 * k * d.s), dy = p.oy + p.fy + d.a * 22 * k - 4 * k;
        d.el.style.opacity = o * 0.9; d.el.style.transform = "translate3d(" + dx + "px," + dy + "px,0) scale(" + (0.4 + 1.5 * k) + ")";
      });
      return true;
    });
  }
  function frame(ts) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, last ? (ts - last) / 1000 : 0.016); last = ts;
    if (!home() && wasHome) { wasHome = false; resetHome(); }
    if (!home() || document.hidden) { if (sweats.length && !home()) clearSweat(); if (puffs.length) { puffs.forEach((p) => { p.el.remove(); p.dots.forEach((d) => d.el.remove()); }); puffs = []; } return; }
    t += dt;
    if (home() && !wasHome) { wasHome = true; resetHome(); }
    if (emblem) {
      if (seen === null && document.body.classList.contains("hero-go")) seen = t;
      if (seen !== null && t - seen >= 9.2) {
        /* the original CSS entrance and its first coin turn run untouched; at 9.2 s the owl cycle takes over (c=10: free flight is over at c=11) */
        const u = t - seen - 9.2 + 10;
        firstPass = u < CYC; c = u % CYC;
        if (!handed) { handed = true; emblem.style.animation = "none"; }
        let ex = "";
        if (CARRY && c >= SPIN) {
          const oh = (owl.offsetWidth || 100) * 408 / 360;
          if (!carryOn) { carryOn = true; sweatIdx = 0; const er0 = emblem.getBoundingClientRect(); base = { top: er0.top, cx: er0.left + er0.width / 2, S: 0, Lm: Math.max(60, er0.top + er0.height - 117) /* straight up: the owl leaves the top of the screen, only the lowest ~40 px of the logo peeks out under the header */ }; }
          CAR = carryAt(c - SPIN, base.Lm, base.S);
          ex = " translate3d(" + CAR.dx.toFixed(1) + "px," + (-CAR.L).toFixed(1) + "px,0) rotate(" + CAR.r.toFixed(2) + "deg)";
        } else { carryOn = false; CAR = null; }
        emblem.style.transform = "perspective(900px) rotateY(" + ((firstPass ? angleF(c) : angle(c)) % 360).toFixed(2) + "deg)" + ex;
      }
    }
    let perch = 0;
    if (c >= APP) perch = c < SPIN ? ss((c - APP) / (SPIN - APP)) : 1; else if (c >= 0 && c < 1 && !firstPass) perch = 1 - ss(c);
    const quiet = c >= APP; /* no blowing while she is on the logo */
    if (c >= 0 && c < lastC) visitDone = false; lastC = c;
    let [x, y, w, h] = pos(t); const [x2, y2] = pos(t + 0.05);
    /* one visit per cycle: fly to the blue / green point (they alternate), blow the line into the text band, fly off again */
    let wv = 0; const A = area();
    if (vs === 0 && !visitDone && !quiet && A && seen !== null && (c < 0 ? t - seen > 4.8 : (c >= 5.2 && c < 6.2))) { vs = 1; vStart = t; side = 1 - side; blown = false; }
    if (vs === 1) {
      const vt = t - vStart;
      wv = vt < 1.8 ? ss(vt / 1.8) : vt < 4 ? 1 : 1 - ss((vt - 4) / 1.4);
      if (vt >= 5.4) { vs = 0; visitDone = true; wv = 0; }
      if (A && wv > 0) { const [px0, py0] = pointPos(side, w, h, A); x += (px0 - x) * wv; y += (py0 - y) * wv; }
      if (!blown && vt >= 2 && A) { const [px0, py0] = pointPos(side, w, h, A); tryPuff(px0, py0, w, h, true); blown = true; }
    }
    if (perch > 0 && emblem) { if (vs === 1) { vs = 0; visitDone = true; wv = 0; }
      let px, py;
      if (CAR && base) { px = base.cx + CAR.dxo - w / 2; py = base.top - h + 8 - CAR.Lowl + CAR.dip; }
      else { const er = emblem.getBoundingClientRect(); px = er.left + er.width / 2 - w / 2; py = er.top - h + 8; }
      x += (px - x) * perch; y += (py - y) * perch;
    }
    vx = (x2 - x) / 0.05; vy = (y2 - y) / 0.05;
    const want = perch > 0.3 ? 1 : wv > 0.3 ? (side === 0 ? -1 : 1) : Math.abs(vx) < 4 ? face : (vx > 0 ? 1 : -1);
    face += (want - face) * Math.min(1, dt * 5);
    const flap = Math.sin(t * 15) * (1 - 0.7 * perch + (CAR ? 0.7 * CAR.ef * perch : 0)), bob = Math.sin(t * 15 - 0.6) * 4 * (1 - perch) * (1 - 0.8 * wv);
    const tilt = Math.max(-12, Math.min(12, vy * 0.12)) * (face >= 0 ? 1 : -1) * 0.8 * (1 - perch) * (1 - wv);
    fab.style.transform = "translate3d(" + x.toFixed(1) + "px," + (y + bob).toFixed(1) + "px,0)";
    const lean = CAR ? (CAR.follow ? (-6 * (CAR.ef > 0.9 ? 1 : CAR.ef) + CAR.r * 0.5) : 0) : 0;
    owl.style.transform = "rotate(" + (tilt + lean).toFixed(1) + "deg)";
    flip.style.transform = "scaleX(" + face.toFixed(3) + ") scaleY(" + (1 + 0.02 * flap).toFixed(3) + ")";
    wing.style.transform = "rotate(" + (flap * 26 - 4).toFixed(1) + "deg)";
    claws.style.opacity = perch > 0.95 && (!CAR || CAR.claw) ? 1 : 0;
    if (CAR) { const q = c - SPIN; while (sweatIdx < SWEAT_AT.length && q >= SWEAT_AT[sweatIdx]) { addSweat(x + w * 0.74, y + bob + h * 0.5); sweatIdx++; } }
    sweats = sweats.filter((d) => { const a = t - d.t0; if (a > 1.2) { d.el.remove(); return false; } d.el.style.transform = "translate3d(" + d.x.toFixed(1) + "px," + (d.y + 10 + 360 * a * a).toFixed(1) + "px,0)"; d.el.style.opacity = (a < 0.15 ? a / 0.15 : a > 0.8 ? (1.2 - a) / 0.4 : 1).toFixed(2); return true; });
    { const bk = beakOf(x, y + bob, w, h); drawPuffs(bk[0], bk[1]); }
  }
  requestAnimationFrame(frame);
})();
