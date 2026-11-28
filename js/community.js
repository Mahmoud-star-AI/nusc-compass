"use strict";
/* Student Community (v63): Chat + Exchange. Everything is polled. */
(() => {
  const body = document.getElementById("cm-body");
  if (!body || !session || !session.session_token) return;
  const N = session.national_id, T = session.session_token;
  const call = (fn, p) => rpc(fn, Object.assign({ p_national_id: N, p_session_token: T }, p));
  const PH = (window.NUSC_PH = window.NUSC_PH || {});
  document.getElementById("cm-name").textContent = (session.full_name || "").split(/\s+/)[0];
  let tab = "chat", st = null, timers = {}, lastId = 0, have = {}, replyTo = null, mode = "choose", itemView = null, wait = 0, fd = {};
  const lock = document.getElementById("cm-lock");
  const active = () => document.body.dataset.view === "community";
  const NF = new Set(["shahd", "shahed", "menna", "mennatullah", "menatallah", "mennah", "salma", "asmaa", "asma", "sara", "sarah", "mariam", "maryam", "mai", "may", "mayar", "nada", "nadine", "hana", "hanaa", "habiba", "farah", "farida", "jana", "janna", "malak", "rana", "reem", "reemaz", "rawan", "rahma", "aya", "ayah", "esraa", "israa", "eman", "iman", "doaa", "doha", "dina", "dalia", "dalya", "yasmin", "yasmeen", "yasmine", "hagar", "hajar", "heba", "hiba", "huda", "hoda", "mona", "noha", "nouran", "nourhan", "nourin", "nermeen", "nermin", "nancy", "laila", "layla", "lina", "leena", "lamis", "lobna", "marwa", "rodina", "roaa", "rewan", "shaimaa", "shaymaa", "samar", "sondos", "sohila", "somaya", "sama", "safaa", "amira", "aml", "amal", "fatma", "fatima", "zeinab", "zainab", "zahraa", "tasneem", "tala", "jomana", "ghada", "ghadeer", "manar", "mervat", "mirna", "mirette", "magda", "mahitab", "nahla", "nesma", "nagwa", "naglaa", "sherry", "sherine", "shorouk", "shrouk", "sabrina", "sally", "ola", "ghalia", "kholoud", "karima", "hanan", "hend", "hadeer", "hala", "haidy", "haneen", "abeer", "ayat", "ahd", "afnan", "arwa", "bassant", "basmala", "doha", "engy", "enas", "fadwa", "raneem", "rania", "randa", "rasha", "riham", "rofaida", "roqaya", "salsabeel", "sandra", "shereen", "shaza", "soha", "sohaila", "suzan", "suzy", "tamer_f", "yara", "yomna", "yumna", "zeina", "zeinab", "nayera", "nayra", "nariman", "nevine", "nelly", "nihal", "nihad", "maha", "mahy", "marina", "marian", "mayada", "menna_allah", "merna", "mennah", "rahaf", "raghda", "rim", "reham", "rehab", "romaisa", "rowan", "ruba", "samia", "samiha", "sawsan", "sahar", "shams_f", "شهد", "منة", "ميمي", "سلمى", "اسماء", "أسماء", "مريم", "مي", "ميار", "ندى", "نادين", "هنا", "حبيبة", "فرح", "جنى", "ملك", "رنا", "ريم", "روان", "رحمة", "آية", "ايه", "اسراء", "إسراء", "ايمان", "إيمان", "دعاء", "ضحى", "دينا", "داليا", "ياسمين", "هاجر", "هبة", "هدى", "منى", "نهى", "نوران", "نورهان", "نانسي", "ليلى", "لينا", "لبنى", "مروة", "رودينا", "رقية", "سمر", "سندس", "سهيلة", "سمية", "سما", "صفاء", "اميرة", "أميرة", "امل", "أمل", "فاطمة", "زينب", "زهراء", "تسنيم", "تالا", "غادة", "منار", "ميرنا", "نهلة", "نسمة", "نجوى", "شروق", "ساره", "سارة", "شيماء", "هند", "هدير", "هاله", "حنان", "ابير", "عبير", "يارا", "يمنى", "ريهام", "رحاب", "رانيا", "راندا", "رشا"]), NM = new Set(["mahmoud", "ahmed", "ahmad", "mohamed", "mohammed", "muhammad", "mohammad", "mostafa", "mustafa", "moustafa", "omar", "ali", "hassan", "hasan", "hussein", "hossam", "hesham", "hisham", "khaled", "khalid", "kareem", "karim", "youssef", "yousef", "yusuf", "ibrahim", "ismail", "islam", "eslam", "amr", "amir", "tarek", "tarik", "tamer", "walid", "waleed", "wael", "sherif", "shady", "saad", "said", "samy", "sameh", "sayed", "salah", "ramy", "rami", "ramadan", "rashad", "ragab", "osama", "adel", "adham", "abdullah", "abdallah", "abdelrahman", "abdelaziz", "abdelfattah", "abdelhamid", "abdelmoneim", "anas", "ashraf", "ayman", "bassem", "belal", "bilal", "fady", "fares", "farouk", "gamal", "ghonim", "hady", "hamza", "hazem", "ehab", "emad", "essam", "ziad", "zeyad", "yehia", "yahya", "yasser", "mazen", "marwan", "mina", "maged", "magdy", "medhat", "moataz", "moaz", "mouaz", "nabil", "nader", "nasser", "omran", "ramzy", "refaat", "sabry", "saeed", "seif", "saif", "shehab", "soliman", "sultan", "taha", "tawfik", "wessam", "yassin", "zakaria", "zaki", "mido", "hamada", "hamdy", "hany", "hani", "haitham", "hatem", "helmy", "hosny", "ihab", "magued", "mahdy", "mamdouh", "mounir", "muhab", "nagy", "naguib", "nashat", "nehad_m", "rafat", "ragheb", "ramez", "raouf", "reyad", "sadek", "salem", "samir", "sami", "sharif", "shawky", "tamim", "taher", "tharwat", "wagdy", "wahid", "yazan", "zein", "gad", "fouad", "fathy", "fawzy", "emam", "elsayed", "محمود", "احمد", "أحمد", "محمد", "مصطفى", "عمر", "علي", "حسن", "حسين", "حسام", "هشام", "خالد", "كريم", "يوسف", "ابراهيم", "إبراهيم", "اسماعيل", "إسماعيل", "اسلام", "إسلام", "عمرو", "طارق", "تامر", "وليد", "وائل", "شريف", "شادي", "سعد", "سعيد", "سامي", "سامح", "سيد", "صلاح", "رامي", "رمضان", "اسامة", "أسامة", "عادل", "عبدالله", "عبدالرحمن", "انس", "أنس", "اشرف", "أشرف", "ايمن", "أيمن", "باسم", "بلال", "فادي", "فارس", "فاروق", "جمال", "هادي", "حمزة", "حازم", "ايهاب", "إيهاب", "عماد", "عصام", "زياد", "يحيى", "ياسر", "مازن", "مروان", "مينا", "ماجد", "مجدي", "مدحت", "معتز", "نبيل", "نادر", "ناصر", "ياسين", "زكريا", "مصطفي", "حمادة", "هاني", "هيثم", "حاتم"]);
  const guess = (full) => { const w = (full || "").trim().toLowerCase().split(/\s+/)[0] || ""; if (/^abd/.test(w) || /^عبد/.test(w)) return "m"; return NF.has(w) ? "f" : NM.has(w) ? "m" : null; };
  const EMO = "😀 😂 😊 😍 😎 😅 😢 😡 👍 👏 🙏 🔥 ❤️ 🎉 🤝 📚".split(" ");

  function fmt(s) { s = Math.max(0, s | 0); const p = (n) => String(n).padStart(2, "0"); return p(s / 3600 | 0) + ":" + p(s % 3600 / 60 | 0) + ":" + p(s % 60); }
  let coolEnd = 0;
  function setCool(sec) { coolEnd = sec > 0 ? Date.now() + sec * 1000 : 0; tickCool(); }
  function tickCool() { const b = document.getElementById("cm-send"); if (!b) return; const l = Math.ceil((coolEnd - Date.now()) / 1000); if (l > 0) { b.textContent = "0:" + String(l).padStart(2, "0"); b.disabled = true; b.classList.add("cd"); } else { coolEnd = 0; b.textContent = "Send"; b.disabled = false; b.classList.remove("cd"); } }
  setInterval(tickCool, 500);
  let lockEnd = 0;
  function setLock(sec) { if (sec > 0) { lockEnd = Date.now() + sec * 1000; lock.classList.add("on"); lock.hidden = false; tickLock(); } else { lockEnd = 0; lock.classList.remove("on"); } }
  function tickLock() { if (!lockEnd) return; const l = (lockEnd - Date.now()) / 1000; document.getElementById("cm-left").textContent = fmt(l); if (l <= 0) { lockEnd = 0; lock.classList.remove("on"); status(); } }
  setInterval(tickLock, 1000);
  const banned = (r) => { if (r && r.error === "banned") { setLock(r.seconds_left); return true; } return false; };

  async function status() {
    let x; try { x = await call("community_status", {}); } catch (e) { setTimeout(() => active() && !st && status().then(() => !st || render()), 3000); return; }
    if (!x || x.error) { setTimeout(() => active() && !st && status().then(() => !st || render()), 5000); return; } st = x;
    try { localStorage.setItem("cm_open", st.open === false ? "0" : "1"); } catch (e) {}
    setLock(st.banned ? st.seconds_left : 0);
    if (!st.gender) {
      const g = guess(session.full_name);
      if (g) { try { const x = await call("community_set_gender", { p_gender: g }); if (x && x.ok) st.gender = g; } catch (e) {} }
    }
    if (!st.gender && !fd.asked) return render();
    if (st.open !== fd.open) { fd.open = st.open; render(); }
  }

  function render() {
    clearInterval(timers.feed); clearInterval(timers.items);
    document.querySelectorAll(".cm-tabs button").forEach((b) => b.classList.toggle("on", b.dataset.t === tab));
    { const bl = document.getElementById("cm-bell"); if (bl) { bl.style.display = tab === "ex" ? "" : "none"; if (tab !== "ex") document.getElementById("cm-nlist").hidden = true; } }
    if (st && !st.gender) {
      body.innerHTML = '<div class="cm-gender"><h2>Pick your bubble color</h2><p>Blue or pink. You choose it once.</p><div class="r"><button data-g="m" style="background:#b9d3ea;color:#1d2f40">Blue</button><button data-g="f" style="background:#efc4d4;color:#46202f">Pink</button></div></div>';
      body.querySelectorAll("button").forEach((b) => b.onclick = async () => { await call("community_set_gender", { p_gender: b.dataset.g }); st.gender = b.dataset.g; render(); });
      return;
    }
    tab === "chat" ? renderChat() : renderEx();
  }

  /* ---------- chat ---------- */
  function renderChat() {
    const LOCK = '<div class="cm-closed"><svg width="54" height="54" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"><rect x="5" y="11" width="14" height="9.5" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><p>Opens 8 AM to 3 PM</p></div>';
    if (st && st.open === false) { body.innerHTML = LOCK; return; }
    if (!st) {
      /* status not answered yet (or failing): never leave a blank page. Use the Cairo clock for the 8 AM to 3 PM hours. */
      let h = 12; try { h = +new Intl.DateTimeFormat("en-GB", { hour: "numeric", hour12: false, timeZone: "Africa/Cairo" }).format(new Date()) % 24; } catch (e) {}
      body.innerHTML = h >= 8 && h < 15 ? '<div class="cm-closed"><p>Connecting...</p></div>' : LOCK; return;
    }
    body.innerHTML = '<div class="cm-feed" id="cm-feed"></div><div class="cm-replying" id="cm-rp" hidden></div><div class="cm-compose"><button class="em" id="cm-eb">🙂</button><input id="cm-in" maxlength="400" placeholder="Write a message"><button id="cm-send">Send</button></div>';
    lastId = 0; have = {};
    const inp = document.getElementById("cm-in");
    document.getElementById("cm-eb").onclick = () => {
      const old = body.querySelector(".cm-emo"); if (old) return old.remove();
      const d = document.createElement("div"); d.className = "cm-emo"; d.innerHTML = EMO.map((e) => "<span>" + e + "</span>").join("");
      d.onclick = (e) => { if (e.target.tagName === "SPAN") { inp.value += e.target.textContent; inp.focus(); } };
      body.querySelector(".cm-compose").appendChild(d);
    };
    const send = async () => {
      const t = inp.value.trim(); if (!t || coolEnd) return;
      let r; try { r = await call("community_say", { p_body: t, p_reply_to: replyTo }); } catch (e) { return toast("Could not send: " + e.message, 4000, true); }
      if (banned(r)) return;
      if (r.error === "cooldown") return setCool(r.wait);
      if (r.error === "closed") { st.open = false; return render(); }
      if (r.error && r.error !== "profanity") return toast("Could not send (" + r.error + "). Sign out and in again.", 4000, true);
      if (r.error === "profanity") toast(r.strikes_left > 0 ? "Message hidden. " + r.strikes_left + " warning(s) left" : "Message hidden", 3000, true);
      setCool(r.wait || 60); inp.value = ""; replyTo = null; document.getElementById("cm-rp").hidden = true; pollFeed();
    };
    document.getElementById("cm-send").onclick = send;
    inp.onkeydown = (e) => { if (e.key === "Enter") send(); };
    pollFeed(); timers.feed = setInterval(() => active() && tab === "chat" && pollFeed(), 3000);
  }
  async function pollFeed() {
    const feed = document.getElementById("cm-feed"); if (!feed) return;
    let r; try { r = await call("community_feed", { p_after: lastId, p_have: Object.keys(have) }); } catch (e) { return; }
    if (banned(r)) return;
    if (r.open === false) { st.open = false; return render(); }
    if (r.wait > 0) setCool(r.wait);
    Object.assign(PH, r.photos || {}); Object.keys(r.photos || {}).forEach((k) => have[k] = 1);
    (r.msgs || []).forEach((m) => { have[m.student_id] = 1; });
    const near = feed.scrollHeight - feed.scrollTop - feed.clientHeight < 80;
    (r.msgs || []).forEach((m) => {
      if (m.id <= lastId) return; lastId = m.id;
      const d = document.createElement("div"); d.className = "cm-m " + (m.mine ? "me " : "") + (((m.mine && st && st.gender) || m.gender || guess(m.name)) === "f" ? "f" : "m");
      const ph = PH[m.student_id];
      d.innerHTML = '<div class="cm-av">' + (ph ? '<img src="' + esc(ph) + '" alt="">' : esc(initialsOf(m.name))) + '</div><div class="cm-bub">' +
        (m.mine ? "" : '<div class="who">' + esc(m.name) + "</div>") +
        (m.reply_body ? '<div class="rp">' + esc(m.reply_name) + ": " + esc(m.reply_body) + "</div>" : "") + esc(m.body) +
        (m.hidden ? '<div class="hid">Only you can see this message</div>' : "") + '<button class="rb">Reply</button></div>';
      d.querySelector(".rb").onclick = () => { replyTo = m.id; const rp = document.getElementById("cm-rp"); rp.hidden = false; rp.textContent = "Replying to " + m.name + ": " + m.body.slice(0, 50); document.getElementById("cm-in").focus(); };
      feed.appendChild(d);
    });
    if (near || lastId === r.max_id) feed.scrollTop = feed.scrollHeight;
  }

  /* ---------- exchange ---------- */
  /* live countdown to the next Cairo midnight (the real daily reset of the item limit) */
  let cdTimer = null;
  function cairoSecsLeft() {
    const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Cairo", hourCycle: "h23", hour: "2-digit", minute: "2-digit", second: "2-digit" }).formatToParts(new Date()).reduce((o, x) => (o[x.type] = +x.value, o), {});
    return 86400 - (p.hour * 3600 + p.minute * 60 + p.second);
  }
  function startCd() {
    clearInterval(cdTimer);
    const tick = () => {
      const el = document.getElementById("it-cd"); if (!el) return clearInterval(cdTimer);
      const t = cairoSecsLeft(), z = (n) => String(n).padStart(2, "0");
      el.textContent = z(Math.floor(t / 3600)) + ":" + z(Math.floor(t % 3600 / 60)) + ":" + z(t % 60);
    };
    tick(); cdTimer = setInterval(tick, 1000);
  }
  function renderEx() {
    if (itemView) return renderItemChat();
    if (mode === "choose") {
      body.innerHTML = '<div class="cm-split"><button data-m="add" aria-label="Add"><img src="assets/ex-add.png?v=71" alt="Add"></button><button data-m="look" aria-label="Search"><img src="assets/ex-search.png?v=71" alt="Search"></button></div>';
      body.querySelectorAll("button").forEach((b) => b.onclick = () => { mode = b.dataset.m; renderEx(); });
    } else if (mode === "add") {
      body.innerHTML = '<div class="cm-bar"><button id="cm-back">&larr; Back</button></div><div class="cm-addwrap"><div class="cm-add"><h2>Add an item</h2><p>Give it a name and a photo.</p>' +
        '<label class="cm-drop" id="it-drop" for="it-file"><svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg><span>Tap to add a photo</span><img id="it-pv" alt="" hidden></label>' +
        '<input type="file" id="it-file" accept="image/*" hidden>' +
        '<input type="text" class="cm-name" id="it-name" maxlength="60" placeholder="Item name">' +
        '<button class="cm-primary" id="it-save">Add item</button><div class="cm-note it-box" id="it-msg" role="alert" aria-live="assertive" hidden></div></div></div>';
      let photo = "";
      document.getElementById("cm-back").onclick = () => { mode = "choose"; renderEx(); };
      document.getElementById("it-file").onchange = (e) => shrink(e.target.files[0], (u) => { photo = u; const im = document.getElementById("it-pv"); im.src = u; im.hidden = false; document.getElementById("it-drop").classList.add("has"); });
      const say = (html, kind) => { const m = document.getElementById("it-msg"); if (!m) return; m.className = "cm-note it-box " + (kind || "bad"); m.innerHTML = html; m.hidden = false; try { m.scrollIntoView({ block: "end" }); } catch (e) { } m.classList.remove("pop"); void m.offsetWidth; m.classList.add("pop"); };
      document.getElementById("it-save").onclick = async () => {
        const n = document.getElementById("it-name").value.trim();
        if (!n || !photo) return say(!photo && !n ? "Add a name and a photo first" : !photo ? "Add a photo first" : "Add a name first");
        const btn = document.getElementById("it-save"); if (btn.disabled) return; btn.disabled = true; btn.textContent = "Adding...";
        document.getElementById("it-msg").hidden = true;
        let r; try { r = await call("community_item_add", { p_name: n, p_photo: photo }); } catch (e) { r = { error: "net", msg: String((e && e.message) || "") }; }
        btn.disabled = false; btn.textContent = "Add item";
        if (r && banned(r)) return say("Your chat is locked right now. Try again when the lock ends");
        r = r || { error: "net" };
        if (r.error === "daily_limit" || r.error === "limit") { say('You already added an item today.<br>Try again in <b class="it-cd" id="it-cd"></b>', "warn"); startCd(); return; }
        if (r.error === "no_session") return say("Please sign in again");
        if (r.error === "net") { const m = r.msg || ""; const off = !navigator.onLine || /failed to fetch|networkerror|load failed|network request/i.test(m); return say(off ? "No connection. Check your internet and try again" : "Server problem" + (m ? " (" + m.replace(/[<>&]/g, "").slice(0, 80) + ")" : "") + ". Try again in a moment"); }
        if (r.error === "bad_photo") return say("That photo is too big. Choose a smaller one");
        if (r.error === "bad_name") return say("Add a name for the item");
        if (r.error) return say("Could not add the item. Try again");
        toast("Item added", 2000, true); mode = "choose"; renderEx();
      };
    } else {
      body.innerHTML = '<div class="cm-bar"><button id="cm-back">Back</button></div><div class="cm-grid e" id="cm-grid"><div class="cm-empty">Empty</div></div>';
      document.getElementById("cm-back").onclick = () => { mode = "choose"; renderEx(); };
      pollItems(); timers.items = setInterval(() => active() && tab === "ex" && mode === "look" && !itemView && pollItems(), 10000);
    }
  }
  function shrink(file, cb) {
    if (!file) return; const fr = new FileReader();
    fr.onload = () => { const im = new Image(); im.onload = () => {
      const k = 220 / Math.max(im.width, im.height, 220), c = document.createElement("canvas");
      c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); cb(c.toDataURL("image/jpeg", 0.72)); };
      im.src = fr.result; };
    fr.readAsDataURL(file);
  }
  async function pollItems() {
    const g = document.getElementById("cm-grid"); if (!g) return;
    let r; try { r = await call("community_items_list", {}); } catch (e) { r = {}; }
    if (banned(r)) return;
    const its = (r && r.items) || [];
    g.classList.toggle("e", !its.length); g.innerHTML = its.length ? "" : '<div class="cm-empty">Empty</div>';
    its.forEach((i) => {
      const d = document.createElement("div"); d.className = "cm-it";
      const mine = i.mine, tk = i.status === "taken";
      d.innerHTML = '<img src="' + esc(i.photo) + '" alt=""><div class="nm">' + esc(i.name) + '</div><div class="ow">' + esc(i.owner_name) + '</div><div class="ac"></div>';
      const ac = d.querySelector(".ac");
      const mk = (t, f, c) => { const b = document.createElement("button"); b.textContent = t; if (c) b.className = c; if (f) b.onclick = f; ac.appendChild(b); };
      if (i.delivered) { d.insertAdjacentHTML("afterbegin", '<span class="cm-dlock"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg></span>'); mk("Delivered", null, "lk"); }
      else if (mine && i.ask) { mk("Delivered", async () => { await call("community_item_deliver", { p_item: i.id, p_delivered: true }); pollItems(); }); mk("Not delivered", async () => { await call("community_item_deliver", { p_item: i.id, p_delivered: false }); pollItems(); }); }
      else if (mine) { mk("Open chat", () => openItem(i.id)); mk("Remove", async () => { await call("community_item_remove", { p_item: i.id }); pollItems(); }); }
      else if (tk && i.taken_by_me) mk("Open chat", () => openItem(i.id));
      else if (tk) mk("Taken", null, "lk");
      else mk("Take", async () => { const x = await call("community_item_take", { p_item: i.id }); if (banned(x)) return; if (x.error === "taken") { toast("Already taken", 2200, true); return pollItems(); } if (x.error) return toast("Could not take it", 2200, true); openItem(i.id); });
      g.appendChild(d);
    });
  }
  function openItem(id) { itemView = id; renderEx(); }
  function renderItemChat() {
    body.innerHTML = '<div class="cm-bar"><button id="cm-back">Back</button><b id="ic-t"></b><span id="ic-n" style="margin-left:auto;font-size:13px;color:#b9cfd2"></span><button id="ic-close">Close chat</button></div><div class="cm-feed" id="cm-feed"></div><div class="cm-compose"><input id="cm-in" maxlength="300" placeholder="Write a message"><button id="cm-send">Send</button></div>';
    document.getElementById("cm-back").onclick = () => { itemView = null; clearInterval(timers.items); renderEx(); };
    document.getElementById("ic-close").onclick = async () => {
      const r = await call("community_item_close", { p_item: itemView });
      if (r && r.error) return toast("Could not close the chat", 2400, true);
      toast(r.reopened ? "Chat closed. The item is free again" : "Chat closed", 2400, true);
      itemView = null; clearInterval(timers.items); renderEx();
    };
    let seen = 0; const feed = document.getElementById("cm-feed"), inp = document.getElementById("cm-in");
    const poll = async () => {
      if (!itemView || !document.getElementById("ic-t")) return;
      let r; try { r = await call("community_item_chat", { p_item: itemView, p_after: 0 }); } catch (e) { return; }
      if (banned(r)) return;
      if (r.error) { itemView = null; return renderEx(); }
      document.getElementById("ic-t").textContent = r.item.name + " · " + r.other_name;
      document.getElementById("ic-n").textContent = r.closed ? "Chat closed" : r.closes_in != null ? "Closes in " + Math.ceil(r.closes_in / 60) + " min" : r.role === "taker" ? "Item reopens in " + Math.ceil((r.reopen_in || 0) / 60) + " min if no reply" : "";
      const sig = r.msgs.length + ":" + r.closed; if (sig === seen) return; seen = sig;
      feed.innerHTML = "";
      r.msgs.forEach((m) => { const d = document.createElement("div"); d.className = "cm-m " + (m.mine ? "me " : "") + (((m.mine && st && st.gender) || m.gender || guess(m.name)) === "f" ? "f" : "m"); d.innerHTML = '<div class="cm-bub">' + esc(m.body) + "</div>"; feed.appendChild(d); });
      feed.scrollTop = feed.scrollHeight;
      if (r.closed) { document.querySelector(".cm-compose").style.display = "none"; const cb = document.getElementById("ic-close"); if (cb) cb.style.display = "none"; }
    };
    const send = async () => { const t = inp.value.trim(); if (!t) return; const r = await call("community_item_say", { p_item: itemView, p_body: t }); if (banned(r)) return; if (r.error === "closed") toast("This chat is closed", 2400, true); inp.value = ""; poll(); };
    document.getElementById("cm-send").onclick = send; inp.onkeydown = (e) => { if (e.key === "Enter") send(); };
    poll(); clearInterval(timers.items); timers.items = setInterval(() => active() && poll(), 3000);
  }


  /* ---------- notifications ---------- */
  const bell = document.getElementById("cm-bell"), badge = document.getElementById("cm-badge"), nlist = document.getElementById("cm-nlist");
  const ntext = (n) => { const f = "<b>" + esc(n.from_name || "Someone") + "</b>", it = "<b>" + esc(n.item_name || "your item") + "</b>";
    return n.kind === "msg" ? f + " sent you a message about " + it
      : n.kind === "reply_first" ? f + " replied about " + it + ". The chat closes in 20 minutes"
      : n.kind === "reply" ? f + " replied about " + it
      : f + " closed the chat about " + it; };
  const ago = (t) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 1 ? "now" : m < 60 ? m + " min" : Math.round(m / 60) + " h"; };
  let nitems = [];
  async function pollNotifs() {
    let r; try { r = await call("community_notifs", {}); } catch (e) { return; }
    if (!r || r.error) return;
    nitems = r.items || [];
    badge.hidden = !r.unread; badge.textContent = r.unread > 9 ? "9+" : r.unread;
    if (!nlist.hidden) drawNotifs();
  }
  function drawNotifs() {
    nlist.innerHTML = nitems.length ? nitems.map((n, i) => '<div class="cm-n' + (n.read ? "" : " un") + '" data-i="' + i + '"><div>' + ntext(n) + '</div><small>' + ago(n.at) + "</small></div>").join("") : '<div class="cm-n0">Empty</div>';
    nlist.querySelectorAll(".cm-n").forEach((d) => d.onclick = () => {
      const n = nitems[+d.dataset.i]; nlist.hidden = true;
      tab = "ex"; mode = "look"; itemView = n.item_id; render();
    });
  }
  bell.onclick = async (e) => {
    e.stopPropagation();
    if (!nlist.hidden) { nlist.hidden = true; return; }
    await pollNotifs(); drawNotifs(); nlist.hidden = false;
    if (!badge.hidden) { await call("community_notifs_read", {}); badge.hidden = true; nitems.forEach((n) => n.read = true); }
  };
  document.addEventListener("click", (e) => { if (!nlist.hidden && !nlist.contains(e.target)) nlist.hidden = true; });
  setInterval(() => active() && pollNotifs(), 8000); pollNotifs();
  document.querySelectorAll(".cm-tabs button").forEach((b) => b.onclick = () => { tab = b.dataset.t; itemView = null; if (tab === "ex") mode = "choose"; render(); });
  window.addEventListener("hashchange", () => { if (active()) { status(); render(); } else { clearInterval(timers.feed); clearInterval(timers.items); } });
  setInterval(() => active() && status(), 15000);
  if (active()) status().then(render); else status();
})();
