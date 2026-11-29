"use strict";
/* Lost & Found (v117). Two tabs, system questions with choices, finder question in chat, hidden ID/wallet photos, map pins, claim by answers, private chat. All data comes from the lf_* RPCs. */
(() => {
  const root = document.getElementById("lf-root");
  if (!root || !session || !session.session_token) return;
  const N = session.national_id, T = session.session_token;
  const call = (fn, p) => rpc(fn, Object.assign({ p_national_id: N, p_session_token: T }, p));
  const active = () => document.body.dataset.view === "lf";
  const MD = window.MAP_DATA || { w: 2688, h: 1616, places: [] };
  const CATS = [["phones", "Phones", "phone"], ["wallets_cards", "Wallets & cards", "purse"], ["keys", "Keys", "key"], ["bags", "Bags", "backpack"], ["books", "Books", "books"], ["electronics", "Electronics", "phones"], ["other", "Other", "mag"]];
  const CAT = {}; CATS.forEach((c) => (CAT[c[0]] = c));
  const ICONS = ["key", "phone", "purse", "backpack", "idcard", "umbrella", "mag", "glasses", "watch", "phones", "card", "books"];
  const BELL = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8 3 8H3s3-1 3-8"/><path d="M10 20a2 2 0 0 0 4 0"/></svg>';
  const LOCK = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"><rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
  const PIN = (c) => '<svg viewBox="0 0 40 52" width="40" height="52"><path d="M20 51 C20 51 4 32 4 20 A16 16 0 0 1 36 20 C36 32 20 51 20 51Z" fill="' + (c || "#e5484d") + '" stroke="#fff" stroke-width="3"/><circle cx="20" cy="20" r="6.5" fill="#fff"/></svg>';

  let feedSig = "", tab = "found", view = "feed", cat = "all", qtext = "", placeF = "all", items = [], curPost = null, curClaim = null, timers = {}, PH = {}, phBusy = {}, nitems = [], nbadge = 0;
  const cairoToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Cairo" }).format(new Date());
  const addDays = (iso, d) => { const t = new Date(iso + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 10); };
  const nearest = (x, y) => { let b = null, bd = 1e12; (MD.places || []).forEach((p) => { const d = (p.x - x) * (p.x - x) + (p.y - y) * (p.y - y); if (d < bd) { bd = d; b = p; } }); return b ? b.name : "Campus"; };
  const left = (iso) => { const s = (new Date(iso).getTime() - Date.now()) / 1000; if (s <= 0) return "Closed"; const d = Math.floor(s / 86400); return d >= 1 ? "Closes in " + d + (d === 1 ? " day" : " days") : "Closes in " + Math.max(1, Math.round(s / 3600)) + " h"; };
  const dfmt = (iso) => { const d = new Date(iso + "T12:00:00Z"); return d.toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }); };
  const dshort = (iso) => { const d = new Date(iso + "T12:00:00Z"); return d.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }); };
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 1 ? "now" : m < 60 ? m + " min ago" : m < 1440 ? Math.round(m / 60) + " h ago" : Math.round(m / 1440) + " d ago"; };
  const fmtLeft = (s) => { s = Math.max(0, s | 0); const p = (n) => String(n).padStart(2, "0"); return p((s / 3600) | 0) + ":" + p(((s % 3600) / 60) | 0) + ":" + p(s % 60); };
  function banned(r) { if (r && r.error === "banned") { toast("Your account is locked for " + Math.ceil((r.seconds_left || 0) / 60) + " min", 4000, true); return true; } return false; }

  /* ---------- shell ---------- */
  function buildBg() {
    let h = ""; for (let k = 0; k < 28; k++) { const x = (k % 7) * 16.5 + 4 + (Math.floor(k / 7) % 2 ? 8 : 0), y = Math.floor(k / 7) * 26 + 6; h += '<img src="assets/lf-' + ICONS[k % ICONS.length] + '.svg" alt="" style="left:' + x.toFixed(1) + "%;top:" + y + '%">'; }
    return '<div class="lx-bg" aria-hidden="true"><div class="lx-bgi">' + h + '</div><div class="lx-ov"></div></div>';
  }
  root.innerHTML = buildBg() + '<div class="lx"><div class="lx-head"><svg class="ic" viewBox="0 0 24 24" fill="none" stroke="#e8f1f2" stroke-width="1.8" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg><h1>Lost &amp; Found</h1>' +
    '<div class="lx-tabs"><button data-t="lost">Lost</button><button data-t="found" class="on">Found</button></div><div class="lx-sp"></div><button class="lx-btn" id="lx-new">+ New post</button>' +
    '<div class="lx-bellw"><button class="lx-bell" id="lx-bell" aria-label="Notifications">' + BELL + '<b id="lx-badge" hidden>0</b></button><div class="lx-nl" id="lx-nl" hidden></div></div></div><div class="lx-body" id="lx-body"></div></div>';
  const body = document.getElementById("lx-body");
  const setTab = (t) => { tab = t; root.querySelectorAll(".lx-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === t)); };
  root.querySelectorAll(".lx-tabs button").forEach((b) => (b.onclick = () => { setTab(b.dataset.t); go("feed"); }));
  document.getElementById("lx-new").onclick = () => go("new");

  function go(v, arg) {
    view = v; clearInterval(timers.feed); clearInterval(timers.chat); clearInterval(timers.cd);
    body.scrollTop = 0;
    if (v === "feed") renderFeed();
    else if (v === "detail") { curPost = arg || curPost; renderDetail(); }
    else if (v === "new") renderNew();
    else if (v === "claim") renderClaim();
    else if (v === "chat") { curClaim = arg || curClaim; renderChat(); }
  }

  /* ---------- feed ---------- */
  function renderFeed() {
    body.innerHTML = '<div class="lx-bar"><input class="lx-in w" id="lx-q" placeholder="Search items" value="' + esc(qtext) + '"><span id="lx-chips"></span><select class="lx-in" id="lx-pl"></select></div><div id="lx-note"></div><div class="lx-grid" id="lx-grid"></div>';
    const chips = document.getElementById("lx-chips");
    chips.style.display = "contents";
    chips.innerHTML = [["all", "All"]].concat(CATS.map((c) => [c[0], c[1]])).map((c) => '<span class="lx-chip' + (cat === c[0] ? " on" : "") + '" data-c="' + c[0] + '">' + c[1] + "</span>").join("");
    chips.querySelectorAll(".lx-chip").forEach((c) => (c.onclick = () => { cat = c.dataset.c; chips.querySelectorAll(".lx-chip").forEach((x) => x.classList.toggle("on", x.dataset.c === cat)); drawGrid(); }));
    document.getElementById("lx-q").oninput = (e) => { qtext = e.target.value; drawGrid(); };
    feedSig = ""; pollFeed(); timers.feed = setInterval(() => active() && view === "feed" && pollFeed(), 20000);
  }
  async function pollFeed() {
    let r; try { r = await call("lf_list", { p_kind: tab }); } catch (e) { r = null; }
    if (view !== "feed" || !r || r.error) { if (r && r.error === "no_session") toast("Please sign in again", 3000, true); return; }
    items = r.items || []; const fsig = JSON.stringify(items.map((i) => [i.id, i.status, i.maybe, i.has_photo, i.hidden])); if (fsig === feedSig && document.getElementById("lx-grid") && document.getElementById("lx-grid").children.length) return; feedSig = fsig;
    const sel = document.getElementById("lx-pl"); if (!sel) return;
    const names = {}; items.forEach((i) => { names[nearest(i.pin_x, i.pin_y)] = 1; });
    sel.innerHTML = '<option value="all">All places</option>' + Object.keys(names).sort().map((n) => '<option value="' + esc(n) + '"' + (placeF === n ? " selected" : "") + ">" + esc(n) + "</option>").join("");
    sel.onchange = () => { placeF = sel.value; drawGrid(); };
    const mm = items.filter((i) => i.maybe);
    document.getElementById("lx-note").innerHTML = mm.length ? '<div class="lx-note"><span><b>Maybe this is yours:</b> ' + esc(mm[0].title) + " (" + esc(nearest(mm[0].pin_x, mm[0].pin_y)) + ") looks like something you lost. Open it and tap This is mine.</span><button class=\"lx-btn\" id=\"lx-mm\" style=\"margin-left:auto\">View</button></div>" : "";
    const b = document.getElementById("lx-mm"); if (b) b.onclick = () => go("detail", mm[0].id);
    drawGrid();
  }
  function icon(c) { return "assets/lf-" + (CAT[c] ? CAT[c][2] : "mag") + ".svg"; }
  function drawGrid() {
    const g = document.getElementById("lx-grid"); if (!g) return;
    const q = qtext.trim().toLowerCase();
    const list = items.filter((i) => (cat === "all" || i.category === cat) && (placeF === "all" || nearest(i.pin_x, i.pin_y) === placeF) && (!q || i.title.toLowerCase().includes(q)));
    g.innerHTML = ""; if (!list.length) { g.innerHTML = '<div class="lx-empty" style="grid-column:1/-1">Empty</div>'; return; }
    list.forEach((i) => {
      const d = document.createElement("div"); d.className = "lx-card" + (i.maybe ? " match" : "");
      const hid = i.hidden && !i.mine;
      const tag = i.status === "claimed" ? '<span class="lx-tag o">Claimed</span>' : i.kind === "lost" ? '<span class="lx-tag o">Lost</span>' : i.where_mode === "security" ? '<span class="lx-tag o">At security</span>' : '<span class="lx-tag g">Found</span>';
      d.innerHTML = (i.maybe ? '<div class="lx-match">Maybe this is yours</div>' : "") + '<div class="lx-ph' + (hid ? " hid" : "") + '" data-id="' + i.id + '"><img class="ic" src="' + icon(i.category) + '" alt="">' + (hid ? '<div class="lock">' + LOCK + "Photo hidden for privacy</div>" : "") + "</div>" +
        '<div class="t">' + esc(i.title) + '</div><div class="m">' + esc(CAT[i.category] ? CAT[i.category][1] : "") + " &middot; " + esc(nearest(i.pin_x, i.pin_y)) + '</div><div class="f">' + tag + (i.mine ? '<span class="lx-tag">Mine</span>' : "") + "<small>" + esc(left(i.expires_at)) + "</small></div>";
      d.onclick = () => go("detail", i.id);
      g.appendChild(d);
      if (i.has_photo && !hid) loadPhoto(i.id, d.querySelector(".lx-ph"));
    });
  }
  function loadPhoto(id, host) {
    const put = (u) => { if (!u || !host.isConnected) return; const im = host.querySelector("img.ic"); if (im) { im.className = "pic"; im.src = u; } else if (!host.querySelector("img.pic")) { const n = document.createElement("img"); n.className = "pic"; n.src = u; host.appendChild(n); } };
    if (PH[id]) return put(PH[id]);
    if (phBusy[id]) { phBusy[id].then(put); return; }
    phBusy[id] = call("lf_photo", { p_post: id }).then((r) => { delete phBusy[id]; if (r && r.photo) PH[id] = r.photo; return PH[id]; }).catch(() => { delete phBusy[id]; });
    phBusy[id].then(put);
  }

  /* ---------- map (pan, zoom, optional pin picking) ---------- */
  function mapView(host, o) {
    host.innerHTML = '<div class="stage"></div><div class="zb"><button type="button" data-z="1" aria-label="Zoom in">+</button><button type="button" data-z="-1" aria-label="Zoom out">&minus;</button></div>' + (o.label ? '<div class="lab">' + esc(o.label) + "</div>" : "");
    const st = host.querySelector(".stage"); let sc = 0.55, tx = 0, ty = 0, pin = o.pin ? { x: o.pin.x, y: o.pin.y } : null, pe = null;
    const W = MD.w, H = MD.h;
    const apply = () => {
      const w = host.clientWidth, h = host.clientHeight, mn = Math.max(w / W, h / H);
      sc = Math.max(mn, Math.min(1.6, sc));
      tx = Math.min(0, Math.max(w - W * sc, tx)); ty = Math.min(0, Math.max(h - H * sc, ty));
      st.style.transform = "translate(" + tx + "px," + ty + "px) scale(" + sc + ")"; st.style.setProperty("--inv", String(1 / sc));
    };
    const center = (x, y) => { tx = host.clientWidth / 2 - x * sc; ty = host.clientHeight / 2 - y * sc; apply(); };
    const drawPin = () => { const old = st.querySelector(".pin"); if (old) old.remove(); if (!pin) return; const p = document.createElement("div"); p.className = "pin"; p.style.left = pin.x + "px"; p.style.top = pin.y + "px"; p.innerHTML = PIN(); st.appendChild(p); };
    const zoomAt = (f, cx, cy) => { const ns = Math.max(0.1, Math.min(1.6, sc * f)); const px = (cx - tx) / sc, py = (cy - ty) / sc; sc = ns; tx = cx - px * sc; ty = cy - py * sc; apply(); };
    host.querySelectorAll(".zb button").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); zoomAt(+b.dataset.z > 0 ? 1.3 : 1 / 1.3, host.clientWidth / 2, host.clientHeight / 2); }));
    host.addEventListener("wheel", (e) => { e.preventDefault(); const r = host.getBoundingClientRect(); zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    const pts = new Map(); let drag = null, moved = false, pd = 0;
    host.addEventListener("pointerdown", (e) => { if (e.target.closest(".zb")) return; host.setPointerCapture(e.pointerId); pts.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved = false; drag = { x: e.clientX, y: e.clientY, tx, ty }; if (pts.size === 2) { const a = [...pts.values()]; pd = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); } });
    host.addEventListener("pointermove", (e) => {
      if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2) { const a = [...pts.values()], d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y); if (pd) { const r = host.getBoundingClientRect(); zoomAt(d / pd, (a[0].x + a[1].x) / 2 - r.left, (a[0].y + a[1].y) / 2 - r.top); } pd = d; moved = true; return; }
      if (!drag) return; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 5) moved = true; if (moved) { tx = drag.tx + dx; ty = drag.ty + dy; apply(); }
    });
    const up = (e) => { const was = pts.has(e.pointerId); pts.delete(e.pointerId); if (pts.size < 2) pd = 0; if (was && o.pick && !moved && pts.size === 0 && e.type === "pointerup") { const r = host.getBoundingClientRect(); pin = { x: Math.round((e.clientX - r.left - tx) / sc), y: Math.round((e.clientY - r.top - ty) / sc) }; drawPin(); o.pick(pin); } if (!pts.size) drag = null; };
    host.addEventListener("pointerup", up); host.addEventListener("pointercancel", up);
    setTimeout(() => { if (pin) { sc = o.zoom || 0.7; center(pin.x, pin.y); } else { sc = Math.max(host.clientWidth / W, host.clientHeight / H) * 1.1; center(W / 2, H / 2); } drawPin(); }, 30);
    return { setPin(x, y, z) { pin = { x, y }; if (z) sc = z; center(x, y); drawPin(); }, get pin() { return pin; } };
  }

  /* ---------- detail ---------- */
  async function renderDetail() {
    body.innerHTML = '<div class="lx-empty">Loading...</div>';
    let p; try { p = await call("lf_detail", { p_post: curPost }); } catch (e) { p = null; }
    if (view !== "detail") return;
    if (!p || p.error) { if (banned(p)) return; toast(p && p.error === "gone" ? "This post is closed" : "Could not open it", 2500, true); return go("feed"); }
    const cl = p.claim || {}, verified = cl.ok && cl.fq_state === "ok";
    const hid = p.hidden && !p.mine && !verified;
    const wm = p.where_mode === "security" ? "Left at security" + (p.where_note ? ": " + esc(p.where_note) : "") : p.where_mode === "other" ? "Left at: " + esc(p.where_note || "") : p.where_mode === "with_me" ? "With the finder" : "";
    const lab = nearest(p.pin_x, p.pin_y);
    const kvs = [["Category", esc(CAT[p.category] ? CAT[p.category][1] : "")], [p.kind === "found" ? "Found on" : "Lost on", esc(dfmt(p.event_date))], [p.kind === "found" ? "Found near" : "Lost near", esc(lab)]];
    if (wm) kvs.push(["Item is now", wm]); if (p.descr) kvs.push(["Details", esc(p.descr)]); kvs.push(["Posted by", esc(p.owner_name || "Student")]);
    let acts = "", info = "";
    if (p.mine) {
      acts = '<button class="lx-btn" id="lx-ret">Mark as returned</button>' + (p.has_photo ? '<button class="lx-btn ghost" id="lx-rmph">Remove photo</button>' : "") + '<button class="lx-btn red" id="lx-del">Delete post</button>';
      if (p.old_format) info = "<p>This post uses the old format and cannot be claimed. Delete it and post again.</p>";
      else if (p.chats && p.chats.length) info = '<div class="lx-sec">Chats</div><div class="lx-row">' + p.chats.map((c) => '<button class="lx-btn ghost" data-cl="' + c.claim_id + '">' + (c.fq_state === "sent" ? "Check answer from " : "Chat with ") + esc(c.name || "student") + "</button>").join("") + "</div>";
    } else if (cl.ok) {
      acts = '<button class="lx-btn" id="lx-chat">Open chat</button>';
    } else if (cl.blocked) {
      info = "<p>Your answer was not accepted for this item.</p>";
    } else if (p.kind === "found") {
      if (p.old_format) info = "<p>This post cannot be claimed.</p>";
      else if (p.status !== "open") info = "<p>This item was already claimed.</p>";
      else if (cl.locked_seconds > 0) info = '<p class="lx-err">Locked. Try again in <b id="lx-cd">' + fmtLeft(cl.locked_seconds) + "</b></p>";
      else acts = '<button class="lx-btn" id="lx-claim">This is mine</button>';
    } else {
      acts = '<button class="lx-btn" id="lx-found">I found this</button>';
    }
    body.innerHTML = '<div class="lx-two"><div class="lx-panel"><div class="lx-row"><button class="lx-btn ghost" id="lx-back">&larr; Back</button><span class="lx-tag ' + (p.kind === "found" ? "g" : "o") + '">' + (p.kind === "found" ? "Found" : "Lost") + '</span><span class="lx-tag">' + esc(left(p.expires_at)) + "</span>" + (p.status === "claimed" ? '<span class="lx-tag o">Claimed</span>' : "") + "</div>" +
      '<div class="lx-ph' + (hid ? " hid" : "") + '" id="lx-ph" style="height:170px;border-radius:16px"><img class="ic" src="' + icon(p.category) + '" alt="" style="width:110px;height:110px">' + (hid ? '<div class="lock">' + LOCK + "Photo hidden for privacy</div>" : "") + "</div>" +
      "<h2>" + esc(p.title) + '</h2><div class="lx-kv">' + kvs.map((k) => "<span>" + k[0] + "</span><div>" + k[1] + "</div>").join("") + "</div>" + info + '<div class="lx-row">' + acts + '</div><div class="lx-err" id="lx-e"></div></div>' +
      '<div class="lx-panel"><div class="lx-sec">Where it was ' + (p.kind === "found" ? "found" : "lost") + '</div><div class="lx-map big" id="lx-map"></div></div></div>';
    mapView(document.getElementById("lx-map"), { pin: { x: p.pin_x, y: p.pin_y }, label: lab, zoom: 0.7 });
    if (p.has_photo && !hid) loadPhoto(p.id, document.getElementById("lx-ph"));
    const $ = (id) => document.getElementById(id);
    $("lx-back").onclick = () => go("feed");
    if ($("lx-claim")) $("lx-claim").onclick = () => { curPost = p.id; window._lxq = p; go("claim"); };
    if ($("lx-chat")) $("lx-chat").onclick = () => go("chat", cl.claim_id);
    body.querySelectorAll("[data-cl]").forEach((b) => (b.onclick = () => go("chat", +b.dataset.cl)));
    if ($("lx-found")) $("lx-found").onclick = async () => { const b = $("lx-found"); b.disabled = true; const r = await call("lf_contact", { p_post: p.id }); if (banned(r)) { b.disabled = false; return; } if (r && r.ok) go("chat", r.claim_id); else { b.disabled = false; $("lx-e").textContent = "Could not open the chat"; } };
    if ($("lx-ret")) $("lx-ret").onclick = async () => { const r = await call("lf_close", { p_post: p.id }); if (r && r.ok) { toast("Marked as returned", 2200, true); go("feed"); } else $("lx-e").textContent = "Could not update the post"; };
    if ($("lx-rmph")) $("lx-rmph").onclick = async () => { const b = $("lx-rmph"); b.disabled = true; const r = await call("lf_photo_remove", { p_post: p.id }); if (r && r.ok) { delete PH[p.id]; toast("Photo removed", 2000, true); go("detail", p.id); } else { b.disabled = false; $("lx-e").textContent = "Could not remove the photo"; } };
    if ($("lx-del")) $("lx-del").onclick = async () => { if (!confirm("Delete this post?")) return; const r = await call("lf_delete", { p_post: p.id }); if (r && r.ok) { toast("Post deleted", 2200, true); go("feed"); } else $("lx-e").textContent = "Could not delete the post"; };
    if ($("lx-cd")) { let s = cl.locked_seconds; timers.cd = setInterval(() => { s--; const e = $("lx-cd"); if (!e) return clearInterval(timers.cd); if (s <= 0) { clearInterval(timers.cd); go("detail", p.id); } else e.textContent = fmtLeft(s); }, 1000); }
  }

  /* ---------- claim ---------- */
  function renderClaim() {
    const p = window._lxq; if (!p) return go("feed");
    const pick = {};
    body.innerHTML = '<div style="display:flex;justify-content:center"><div class="lx-panel" style="width:min(560px,100%)"><div class="lx-row"><button class="lx-btn ghost" id="lx-back">&larr; Back</button><span class="lx-tag g">Found</span></div><h2>' + esc(p.title) + "</h2>" +
      p.questions.map((q, i) => '<div class="lx-q"><label>' + esc(q.q) + '</label><div class="lx-opts" data-i="' + i + '">' + (q.opts || []).map((o) => '<span class="lx-chip" data-v="' + esc(o) + '">' + esc(o) + "</span>").join("") + "</div></div>").join("") +
      '<div class="lx-row"><button class="lx-btn" id="lx-send">Send</button><span class="lx-hint" id="lx-tries">' + (p.claim ? p.claim.tries_left : 3) + ' tries left</span></div><div class="lx-err" id="lx-e"></div></div></div>';
    document.getElementById("lx-back").onclick = () => go("detail", p.id);
    body.querySelectorAll(".lx-opts").forEach((box) => box.querySelectorAll(".lx-chip").forEach((c) => (c.onclick = () => { pick[box.dataset.i] = c.dataset.v; box.querySelectorAll(".lx-chip").forEach((x) => x.classList.toggle("on", x === c)); })));
    const send = document.getElementById("lx-send");
    send.onclick = async () => {
      const e = document.getElementById("lx-e"); e.className = "lx-err";
      const ans = p.questions.map((q, i) => pick[i]);
      if (ans.some((a) => !a)) { e.textContent = "Pick an answer for every question"; return; }
      send.disabled = true; let r; try { r = await call("lf_claim", { p_post: p.id, p_answers: ans }); } catch (x) { r = null; } send.disabled = false;
      if (banned(r)) return; if (!r) { e.textContent = "No connection. Try again"; return; }
      if (r.ok) return go("chat", r.claim_id);
      if (r.error === "wrong") { e.textContent = "Not right. " + r.tries_left + (r.tries_left === 1 ? " try left" : " tries left"); document.getElementById("lx-tries").textContent = r.tries_left + (r.tries_left === 1 ? " try left" : " tries left"); }
      else if (r.error === "locked") { e.textContent = "Locked for 24 hours"; send.disabled = true; }
      else if (r.error === "blocked") e.textContent = "Your answer was not accepted for this item";
      else if (r.error === "taken") e.textContent = "This item was already claimed"; else if (r.error === "gone") e.textContent = "This post is closed"; else e.textContent = "Could not check the answers";
    };
  }

  /* ---------- new post ---------- */
  function shrink(file, cb) {
    if (!file) return; const fr = new FileReader();
    fr.onload = () => { const im = new Image(); im.onload = () => { const k = 360 / Math.max(im.width, im.height, 360), c = document.createElement("canvas"); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); cb(c.toDataURL("image/jpeg", 0.72)); }; im.src = fr.result; };
    fr.readAsDataURL(file);
  }
  const QS = {
    phones: [["Colour", ["Black", "White", "Blue", "Red", "Gold", "Silver", "Other"]], ["Case", ["No case", "Clear", "Black", "Coloured", "Other"]], ["Brand", ["iPhone", "Samsung", "Xiaomi", "Oppo", "Huawei", "Other"]]],
    wallets_cards: [["Colour", ["Black", "White", "Blue", "Red", "Green", "Brown", "Grey", "Other"]], ["What is inside", ["Cards only", "Cash only", "Cards and cash", "ID card", "Other"]], ["Material", ["Leather", "Fabric", "Plastic", "Metal", "Other"]]],
    keys: [["How many keys", ["1", "2", "3", "4 or more"]], ["Keychain", ["None", "Cartoon", "Metal tag", "Flash drive", "Other"]], ["Type", ["House key", "Car key", "Locker key", "Other"]]],
    bags: [["Colour", ["Black", "White", "Blue", "Red", "Green", "Brown", "Grey", "Other"]], ["Type", ["Backpack", "Tote", "Pouch", "Laptop bag", "Other"]], ["Anything attached", ["Nothing", "Keychain", "Badge", "Ribbon", "Other"]]],
    books: [["Subject", ["Math", "Science", "Engineering", "Business", "Language", "Other"]], ["Cover colour", ["Black", "White", "Blue", "Red", "Green", "Brown", "Grey", "Other"]], ["Name written inside", ["Yes", "No"]]],
    electronics: [["Type", ["Laptop", "Tablet", "Earphones", "Charger", "Power bank", "Other"]], ["Colour", ["Black", "White", "Blue", "Red", "Green", "Brown", "Grey", "Other"]], ["Brand", ["Apple", "Samsung", "Xiaomi", "Anker", "Other"]]],
    other: [["Colour", ["Black", "White", "Blue", "Red", "Green", "Brown", "Grey", "Other"]], ["Size", ["Small", "Medium", "Large"]], ["Material", ["Plastic", "Metal", "Fabric", "Leather", "Paper", "Other"]]],
  };
  function renderNew() {
    const today = cairoToday(), kind = tab; let photo = window._lxph || "", wm = window._lxwm || "with_me", mp = window._lxmp || null, ans = window._lxa || {};
    const draw = () => {
      const cat = window._lxc || "", qs = QS[cat] || [];
      body.innerHTML = '<div class="lx-two" style="grid-template-columns:1fr 1fr"><div class="lx-panel"><div class="lx-row"><button class="lx-btn ghost" id="lx-back">&larr; Back</button></div><h2>New ' + kind + " post</h2>" +
        '<input class="lx-in" id="lx-title" maxlength="60" placeholder="Item name" value="' + esc(window._lxt || "") + '"><div class="lx-row"><select class="lx-in" id="lx-cat" style="flex:1"><option value="">Category</option>' + CATS.map((c) => '<option value="' + c[0] + '"' + (cat === c[0] ? " selected" : "") + ">" + c[1] + "</option>").join("") + '</select><input class="lx-in" type="date" id="lx-date" style="flex:1" min="' + addDays(today, -14) + '" max="' + today + '" value="' + (window._lxd || today) + '"></div>' +
        '<input class="lx-in" id="lx-descr" maxlength="200" placeholder="Details (optional)" value="' + esc(window._lxe || "") + '">' +
        (photo ? '<div class="lx-drop" id="lx-drop"><img src="' + photo + '" alt=""></div><button class="lx-btn ghost" id="lx-rmph" style="width:max-content">Remove photo</button>' : '<label class="lx-drop" for="lx-file" id="lx-drop">Add a photo (optional)</label>') + '<input type="file" id="lx-file" accept="image/*" hidden>' +
        (kind === "found" ? '<div class="lx-sec">Where is it now?</div><div class="lx-seg" id="lx-wm"><button data-w="with_me" class="' + (wm === "with_me" ? "on" : "") + '">With me</button><button data-w="security" class="' + (wm === "security" ? "on" : "") + '">At security</button><button data-w="other" class="' + (wm === "other" ? "on" : "") + '">Other place</button></div>' + (wm !== "with_me" ? '<input class="lx-in" id="lx-wn" maxlength="60" placeholder="' + (wm === "security" ? "Which office or gate? (optional)" : "Where did you leave it?") + '" value="' + esc(window._lxw || "") + '">' : "") : "") + "</div>" +
        '<div class="lx-panel"><div class="lx-sec">Tap the map to drop a pin</div><select class="lx-in" id="lx-jump"><option value="">Jump to a place...</option>' + (MD.places || []).map((p, i) => '<option value="' + i + '">' + esc(p.name) + "</option>").join("") + '</select><div class="lx-map" id="lx-map"></div>' +
        (kind === "found" && qs.length ? qs.map((q, i) => '<div class="lx-q"><label>' + q[0] + '</label><div class="lx-opts" data-i="' + i + '">' + q[1].map((o) => '<span class="lx-chip' + (ans[i] === o ? " on" : "") + '" data-v="' + esc(o) + '">' + esc(o) + "</span>").join("") + "</div></div>").join("") + '<div class="lx-q"><label>Your question for the owner</label><input class="lx-in" id="lx-fq" maxlength="120" value="' + esc(window._lxf || "") + '"></div>' : "") +
        '<div class="lx-err" id="lx-e"></div><button class="lx-btn" id="lx-pub">Publish</button></div></div>';
      bind();
    };
    const keep = () => { const g = (id) => document.getElementById(id); if (g("lx-title")) { window._lxt = g("lx-title").value; window._lxc = g("lx-cat").value; window._lxd = g("lx-date").value; window._lxe = g("lx-descr").value; } if (g("lx-wn")) window._lxw = g("lx-wn").value; if (g("lx-fq")) window._lxf = g("lx-fq").value; window._lxph = photo; window._lxwm = wm; window._lxmp = mp; window._lxa = ans; };
    const clear = () => { window._lxt = window._lxc = window._lxd = window._lxe = window._lxw = window._lxf = window._lxph = window._lxwm = window._lxmp = window._lxa = null; };
    const bind = () => {
      const g = (id) => document.getElementById(id);
      g("lx-back").onclick = () => { clear(); go("feed"); };
      g("lx-cat").onchange = () => { keep(); ans = {}; window._lxa = ans; draw(); };
      if (g("lx-wm")) g("lx-wm").querySelectorAll("button").forEach((b) => (b.onclick = () => { keep(); wm = b.dataset.w; window._lxwm = wm; draw(); }));
      if (g("lx-rmph")) g("lx-rmph").onclick = () => { photo = ""; keep(); draw(); };
      g("lx-file").onchange = (e) => shrink(e.target.files[0], (u) => { photo = u; keep(); draw(); });
      body.querySelectorAll(".lx-opts").forEach((box) => box.querySelectorAll(".lx-chip").forEach((c) => (c.onclick = () => { ans[box.dataset.i] = c.dataset.v; box.querySelectorAll(".lx-chip").forEach((x) => x.classList.toggle("on", x === c)); })));
      const mv = mapView(g("lx-map"), { pick: (p) => { mp = p; g("lx-e").textContent = ""; }, pin: mp, zoom: 0.7 });
      g("lx-jump").onchange = (e) => { const p = (MD.places || [])[+e.target.value]; if (p) { mp = { x: p.x, y: p.y }; mv.setPin(p.x, p.y, 0.8); } };
      g("lx-pub").onclick = async () => {
        const e = g("lx-e"); e.className = "lx-err"; const v = (id) => (g(id) ? g(id).value.trim() : "");
        const title = v("lx-title"); if (title.length < 2) return (e.textContent = "Add an item name");
        if (!v("lx-cat")) return (e.textContent = "Choose a category");
        if (!mp) return (e.textContent = "Tap the map to drop a pin");
        let answers = null, fq = null;
        if (kind === "found") {
          const qs = QS[v("lx-cat")] || []; answers = qs.map((q, i) => ans[i]);
          if (answers.some((a) => !a)) return (e.textContent = "Pick an answer for every question");
          fq = v("lx-fq"); if (fq.length < 3) return (e.textContent = "Write your question for the owner");
          if (wm === "other" && v("lx-wn").length < 2) return (e.textContent = "Say where you left it");
        }
        const btn = g("lx-pub"); btn.disabled = true; btn.textContent = "Publishing...";
        let r; try { r = await call("lf_add2", { p_kind: kind, p_title: title, p_category: v("lx-cat"), p_descr: v("lx-descr"), p_photo: photo || null, p_where_mode: kind === "found" ? wm : null, p_where_note: kind === "found" ? v("lx-wn") : null, p_pin_x: mp.x, p_pin_y: mp.y, p_event_date: v("lx-date"), p_answers: answers, p_fq: fq }); } catch (x) { r = null; }
        btn.disabled = false; btn.textContent = "Publish";
        if (banned(r)) return; if (!r) return (e.textContent = "No connection. Try again");
        if (r.ok) { clear(); toast("Posted", 2200, true); return go("feed"); }
        const M = { daily_limit: "You can post 2 times a day. Try again tomorrow", profanity: "That text is not allowed. " + (r.strikes_left != null ? r.strikes_left + " warning(s) left" : ""), phone: "Phone numbers are not allowed", bad_photo: "That photo is too big. Choose a smaller one", bad_title: "Add an item name", bad_date: "Pick a date from the last 14 days", bad_questions: "Pick an answer for every question", bad_fq: "Write your question for the owner", bad_where: "Say where the item is now", no_pin: "Tap the map to drop a pin", no_session: "Please sign in again" };
        e.textContent = M[r.error] || "Could not post. Try again";
      };
    };
    draw();
  }

  /* ---------- chat ---------- */
  function renderChat() {
    body.innerHTML = '<div style="display:flex;justify-content:center"><div class="lx-panel" style="width:min(640px,100%)"><div class="lx-row"><button class="lx-btn ghost" id="lx-back">&larr; Back</button><b id="lx-ct"></b></div><div class="lx-hint" id="lx-ci"></div><div id="lx-fqb"></div><div class="lx-chatfeed" id="lx-cf"></div><div class="lx-compose" id="lx-cp"><input class="lx-in" id="lx-ci2" maxlength="300" placeholder="Message"><button class="lx-btn" id="lx-cs">Send</button></div><div class="lx-err" id="lx-e"></div></div></div>';
    const g = (id) => document.getElementById(id); let seen = "", pid = null, last = "";
    g("lx-back").onclick = () => (pid ? go("detail", pid) : go("feed"));
    const verdict = async (ok) => { const bs = g("lx-fqb").querySelectorAll("button"); bs.forEach((b) => (b.disabled = true)); const r = await call("lf_fq_verdict", { p_claim: curClaim, p_ok: ok }); if (!r || !r.ok) { bs.forEach((b) => (b.disabled = false)); g("lx-e").textContent = "Could not save. Try again"; return; } if (ok) { seen = ""; poll(); } else { toast("Chat closed", 2200, true); go("detail", pid); } };
    const sendFq = async () => { const i = g("lx-fqi"), t = i.value.trim(); if (!t) return; const e = g("lx-e"); e.textContent = ""; const r = await call("lf_fq_answer", { p_claim: curClaim, p_answer: t }); if (banned(r)) return; if (r && r.error === "phone") { e.textContent = "Phone numbers are not allowed"; return; } if (r && r.error === "profanity") { e.textContent = "Not sent. " + r.strikes_left + " warning(s) left"; return; } if (!r || !r.ok) { e.textContent = "Could not send"; return; } seen = ""; poll(); };
    const poll = async () => {
      if (view !== "chat" || !g("lx-cf")) return; let r; try { r = await call("lf_chat", { p_claim: curClaim }); } catch (e) { return; }
      if (!r || r.error) { if (r && r.error === "no_access") { toast(last === "sent" ? "Your answer was not accepted" : "This chat is not available", 2500, true); go("feed"); } return; }
      pid = r.post.id; last = r.fq_state; const mine = r.post.mine;
      g("lx-ct").textContent = r.post.title + " · " + (r.other_name || "student");
      g("lx-ci").textContent = r.post.where_mode === "security" ? "At security" + (r.post.where_note ? ": " + r.post.where_note : "") : r.post.where_mode === "other" ? "At: " + (r.post.where_note || "") : "";
      const sig = r.msgs.length + ":" + r.closed + ":" + r.fq_state + ":" + (r.fq_ans || "").length; if (sig === seen) return; seen = sig;
      const fb = g("lx-fqb"), f = g("lx-cf"), cp = g("lx-cp");
      if (r.fq_state !== "ok") {
        f.style.display = "none"; cp.style.display = "none";
        if (!mine && r.fq_state === "none") { fb.innerHTML = '<div class="lx-q"><label>Question from the finder</label><div>' + esc(r.fq || "") + '</div><input class="lx-in" id="lx-fqi" maxlength="200" placeholder="Your answer"><button class="lx-btn" id="lx-fqs" style="width:max-content">Send</button></div>'; g("lx-fqs").onclick = sendFq; g("lx-fqi").onkeydown = (e) => { if (e.key === "Enter") sendFq(); }; }
        else if (!mine) fb.innerHTML = '<div class="lx-q"><label>Question</label><div>' + esc(r.fq || "") + "</div><label>Your answer</label><div>" + esc(r.fq_ans || "") + '</div><div class="lx-hint">Waiting for the finder</div></div>';
        else if (r.fq_state === "sent") { fb.innerHTML = '<div class="lx-q"><label>Your question</label><div>' + esc(r.fq || "") + "</div><label>Answer from " + esc(r.other_name || "student") + "</label><div>" + esc(r.fq_ans || "") + '</div><div class="lx-row"><button class="lx-btn" id="lx-ok">Correct</button><button class="lx-btn red" id="lx-no">Wrong</button></div></div>'; g("lx-ok").onclick = () => verdict(true); g("lx-no").onclick = () => verdict(false); }
        else fb.innerHTML = '<div class="lx-q"><label>Your question</label><div>' + esc(r.fq || "") + '</div><div class="lx-hint">Waiting for ' + esc(r.other_name || "student") + " to answer</div></div>";
        return;
      }
      fb.innerHTML = ""; f.style.display = ""; cp.style.display = "";
      f.innerHTML = r.msgs.length ? "" : '<div class="lx-hint">Say hello</div>';
      r.msgs.forEach((m) => { const d = document.createElement("div"); d.className = "lx-m" + (m.mine ? " me" : ""); d.textContent = m.body; f.appendChild(d); });
      f.scrollTop = f.scrollHeight; if (r.closed) { cp.style.display = "none"; g("lx-e").textContent = "Marked as returned. Chat closed."; }
    };
    const send = async () => {
      const i = g("lx-ci2"), t = i.value.trim(); if (!t) return; const e = g("lx-e"); e.textContent = "";
      const r = await call("lf_say", { p_claim: curClaim, p_body: t }); if (banned(r)) return;
      if (r && r.error === "phone") { e.textContent = "Phone numbers are not allowed in chat"; return; }
      if (r && r.error === "profanity") { e.textContent = "Not sent. " + r.strikes_left + " warning(s) left"; return; }
      if (r && r.error === "closed") { e.textContent = "This chat is closed"; return; }
      if (!r || !r.ok) { e.textContent = "Could not send"; return; }
      i.value = ""; poll();
    };
    g("lx-cs").onclick = send; g("lx-ci2").onkeydown = (e) => { if (e.key === "Enter") send(); };
    poll(); timers.chat = setInterval(() => active() && poll(), 4000);
  }

  /* ---------- bell ---------- */
  const nl = document.getElementById("lx-nl"), badge = document.getElementById("lx-badge");
  const ntext = (n) => n.kind === "match" ? "<b>Maybe this is yours:</b> " + esc(n.text || "an item") + ". Open it to claim." : esc(n.text || "New activity");
  async function pollNotifs() {
    let r; try { r = await call("lf_notifs", {}); } catch (e) { return; } if (!r || r.error) return;
    nitems = r.items || []; badge.hidden = !r.unread; badge.textContent = r.unread > 9 ? "9+" : r.unread; if (!nl.hidden) drawN();
  }
  function drawN() {
    nl.innerHTML = nitems.length ? nitems.map((n, i) => '<div class="n' + (n.read ? "" : " un") + '" data-i="' + i + '">' + ntext(n) + "<small>" + ago(n.at) + "</small></div>").join("") : '<div class="n0">Empty</div>';
    nl.querySelectorAll(".n").forEach((d) => (d.onclick = () => { const n = nitems[+d.dataset.i]; nl.hidden = true; if (n.kind === "msg" && n.claim_id) go("chat", n.claim_id); else if (n.post_id) go("detail", n.post_id); }));
  }
  document.getElementById("lx-bell").onclick = async (e) => {
    e.stopPropagation(); if (!nl.hidden) { nl.hidden = true; return; }
    await pollNotifs(); drawN(); nl.hidden = false;
    if (!badge.hidden) { await call("lf_notifs_read", {}); badge.hidden = true; nitems.forEach((n) => (n.read = true)); }
  };
  document.addEventListener("click", (e) => { if (!nl.hidden && !nl.contains(e.target)) nl.hidden = true; });
  setInterval(() => active() && pollNotifs(), 15000);

  let was = false;
  const sync = () => { const a = active(); if (a && !was) { go(view === "feed" ? "feed" : view); pollNotifs(); } if (!a) { clearInterval(timers.feed); clearInterval(timers.chat); clearInterval(timers.cd); } was = a; };
  window.addEventListener("hashchange", sync); sync();
})();
