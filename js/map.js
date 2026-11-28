/* NUSC Compass: Campus Map (v103). Pins only, tap for the name, FROM/TO bar, route over the road network. */
"use strict";
(function () {
  const D = window.MAP_DATA, root = document.getElementById("view-map");
  if (!D || !root) return;
  const W = D.w, H = D.h;
  const $ = (s) => root.querySelector(s);
  const vp = $(".mp-vp"), stage = $(".mp-stage"), svg = $(".mp-svg"), pinsEl = $(".mp-pins");
  const callout = $(".mp-call"), list = $(".mp-list");
  const COL = { study: "#2e7df6", gate: "#ff9a1f", cafe: "#27ab5c" };
  const CATNAME = { study: "Study / lectures / attendance", gate: "Gates", cafe: "Cafeterias" };
  const byId = {}; D.places.forEach((p) => (byId[p.id] = p));
  let from = null, to = null, sel = null, scale = 1, tx = 0, ty = 0, minS = 0.2, maxS = 1.4;
  const NS = "http://www.w3.org/2000/svg";

  /* ---------- pins ---------- */
  const pinSvg = (c) => '<svg viewBox="0 0 40 52" width="40" height="52"><path d="M20 51 C20 51 4 32 4 20 A16 16 0 0 1 36 20 C36 32 20 51 20 51Z" fill="' + c + '" stroke="#fff" stroke-width="3"/><circle cx="20" cy="20" r="6.5" fill="#fff"/></svg>';
  const pinEls = {};
  D.places.forEach((p) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "mp-pin"; b.dataset.id = p.id; b.setAttribute("aria-label", p.name);
    b.style.left = p.x + "px"; b.style.top = p.y + "px"; b.innerHTML = pinSvg(COL[p.cat]);
    b.addEventListener("click", (e) => { e.stopPropagation(); if (moved) return; closeList(); openCall(p.id); });
    pinsEl.appendChild(b); pinEls[p.id] = b;
  });

  /* ---------- pan / zoom ---------- */
  function vw() { return vp.clientWidth; } function vh() { return vp.clientHeight; }
  function bounds() {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    D.places.forEach((p) => { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y - 60); y1 = Math.max(y1, p.y); });
    return { x0, y0, x1, y1 };
  }
  function fit(b, pad, animate, floor) {
    const w = vw(), h = vh(); if (!w || !h) return;
    const s = Math.min((w - pad.l - pad.r) / (b.x1 - b.x0 || 1), (h - pad.t - pad.b) / (b.y1 - b.y0 || 1));
    scale = Math.max(minS, Math.min(maxS, s));
    if (floor && vw() < 700) scale = Math.max(scale, Math.max(w / W, h / H) * 0.8);
    tx = pad.l + ((w - pad.l - pad.r) - (b.x1 - b.x0) * scale) / 2 - b.x0 * scale;
    ty = pad.t + ((h - pad.t - pad.b) - (b.y1 - b.y0) * scale) / 2 - b.y0 * scale;
    apply(animate);
  }
  function clamp() {
    const w = vw(), h = vh(), mw = W * scale, mh = H * scale, m = 0;
    tx = mw <= w ? (w - mw) / 2 : Math.min(m, Math.max(w - mw - m, tx));
    ty = mh <= h ? (h - mh) / 2 : Math.min(m, Math.max(h - mh - m, ty));
  }
  let chevTimer = 0;
  function apply(animate) {
    clamp();
    stage.style.transition = animate ? "transform .45s cubic-bezier(.2,.7,.2,1)" : "none";
    stage.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + scale + ")";
    stage.style.setProperty("--inv", String(1 / scale));
    placeCall(); drawChevrons();
  }
  function recomputeMin() {
    const w = vw(), h = vh(); if (!w || !h) return;
    minS = Math.max(w / W, h / H) * (w < 700 ? 0.3 : 1);
  }
  const pts = new Map(); let pinch = null, drag = null, moved = false;
  vp.addEventListener("pointerdown", (e) => {
    if (e.target.closest(".mp-pin")) { moved = false; }
    vp.setPointerCapture && 0;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    moved = false;
    if (pts.size === 1) drag = { x: e.clientX, y: e.clientY, tx, ty };
    if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = { d: Math.hypot(a.x - b.x, a.y - b.y), s: scale, cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2, tx, ty }; drag = null; }
  });
  window.addEventListener("pointermove", (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pinch && pts.size >= 2) {
      const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
      const r = vp.getBoundingClientRect(); const cx = (a.x + b.x) / 2 - r.left, cy = (a.y + b.y) / 2 - r.top;
      const ns = Math.max(minS, Math.min(maxS, pinch.s * d / pinch.d));
      const px = (pinch.cx - r.left - pinch.tx) / pinch.s, py = (pinch.cy - r.top - pinch.ty) / pinch.s;
      scale = ns; tx = cx - px * ns; ty = cy - py * ns; moved = true; apply(false);
    } else if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      if (!moved && Math.hypot(dx, dy) > 6) moved = true;
      if (moved) { tx = drag.tx + dx; ty = drag.ty + dy; apply(false); }
    }
  });
  const up = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = null; if (pts.size === 1) { const p = [...pts.values()][0]; drag = { x: p.x, y: p.y, tx, ty }; } if (!pts.size) { drag = null; setTimeout(() => (moved = false), 0); } };
  window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up);
  vp.addEventListener("click", (e) => { if (!moved && !e.target.closest(".mp-pin")) { closeCall(); closeList(); } });
  vp.addEventListener("wheel", (e) => {
    e.preventDefault();
    const r = vp.getBoundingClientRect(), cx = e.clientX - r.left, cy = e.clientY - r.top;
    const ns = Math.max(minS, Math.min(maxS, scale * Math.exp(-e.deltaY * 0.0015)));
    const px = (cx - tx) / scale, py = (cy - ty) / scale; scale = ns; tx = cx - px * ns; ty = cy - py * ns; apply(false);
  }, { passive: false });
  function zoomBy(f) {
    const cx = vw() / 2, cy = vh() / 2, ns = Math.max(minS, Math.min(maxS, scale * f));
    const px = (cx - tx) / scale, py = (cy - ty) / scale; scale = ns; tx = cx - px * ns; ty = cy - py * ns; apply(true);
  }
  $(".mp-zin").addEventListener("click", () => zoomBy(1.5)); $(".mp-zout").addEventListener("click", () => zoomBy(1 / 1.5));

  /* ---------- callout ---------- */
  function openCall(id) {
    sel = id; const p = byId[id];
    callout.innerHTML = '<div class="mp-call-t">' + esc(p.name) + '</div><div class="mp-call-s"><i style="background:' + COL[p.cat] + '"></i>' + CATNAME[p.cat] + '</div>' +
      '<div class="mp-call-b"><button type="button" data-a="start">Set as start</button><button type="button" data-a="end">Set as end</button></div>';
    callout.hidden = false; refreshPins(); placeCall();
  }
  function closeCall() { sel = null; callout.hidden = true; refreshPins(); }
  callout.addEventListener("click", (e) => {
    const a = e.target.closest("button"); if (!a || !sel) return; e.stopPropagation();
    setPlace(a.dataset.a === "start" ? "from" : "to", sel); closeCall();
  });
  callout.addEventListener("pointerdown", (e) => e.stopPropagation());
  function placeCall() {
    if (!sel || callout.hidden) return;
    const p = byId[sel], w = vw(), cw = Math.min(290, w - 20);
    callout.style.width = cw + "px";
    const sx = tx + p.x * scale, sy = ty + p.y * scale, ch = callout.offsetHeight || 110;
    let x = Math.max(10, Math.min(w - cw - 10, sx - cw / 2)), above = sy - 60 - ch - 12 >= 8;
    let y = above ? sy - 58 - ch - 12 : sy + 14;
    callout.style.left = x + "px"; callout.style.top = Math.max(8, y) + "px";
    callout.classList.toggle("below", !above);
    callout.style.setProperty("--tail", Math.max(18, Math.min(cw - 18, sx - x)) + "px");
  }
  function refreshPins() {
    Object.keys(pinEls).forEach((id) => {
      const el = pinEls[id]; el.classList.toggle("sel", id === sel);
      el.classList.toggle("is-to", id === to); el.classList.toggle("is-from", id === from);
    });
  }

  /* ---------- FROM / TO ---------- */
  const chipF = $('[data-chip="from"]'), chipT = $('[data-chip="to"]');
  function paintChips() {
    [[chipF, from, "Choose start"], [chipT, to, "Choose destination"]].forEach(([c, id, ph]) => {
      const v = c.querySelector("b"); const p = id && byId[id];
      v.textContent = p ? p.name : ph; c.classList.toggle("empty", !p);
    });
    $(".mp-clear").hidden = !(from || to);
  }
  function setPlace(which, id) {
    if (which === "from") { from = id; if (to === id) to = null; } else { to = id; if (from === id) from = null; }
    update(true);
  }
  $(".mp-swap").addEventListener("click", () => { const t = from; from = to; to = t; update(true); });
  $(".mp-clear").addEventListener("click", () => { from = to = null; update(false); fit(bounds(), pad(), true, true); });
  let listFor = null;
  function openList(which) {
    if (listFor === which && !list.hidden) { closeList(); return; }
    listFor = which; closeCall();
    let h = '<div class="mp-list-h">' + (which === "from" ? "Choose start" : "Choose destination") + '</div>';
    ["study", "gate", "cafe"].forEach((c) => {
      h += '<div class="mp-list-g"><i style="background:' + COL[c] + '"></i>' + CATNAME[c] + "</div>";
      D.places.filter((p) => p.cat === c).forEach((p) => {
        const cur = (which === "from" ? from : to) === p.id;
        h += '<button type="button" class="mp-li' + (cur ? " cur" : "") + '" data-id="' + attr(p.id) + '">' + esc(p.name) + "</button>";
      });
    });
    list.innerHTML = h; list.hidden = false;
    list.classList.toggle("right", which === "to");
    chipF.classList.toggle("on", which === "from"); chipT.classList.toggle("on", which === "to");
  }
  function closeList() { list.hidden = true; listFor = null; chipF.classList.remove("on"); chipT.classList.remove("on"); }
  chipF.addEventListener("click", () => openList("from")); chipT.addEventListener("click", () => openList("to"));
  list.addEventListener("click", (e) => { const b = e.target.closest(".mp-li"); if (!b) return; const w = listFor; closeList(); setPlace(w, b.dataset.id); });

  /* ---------- route ---------- */
  let routePts = null;
  function getRoute(a, b) {
    const r = D.routes;
    if (r[a + "|" + b]) return r[a + "|" + b];
    if (r[b + "|" + a]) return r[b + "|" + a].slice().reverse();
    return null;
  }
  function clearSvg() { while (svg.firstChild) svg.removeChild(svg.firstChild); }
  function pad() {
    const w = vw();
    return w < 700 ? { l: 40, r: 40, t: 100, b: 150 } : { l: 120, r: 120, t: 110, b: 130 };
  }
  function update(doFit) {
    paintChips(); refreshPins(); clearSvg(); routePts = null;
    Object.values(pinEls).forEach((e) => e.classList.remove("hide"));
    if (from && to) {
      const pts2 = getRoute(from, to);
      if (pts2) {
        routePts = pts2;
        const d = "M" + pts2.map((q) => q[0] + " " + q[1]).join("L");
        ["mp-r-case", "mp-r-line"].forEach((cl) => { const p = document.createElementNS(NS, "path"); p.setAttribute("d", d); p.setAttribute("class", cl); svg.appendChild(p); });
        const g = document.createElementNS(NS, "g"); g.setAttribute("class", "mp-chev"); svg.appendChild(g);
        pinEls[from].classList.add("hide");
        const s = document.createElementNS(NS, "g"); s.setAttribute("class", "mp-start"); s.setAttribute("transform", "translate(" + byId[from].x + " " + byId[from].y + ")");
        s.innerHTML = '<g class="inv"><circle r="16" fill="#fff"/><circle r="10" fill="#2e7df6"/></g>'; svg.appendChild(s);
        if (doFit) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts2.forEach((q) => { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }); y0 -= 70 / Math.max(scale, .2); fit({ x0, y0, x1, y1 }, pad(), true); return; }
      }
    } else if (doFit && (from || to)) {
      const p = byId[from || to]; const w = vw(), h = vh();
      scale = Math.max(scale, Math.min(maxS, 0.5)); tx = w / 2 - p.x * scale; ty = h / 2 - p.y * scale + 40; apply(true); return;
    }
    apply(true);
  }
  function drawChevrons() {
    const g = svg.querySelector(".mp-chev"); if (!g || !routePts) return;
    while (g.firstChild) g.removeChild(g.firstChild);
    const step = 84 / scale, inv = 1 / scale; let acc = step * 0.5;
    for (let i = 0; i < routePts.length - 1; i++) {
      const [x0, y0] = routePts[i], [x1, y1] = routePts[i + 1], dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy);
      if (!L) continue; const ang = Math.atan2(dy, dx) * 180 / Math.PI;
      let t = acc; while (t < L) {
        const c = document.createElementNS(NS, "path"); const x = x0 + dx * t / L, y = y0 + dy * t / L;
        c.setAttribute("d", "M-4.5 -6L3.5 0L-4.5 6"); c.setAttribute("transform", "translate(" + x + " " + y + ") rotate(" + ang + ") scale(" + inv + ")"); g.appendChild(c); t += step;
      }
      acc = t - L;
    }
  }
  const si = svg;
  function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }
  function attr(s) { return esc(s); }

  /* ---------- init ---------- */
  let inited = false;
  function init() {
    if (document.body.dataset.view !== "map") return;
    recomputeMin();
    if (!inited && vw()) { inited = true; fit(bounds(), pad(), false, true); }
    else apply(false);
  }
  window.addEventListener("hashchange", () => setTimeout(init, 30));
  window.addEventListener("resize", () => { recomputeMin(); if (document.body.dataset.view === "map") apply(false); });
  svg.setAttribute("viewBox", "0 0 " + W + " " + H);
  paintChips(); setTimeout(init, 30);
})();
