/* NUSC Compass - Circuit Simulator (editor + live solver). Pure SVG, no libraries. */
(function () {
  "use strict";
  const G = 20, NS = "http://www.w3.org/2000/svg";
  const $ = (id) => document.getElementById(id);
  const svg = $("csvg"), world = $("cworld"), cv = $("ccv");

  /* ---------- part definitions ---------- */
  const TWO = [[-3, 0], [3, 0]];
  const TYPES = {
    battery:   { name: "Battery",           pre: "V",   pins: TWO, def: () => ({ v: 9 }) },
    resistor:  { name: "Resistor",          pre: "R",   pins: TWO, def: () => ({ r: 330 }) },
    led:       { name: "LED",               pre: "LED", pins: TWO, def: () => ({ color: "red", vf: 2.0, imax: 30 }) },
    switch:    { name: "Switch",            pre: "S",   pins: TWO, def: () => ({ closed: false }) },
    bulb:      { name: "Bulb",              pre: "B",   pins: TWO, def: () => ({ r: 54, rated: 1.5 }) },
    rheo:      { name: "Variable resistor", pre: "RV",  pins: TWO, def: () => ({ rmax: 1000, pos: 0.5 }) },
    ground:    { name: "Ground",            pre: "GND", pins: [[0, 0]], def: () => ({}) },
    voltmeter: { name: "Voltmeter",         pre: "VM",  pins: TWO, def: () => ({}) },
    ammeter:   { name: "Ammeter",           pre: "AM",  pins: TWO, def: () => ({}) },
  };
  const LED_COLORS = { red: ["Red", 2.0, "#ff6b6b"], amber: ["Amber", 2.0, "#ffb347"], green: ["Green", 2.2, "#6be39b"], blue: ["Blue", 3.0, "#6bb6ff"] };
  const PALETTE = [
    ["Sources", ["battery", "ground"]],
    ["Parts", ["resistor", "led", "switch", "bulb", "rheo"]],
    ["Meters", ["voltmeter", "ammeter"]],
  ];

  /* ---------- state ---------- */
  let S = { parts: [], wires: [], nextId: 1 };
  let sel = null; // {kind:"part"|"wire", id}
  let view = { x: 0, y: 0, k: 1 };
  let hist = [], hi = -1;
  let wireMode = false;
  let wf = null; // wiring: {pid, i, click:false, moved:false, px, py}
  let drag = null, pan = null;
  let running = false, res = null, runState = { burnt: {} }, dots = [];
  const DRAFT = "nusc-circuit-draft";

  /* ---------- helpers ---------- */
  const el = (n, a, p) => { const e = document.createElementNS(NS, n); for (const k in a || {}) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
  const trim = (x) => String(+(+x).toFixed(3));
  const fmtR = (r) => r >= 1e6 ? trim(r / 1e6) + " MΩ" : r >= 1000 ? trim(r / 1000) + " kΩ" : trim(r) + " Ω";
  const fmtV = (v) => trim(v) + " V";
  const partById = (id) => S.parts.find((p) => p.id === id);
  function pinPos(p, i) {
    let [x, y] = TYPES[p.type].pins[i];
    for (let r = 0; r < p.rot; r++) { const t = x; x = -y; y = t; }
    return [p.x + x * G, p.y + y * G];
  }
  function newLabel(type) {
    const pre = TYPES[type].pre; if (type === "ground") return "GND";
    const used = new Set(S.parts.filter((p) => p.type === type).map((p) => p.n));
    let n = 1; while (used.has(n)) n++;
    return n;
  }
  const labelOf = (p) => (p.type === "ground" ? "GND" : TYPES[p.type].pre + p.n);
  const snap = (v) => Math.round(v / G) * G;
  function toWorld(e) { const r = svg.getBoundingClientRect(); return [(e.clientX - r.left - view.x) / view.k, (e.clientY - r.top - view.y) / view.k]; }

  /* ---------- history / autosave ---------- */
  const snapshot = () => JSON.stringify(S);
  function commit() {
    hist = hist.slice(0, hi + 1); hist.push(snapshot()); if (hist.length > 100) hist.shift(); hi = hist.length - 1;
    try { localStorage.setItem(DRAFT, snapshot()); } catch (e) {}
    chrome();
  }
  function restore(s) { S = JSON.parse(s); if (sel && !(sel.kind === "part" ? partById(sel.id) : S.wires.find((w) => w.id === sel.id))) sel = null; render(); try { localStorage.setItem(DRAFT, snapshot()); } catch (e) {} }
  function undo() { if (hi > 0) { hi--; restore(hist[hi]); } }
  function redo() { if (hi < hist.length - 1) { hi++; restore(hist[hi]); } }

  /* ---------- drawing parts ---------- */
  const LN = 'class="cln"';
  function body(p) {
    const t = p.type, q = p.props, lv = running && res && res.parts ? res.parts[p.id] : null;
    const lead = (a, b) => `<path ${LN} d="M-60 0H${a}M${b} 0H60"/>`;
    switch (t) {
      case "resistor": return lead(-30, 30) + `<polyline ${LN}${lv && lv.p > 0.25 ? ' style="stroke:#ffb347"' : ""} points="-30,0 -25,0 -20,-12 -10,12 0,-12 10,12 20,-12 25,0 30,0"/>`;
      case "rheo": {
        const ax = -30 + 60 * q.pos;
        return lead(-30, 30) + `<polyline ${LN} points="-30,0 -25,0 -20,-12 -10,12 0,-12 10,12 20,-12 25,0 30,0"/><path class="cln2" style="stroke:#ffd36b" d="M${ax} -46V-16M${ax - 7} -24l7 8 7 -8"/>`;
      }
      case "battery": return lead(-8, 8) + `<path ${LN} d="M-8 -22V22"/><path class="cln" stroke-width="6" d="M8 -12V12"/>`;
      case "led": {
        const c = LED_COLORS[q.color][2], burnt = lv && lv.burnt, b = lv && !burnt ? lv.bright : 0, lit = b > 0;
        const edge = burnt ? "#6b7a99" : lit ? c : "#7fb6ff", ec = burnt ? "#6b7a99" : lit ? "rgba(255,255,255,.55)" : "#7fb6ff";
        let h = "";
        if (lit) h += `<circle cx="0" cy="-26" r="34" style="fill:${c}" opacity="${(0.75 * b).toFixed(3)}" filter="url(#cglow)"/>` + (lv.i > q.imax / 1000 * 0.9 ? `<circle cx="0" cy="-26" r="18" fill="#fff" opacity="0.5" filter="url(#cglow)"/>` : "");
        h += `<path ${LN} d="M-60 0H-9V-4M60 0H9V-4"/>`;
        h += `<path class="cln" d="M-18 -6V-34A18 18 0 0 1 18 -34V-6Z" fill="${burnt ? "#1c1f2a" : lit ? c : "#12254a"}" fill-opacity="${burnt ? 1 : lit ? (0.25 + 0.65 * b).toFixed(3) : 1}" style="stroke:${edge}"/>`;
        h += `<path class="cln" d="M-22 -3.5H22V-8H-22Z" fill="#0a1630" style="stroke:${burnt ? "#6b7a99" : "#7fb6ff"}"/>`;
        h += `<path class="cln2" style="stroke:${ec}" d="M-7 -8V-30M-12 -30H-2M7 -8V-22M2 -22L4 -28H10L12 -22Z"/>`;
        h += `<path class="cln2" style="stroke:${lit ? "#fff" : "#7fb6ff"}" opacity="${lit ? (0.4 + 0.4 * b).toFixed(2) : 0.35}" d="M-11 -40A12 12 0 0 1 -3 -46"/>`;
        if (burnt) h += `<path class="cln2" style="stroke:#ff6b6b" d="M-4 -52L2 -42L-3 -36L4 -26L0 -18"/><path class="cln2" style="stroke:#6b7a99" opacity="0.6" d="M8 -58q4 -8 0 -14M-2 -62q-4 -8 1 -14"/>`;
        return h;
      }
      case "switch": {
        const col = q.closed ? "#8fe0b0" : "#7fb6ff";
        return lead(-26, 26) + `<circle cx="-26" cy="0" r="4" fill="#0a1630" stroke="#7fb6ff" stroke-width="3"/><circle cx="26" cy="0" r="4" fill="#0a1630" stroke="#7fb6ff" stroke-width="3"/>` +
          (q.closed ? `<path class="cln" style="stroke:${col}" d="M-22 -1L22 -1"/>` : `<path class="cln" d="M-22 -2L18 -26"/>`);
      }
      case "bulb": {
        if (lv && lv.burnt) return lead(-22, 22) + `<circle ${LN} cx="0" cy="0" r="22" fill="#0a1630" style="stroke:#6b7a99"/><path class="cln2" style="stroke:#6b7a99" d="M-15 -15L-4 -4M15 15L4 4M15 -15L-15 15"/><path class="cln2" style="stroke:#ff6b6b" d="M-6 -22L6 22"/>`;
        const b = lv ? lv.bright : 0, glow = b > 0 ? `<circle cx="0" cy="0" r="40" style="fill:#ffd36b" opacity="${(0.55 * b).toFixed(3)}" filter="url(#cglow)"/>` : "";
        return glow + lead(-22, 22) + `<circle ${LN} cx="0" cy="0" r="22" fill="${b > 0 ? "#ffd36b" : "#0a1630"}" fill-opacity="${b > 0 ? (0.15 + 0.75 * b).toFixed(3) : 1}" style="stroke:${b > 0 ? "#ffd36b" : "#7fb6ff"}"/><path class="cln2" style="stroke:${b > 0.5 ? "#fff3c4" : "#7fb6ff"}" d="M-15 -15L15 15M15 -15L-15 15"/>`;
      }
      case "ground": return `<path ${LN} d="M0 0V12M-20 12H20M-13 20H13M-6 28H6"/>`;
      case "voltmeter": case "ammeter": return lead(-22, 22) + `<circle ${LN} cx="0" cy="0" r="22" fill="#0a1630"/><g transform="rotate(${-p.rot * 90})"><text x="0" y="7" text-anchor="middle" fill="#7fb6ff" font-size="20" font-weight="700" font-family="Inter,sans-serif">${t === "voltmeter" ? "V" : "A"}</text></g>`;
    }
    return "";
  }
  function hitRect(p) { return p.type === "ground" ? [-24, -4, 24, 34] : p.type === "led" ? [-36, -56, 36, 8] : [-36, -28, 36, 28]; }
  function worldBox(p) {
    const [a, b, c, d] = hitRect(p); const pts = [[a, b], [c, b], [c, d], [a, d]].map(([x, y]) => { for (let r = 0; r < p.rot; r++) { const t = x; x = -y; y = t; } return [p.x + x, p.y + y]; });
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]); return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  function valueText(p) {
    const q = p.props;
    switch (p.type) {
      case "resistor": return fmtR(q.r);
      case "battery": return fmtV(q.v);
      case "led": return LED_COLORS[q.color][0] + ", " + fmtV(q.vf);
      case "switch": return q.closed ? '<tspan class="ok">closed</tspan>' : '<tspan class="wn">open</tspan>';
      case "bulb": return fmtR(q.r);
      case "rheo": return fmtR(q.rmax * q.pos) + " of " + fmtR(q.rmax);
      default: return "";
    }
  }

  /* ---------- wire routing ---------- */
  function segHitsBox(a, b, box) {
    const [x1, y1, x2, y2] = box, m = 2;
    if (a[0] === b[0]) { const x = a[0]; if (x <= x1 + m || x >= x2 - m) return false; const lo = Math.min(a[1], b[1]), hi2 = Math.max(a[1], b[1]); return hi2 > y1 + m && lo < y2 - m; }
    const y = a[1]; if (y <= y1 + m || y >= y2 - m) return false; const lo = Math.min(a[0], b[0]), hi2 = Math.max(a[0], b[0]); return hi2 > x1 + m && lo < x2 - m;
  }
  function route(a, b) {
    if (a[0] === b[0] || a[1] === b[1]) return [a, b];
    const c1 = [a, [b[0], a[1]], b], c2 = [a, [a[0], b[1]], b];
    const boxes = S.parts.map(worldBox);
    const score = (c) => { let n = 0; for (let i = 0; i < c.length - 1; i++) for (const bx of boxes) if (segHitsBox(c[i], c[i + 1], bx)) n++; return n; };
    return score(c2) < score(c1) ? c2 : c1;
  }
  const pts = (arr) => arr.map((q) => q[0] + "," + q[1]).join(" ");

  /* ---------- solver: Modified Nodal Analysis, exact for linear parts ---------- */
  const eng = (x, u) => {
    const a = Math.abs(x); if (a < 1e-12) return "0 " + u;
    const P = [[1e-9, "n"], [1e-6, "µ"], [1e-3, "m"], [1, ""], [1e3, "k"], [1e6, "M"]]; let b = P[0];
    for (const q of P) if (a >= q[0] * 0.9995) b = q;
    return +(x / b[0]).toPrecision(3) + " " + b[1] + u;
  };
  const engV = (x) => eng(x, "V"), engA = (x) => eng(x, "A"), engW = (x) => eng(x, "W");
  function gauss(A, z) {
    const n = z.length;
    for (let c = 0; c < n; c++) {
      let m = c; for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[m][c])) m = r;
      if (Math.abs(A[m][c]) < 1e-18) return null;
      if (m !== c) { [A[m], A[c]] = [A[c], A[m]]; [z[m], z[c]] = [z[c], z[m]]; }
      for (let r = c + 1; r < n; r++) { const f = A[r][c] / A[c][c]; if (!f) continue; for (let k = c; k < n; k++) A[r][k] -= f * A[c][k]; z[r] -= f * z[c]; }
    }
    const x = new Array(n).fill(0);
    for (let r = n - 1; r >= 0; r--) { let s = z[r]; for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k]; x[r] = s / A[r][r]; }
    return x;
  }
  const LED_RS = 1e-3; // 1 milliohm so parallel LEDs share current; changes a 2 V drop by about 20 microvolts
  function solve() {
    const parts = S.parts, out = { ok: false, parts: {}, wireI: {}, warn: [] };
    if (!parts.length) { out.empty = true; out.warn.push({ t: "info", m: "Add parts to the grid, then press Run." }); return out; }
    const par = {}, find = (k) => { if (!(k in par)) par[k] = k; while (par[k] !== k) { par[k] = par[par[k]]; k = par[k]; } return k; };
    const uni = (a, b) => { a = find(a); b = find(b); if (a !== b) par[a] = b; };
    const K = (pid, i) => pid + ":" + i;
    parts.forEach((p) => TYPES[p.type].pins.forEach((_, i) => find(K(p.id, i))));
    for (const w of S.wires) if (partById(w.a[0]) && partById(w.b[0])) uni(K(w.a[0], w.a[1]), K(w.b[0], w.b[1]));
    const grounds = parts.filter((p) => p.type === "ground"), bats = parts.filter((p) => p.type === "battery");
    grounds.slice(1).forEach((g) => uni(K(grounds[0].id, 0), K(g.id, 0)));
    const refKey = grounds.length ? K(grounds[0].id, 0) : bats.length ? K(bats[0].id, 1) : K(parts[0].id, 0), refRoot = find(refKey);
    const map = new Map(); let N = 0;
    const nid = (pid, i) => { const r = find(K(pid, i)); if (r === refRoot) return -1; if (!map.has(r)) map.set(r, N++); return map.get(r); };
    const els = parts.filter((p) => TYPES[p.type].pins.length === 2).map((p) => ({ p, a: nid(p.id, 0), b: nid(p.id, 1) }));
    for (const id in runState.burnt) if (!partById(+id)) delete runState.burnt[id];
    const burnt = runState.burnt, leds = els.filter((e) => e.p.type === "led");
    const rOf = (p) => p.type === "resistor" ? p.props.r : p.type === "bulb" ? p.props.r : p.type === "rheo" ? p.props.rmax * p.props.pos : 0;
    let sol = null, short = null, on = new Set();
    const build = () => {
      const Rs = [], Vs = [];
      for (const e of els) {
        const p = e.p;
        if (p.type === "resistor" || p.type === "rheo" || (p.type === "bulb" && !burnt[p.id])) Rs.push({ e, g: 1 / Math.max(rOf(p), 1e-3) });
        else if (p.type === "battery") Vs.push({ e, V: p.props.v, rs: 0 });
        else if (p.type === "ammeter" || (p.type === "switch" && p.props.closed)) Vs.push({ e, V: 0, rs: 0 });
        else if (p.type === "led" && on.has(p.id) && !burnt[p.id]) Vs.push({ e, V: p.props.vf, rs: LED_RS });
      }
      // a loop made only of ideal sources and wires has no unique answer: short circuit
      const sp = {}, sf = (k) => { if (!(k in sp)) sp[k] = k; while (sp[k] !== k) { sp[k] = sp[sp[k]]; k = sp[k]; } return k; };
      const act = [];
      for (const v of Vs) {
        const a = v.e.a < 0 ? N : v.e.a, b = v.e.b < 0 ? N : v.e.b;
        if (a === b) { if (v.V !== 0 && !v.rs) return { short: v.e.p }; if (v.V !== 0) { act.push(v); continue; } v.flat = true; continue; }
        if (!v.rs) { const ra = sf(a), rb = sf(b); if (ra === rb) return { short: v.e.p }; sp[ra] = rb; }
        act.push(v);
      }
      const M = act.length, n = N + M, A = Array.from({ length: n }, () => new Array(n).fill(0)), z = new Array(n).fill(0);
      for (let i = 0; i < N; i++) A[i][i] += 1e-12;
      for (const r of Rs) { const { a, b } = r.e; if (a >= 0) A[a][a] += r.g; if (b >= 0) A[b][b] += r.g; if (a >= 0 && b >= 0) { A[a][b] -= r.g; A[b][a] -= r.g; } }
      act.forEach((v, k) => { const { a, b } = v.e, row = N + k; if (a >= 0) { A[row][a] += 1; A[a][row] += 1; } if (b >= 0) { A[row][b] -= 1; A[b][row] -= 1; } A[row][row] -= v.rs; z[row] = v.V; });
      const x = gauss(A, z); if (!x) return { short: els[0].p };
      return { x, act, Rs, vflat: Vs.filter((v) => v.flat) };
    };
    const vAt = (x, i) => (i < 0 ? 0 : x[i]);
    for (let outer = 0; outer <= leds.length + els.length; outer++) {
      on = new Set(); sol = null;
      for (let it = 0; it < 80; it++) {
        const r = build(); if (r.short) { short = r.short; sol = null; break; }
        sol = r; let ch = false;
        for (const e of leds) {
          if (burnt[e.p.id]) continue;
          const vd = vAt(r.x, e.a) - vAt(r.x, e.b);
          if (on.has(e.p.id)) { const k = r.act.findIndex((v) => v.e === e); if (k >= 0 && r.x[N + k] < -1e-12) { on.delete(e.p.id); ch = true; } }
          else if (vd > e.p.props.vf + 1e-9) { on.add(e.p.id); ch = true; }
        }
        if (!ch) break;
      }
      if (!sol) break;
      let newBurn = false;
      for (const v of sol.act) {
        if (v.e.p.type === "led") { const i = sol.x[N + sol.act.indexOf(v)]; if (i > v.e.p.props.imax / 1000) { burnt[v.e.p.id] = { kind: "led", i }; newBurn = true; } }
      }
      for (const r of sol.Rs) {
        const p = r.e.p; if (p.type === "bulb") { const vd = vAt(sol.x, r.e.a) - vAt(sol.x, r.e.b), pw = vd * vd * r.g; if (pw > 2 * p.props.rated) { burnt[p.id] = { kind: "bulb", p: pw }; newBurn = true; } }
      }
      if (!newBurn) break;
    }
    if (short || !sol) {
      out.short = true; out.warn.push({ t: "err", m: "Short circuit: nothing limits the current here. Add a resistor in the loop or remove the wire." });
      for (const id in burnt) out.warn.push({ t: "err", m: partLabel(+id) + " burnt out." });
      return out;
    }
    const x = sol.x; out.ok = true;
    const I = {}, nodeSum = new Array(N).fill(0);
    sol.Rs.forEach((r) => { I[r.e.p.id] = (vAt(x, r.e.a) - vAt(x, r.e.b)) * r.g; });
    sol.act.forEach((v, k) => { I[v.e.p.id] = x[N + k]; });
    for (const e of els) {
      const p = e.p, vd = vAt(x, e.a) - vAt(x, e.b), i = I[p.id] || 0;
      const o = { vd, i, p: vd * i, bright: 0, burnt: !!burnt[p.id], on: false };
      if (p.type === "led") { o.on = on.has(p.id) && !o.burnt && i > 1e-9; o.bright = o.on ? Math.min(1, i / 0.02) : 0; if (o.burnt) { o.i = 0; o.p = 0; } }
      if (p.type === "bulb") { if (o.burnt) { o.i = 0; o.p = 0; } else o.bright = Math.min(1, o.p / p.props.rated); }
      if (p.type === "voltmeter") { o.i = 0; o.p = 0; }
      if (e.a >= 0) nodeSum[e.a] += o.i; if (e.b >= 0) nodeSum[e.b] -= o.i;
      if (Math.abs(o.i) < 1e-9) { o.i = 0; o.p = 0; if (p.type === "led") o.on = false, o.bright = 0; }
      out.parts[p.id] = o;
    }
    out.nodes = N; out.kcl = nodeSum.reduce((m, s) => Math.max(m, Math.abs(s)), 0);
    let sup = 0, used = 0; for (const id in out.parts) { const pp = out.parts[id]; if (pp.p < 0) sup -= pp.p; else used += pp.p; }
    out.sup = sup; out.used = used;
    // wire currents: spread each part's pin current over a spanning tree of the wire graph
    const adj = {}, s = {};
    const add = (k, w, side) => { (adj[k] = adj[k] || []).push([w, side]); };
    for (const w of S.wires) { if (!partById(w.a[0]) || !partById(w.b[0])) continue; add(K(w.a[0], w.a[1]), w, 0); add(K(w.b[0], w.b[1]), w, 1); }
    for (const e of els) { const o = out.parts[e.p.id]; s[K(e.p.id, 0)] = -o.i; s[K(e.p.id, 1)] = o.i; }
    const seen = new Set();
    for (const start in adj) {
      if (seen.has(start)) continue;
      const order = [], pe = {}; seen.add(start); const st = [start];
      while (st.length) { const k = st.pop(); order.push(k); for (const [w, side] of adj[k]) { const o = side === 0 ? K(w.b[0], w.b[1]) : K(w.a[0], w.a[1]); if (!seen.has(o)) { seen.add(o); pe[o] = [w, side === 0 ? 1 : -1, k]; st.push(o); } } }
      const acc = {}; for (const k of order) acc[k] = s[k] || 0;
      for (let q = order.length - 1; q > 0; q--) { const k = order[q], [w, sg, parent] = pe[k]; out.wireI[w.id] = (out.wireI[w.id] || 0) - sg * acc[k]; if (Math.abs(out.wireI[w.id]) < 1e-9) out.wireI[w.id] = 0; acc[parent] += acc[k]; }
    }
    // warnings
    for (const id in burnt) { const b = burnt[id], pl = partLabel(+id); out.warn.push({ t: "err", m: b.kind === "led" ? pl + " burnt out: it would carry " + engA(b.i) + ", more than its " + eng(partById(+id).props.imax / 1000, "A") + " limit. Fix the circuit, then press Reset." : pl + " blown: it would run at " + engW(b.p) + ", far above its " + engW(partById(+id).props.rated) + " rating. Fix the circuit, then press Reset." }); }
    for (const p of parts) { const o = out.parts[p.id]; if (!o) continue;
      if (p.type === "resistor" && o.p > 0.25) out.warn.push({ t: "warn", m: partLabel(p.id) + " dissipates " + engW(o.p) + ", above the common 1/4 W rating. It would get hot." });
      if (p.type === "bulb" && !o.burnt && o.p > p.props.rated) out.warn.push({ t: "warn", m: partLabel(p.id) + " is over-driven: " + engW(o.p) + " against " + engW(p.props.rated) + " rated." });
    }
    const anyI = Object.values(out.parts).some((o) => Math.abs(o.i) > 1e-9);
    if (!bats.length) out.warn.push({ t: "info", m: "No battery yet. Add one to power the circuit." });
    else if (!anyI && !Object.keys(burnt).length) out.warn.push({ t: "info", m: "Open circuit: no current flows. Check for an open switch or a missing wire." });
    return out;
  }
  function partLabel(id) { const p = partById(id); return p ? labelOf(p) : "Part"; }

  /* ---------- render ---------- */
  function render() {
    res = running ? solve() : null;
    world.textContent = "";
    dots = [];
    world.setAttribute("transform", `translate(${view.x} ${view.y}) scale(${view.k})`);
    cv.style.backgroundSize = `${G * view.k}px ${G * view.k}px`;
    cv.style.backgroundPosition = `${view.x - 0.5}px ${view.y - 0.5}px`;
    const gw = el("g", {}, world), gp = el("g", {}, world), gl = el("g", {}, world), gpin = el("g", {}, world);
    // connection counts per pin
    const cnt = {};
    for (const w of S.wires) { for (const e of [w.a, w.b]) { const k = e[0] + ":" + e[1]; cnt[k] = (cnt[k] || 0) + 1; } }
    for (const w of S.wires) {
      const pa = partById(w.a[0]), pb = partById(w.b[0]); if (!pa || !pb) continue;
      const path = route(pinPos(pa, w.a[1]), pinPos(pb, w.b[1]));
      const s = sel && sel.kind === "wire" && sel.id === w.id;
      el("polyline", { points: pts(path), class: "cwire" + (s ? " sel" : "") }, gw);
      const fi = running && res && res.ok ? res.wireI[w.id] || 0 : 0;
      if (Math.abs(fi) > 1e-9) { const gd = el("g", { class: "cdots" }, gw), segs = [], cum = [0]; for (let q = 0; q < path.length - 1; q++) { const l = Math.hypot(path[q + 1][0] - path[q][0], path[q + 1][1] - path[q][1]); segs.push(l); cum.push(cum[q] + l); } const len = cum[cum.length - 1], n = Math.max(1, Math.floor(len / 24)); if (len > 0) dots.push({ path, cum, len, n, sp: 24 * 0 + Math.min(170, 22 + 40 * Math.log10(1 + Math.abs(fi) * 1000)) * (fi > 0 ? 1 : -1), cs: Array.from({ length: n }, () => el("circle", { r: 3.6, class: "cdot2" }, gd)) }); }
      const h = el("polyline", { points: pts(path), class: "cwhit" }, gw); h.dataset.wire = w.id;
    }
    if (wf) {
      const pa = partById(wf.pid), a = pinPos(pa, wf.i);
      let b = [wf.px, wf.py];
      const tgt = pinNear(wf.px, wf.py, wf.pid, wf.i); if (tgt) b = pinPos(partById(tgt[0]), tgt[1]);
      el("polyline", { points: pts(route(a, b)), class: "cwire pv" }, gw);
    }
    for (const p of S.parts) {
      const g = el("g", { class: "cpart", transform: `translate(${p.x} ${p.y}) rotate(${p.rot * 90})` }, gp);
      g.dataset.part = p.id;
      const [a, b, c, d] = hitRect(p);
      el("rect", { x: a, y: b, width: c - a, height: d - b, fill: "transparent" }, g);
      g.insertAdjacentHTML("beforeend", body(p));
      if (sel && sel.kind === "part" && sel.id === p.id) el("rect", { x: a - 4, y: b - 4, width: c - a + 8, height: d - b + 8, rx: 10, class: "csel" }, g);
      // label (unrotated)
      const odd = p.rot % 2 === 1, v = valueText(p);
      const t = el("text", { class: "clbl", x: odd ? p.x + (p.type === "led" ? 60 : 34) : p.x, y: odd ? p.y - 2 : p.y - (p.type === "battery" ? 48 : p.type === "rheo" ? 56 : p.type === "led" ? 62 : 36), "text-anchor": odd ? "start" : "middle" }, gl);
      t.style.pointerEvents = "none";
      if (running && res && res.ok && res.parts[p.id] && p.type !== "ground") {
        const lo = res.parts[p.id], lt = el("text", { class: "clv", x: odd ? p.x + (p.type === "led" ? 60 : 34) : p.x, y: odd ? p.y + 16 : p.y + 50, "text-anchor": odd ? "start" : "middle" }, gl); lt.style.pointerEvents = "none";
        lt.textContent = p.type === "voltmeter" ? engV(lo.vd) : p.type === "ammeter" ? engA(lo.i) : p.type === "switch" ? engA(lo.i) : engV(lo.vd) + " · " + engA(Math.abs(lo.i));
      }
      if (p.type === "ground") t.setAttribute("y", p.y - 8), t.setAttribute("x", p.x + 0), t.textContent = "";
      else t.innerHTML = labelOf(p) + (v ? '  <tspan class="v">' + v + "</tspan>" : "");
      if (p.type === "battery") { const pl = el("text", { x: pinPosPlus(p)[0], y: pinPosPlus(p)[1], fill: "#9bb3d9", "font-size": 16, "font-weight": 700, "text-anchor": "middle", "font-family": "Inter,sans-serif" }, gl); pl.textContent = "+"; pl.style.pointerEvents = "none"; }
    }
    for (const p of S.parts) TYPES[p.type].pins.forEach((_, i) => {
      const [x, y] = pinPos(p, i), k = p.id + ":" + i;
      const hit = el("circle", { cx: x, cy: y, r: 9, class: "cpin" }, gpin); hit.dataset.pin = p.id + "," + i;
      const dot = el("circle", { cx: x, cy: y, r: cnt[k] ? 0 : 3.5, class: "cpd" }, gpin);
      if (cnt[k] >= 2) el("circle", { cx: x, cy: y, r: 5, class: "cjn" }, gpin);
      if (wf) { const near = pinNear(wf.px, wf.py, wf.pid, wf.i); if (near && near[0] === p.id && near[1] === i) { dot.setAttribute("r", 6); dot.classList.add("hot"); } else if (!cnt[k]) dot.setAttribute("r", 4.5); }
    });
    chrome(); updateLive();
  }
  function pinPosPlus(p) { // "+" marker above the anode side (pin 0)
    let [x, y] = [-22, -28]; for (let r = 0; r < p.rot; r++) { const t = x; x = -y; y = t; } return [p.x + x, p.y + y];
  }
  function pinNear(px, py, ex, ei) {
    let best = null, bd = 16 * 16;
    for (const p of S.parts) TYPES[p.type].pins.forEach((_, i) => { if (p.id === ex && i === ei) return; const [x, y] = pinPos(p, i), d = (x - px) ** 2 + (y - py) ** 2; if (d < bd) { bd = d; best = [p.id, i]; } });
    return best;
  }

  /* ---------- chrome: toolbar, status, props ---------- */
  const ic = {
    undo: '<path d="M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3"/>', redo: '<path d="M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3"/>',
    wire: '<path d="M4 18l6-6 4 4 6-8"/><circle cx="4" cy="18" r="1.5"/><circle cx="20" cy="8" r="1.5"/>', del: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>', rot: '<path d="M20 12a8 8 0 1 1-3-6.2M20 4v5h-5"/>',
  };
  const ib = (n) => `<svg viewBox="0 0 24 24">${ic[n]}</svg>`;
  function buildBar() {
    $("cbar").innerHTML =
      `<div class="csep"></div><button class="cbtn" id="b-undo" title="Undo (Ctrl+Z)">${ib("undo")}</button><button class="cbtn" id="b-redo" title="Redo (Ctrl+Y)">${ib("redo")}</button>` +
      `<button class="cbtn" id="b-wire" title="Wire mode (W): parts stay put, drag from pin to pin">${ib("wire")}<span>Wire</span></button>` +
      `<button class="cbtn" id="b-rot" title="Rotate (R)">${ib("rot")}<span>Rotate</span></button>` +
      `<button class="cbtn" id="b-del" title="Delete (Del)">${ib("del")}<span>Delete</span></button><button class="cbtn" id="b-fit" title="Fit to screen (0)">${ib("fit")}<span>Fit</span></button>`;
    $("b-undo").onclick = undo; $("b-redo").onclick = redo; $("b-wire").onclick = () => setWireMode(!wireMode);
    $("b-rot").onclick = rotateSel; $("b-del").onclick = delSel; $("b-fit").onclick = fit;
  }
  function setWireMode(on) { wireMode = on; cv.classList.toggle("wiremode", on); chrome(); }
  function chrome() {
    const u = $("b-undo"); if (!u) return;
    u.disabled = hi <= 0; $("b-redo").disabled = hi >= hist.length - 1;
    $("b-wire").classList.toggle("on", wireMode);
    $("b-del").disabled = running || !sel; $("b-rot").disabled = running || !(sel && sel.kind === "part");
    if (running) { u.disabled = true; $("b-redo").disabled = true; $("b-wire").disabled = true; } else $("b-wire").disabled = false;
    $("b-clear").disabled = running;
    $("cempty").style.display = S.parts.length ? "none" : "flex";
    $("csb").innerHTML = `<span><i class="cdot${running ? (res && res.short ? " bad" : " cdlive") : ""}"></i>${running ? (res && res.short ? "Short circuit" : "Running") : "Editing"}</span><span>${S.parts.length} ${S.parts.length === 1 ? "part" : "parts"} · ${S.wires.length} ${S.wires.length === 1 ? "wire" : "wires"}</span><span>Grid snap on</span><span class="fl"></span><span>${running ? "Click a switch to flip it · drag the pot slider · Stop to edit" : wf ? "Click a pin to finish the wire · Esc cancels" : "Drag from a pin to another pin to draw a wire"}</span>`;
    if (!skipProps) props();
  }

  /* ---------- properties ---------- */
  function parseSI(s) {
    const m = String(s).trim().replace(",", ".").match(/^([0-9]*\.?[0-9]+)\s*([kKmMuµ]?)\s*[ΩVWAvwa]?[a-z]*$/);
    if (!m) return NaN; const x = parseFloat(m[1]), u = m[2];
    return u === "k" || u === "K" ? x * 1e3 : u === "M" ? x * 1e6 : u === "m" ? x * 1e-3 : u === "u" || u === "µ" ? x * 1e-6 : x;
  }
  const RCHIPS = [100, 220, 330, 470, 1000, 4700, 10000], VCHIPS = [1.5, 3, 5, 9, 12];
  function field(label, unit, value, id) { return `<label>${label}</label><div class="cin" id="f-${id}"><input id="i-${id}" value="${value}" inputmode="decimal" autocomplete="off" spellcheck="false"><i>${unit}</i></div>`; }
  function chips(list, cur, fmt, id) { return `<div class="cchips">${list.map((v) => `<span class="cchip${Math.abs(v - cur) < 1e-9 ? " on" : ""}" data-${id}="${v}">${fmt(v)}</span>`).join("")}</div>`; }
  function props() {
    const pn = $("cpn");
    if (!sel) {
      pn.innerHTML = `<div id="clive"></div><div class="hm"><h4>Circuit</h4><div class="ccard"><small>Parts</small>${S.parts.length ? S.parts.map(labelOf).join(" · ") : "None yet"}</div>` +
        `<h4 style="margin-top:18px">How it works</h4><div class="ccard">Drag a part from the left onto the grid.<br>Drag from a pin (the small dot) to another pin to draw a wire.<br>Click a part to edit its value.<br><br><b>R</b> rotate · <b>Del</b> delete · <b>W</b> wire mode · <b>0</b> fit · <b>Ctrl+Z</b> undo</div></div>`;
      return;
    }
    if (sel.kind === "wire") { pn.innerHTML = `<h4>Selected</h4><div class="tt">Wire</div><div class="sub">Joins two pins.</div><div id="clive"></div><div class="crow2"><button class="cbtn" id="p-del">${ib("del")}Delete</button></div>`; $("p-del").onclick = delSel; return; }
    const p = partById(sel.id); if (!p) { pn.innerHTML = ""; return; }
    const q = p.props; let h = `<h4>Selected</h4><div class="tt">${p.type === "led" ? "LED " + p.n : p.type === "ground" ? "Ground" : TYPES[p.type].name + " " + labelOf(p)}</div>`;
    switch (p.type) {
      case "resistor": h += `<div class="sub">Click a value or type your own, for example 4.7k.</div>` + field("Resistance", "Ω", trim(q.r), "r") + chips(RCHIPS, q.r, fmtR, "r"); break;
      case "battery": h += `<div class="sub">Ideal DC source. The long plate is the + side.</div>` + field("Voltage", "V", trim(q.v), "v") + chips(VCHIPS, q.v, fmtV, "v"); break;
      case "led": h += `<div class="sub">Fixed-drop LED model: it drops its forward voltage whenever current flows.</div><label>Colour</label><div class="cchips">${Object.keys(LED_COLORS).map((c) => `<span class="cchip${q.color === c ? " on" : ""}" data-color="${c}">${LED_COLORS[c][0]}</span>`).join("")}</div>` + field("Forward voltage", "V", trim(q.vf), "vf") + field("Max current", "mA", trim(q.imax), "imax"); break;
      case "switch": h += `<div class="sub">Click the switch on the grid, or press S.</div><div class="crow2" style="margin-top:0"><button class="cbtn${q.closed ? " on" : ""}" id="p-sw">${q.closed ? "Closed" : "Open"}</button></div>`; break;
      case "bulb": h += `<div class="sub">A lamp that behaves as a resistor. It glows with its power.</div>` + field("Resistance", "Ω", trim(q.r), "r") + field("Rated power", "W", trim(q.rated), "rated"); break;
      case "rheo": h += `<div class="sub">Slide the wiper to change the resistance.</div><label>Wiper position</label><input class="cslide" id="i-pos" type="range" min="0" max="100" value="${Math.round(q.pos * 100)}"><div class="ccard" style="margin-top:8px"><small>Resistance now</small><span class="cbig" id="rnow">${trim(q.rmax * q.pos)}</span><span class="cunit">Ω</span></div>` + field("Total resistance", "Ω", trim(q.rmax), "rmax"); break;
      case "ground": h += `<div class="sub">The 0 V reference. Voltages are measured from here.</div>`; break;
      case "voltmeter": h += `<div class="sub">Ideal voltmeter: connect its two pins across a part. It draws no current.</div>`; break;
      case "ammeter": h += `<div class="sub">Ideal ammeter: put it in the path of the current. It has no resistance.</div>`; break;
    }
    h += `<div id="clive"></div><div class="crow2"><button class="cbtn" id="p-rot">${ib("rot")}Rotate</button><button class="cbtn" id="p-del">${ib("del")}Delete</button></div>`;
    pn.innerHTML = h;
    $("p-rot").onclick = rotateSel; $("p-del").onclick = delSel;
    const num = (id, key, min, max, conv) => {
      const inp = $("i-" + id); if (!inp) return;
      const apply = () => { const v = parseSI(inp.value); if (!(v >= min && v <= max)) { $("f-" + id).classList.add("bad"); return; } q[key] = conv ? conv(v) : v; commit(); render(); };
      inp.onchange = apply; inp.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); apply(); } e.stopPropagation(); };
    };
    num("r", "r", 0.001, 1e9); num("v", "v", 0.001, 1000); num("vf", "vf", 0.1, 50); num("imax", "imax", 0.1, 100000, (v) => v); num("rated", "rated", 0.001, 1000); num("rmax", "rmax", 1, 1e9);
    pn.querySelectorAll("[data-r]").forEach((c) => (c.onclick = () => { q.r = +c.dataset.r; commit(); render(); }));
    pn.querySelectorAll("[data-v]").forEach((c) => (c.onclick = () => { q.v = +c.dataset.v; commit(); render(); }));
    pn.querySelectorAll("[data-color]").forEach((c) => (c.onclick = () => { q.color = c.dataset.color; q.vf = LED_COLORS[q.color][1]; commit(); render(); }));
    if ($("p-sw")) $("p-sw").onclick = () => { q.closed = !q.closed; commit(); render(); };
    const sl = $("i-pos"); if (sl) { sl.oninput = () => { q.pos = sl.value / 100; $("rnow").textContent = trim(q.rmax * q.pos); renderKeep(); }; sl.onchange = () => { commit(); render(); }; }
  }
  let skipProps = false;
  function renderKeep() { skipProps = true; render(); skipProps = false; }


  /* ---------- run / live view ---------- */
  let raf = 0, t0 = performance.now();
  function frame(now) {
    raf = 0; if (!running) return;
    const t = (now - t0) / 1000;
    for (const d of dots) {
      const off = ((t * d.sp) % 24 + 24) % 24;
      d.cs.forEach((c, k) => {
        let dist = (k * 24 + off) % (d.n * 24); if (dist > d.len) dist = dist % d.len;
        let q = 0; while (q < d.cum.length - 2 && dist > d.cum[q + 1]) q++;
        const a = d.path[q], b = d.path[q + 1], l = d.cum[q + 1] - d.cum[q] || 1, f = Math.min(1, Math.max(0, (dist - d.cum[q]) / l));
        c.setAttribute("cx", a[0] + (b[0] - a[0]) * f); c.setAttribute("cy", a[1] + (b[1] - a[1]) * f);
      });
    }
    raf = requestAnimationFrame(frame);
  }
  function setRun(on) {
    running = on; if (!on) { runState = { burnt: {} }; res = null; }
    wf = null; document.body.classList.toggle("running", on);
    const b = $("b-run"); b.classList.toggle("stop", on); b.querySelector("span").textContent = on ? "Stop" : "Run";
    $("b-reset").hidden = !on; render();
    if (on && !raf) raf = requestAnimationFrame(frame);
  }
  function updateLive() {
    const wl = $("cwl"); if (wl) { wl.innerHTML = running && res ? res.warn.map((w) => `<div class="cw ${w.t}"><i></i>${w.m}</div>`).join("") : ""; }
    const box = $("clive"); if (!box) return;
    if (!running || !res) { box.innerHTML = ""; return; }
    if (res.short) { box.innerHTML = `<div class="ccard bad">Not solved. Fix the short circuit and the numbers come back.</div>`; return; }
    if (!res.ok) { box.innerHTML = ""; return; }
    const row = (k, v) => `<div class="lrow"><span>${k}</span><b>${v}</b></div>`;
    if (sel && sel.kind === "wire") { box.innerHTML = `<div class="ccard"><small>Live</small>${row("Current", engA(Math.abs(res.wireI[sel.id] || 0)))}</div>`; return; }
    if (sel && sel.kind === "part") {
      const p = partById(sel.id), o = res.parts[p.id]; if (!o) { box.innerHTML = ""; return; }
      let h = "";
      if (p.type === "voltmeter") h = row("Reading", engV(o.vd));
      else if (p.type === "ammeter") h = row("Reading", engA(o.i));
      else {
        h = row("Voltage across", engV(o.vd)) + row("Current", engA(Math.abs(o.i)));
        h += row(p.type === "battery" && o.p < 0 ? "Power supplied" : "Power", engW(Math.abs(o.p)));
        if (p.type === "led") h += row("State", o.burnt ? "Burnt out" : o.on ? "On, " + Math.round(o.bright * 100) + "% bright" : "Off");
        if (p.type === "bulb") h += row("Glow", o.burnt ? "Blown" : Math.round(o.bright * 100) + "% of rated");
        if (p.type === "rheo") h += row("Resistance now", fmtR(Math.max(p.props.rmax * p.props.pos, 0.001)));
      }
      box.innerHTML = `<div class="ccard"><small>Live</small>${h}</div>`; return;
    }
    const rows = S.parts.filter((p) => res.parts[p.id] && p.type !== "voltmeter" && p.type !== "ammeter").map((p) => { const o = res.parts[p.id]; return `<tr class="${p.type === "battery" ? "src" : ""}"><td>${labelOf(p)}</td><td>${engV(o.vd)}</td><td>${engA(Math.abs(o.i))}</td><td>${engW(Math.abs(o.p))}</td></tr>`; }).join("");
    const kok = res.kcl < 1e-9;
    box.innerHTML = `<div class="ccard"><small>Live values</small><table class="ctb"><tr><th></th><th>V</th><th>I</th><th>P</th></tr>${rows}</table></div>` +
      `<div class="ccard"><small>Checks</small><div class="chk ${kok ? "ok" : "no"}">Current law: what flows in equals what flows out at all ${res.nodes + 1} nodes (error under 1 nA).</div><div class="chk ${Math.abs(res.sup - res.used) < 1e-6 * Math.max(1, res.sup) ? "ok" : "no"}">Energy: sources supply ${engW(res.sup)}, parts use ${engW(res.used)}.</div></div>`;
  }

  /* ---------- actions ---------- */
  function addPart(type, x, y) {
    const p = { id: S.nextId++, type, x: snap(x), y: snap(y), rot: 0, n: newLabel(type), props: TYPES[type].def() };
    S.parts.push(p); sel = { kind: "part", id: p.id }; commit(); render();
  }
  function freeSpot() {
    const r = svg.getBoundingClientRect(), cx = (r.width / 2 - view.x) / view.k, cy = (r.height / 2 - view.y) / view.k;
    const ring = [[0, 0], [160, 0], [-160, 0], [0, 120], [0, -120], [160, 120], [-160, 120], [160, -120], [-160, -120], [320, 0], [-320, 0], [0, 240], [0, -240]];
    for (const [dx, dy] of ring) { const x = snap(cx + dx), y = snap(cy + dy); if (!S.parts.some((p) => Math.abs(p.x - x) < 120 && Math.abs(p.y - y) < 70)) return [x, y]; }
    return [snap(cx + 40), snap(cy + 40)];
  }
  function delSel() {
    if (!sel) return;
    if (sel.kind === "part") { S.parts = S.parts.filter((p) => p.id !== sel.id); S.wires = S.wires.filter((w) => w.a[0] !== sel.id && w.b[0] !== sel.id); }
    else S.wires = S.wires.filter((w) => w.id !== sel.id);
    sel = null; commit(); render();
  }
  function rotateSel() { if (sel && sel.kind === "part") { const p = partById(sel.id); p.rot = (p.rot + 1) % 4; commit(); render(); } }
  function addWire(a, b) {
    if (a[0] === b[0] && a[1] === b[1]) return;
    if (S.wires.some((w) => (w.a[0] === a[0] && w.a[1] === a[1] && w.b[0] === b[0] && w.b[1] === b[1]) || (w.a[0] === b[0] && w.a[1] === b[1] && w.b[0] === a[0] && w.b[1] === a[1]))) return;
    const w = { id: S.nextId++, a, b }; S.wires.push(w); sel = { kind: "wire", id: w.id }; commit(); render();
  }
  function fit() {
    const r = svg.getBoundingClientRect();
    if (!S.parts.length) { view = { x: r.width / 2, y: r.height / 2, k: 1 }; return render(); }
    let x1 = 1e9, y1 = 1e9, x2 = -1e9, y2 = -1e9;
    for (const p of S.parts) { x1 = Math.min(x1, p.x - 120); y1 = Math.min(y1, p.y - 120); x2 = Math.max(x2, p.x + 120); y2 = Math.max(y2, p.y + 120); }
    const k = Math.min(1.6, Math.max(0.4, Math.min(r.width / (x2 - x1), r.height / (y2 - y1))));
    view = { k, x: r.width / 2 - ((x1 + x2) / 2) * k, y: r.height / 2 - ((y1 + y2) / 2) * k }; render();
  }

  /* ---------- pointer interaction on the canvas ---------- */
  svg.addEventListener("pointerdown", (e) => {
    if (e.button === 2) return;
    const [wx, wy] = toWorld(e), pinEl = e.target.closest && e.target.closest("[data-pin]");
    if (wf && wf.click) { // finishing a click-click wire
      const t = pinEl ? pinEl.dataset.pin.split(",").map(Number) : pinNear(wx, wy, wf.pid, wf.i);
      const from = [wf.pid, wf.i]; wf = null; svg.classList.remove("wiring");
      if (t) addWire(from, [t[0], t[1]]); else render();
      e.preventDefault(); return;
    }
    if (running) {
      const pe = e.target.closest && e.target.closest("[data-part]"), we = e.target.closest && e.target.closest("[data-wire]");
      if (pe) { const p = partById(+pe.dataset.part); sel = { kind: "part", id: p.id }; if (p.type === "switch") { p.props.closed = !p.props.closed; commit(); } render(); e.preventDefault(); return; }
      if (we) { sel = { kind: "wire", id: +we.dataset.wire }; render(); e.preventDefault(); return; }
      sel = null; pan = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; svg.setPointerCapture(e.pointerId); render(); return;
    }
    if (pinEl) {
      const [pid, i] = pinEl.dataset.pin.split(",").map(Number); wf = { pid, i, click: false, moved: false, px: wx, py: wy, sx: e.clientX, sy: e.clientY };
      svg.setPointerCapture(e.pointerId); e.preventDefault(); render(); return;
    }
    const partEl = e.target.closest && e.target.closest("[data-part]"), wireEl = e.target.closest && e.target.closest("[data-wire]");
    if (partEl && !wireMode) {
      const p = partById(+partEl.dataset.part); sel = { kind: "part", id: p.id };
      drag = { id: p.id, ox: p.x, oy: p.y, wx, wy, moved: false }; svg.setPointerCapture(e.pointerId); e.preventDefault(); render(); return;
    }
    if (wireEl) { sel = { kind: "wire", id: +wireEl.dataset.wire }; render(); e.preventDefault(); return; }
    if (partEl) { sel = { kind: "part", id: +partEl.dataset.part }; render(); return; }
    sel = null; pan = { sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y }; svg.setPointerCapture(e.pointerId); render();
  });
  svg.addEventListener("pointermove", (e) => {
    const [wx, wy] = toWorld(e);
    if (wf) { wf.px = wx; wf.py = wy; if (!wf.click && Math.hypot(e.clientX - wf.sx, e.clientY - wf.sy) > 6) wf.moved = true; render(); return; }
    if (drag) {
      const p = partById(drag.id), nx = snap(drag.ox + wx - drag.wx), ny = snap(drag.oy + wy - drag.wy);
      if (nx !== p.x || ny !== p.y) { p.x = nx; p.y = ny; drag.moved = true; render(); } return;
    }
    if (pan) { view.x = pan.vx + e.clientX - pan.sx; view.y = pan.vy + e.clientY - pan.sy; render(); }
  });
  svg.addEventListener("pointerup", (e) => {
    const [wx, wy] = toWorld(e);
    if (wf && !wf.click) {
      const t = pinNear(wx, wy, wf.pid, wf.i), from = [wf.pid, wf.i];
      if (wf.moved) { wf = null; if (t) addWire(from, t); else render(); }
      else { wf.click = true; svg.classList.add("wiring"); render(); }
    }
    if (drag) { if (drag.moved) commit(); drag = null; }
    pan = null;
  });
  svg.addEventListener("dblclick", (e) => { if (running) return; const pe = e.target.closest && e.target.closest("[data-part]"); if (pe) { const p = partById(+pe.dataset.part); if (p && p.type === "switch") { p.props.closed = !p.props.closed; commit(); render(); } } });
  svg.addEventListener("wheel", (e) => {
    e.preventDefault(); const r = svg.getBoundingClientRect(), mx = e.clientX - r.left, my = e.clientY - r.top;
    const k = Math.min(2.5, Math.max(0.35, view.k * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
    view.x = mx - (mx - view.x) * (k / view.k); view.y = my - (my - view.y) * (k / view.k); view.k = k; render();
  }, { passive: false });
  svg.addEventListener("contextmenu", (e) => e.preventDefault());

  /* ---------- keyboard ---------- */
  document.addEventListener("keydown", (e) => {
    if (/^(INPUT|TEXTAREA|SELECT)$/.test((e.target.tagName || ""))) return;
    const k = e.key.toLowerCase(), c = e.ctrlKey || e.metaKey;
    if (!$("cmodal").hidden) { if (k === "escape") closeModal(); return; }
    if (e.key === "?") { openHelp(); return; }
    if (running) { if (k === "escape") { sel = null; render(); } else if (k === "0") fit(); else if (!c && k === "s" && sel && sel.kind === "part") { const p = partById(sel.id); if (p.type === "switch") { p.props.closed = !p.props.closed; commit(); render(); } } return; }
    if (c && k === "z") { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (c && k === "y") { e.preventDefault(); redo(); }
    else if (k === "delete" || k === "backspace") { e.preventDefault(); delSel(); }
    else if (k === "escape") { if (wf) { wf = null; svg.classList.remove("wiring"); render(); } else { sel = null; render(); } }
    else if (!c && k === "r") rotateSel();
    else if (!c && k === "w") setWireMode(!wireMode);
    else if (!c && k === "0") fit();
    else if (!c && k === "s" && sel && sel.kind === "part") { const p = partById(sel.id); if (p.type === "switch") { p.props.closed = !p.props.closed; commit(); render(); } }
  });

  /* ---------- palette (drag or click to place) ---------- */
  const PICON = {
    battery: '<path d="M2 14h14M16 5v18M24 9v10M24 14h20"/>', ground: '<path d="M23 3v10M12 13h22M16 18h14M20 23h6"/>', resistor: '<path d="M2 14h8l3-8 6 16 6-16 3 8h16"/>',
    led: '<path d="M2 24h14M30 24h14M16 24V12M30 24V12M12 12h22M15 12V8a8 8 0 0 1 16 0v4M19 12V8M27 12V8"/>', switch: '<path d="M2 18h12M32 18h12"/><circle cx="14" cy="18" r="2"/><circle cx="32" cy="18" r="2"/><path d="M14 18l16-9"/>',
    bulb: '<circle cx="23" cy="14" r="9"/><path d="M17 8l12 12M29 8L17 20M2 14h12M32 14h12"/>', rheo: '<path d="M2 18h8l3-7 6 14 6-14 3 7h16M23 3v8M19 7l4 4 4-4"/>',
    voltmeter: '<circle cx="23" cy="14" r="10"/><path d="M19 10l4 9 4-9M2 14h11M33 14h11"/>', ammeter: '<circle cx="23" cy="14" r="10"/><path d="M18 19l5-10 5 10M20 16h6M2 14h11M33 14h11"/>',
  };
  function buildPalette() {
    let h = "";
    for (const [g, list] of PALETTE) h += `<div class="cgrp"><h4>${g}</h4><div class="cpg">${list.map((t) => `<div class="cpi" data-type="${t}"><svg viewBox="0 0 46 28">${PICON[t]}</svg>${TYPES[t].name === "Variable resistor" ? "Pot" : TYPES[t].name}</div>`).join("")}</div></div>`;
    h += `<div class="cgrp"><h4>Later</h4><div class="cpg"><div class="cpi soon"><svg viewBox="0 0 46 28"><path d="M2 14h18M20 5v18M26 5v18M26 14h18"/></svg>Capacitor<small>Later</small></div><div class="cpi soon"><svg viewBox="0 0 46 28"><path d="M2 14h6c0-8 8-8 8 0 0-8 8-8 8 0 0-8 8-8 8 0h6"/></svg>Coil<small>Later</small></div></div></div>`;
    $("cpal").innerHTML = h;
    $("cpal").querySelectorAll(".cpi[data-type]").forEach((it) => {
      let st = null, ghost = null;
      it.addEventListener("pointerdown", (e) => { st = { x: e.clientX, y: e.clientY, moved: false }; it.setPointerCapture(e.pointerId); });
      it.addEventListener("pointermove", (e) => {
        if (!st) return; if (!st.moved && Math.hypot(e.clientX - st.x, e.clientY - st.y) > 6) { st.moved = true; ghost = document.createElement("div"); ghost.className = "cghost"; ghost.textContent = it.textContent; document.body.appendChild(ghost); }
        if (ghost) { ghost.style.left = e.clientX + 10 + "px"; ghost.style.top = e.clientY + 10 + "px"; }
      });
      it.addEventListener("pointerup", (e) => {
        if (!st) return; const type = it.dataset.type;
        if (running) { if (ghost) ghost.remove(); st = null; ghost = null; return; }
        if (ghost) { ghost.remove(); const r = svg.getBoundingClientRect(); if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { const [wx, wy] = toWorld(e); addPart(type, wx, wy); } }
        else { const [x, y] = freeSpot(); addPart(type, x, y); }
        st = null; ghost = null;
      });
    });
  }


  /* ---------- examples, save / open, help ---------- */
  const EXAMPLES = [
    { name: "LED with a resistor", note: "The resistor sets the current: (9 V − 2 V) / 330 Ω = 21.2 mA.",
      parts: [["battery", -200, 60, 0, { v: 9 }], ["resistor", 0, -60, 0, { r: 330 }], ["led", 200, -60, 0, {}]], wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 0, 1]] },
    { name: "Voltage divider", note: "12 V across 1 kΩ and 2 kΩ. The voltmeter reads 8 V across the 2 kΩ.",
      parts: [["battery", -200, 60, 0, { v: 12 }], ["resistor", 0, -60, 0, { r: 1000 }], ["resistor", 200, -60, 0, { r: 2000 }], ["voltmeter", 200, -180, 0, {}], ["ground", -140, 140, 0, {}]],
      wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 0, 1], [3, 0, 2, 0], [3, 1, 2, 1], [4, 0, 0, 1]] },
    { name: "Resistors in parallel", note: "Two branches share the same 9 V. The battery supplies the sum of both currents.",
      parts: [["battery", -200, 60, 0, { v: 9 }], ["resistor", 40, 0, 1, { r: 330 }], ["resistor", 200, 0, 1, { r: 470 }]], wires: [[0, 0, 1, 0], [1, 0, 2, 0], [1, 1, 2, 1], [0, 1, 1, 1]] },
    { name: "Switch and bulb", note: "Press Run, then click the switch to turn the bulb on and off.",
      parts: [["battery", -200, 60, 0, { v: 9 }], ["switch", -20, -60, 0, { closed: false }], ["bulb", 160, -60, 0, {}]], wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 0, 1]] },
    { name: "Bulbs: series vs parallel", note: "Same battery, same bulbs. Compare how bright each pair glows.",
      parts: [["battery", -300, -160, 0, { v: 9 }], ["bulb", -60, -260, 0, {}], ["bulb", 160, -260, 0, {}], ["battery", -300, 220, 0, { v: 9 }], ["bulb", 0, 160, 1, {}], ["bulb", 180, 160, 1, {}]],
      wires: [[0, 0, 1, 0], [1, 1, 2, 0], [2, 1, 0, 1], [3, 0, 4, 0], [4, 0, 5, 0], [4, 1, 5, 1], [3, 1, 4, 1]] },
  ];
  function loadState(ns) { S = ns; sel = null; wf = null; runState = { burnt: {} }; hist = [snapshot()]; hi = 0; try { localStorage.setItem(DRAFT, snapshot()); } catch (e) {} fit(); chrome(); }
  function fromExample(ex) {
    const ns = { parts: [], wires: [], nextId: 1 }, ids = [];
    for (const [t, x, y, rot, pr] of ex.parts) { const keep = S; S = ns; const n = newLabel(t); S = keep; const p = { id: ns.nextId++, type: t, x, y, rot, n, props: Object.assign(TYPES[t].def(), pr) }; ns.parts.push(p); ids.push(p.id); }
    for (const [a, i, b, j] of ex.wires) ns.wires.push({ id: ns.nextId++, a: [ids[a], i], b: [ids[b], j] });
    return ns;
  }
  const num = (v, d, lo, hi2) => (typeof v === "number" && isFinite(v) ? Math.min(hi2, Math.max(lo, v)) : d);
  function sanitize(j) { // untrusted JSON in, a safe circuit out (or null)
    if (!j || !Array.isArray(j.parts) || !Array.isArray(j.wires) || j.parts.length > 300 || j.wires.length > 600) return null;
    const ns = { parts: [], wires: [], nextId: 1 }, ok = new Map();
    for (const p of j.parts) {
      if (!p || !TYPES[p.type]) return null;
      const d = TYPES[p.type].def(), q = p.props || {}, pr = {};
      for (const k in d) { const dv = d[k]; pr[k] = typeof dv === "boolean" ? !!q[k] : typeof dv === "number" ? num(q[k], dv, k === "pos" ? 0 : k === "vf" ? 0.1 : 0.001, k === "pos" ? 1 : 1e9) : (k === "color" && LED_COLORS[q[k]] ? q[k] : dv); }
      if (p.type === "led" && !LED_COLORS[pr.color]) pr.color = "red";
      const id = ns.nextId++; ok.set(p.id, id);
      ns.parts.push({ id, type: p.type, x: snap(num(p.x, 0, -1e5, 1e5)), y: snap(num(p.y, 0, -1e5, 1e5)), rot: ((Math.round(num(p.rot, 0, 0, 3)) % 4) + 4) % 4, n: 0, props: pr });
    }
    const cnt = {}; for (const p of ns.parts) p.n = (cnt[p.type] = (cnt[p.type] || 0) + 1);
    for (const w of j.wires) {
      if (!w || !Array.isArray(w.a) || !Array.isArray(w.b) || !ok.has(w.a[0]) || !ok.has(w.b[0])) continue;
      const pa = ns.parts.find((p) => p.id === ok.get(w.a[0])), pb = ns.parts.find((p) => p.id === ok.get(w.b[0]));
      if (!(w.a[1] in TYPES[pa.type].pins) || !(w.b[1] in TYPES[pb.type].pins)) continue;
      ns.wires.push({ id: ns.nextId++, a: [pa.id, +w.a[1]], b: [pb.id, +w.b[1]] });
    }
    return ns;
  }
  const SAVES = "nusc-circuit-saves";
  const getSaves = () => { try { const a = JSON.parse(localStorage.getItem(SAVES) || "[]"); return Array.isArray(a) ? a.filter((x) => x && typeof x.name === "string" && x.data) : []; } catch (e) { return []; } };
  const putSaves = (a) => { try { localStorage.setItem(SAVES, JSON.stringify(a)); return true; } catch (e) { return false; } };
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const confirmReplace = () => !S.parts.length || confirm("Replace the circuit on the grid?");
  function modal(html) { $("cmbody").innerHTML = html; $("cmodal").hidden = false; }
  function closeModal() { $("cmodal").hidden = true; $("cmbody").innerHTML = ""; }
  function openExamples() {
    modal(`<h3>Examples</h3><p class="cmp">Pick one to load it on the grid. Then press Run.</p><div class="cex">${EXAMPLES.map((e, i) => `<button class="cexb" data-ex="${i}"><b>${e.name}</b><span>${e.note}</span></button>`).join("")}</div>`);
    $("cmbody").querySelectorAll("[data-ex]").forEach((b) => (b.onclick = () => { if (!confirmReplace()) return; if (running) setRun(false); loadState(fromExample(EXAMPLES[+b.dataset.ex])); closeModal(); }));
  }
  function openSave() {
    const list = getSaves();
    modal(`<h3>Save and open</h3><label class="cml">Save this circuit in your browser</label><div class="cin" id="f-sv"><input id="i-sv" value="My circuit" maxlength="40" autocomplete="off" spellcheck="false"><button class="cbtn crun" id="sv-go">Save</button></div>` +
      `<div class="cml2">Saved in this browser</div><div class="csl">${list.length ? list.map((x, i) => `<div class="csr"><span>${esc(x.name)}</span><button class="cbtn" data-open="${i}">Open</button><button class="cbtn" data-del="${i}">Delete</button></div>`).join("") : '<div class="cmp">Nothing saved yet.</div>'}</div>` +
      `<div class="cml2">Files</div><div class="crow2" style="margin:6px 0 0"><button class="cbtn" id="sv-dl">Download .json</button><button class="cbtn" id="sv-up">Open .json file</button></div><div class="cmp" id="sv-msg"></div>`);
    const msg = (t) => ($("sv-msg").textContent = t);
    $("i-sv").onkeydown = (e) => { e.stopPropagation(); if (e.key === "Enter") $("sv-go").click(); };
    $("sv-go").onclick = () => { const name = $("i-sv").value.trim().slice(0, 40) || "My circuit", a = getSaves().filter((x) => x.name !== name); a.unshift({ name, data: JSON.parse(snapshot()), at: Date.now() }); if (putSaves(a.slice(0, 20))) openSave(), $("sv-msg").textContent = "Saved as " + name + "."; else msg("Could not save. Browser storage is full or blocked."); };
    $("cmbody").querySelectorAll("[data-open]").forEach((b) => (b.onclick = () => { const ns = sanitize(list[+b.dataset.open].data); if (!ns) return msg("That save could not be read."); if (!confirmReplace()) return; if (running) setRun(false); loadState(ns); closeModal(); }));
    $("cmbody").querySelectorAll("[data-del]").forEach((b) => (b.onclick = () => { const a = getSaves(); a.splice(+b.dataset.del, 1); putSaves(a); openSave(); }));
    $("sv-dl").onclick = () => { const blob = new Blob([JSON.stringify({ app: "nusc-circuit", v: 1, parts: S.parts, wires: S.wires }, null, 1)], { type: "application/json" }), a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "circuit.json"; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
    $("sv-up").onclick = () => $("cfile").click();
  }
  $("cfile").onchange = (e) => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    if (f.size > 2e6) { alert("That file is too large to be a circuit."); return; }
    const rd = new FileReader();
    rd.onload = () => { let ns = null; try { ns = sanitize(JSON.parse(rd.result)); } catch (er) {} if (!ns) { alert("That file is not a circuit from this simulator."); return; } if (!confirmReplace()) return; if (running) setRun(false); loadState(ns); closeModal(); };
    rd.readAsText(f);
  };
  function openHelp() {
    const k = (a, b) => `<tr><td><kbd>${a}</kbd></td><td>${b}</td></tr>`;
    modal(`<h3>How to use it</h3><div class="chp"><b>Build.</b> Drag a part onto the grid, or click it to drop it in. Drag from a pin (small dot) to another pin to draw a wire. Click a part or wire to select it.<br><b>Run.</b> Press Run. Yellow dots show the current. Click a switch to flip it. Drag the pot slider to change it live.</div>` +
      `<table class="ckt">${k("R", "Rotate the selected part")}${k("Del", "Delete the selection")}${k("W", "Wire mode (parts stay put)")}${k("S", "Flip the selected switch")}${k("0", "Fit the circuit on screen")}${k("Ctrl + Z", "Undo")}${k("Ctrl + Y", "Redo")}${k("Scroll", "Zoom")}${k("Drag empty grid", "Pan")}${k("Esc", "Deselect, cancel a wire")}${k("?", "This card")}</table>` +
      `<div class="chp">The LED is a fixed-drop model: it drops its forward voltage (red 2.0 V, amber 2.0 V, green 2.2 V, blue 3.0 V) once current flows. Everything else is solved exactly.</div>`);
  }
  $("b-ex").onclick = openExamples; $("b-save").onclick = openSave; $("b-help").onclick = openHelp;
  $("cmodal").addEventListener("pointerdown", (e) => { if (e.target === $("cmodal") || e.target.closest(".cmx")) closeModal(); });

  /* ---------- start ---------- */
  buildBar(); buildPalette();
  $("b-run").onclick = () => setRun(!running); $("b-reset").onclick = () => { runState = { burnt: {} }; render(); };
  $("b-clear").onclick = () => { if (!S.parts.length || confirm("Remove everything from the grid?")) { S = { parts: [], wires: [], nextId: 1 }; sel = null; wf = null; commit(); render(); } };
  try { const d = localStorage.getItem(DRAFT); if (d) { const j = JSON.parse(d); if (j && Array.isArray(j.parts) && Array.isArray(j.wires)) S = j; } } catch (e) {}
  const r0 = svg.getBoundingClientRect(); view = { x: r0.width / 2, y: r0.height / 2, k: 1 };
  hist = [snapshot()]; hi = 0;
  if (S.parts.length) { fit(); } else render();
  window.addEventListener("resize", () => render());
  if (window.innerWidth < 900) { $("cwarn").hidden = false; $("cwarn-x").onclick = () => ($("cwarn").hidden = true); }
  window.__cs = { loadExample: (i) => loadState(fromExample(EXAMPLES[i])), EXAMPLES, sanitize, get state() { return S; }, get res() { return res; }, setRun, solve: () => { const r = running; running = true; const o = solve(); running = r; return o; }, addPart, addWire, fit, TYPES };
})();
