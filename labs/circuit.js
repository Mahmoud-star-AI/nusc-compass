/* NUSC Compass - Circuit Simulator (step 1: editor). Pure SVG, no libraries. */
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
    bulb:      { name: "Bulb",              pre: "B",   pins: TWO, def: () => ({ r: 60, rated: 0.6 }) },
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
    const t = p.type, q = p.props;
    const lead = (a, b) => `<path ${LN} d="M-60 0H${a}M${b} 0H60"/>`;
    switch (t) {
      case "resistor": return lead(-30, 30) + `<polyline ${LN} points="-30,0 -25,0 -20,-12 -10,12 0,-12 10,12 20,-12 25,0 30,0"/>`;
      case "rheo": {
        const ax = -30 + 60 * q.pos;
        return lead(-30, 30) + `<polyline ${LN} points="-30,0 -25,0 -20,-12 -10,12 0,-12 10,12 20,-12 25,0 30,0"/><path class="cln2" style="stroke:#ffd36b" d="M${ax} -46V-16M${ax - 7} -24l7 8 7 -8"/>`;
      }
      case "battery": return lead(-8, 8) + `<path ${LN} d="M-8 -22V22"/><path class="cln" stroke-width="6" d="M8 -12V12"/>`;
      case "led": {
        const c = LED_COLORS[q.color][2];
        return lead(-18, 18) + `<polygon ${LN} points="-18,-20 -18,20 18,0" fill="#0a1630" style="stroke:${c}"/><path class="cln" style="stroke:${c}" d="M18 -20V20"/><path class="cln2" style="stroke:${c}" d="M26 -20l14 -10M32 -8l14 -10"/>`;
      }
      case "switch": {
        const col = q.closed ? "#8fe0b0" : "#7fb6ff";
        return lead(-26, 26) + `<circle cx="-26" cy="0" r="4" fill="#0a1630" stroke="#7fb6ff" stroke-width="3"/><circle cx="26" cy="0" r="4" fill="#0a1630" stroke="#7fb6ff" stroke-width="3"/>` +
          (q.closed ? `<path class="cln" style="stroke:${col}" d="M-22 -1L22 -1"/>` : `<path class="cln" d="M-22 -2L18 -26"/>`);
      }
      case "bulb": return lead(-22, 22) + `<circle ${LN} cx="0" cy="0" r="22" fill="#0a1630"/><path class="cln2" d="M-15 -15L15 15M15 -15L-15 15"/>`;
      case "ground": return `<path ${LN} d="M0 0V12M-20 12H20M-13 20H13M-6 28H6"/>`;
      case "voltmeter": case "ammeter": return lead(-22, 22) + `<circle ${LN} cx="0" cy="0" r="22" fill="#0a1630"/><g transform="rotate(${-p.rot * 90})"><text x="0" y="7" text-anchor="middle" fill="#7fb6ff" font-size="20" font-weight="700" font-family="Inter,sans-serif">${t === "voltmeter" ? "V" : "A"}</text></g>`;
    }
    return "";
  }
  function hitRect(p) { return p.type === "ground" ? [-24, -4, 24, 34] : [-36, -28, 36, 28]; }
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

  /* ---------- render ---------- */
  function render() {
    world.textContent = "";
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
      const t = el("text", { class: "clbl", x: odd ? p.x + 34 : p.x, y: odd ? p.y - 2 : p.y - (p.type === "battery" ? 48 : p.type === "rheo" ? 56 : 36), "text-anchor": odd ? "start" : "middle" }, gl);
      t.style.pointerEvents = "none";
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
    chrome();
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
    $("b-del").disabled = !sel; $("b-rot").disabled = !(sel && sel.kind === "part");
    $("cempty").style.display = S.parts.length ? "none" : "flex";
    $("csb").innerHTML = `<span><i class="cdot"></i>Editing</span><span>${S.parts.length} ${S.parts.length === 1 ? "part" : "parts"} · ${S.wires.length} ${S.wires.length === 1 ? "wire" : "wires"}</span><span>Grid snap on</span><span class="fl"></span><span>${wf ? "Click a pin to finish the wire · Esc cancels" : "Drag from a pin to another pin to draw a wire"}</span>`;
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
      pn.innerHTML = `<h4>Circuit</h4><div class="ccard"><small>Parts</small>${S.parts.length ? S.parts.map(labelOf).join(" · ") : "None yet"}</div>` +
        `<h4 style="margin-top:18px">How it works</h4><div class="ccard">Drag a part from the left onto the grid.<br>Drag from a pin (the small dot) to another pin to draw a wire.<br>Click a part to edit its value.<br><br><b>R</b> rotate · <b>Del</b> delete · <b>W</b> wire mode · <b>0</b> fit · <b>Ctrl+Z</b> undo</div>`;
      return;
    }
    if (sel.kind === "wire") { pn.innerHTML = `<h4>Selected</h4><div class="tt">Wire</div><div class="sub">Joins two pins.</div><div class="crow2"><button class="cbtn" id="p-del">${ib("del")}Delete</button></div>`; $("p-del").onclick = delSel; return; }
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
    h += `<div class="crow2"><button class="cbtn" id="p-rot">${ib("rot")}Rotate</button><button class="cbtn" id="p-del">${ib("del")}Delete</button></div>`;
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
  svg.addEventListener("dblclick", (e) => { const pe = e.target.closest && e.target.closest("[data-part]"); if (pe) { const p = partById(+pe.dataset.part); if (p && p.type === "switch") { p.props.closed = !p.props.closed; commit(); render(); } } });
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
    led: '<path d="M2 14h14M16 6v16l12-8zM28 6v16M28 14h16M30 4l5-3M34 8l5-3"/>', switch: '<path d="M2 18h12M32 18h12"/><circle cx="14" cy="18" r="2"/><circle cx="32" cy="18" r="2"/><path d="M14 18l16-9"/>',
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
        if (ghost) { ghost.remove(); const r = svg.getBoundingClientRect(); if (e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom) { const [wx, wy] = toWorld(e); addPart(type, wx, wy); } }
        else { const [x, y] = freeSpot(); addPart(type, x, y); }
        st = null; ghost = null;
      });
    });
  }

  /* ---------- start ---------- */
  buildBar(); buildPalette();
  $("b-clear").onclick = () => { if (!S.parts.length || confirm("Remove everything from the grid?")) { S = { parts: [], wires: [], nextId: 1 }; sel = null; wf = null; commit(); render(); } };
  try { const d = localStorage.getItem(DRAFT); if (d) { const j = JSON.parse(d); if (j && Array.isArray(j.parts) && Array.isArray(j.wires)) S = j; } } catch (e) {}
  const r0 = svg.getBoundingClientRect(); view = { x: r0.width / 2, y: r0.height / 2, k: 1 };
  hist = [snapshot()]; hi = 0;
  if (S.parts.length) { fit(); } else render();
  window.addEventListener("resize", () => render());
  if (window.innerWidth < 900) { $("cwarn").hidden = false; $("cwarn-x").onclick = () => ($("cwarn").hidden = true); }
  window.__cs = { get state() { return S; }, addPart, addWire, fit, TYPES };
})();
