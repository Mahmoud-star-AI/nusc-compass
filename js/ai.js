"use strict";
/* AI Assistant (v80): the owl. Chat history lives in Supabase; replies come from the ai-chat Edge Function. */
(() => {
  const feed = document.getElementById("ai-feed");
  if (!feed || !session || !session.session_token) return;
  const N = session.national_id, T = session.session_token;
  const inp = document.getElementById("ai-in"), btn = document.getElementById("ai-send"), leftEl = document.getElementById("ai-left"), emo = document.getElementById("ai-emo");
  const URL_AI = window.NUSC_AI_URL || (typeof SUPABASE_URL !== "undefined" ? SUPABASE_URL + "/functions/v1/ai-chat" : "");
  const active = () => document.body.dataset.view === "ai";
  const AR = /[\u0600-\u06FF]/;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const OWL = '<span class="owl av"><img class="b" src="assets/owl-body.png" alt=""><img class="w" src="assets/owl-wing.png" alt=""></span>';
  let loaded = false, busy = false, msgs = [], left = null, lastSend = 0;

  const sync = () => { const out = left === 0; btn.disabled = busy || out; btn.classList.toggle("spent", out); inp.disabled = out; emo.classList.toggle("spent", out); emo.querySelectorAll("button").forEach((b) => { b.disabled = out; }); };
  const setLeft = (n) => { left = n; leftEl.textContent = n == null ? "" : "Daily messages left: " + n; sync(); };
  function draw() {
    if (!msgs.length) {
      feed.innerHTML = '<div class="ai-empty"><span class="owl wave"><img class="b" src="assets/owl-body.png" alt=""><img class="w" src="assets/owl-wing.png" alt=""></span><p>Ask me about the site, your plans, or just say hi.</p></div>';
      return;
    }
    feed.innerHTML = msgs.map((m) => m.typing
      ? '<div class="ai-m bot ai-typing">' + OWL + '<div class="ai-bub"><i></i><i></i><i></i></div></div>'
      : m.role === "user"
        ? '<div class="ai-m me"><div class="ai-bub" dir="auto">' + esc(m.body) + "</div></div>"
        : '<div class="ai-m bot">' + OWL + '<div class="ai-bub" dir="auto">' + esc(m.body) + "</div></div>").join("");
    feed.scrollTop = feed.scrollHeight;
  }
  async function load() {
    try {
      const r = await rpc("ai_history", { p_national_id: N, p_session_token: T });
      if (r && !r.error) { msgs = r.msgs || []; setLeft(r.left); loaded = true; }
    } catch (e) {}
    if (left === 0) { const lu = msgs.filter((m) => m.role === "user").pop(); const a = !!(lu && /[\u0600-\u06FF]/.test(lu.body)); msgs = msgs.concat([{ role: "assistant", body: TIRED.limit[a ? 1 : 0] }]); }
    draw();
  }
  const owlSays = (t) => { msgs = msgs.filter((m) => !m.typing); msgs.push({ role: "assistant", body: t }); draw(); };
  const TIRED = {
    limit: ["I'm out of steam for today 😴 Let's talk again tomorrow!", "خلصت طاقتي النهاردة 😴 نكمل بكرة بإذن الله!"],
    budget: ["I'm tired today 😴 Come back a little later!", "أنا تعبان النهاردة 😴 تعالى كمان شوية!"],
    error: ["Oops, my wings got tangled 🦉 Try again in a moment.", "إيه ده، جناحاتي اتلخبطت 🦉 جرب تاني بعد شوية."],
  };
  async function send() {
    const t = inp.value.trim();
    if (!t || busy || left === 0 || Date.now() - lastSend < 1200) return;
    const ar = AR.test(t) ? 1 : 0;
    inp.value = ""; busy = true; sync(); lastSend = Date.now();
    msgs.push({ role: "user", body: t }, { typing: true }); draw();
    try {
      if (!URL_AI) throw new Error("no url");
      const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 40000);
      const key = typeof SUPABASE_ANON_KEY !== "undefined" ? SUPABASE_ANON_KEY : "";
      const res = await fetch(URL_AI, { method: "POST", signal: ctl.signal,
        headers: { "Content-Type": "application/json", apikey: key, Authorization: "Bearer " + key },
        body: JSON.stringify({ national_id: N, session_token: T, message: t }) });
      clearTimeout(to);
      const r = await res.json();
      if (r.tired) { setLeft(r.reason === "limit" ? 0 : left); owlSays(TIRED[r.reason][ar]); }
      else if (r.reply) { setLeft(r.left); owlSays(r.reply); if (r.left === 0) setTimeout(() => owlSays(TIRED.limit[ar]), 900); }
      else throw new Error("fail");
    } catch (e) {
      /* nothing was saved: take the message back so the student can send it again */
      msgs = msgs.filter((m) => !m.typing); msgs.pop(); owlSays(TIRED.error[ar]); inp.value = t;
    }
    busy = false; sync(); if (left !== 0) inp.focus();
  }
  emo.onclick = (ev) => {
    const b = ev.target.closest("button[data-e]"); if (!b || inp.disabled) return;
    const e = b.dataset.e, a = inp.selectionStart == null ? inp.value.length : inp.selectionStart, z = inp.selectionEnd == null ? a : inp.selectionEnd;
    if (inp.value.length + e.length > inp.maxLength) return;
    inp.value = inp.value.slice(0, a) + e + inp.value.slice(z); const c = a + e.length; inp.focus(); inp.setSelectionRange(c, c);
  };
  btn.onclick = send;
  inp.onkeydown = (e) => { if (e.key === "Enter") send(); };
  const enter = () => { if (active()) { if (!loaded) load(); else { draw(); } } };
  window.addEventListener("hashchange", enter); enter();
  document.getElementById("owl-fab").onclick = () => { location.hash = "#ai-assistant"; };
})();
