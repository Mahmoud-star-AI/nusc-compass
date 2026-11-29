/* ============================================================
   NUSC Compass — Ludo (Supabase v12)
   Play -> choose mode (2/4) -> invite accepted friends -> board.
   Server owns the dice and the rules (ludo_* RPCs); this file
   renders the flow inside the Ludo card and keeps it live with
   Supabase Realtime plus a slow poll as fallback.
   Sounds: assets/dice.mp3 + assets/ludo-music.mp3, Ludo-only,
   with a mute button on every game screen.
   ============================================================ */

"use strict";

(function () {
  const card = document.querySelector(".game.gameA");
  if (!card || typeof session === "undefined" || !session) return;
  const HOME_HTML = card.innerHTML;
  const SKREW_HOME_FN = () => '<div class="lft"><div class="skmark"><div class="sk-card bk" style="--w:50px;--h:72px;transform:rotate(-8deg)"></div></div><h3>Skrew</h3>' +
    '<button class="game-btn" id="game-skrew-play" type="button">&#9654; Play</button></div>' +
    '<div class="brd"><div class="sk-fan">' + [[null],[48],[53],[0],[24],[null]].map((x, i) => '<div style="position:absolute;bottom:0;left:50%;margin-left:-55px;transform-origin:50% 120%;transform:rotate(' + ((i - 2.5) * 13) + 'deg) translateY(' + (Math.abs(i - 2.5) * 10) + 'px)">' + skCard(x[0], { size: [110, 156, 46] }) + "</div>").join("") + '</div></div>' +
    '<div class="gnav"><span class="garrow" data-page="ludo">&#8249;</span><span class="gcount">2 / 4</span><span class="garrow" data-page="spy">&#8250;</span></div>';
  let SKREW_HOME_CACHE = null;
  const skrewHome = () => (SKREW_HOME_CACHE = SKREW_HOME_CACHE || SKREW_HOME_FN());
  const SPY_HOME = '<div class="lft"><img src="assets/spy.jpg" alt="" class="spylogo"><h3>Spy</h3><button class="game-btn" id="game-spy-play" type="button">&#9654; Play</button></div>' +
    '<div class="brd" style="position:relative;width:400px;height:400px"><svg width="400" height="400" viewBox="0 0 400 400" fill="none"><circle cx="165" cy="165" r="112" stroke="#f0ad3c" stroke-width="12"/><circle cx="165" cy="165" r="98" fill="rgba(240,173,60,.07)" stroke="rgba(240,173,60,.35)" stroke-width="2"/><path d="M247 247l100 100" stroke="#f0ad3c" stroke-width="26" stroke-linecap="round"/><path d="M128 140c0-24 18-38 39-38s37 13 37 33c0 22-24 25-24 46" stroke="#ffe9b8" stroke-width="13" stroke-linecap="round"/><circle cx="180" cy="224" r="8" fill="#ffe9b8"/></svg></div>' +
    '<div class="gnav"><span class="garrow" data-page="skrew">&#8249;</span><span class="gcount">3 / 4</span><span class="garrow" data-page="snail">&#8250;</span></div>';
  const homeHtml = () => (L.kind === "skrew" ? skrewHome() : L.kind === "spy" ? SPY_HOME : L.kind === "snail" ? SNAIL_HOME : HOME_HTML);
  const gname = () => (L.kind === "skrew" ? "Skrew" : L.kind === "spy" ? "Spy" : L.kind === "snail" ? "Snail" : "Ludo");

  /* ---------- Games Center block (2 insults = 2 hours) ---------- */
  const lockEl = document.getElementById("games-lock");
  const pad2 = (n) => String(n).padStart(2, "0");
  let banUntilMs = 0, banTimer = null;
  function paintBan() {
    const left = Math.max(0, Math.ceil((banUntilMs - Date.now()) / 1000));
    const lf = document.getElementById("gl-left");
    if (lf) lf.textContent = pad2(Math.floor(left / 3600)) + ":" + pad2(Math.floor(left / 60) % 60) + ":" + pad2(left % 60);
    if (left <= 0) { clearInterval(banTimer); banTimer = null; checkBan(); }
    else if (left % 15 === 0) checkBan();
  }
  function showBan(untilIso, secondsLeft) {
    const ms = secondsLeft != null ? Date.now() + secondsLeft * 1000 : new Date(untilIso).getTime();
    if (!ms || isNaN(ms)) return;
    const same = lockEl && document.body.classList.contains("games-locked") && Math.abs(ms - banUntilMs) < 5000;
    if (same) return;
    banUntilMs = ms;
    if (L.screen !== "home") { try { exitFlow(); } catch {} }
    try { stopMusic(); } catch {}
    document.body.classList.add("games-locked");
    const u = document.getElementById("gl-until");
    if (u) u.textContent = new Date(ms).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
    paintBan();
    clearInterval(banTimer); banTimer = setInterval(paintBan, 1000);
  }
  function hideBan() {
    if (!document.body.classList.contains("games-locked")) return;
    document.body.classList.remove("games-locked");
    clearInterval(banTimer); banTimer = null; banUntilMs = 0;
  }
  async function checkBan() {
    if (!session.session_token) return;
    try {
      const r = await api.gamesBanStatus(session.national_id, session.session_token);
      if (r && r.banned) showBan(r.until, r.seconds_left);
      else if (r && !r.error) hideBan();
    } catch {}
  }
  /* any game call that comes back "banned" closes the Games Center */
  Object.keys(api).filter((k) => k.indexOf("ludo") === 0 || k.indexOf("skrew") === 0 || k.indexOf("spy") === 0).forEach((k) => {
    const orig = api[k];
    api[k] = async (...a) => {
      const r = await orig(...a);
      if (r && r.error === "banned") showBan(r.until);
      return r;
    };
  });
  window.addEventListener("hashchange", () => { if (location.hash === "#games") checkBan(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden && typeof L !== "undefined" && L.gameId && L.screen === "board") { try { refreshState(true); } catch {} } });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) checkBan(); });

  /* ---------- state ---------- */
  const L = {
    kind: "ludo",        // which game is open: ludo | skrew | spy
    screen: "home",      // home | mode | invite | board
    gameId: null,
    mode: 4,
    guest: false,        // joined someone else's lobby
    lobby: null,         // host lobby snapshot
    st: null,            // game state snapshot
    friends: [],         // accepted friends (host invite screen)
    rolling: false,
    muted: false,
    chan: null,          // per-game realtime channel
    poll: null,          // fallback poll handle
    tab: "game",         // board side panel tab: game | chat
    chat: [],            // chat messages for the current game
    chatLoaded: false,
    draft: "",           // chat input survives re-renders
    emojiCool: false,
  };
  const EMOJIS = ["😂", "😭", "😢", "😡", "👍"];

  const COLORS = { red: "#e0453a", green: "#3aa657", yellow: "#eab232", blue: "#3a7bd5", purple: "#a06be0", orange: "#f08a3a", pink: "#ee6fa8", teal: "#2fb8b0" };
  const SEAT_COLOR = ["red", "green", "yellow", "blue"];
  const OFFSETS = [0, 13, 26, 39];

  /* main track, index 0 = red start (row,col) on the 15x15 grid */
  const TRACK = [
    [6,1],[6,2],[6,3],[6,4],[6,5],
    [5,6],[4,6],[3,6],[2,6],[1,6],[0,6],
    [0,7],
    [0,8],[1,8],[2,8],[3,8],[4,8],[5,8],
    [6,9],[6,10],[6,11],[6,12],[6,13],[6,14],
    [7,14],
    [8,14],[8,13],[8,12],[8,11],[8,10],[8,9],
    [9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
    [14,7],
    [14,6],[13,6],[12,6],[11,6],[10,6],[9,6],
    [8,5],[8,4],[8,3],[8,2],[8,1],[8,0],
    [7,0],
    [6,0],
  ];
  const HOME_STRETCH = [
    [[7,1],[7,2],[7,3],[7,4],[7,5],[7,6]],        // red
    [[1,7],[2,7],[3,7],[4,7],[5,7],[6,7]],        // green
    [[7,13],[7,12],[7,11],[7,10],[7,9],[7,8]],    // yellow
    [[13,7],[12,7],[11,7],[10,7],[9,7],[8,7]],    // blue
  ];
  /* yard ring centers in cell units (ring px / 20); paintPieces adds 0.5,
     so these are stored 0.5 low to land exactly on the ring centers */
  const YARDS = [
    [[1.7,1.7],[1.7,3.3],[3.3,1.7],[3.3,3.3]],          // red
    [[1.7,10.7],[1.7,12.3],[3.3,10.7],[3.3,12.3]],      // green
    [[10.7,10.7],[10.7,12.3],[12.3,10.7],[12.3,12.3]],  // yellow
    [[10.7,1.7],[10.7,3.3],[12.3,1.7],[12.3,3.3]],      // blue
  ];
  /* finished pieces rest inside their own colour's triangle (row, col of the piece centre minus 0.5) */
  const CENTER = [[7.0, 5.9], [5.9, 7.0], [7.0, 8.1], [8.1, 7.0]];
  /* home is position 56: 5 home-column squares (51-55), then the triangle */
  const CENTER_LAT = [[1, 0], [0, 1], [1, 0], [0, 1]]; /* spread along the triangle base: [row, col] axis */

  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  const firstName = (n) => (n || "").trim().split(/\s+/)[0] || "Player";

  /* ---------- sound (Ludo screens only) ---------- */
  const sndDice = new Audio("assets/dice.mp3");
  const music = new Audio("assets/ludo-music.mp3");
  music.loop = true; music.volume = 0.32;
  const musicS = new Audio("assets/spy-music.mp3");
  musicS.loop = true; musicS.volume = 0.32;
  const musicN = new Audio("assets/snail-music.mp3");
  musicN.loop = true; musicN.volume = 0.32;
  function startMusic() { if (L.screen === "board" || L.muted) return; (L.kind === "spy" ? musicS : L.kind === "snail" ? musicN : music).play().catch(() => {}); }
  const sndStep = new Audio("assets/step.mp3"); sndStep.volume = 0.5;
  const sndWin = new Audio("assets/victory.mp3");
  const sndLose = new Audio("assets/defeat.mp3");
  const sndCard = new Audio("assets/card.mp3"); sndCard.volume = 0.8;
  [sndWin, sndLose, sndCard, sndDice, sndStep].forEach((a) => { a.preload = "auto"; try { a.load(); } catch {} });

  /* ---------- profile photos (friends list + game players) ---------- */
  const PH = (window.NUSC_PH = window.NUSC_PH || {});
  const PHTRY = {};
  const AVC = ["#ff9d94", "#8fdd9f", "#ffd97a", "#9db8ff", "#c9a8ff", "#8fd3d9"];
  function avHtml(sid, name, cls) {
    if (session.student_id && sid === session.student_id && session.photo_url) PH[sid] = session.photo_url;
    const ini = (name || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "?";
    return '<span class="' + cls + '" style="background:' + AVC[(parseInt(sid, 10) || 0) % AVC.length] + '">' +
      (PH[sid] ? '<img src="' + esc(PH[sid]) + '" alt="">' : esc(ini)) + "</span>";
  }
  async function ensurePhotos(st) {
    if (!st || !st.players || !L.gameId) return;
    const need = st.players.some((p) => p.student_id && !PH[p.student_id] && p.student_id !== session.student_id);
    const key = L.gameId + ":" + st.players.length;
    if (!need || PHTRY[key]) return;
    PHTRY[key] = 1;
    try {
      const r = await api.gamePhotos(session.national_id, session.session_token, L.gameId, L.kind);
      if (r && !r.error) { Object.keys(r).forEach((k) => { if (r[k]) PH[k] = r[k]; }); paintInviteRows(); }
    } catch { /* v30 not run yet: initials stay */ }
  }
  const CROWN = '<svg class="crown" width="18" height="18" viewBox="0 0 24 24" fill="#ffd97a"><path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5L3 8z"/></svg>';
  const TROPHY = '<svg class="trophy" width="74" height="74" viewBox="0 0 64 64" fill="none"><path d="M18 8h28v14c0 8-6 14-14 14s-14-6-14-14V8z" fill="#ffd97a" stroke="#e8971f" stroke-width="2"/><path d="M18 12H8c0 9 4 14 11 15M46 12h10c0 9-4 14-11 15" stroke="#e8971f" stroke-width="3" stroke-linecap="round"/><path d="M28 36h8v8h-8z" fill="#e8971f"/><path d="M20 52h24v4H20z" fill="#ffd97a" stroke="#e8971f" stroke-width="2"/><path d="M24 44h16v8H24z" fill="#f0ad3c"/><path d="M32 13l2.4 5 5.4.7-4 3.7 1 5.4-4.8-2.7-4.8 2.7 1-5.4-4-3.7 5.4-.7z" fill="#fff4cf"/></svg>';
  function stopMusic() { music.pause(); musicS.pause(); musicN.pause(); try { music.currentTime = 0; musicS.currentTime = 0; musicN.currentTime = 0; } catch {} }
  function playDiceSound() {
    if (L.muted) return;
    try { sndDice.currentTime = 0; } catch {}
    sndDice.play().catch(() => {});
  }
  function toggleMute() {
    L.muted = !L.muted;
    if (L.muted) { music.pause(); musicS.pause(); musicN.pause(); } else startMusic();
    card.querySelectorAll(".lf-mute").forEach(paintMute);
  }
  const SPK_ON = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#f0ad3c" stroke-width="1.8"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="#f0ad3c" stroke="none"/><path d="M16 9c1.4 1.6 1.4 4.4 0 6"/><path d="M18.5 6.5c2.6 3 2.6 8 0 11"/></svg>';
  const SPK_OFF = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#8a7f66" stroke-width="1.8"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="#8a7f66" stroke="none"/><path d="M16.5 9.5l5 5m0-5l-5 5"/></svg>';
  function paintMute(el) { el.innerHTML = L.muted ? SPK_OFF : SPK_ON; el.title = L.muted ? "Unmute" : "Mute"; }

  /* ---------- flow plumbing ---------- */
  function setScreen(name) {
    L.screen = name;
    card.classList.toggle("lf-on", name !== "home");
    card.classList.toggle("th-d", L.kind === "spy" && name !== "home");
    card.classList.toggle("sn-on", L.kind === "snail" && name !== "home");
    document.body.classList.toggle("sn-full", L.kind === "snail" && (name === "board" || name === "timer"));
    if (name !== "board") { clearInterval(L.snT); L.snT = null; }
    clearInterval(L.poll); L.poll = null;
    clearInterval(L.feedPoll); L.feedPoll = null;
    clearInterval(L.coolT);
    if (name !== "board") { clearInterval(L.spTick); L.spTick = null; }
  }
  function exitFlow() {
    unsubGame();
    setScreen("home");
    card.classList.remove("sn-on");
    card.innerHTML = homeHtml();
    stopMusic();
    bindPlay();
    paintBanner();
  }
  function unsubGame() {
    if (L.chan) { try { sb.removeChannel(L.chan); } catch {} L.chan = null; }
  }
  function subGame() {
    unsubGame();
    if (!L.gameId || !sb.channel) return;
    L.chan = sb.channel("ludo:" + L.gameId)
      .on("postgres_changes", { event: "*", schema: "public", table: "ludo_games",   filter: "id=eq." + L.gameId }, onGameChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "ludo_players", filter: "game_id=eq." + L.gameId }, onGameChange)
      .on("postgres_changes", { event: "*", schema: "public", table: "ludo_moves",   filter: "game_id=eq." + L.gameId }, onGameChange)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "ludo_reactions", filter: "game_id=eq." + L.gameId }, (p) => showBubble(p.new && p.new.seat, p.new && p.new.emoji))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "ludo_chat", filter: "game_id=eq." + L.gameId }, (p) => appendChat(p.new))
      .subscribe();
  }
  function onGameChange() {
    if (L.screen === "invite") refreshInvite();
    else if (L.screen === "board") refreshState(true);
  }

  /* ---------- chrome: back + mute + head ---------- */
  function chrome(backTo, sub, title) {
    return '<button class="lf-back" type="button" data-back="' + backTo + '" aria-label="Back">&#8249;</button>' +
      '<button class="lf-mute" type="button" aria-label="Mute">' + (L.muted ? SPK_OFF : SPK_ON) + "</button>" +
      '<div class="lf-head"><span class="sub">' + esc(sub) + '</span><h3>' + esc(title) + "</h3></div>";
  }
  function bindChrome() {
    const b = card.querySelector(".lf-back");
    if (b) b.addEventListener("click", () => {
      const to = b.dataset.back;
      if (to === "home") exitFlow();
      else if (to === "mode") { unsubGame(); renderMode(); }
      else if (to === "invite") renderInvite();
      else if (to === "leave") askLeave();
    });
    const m = card.querySelector(".lf-mute");
    if (m) { paintMute(m); m.addEventListener("click", toggleMute); }
  }

  /* ---------- screen: choose mode ---------- */
  function renderMode() {
    setScreen("mode");
    const sk = L.kind === "skrew";
    card.innerHTML = '<div class="lf-flow">' + chrome("home", sk ? "Skrew" : "Ludo", "Choose Mode") +
      '<div class="lf-modes split">' +
        '<button class="lf-mode half" type="button" data-mode="2"><b>2</b><i>Players</i><span>1 v 1 &mdash; invite one friend</span></button>' +
        '<div class="lf-divider"></div>' +
        '<button class="lf-mode half" type="button" data-mode="4"><b>4</b><i>Players</i><span>' + (sk ? "invite up to three friends, start with 2 or 3" : "invite up to three friends") + '</span></button>' +
      "</div></div>";
    bindChrome();
    card.querySelectorAll(".lf-mode").forEach((el) =>
      el.addEventListener("click", () => chooseMode(parseInt(el.dataset.mode, 10))));
  }

  async function chooseMode(mode) {
    L.mode = mode; L.guest = false; L.lobby = null; L.st = null;
    if (!session.session_token) { toast("Sign out and back in once, then play."); return; }
    try {
      const r = L.kind === "snail" ? await api.snailCreate(session.national_id, session.session_token) : L.kind === "spy" ? await api.spyCreate(session.national_id, session.session_token) : L.kind === "skrew" ? await api.skrewCreate(session.national_id, session.session_token, mode) : await api.ludoCreate(session.national_id, session.session_token, mode);
      if (r && r.ok) {
        L.gameId = r.game_id;
        subGame();
        renderInvite();
      } else {
        toast("Couldn't open a lobby. Try again.", 3500);
      }
    } catch {
      toast(L.kind === "spy" ? "Couldn't open a lobby. Run the v33 SQL first." : L.kind === "skrew" ? "Couldn't open a lobby. Run the v28 SQL first." : "Couldn't open a lobby. Run the v12 SQL first.", 4500);
    }
  }

  /* ---------- screen: invite ---------- */
  async function refreshInvite() {
    try {
      if (L.guest) {
        const r = L.kind === "snail" ? await api.snailState(session.national_id, session.session_token, L.gameId) : L.kind === "spy" ? await api.spyState(session.national_id, session.session_token, L.gameId) : L.kind === "skrew" ? await api.skrewState(session.national_id, session.session_token, L.gameId) : await api.ludoState(session.national_id, session.session_token, L.gameId);
        if (r && !r.error) {
          if (r.status === "active") { enterBoard(); return; }
          if (r.status !== "waiting") { exitFlow(); return; }
          L.st = r;
          paintInviteRows();
        }
      } else {
        if ((L.pollN = (L.pollN || 0) + 1) % 4 === 0) {
          api.friendsList(session.national_id, session.session_token).then((fr) => {
            if (fr && !fr.error) { L.friends = fr.friends || []; L.friends.forEach((f) => { if (f.invite_wait > 0) L.cool[f.student_id] = Date.now() + f.invite_wait * 1000; }); paintInviteRows(); }
          }).catch(() => {});
        }
        const r = L.kind === "snail" ? await api.snailLobby(session.national_id, session.session_token) : L.kind === "spy" ? await api.spyLobby(session.national_id, session.session_token) : L.kind === "skrew" ? await api.skrewLobby(session.national_id, session.session_token) : await api.ludoLobby(session.national_id, session.session_token);
        if (r && !r.error) {
          if (r.status === "active") { enterBoard(); return; }
          L.lobby = r;
          paintInviteRows();
        }
      }
    } catch { /* keep last paint */ }
  }

  L.cool = L.cool || {};
  function inviteRows() {
    const players = (L.guest ? (L.st && L.st.players) : (L.lobby && L.lobby.players)) || [];
    const bySid = {};
    players.forEach((p) => { bySid[p.student_id] = p; });
    const meSid = session.student_id;
    let rows = "";
    if (L.guest) {
      players.forEach((p) => {
        if (p.student_id === meSid) return;
        const st = p.status === "accepted" ? "in" : (p.status === "invited" ? "wait" : "no");
        rows += rowHtml(p.name, p.student_id, st, p.seat === 0);
      });
    } else {
      L.friends.forEach((f) => {
        const p = bySid[f.student_id];
        const wt = L.cool[f.student_id] ? Math.ceil((L.cool[f.student_id] - Date.now()) / 1000) : 0;
        let invS = "wait";
        if (p && p.status === "invited") {
          L.invDl = L.invDl || {};
          if (!L.invDl[f.student_id]) L.invDl[f.student_id] = Date.now() + (p.invite_left || 15) * 1000;
          invS = "wait:" + Math.max(0, Math.ceil((L.invDl[f.student_id] - Date.now()) / 1000));
          L.hasInvited = true;
        } else if (L.invDl) delete L.invDl[f.student_id];
        const st = !p ? (f.in_game ? "ingame" : (wt > 0 ? "cool:" + wt : "invite")) : (p.status === "accepted" ? "in" : (p.status === "invited" ? invS : "no"));
        rows += rowHtml(f.full_name, f.student_id, st, false);
      });
      if (!L.friends.length) {
        rows = '<div class="lf-none">No friends yet. Add friends by Student ID on the right first.</div>';
      }
    }
    return rows;
  }
  function rowHtml(name, sid, st, isHost) {
    const tag = isHost ? '<span class="lf-host">HOST</span>' : "";
    let btn;
    if (st === "in") btn = '<span class="lf-btn in">&#10003; In</span>';
    else if (st.indexOf("wait") === 0) btn = '<span class="lf-btn wait">Invited&hellip;' + (st.length > 4 ? " " + st.slice(5) + "s" : "") + "</span>";
    else if (st === "ingame") btn = '<span class="lf-btn wait" title="This friend is inside a game right now">In a game</span>';
    else if (st.indexOf("cool:") === 0) btn = '<span class="lf-btn wait">Wait ' + st.slice(5) + 's</span>';
    else if (st === "no") btn = '<span class="lf-btn wait">Declined</span>';
    else btn = '<button class="lf-btn" type="button" data-invite="' + esc(sid) + '">Invite</button>';
    return '<div class="lf-row">' + avHtml(sid, name, "lf-av") + '<div style="flex:1"><div class="nm">' + esc(name) + tag + '</div>' +
      '<div class="id">' + esc(sid) + "</div></div>" + btn + "</div>";
  }
  function paintInviteRows() {
    if (L.screen !== "invite") return;
    ensurePhotos(L.guest ? L.st : L.lobby);
    const list = card.querySelector(".lf-inv");
    if (list) list.innerHTML = inviteRows();
    const players = (L.guest ? (L.st && L.st.players) : (L.lobby && L.lobby.players)) || [];
    const joined = players.filter((p) => p.status === "accepted" && p.seat > 0).length;
    const need = L.mode - 1;
    const minJoin = L.kind === "spy" ? 2 : 1;
    const snl = L.kind === "snail";
    const note = card.querySelector(".lf-note");
    const start = card.querySelector(".lf-start");
    if (note) note.textContent = L.guest
      ? "Waiting for the host to start\u2026"
      : (snl ? joined + " of " + need + " joined - Snail needs 2 to 8 players, you can start as soon as one friend accepts" : L.kind === "spy" ? joined + " of " + need + " joined - Spy needs 3 to 6 players" : joined + " of " + need + " joined - you can start as soon as one friend accepts");
    if (start) {
      start.disabled = joined < minJoin;
      start.textContent = joined < minJoin ? "Start Game" : "Start Game \u00b7 " + (joined + 1) + " players";
      start.classList.toggle("ready", joined >= minJoin);
    }
    if (note && !L.guest && joined >= minJoin) {
      note.textContent = joined + " of " + need + " joined - press Start Game when you are ready";
      note.classList.add("ok");
    } else if (note) note.classList.remove("ok");
  }

  function showInviteError(msg) {
    const card = document.querySelector(".lf-inv");
    if (!card) return;
    let el = document.getElementById("lf-inv-err");
    if (!el) {
      el = document.createElement("div");
      el.id = "lf-inv-err";
      el.setAttribute("style", "margin:10px auto;max-width:600px;padding:10px 14px;border:1px solid #ff6b6b;border-radius:10px;background:rgba(255,107,107,.12);color:#ffb3b3;font:600 14px/1.4 inherit;text-align:center;word-break:break-word");
      card.parentNode.insertBefore(el, card.nextSibling);
    }
    el.textContent = msg;
  }
  async function renderInvite() {
    setScreen("invite");
    if (!L.guest) {
      try {
        const r = await api.friendsList(session.national_id, session.session_token);
        if (r && !r.error) { L.friends = r.friends || []; L.friends.forEach((f) => { if (f.photo_url) PH[f.student_id] = f.photo_url; if (f.invite_wait > 0) L.cool[f.student_id] = Date.now() + f.invite_wait * 1000; }); }
      } catch { L.friends = []; }
    }
    card.innerHTML = '<div class="lf-flow">' +
      chrome(L.guest ? "leave" : (L.kind === "spy" || L.kind === "snail" ? "home" : "mode"), gname() + " · " + (L.kind === "spy" ? "3 to 6" : L.kind === "snail" ? "2 to 8" : L.mode) + " Players", L.guest ? "Lobby" : "Invite Friends") +
      '<div class="lf-inv"></div>' +
      '<div class="lf-foot"><span class="lf-note"></span>' +
      (L.guest ? "" : '<button class="lf-start" type="button">Start Game</button>') +
      "</div></div>";
    bindChrome();
    paintInviteRows();
    clearInterval(L.coolT);
    L.coolT = setInterval(() => {
      if (L.screen !== "invite") { clearInterval(L.coolT); return; }
      if (L.hasInvited || Object.keys(L.cool).some((k) => L.cool[k] > Date.now() - 1100)) { L.hasInvited = false; paintInviteRows(); }
    }, 1000);
    card.querySelector(".lf-inv").addEventListener("click", async (e) => {
      const sid = e.target.dataset && e.target.dataset.invite;
      if (!sid) return;
      const btn = e.target;
      btn.disabled = true;
      let failed = "";
      try {
        const r = L.kind === "snail" ? await api.snailInvite(session.national_id, session.session_token, L.gameId, sid) : await api.ludoInvite(session.national_id, session.session_token, L.gameId, sid);
        if (r && r.error) {
          failed = r.error === "not_friend" ? "You can invite accepted friends only."
            : r.error === "full" ? "The lobby is full."
            : r.error === "in_game" ? ((L.friends.find((f) => f.student_id === sid) || {}).full_name || "This friend") + " is in a game right now, so you can't invite them."
            : r.error === "cooldown" ? "You invited this friend 3 times. Wait " + (r.wait || 60) + " seconds."
            : r.error === "already" ? "" 
            : r.error === "no_session" ? "Session expired. Sign in again."
            : "Invite failed: " + r.error;
        }
      } catch (err) { failed = "Invite failed: " + ((err && err.message) || "network error"); }
      if (failed) {
        const ff = L.friends.find((f) => f.student_id === sid);
        if (/in a game/.test(failed) && ff) ff.in_game = true;
        if (/Wait \d+ seconds/.test(failed)) L.cool[sid] = Date.now() + parseInt(failed.match(/Wait (\d+)/)[1], 10) * 1000;
        paintInviteRows();
        btn.disabled = false;
        showInviteError(failed);
      }
      refreshInvite();
    });
    const start = card.querySelector(".lf-start");
    if (start) start.addEventListener("click", async () => {
      start.disabled = true;
      if (L.kind === "snail") { renderSnailTimer(); return; }
      try {
        const r = L.kind === "spy" ? await api.spyStart(session.national_id, session.session_token, L.gameId) : L.kind === "skrew" ? await api.skrewStart(session.national_id, session.session_token, L.gameId) : await api.ludoStart(session.national_id, session.session_token, L.gameId);
        if (r && r.ok) enterBoard();
        else { toast(r && r.error === "need_one" ? "Wait for one friend to accept." : r && r.error === "need_three" ? "Spy needs all 4 friends to accept." : "Couldn't start.", 3200); start.disabled = false; }
      } catch { toast("Couldn't start. Try again.", 3200); start.disabled = false; }
    });
    refreshInvite();
    clearInterval(L.poll);
    L.poll = setInterval(refreshInvite, 1500);
  }

  /* ---------- leave mid-game ---------- */
  function askLeave() {
    if (card.querySelector(".lf-leavepop")) return;
    const pop = document.createElement("div");
    pop.className = "lf-leavepop";
    pop.innerHTML = '<div>Leave the game?<br/><span>Your turns will be skipped.</span></div>' +
      '<div class="pp"><button type="button" class="y">Leave</button><button type="button" class="n">Stay</button></div>';
    card.appendChild(pop);
    pop.querySelector(".n").addEventListener("click", () => pop.remove());
    pop.querySelector(".y").addEventListener("click", async () => {
      try { await api.ludoLeave(session.national_id, session.session_token, L.gameId); } catch {}
      exitFlow();
    });
  }

  /* ---------- screen: board ---------- */
  /* standard Ludo safe squares on the main track (starts included) */
  const SAFE = [0, 8, 13, 21, 26, 34, 39, 47];

  function boardSvg() {
    const HEX = ["#e0453a", "#3aa657", "#eab232", "#3a7bd5"]; // seat: red green yellow blue
    const STROKE = "#c9bda2";
    let s = '<svg viewBox="0 0 300 300" preserveAspectRatio="xMidYMid meet">';
    s += '<rect x="0" y="0" width="300" height="300" rx="14" fill="#f7ecd7"/>';
    /* quadrant yards (tl red, tr green, bl blue, br yellow) */
    s += '<rect x="0" y="0" width="120" height="120" fill="' + HEX[0] + '" opacity=".92"/>';
    s += '<rect x="180" y="0" width="120" height="120" fill="' + HEX[1] + '" opacity=".92"/>';
    s += '<rect x="0" y="180" width="120" height="120" fill="' + HEX[3] + '" opacity=".92"/>';
    s += '<rect x="180" y="180" width="120" height="120" fill="' + HEX[2] + '" opacity=".92"/>';
    /* 52-cell track */
    TRACK.forEach((rc) => { s += cell(rc, "#fffdf6"); });
    /* colored home columns (6 cells each into the center) */
    HOME_STRETCH.forEach((cells, seat) => {
      cells.forEach((rc) => { s += cell(rc, HEX[seat]); });
    });
    /* colored start squares */
    OFFSETS.forEach((off, seat) => { s += cell(TRACK[off], HEX[seat]); });
    /* safe-square stars */
    SAFE.forEach((i) => {
      const rc = TRACK[i], colored = OFFSETS.indexOf(i) >= 0;
      s += '<text x="' + (rc[1] * 20 + 10) + '" y="' + (rc[0] * 20 + 14.5) +
        '" font-size="13" text-anchor="middle" fill="' + (colored ? "rgba(255,255,255,.95)" : "#a3946f") + '">\u2605</text>';
    });
    /* yards */
    s += yard(60, 60, HEX[0]) + yard(240, 60, HEX[1]) + yard(60, 240, HEX[3]) + yard(240, 240, HEX[2]);
    /* center */
    s += '<rect x="120" y="120" width="60" height="60" fill="#fffdf6" stroke="' + STROKE + '"/>' +
      '<polygon points="120,120 120,180 150,150" fill="' + HEX[0] + '"/>' +
      '<polygon points="120,120 180,120 150,150" fill="' + HEX[1] + '"/>' +
      '<polygon points="180,120 180,180 150,150" fill="' + HEX[2] + '"/>' +
      '<polygon points="120,180 180,180 150,150" fill="' + HEX[3] + '"/>';
    s += "</svg>";
    return s;
    function cell(rc, fill, dim) {
      return '<rect x="' + rc[1] * 20 + '" y="' + rc[0] * 20 + '" width="20" height="20" fill="' +
        fill + '"' + (dim ? ' opacity="' + dim + '"' : '') + ' stroke="' + STROKE + '" stroke-width="1"/>';
    }
    function yard(cx, cy, color) {
      let s = '<circle cx="' + cx + '" cy="' + cy + '" r="38" fill="#fffdf6" stroke="' + STROKE + '"/>';
      [[-16,-16],[16,-16],[-16,16],[16,16]].forEach((d) => {
        s += '<circle cx="' + (cx+d[0]) + '" cy="' + (cy+d[1]) + '" r="9" fill="none" stroke="' + color + '" stroke-width="2"/>';
      });
      return s;
    }
  }

  function pipsHtml(face) {
    const P = {
      1: [4], 2: [0,8], 3: [0,4,8], 4: [0,2,6,8], 5: [0,2,4,6,8], 6: [0,2,3,5,6,8],
    }[face] || [];
    let pips = "";
    P.forEach((cell) => {
      const r = Math.floor(cell / 3), c = cell % 3;
      pips += '<i style="top:' + (18 + r * 32) + '%;left:' + (18 + c * 32) + '%"></i>';
    });
    return pips;
  }
  function diceHtml(face) {
    return '<div class="lf-dice" id="lf-dice">' + pipsHtml(face) + "</div>";
  }

  const ORD = ["", "1st", "2nd", "3rd", "4th"];
  function resultsHtml(st) {
    const ranked = st.players.filter((p) => p.finish_rank).sort((a, b) => a.finish_rank - b.finish_rank);
    return '<ol class="lf-results">' + ranked.map((p) =>
      '<li class="r' + p.finish_rank + '"><span class="pl">' + ORD[p.finish_rank] + '</span>' + (p.finish_rank === 1 ? CROWN : "") + '<span class="pc" style="background:' +
      COLORS[p.color] + '"></span>' + avHtml(p.student_id, p.name, "lf-av") + '<span class="nm">' + (p.seat === st.you ? "You" : esc(firstName(p.name))) + "</span></li>").join("") + "</ol>";
  }
  function chipsHtml(st) {
    return st.players.filter((p) => p.status === "accepted").map((p) => {
      const you = p.seat === st.you ? '<span class="you">You</span>' : "";
      const turn = p.seat === st.turn_seat && st.status === "active" && !p.finish_rank ? " cur" : "";
      const off = p.finish_rank ? '<span class="rk">' + ORD[p.finish_rank] + "</span>" : (p.online ? "" : '<span class="off">offline</span>');
      return '<div class="lf-chip' + turn + '" data-seat="' + p.seat + '"><span class="pc" style="background:' + COLORS[p.color] + '"></span>' + avHtml(p.student_id, p.name, "lf-av") +
        '<span class="nm">' + esc(firstName(p.name)) + "</span>" + off + you + "</div>";
    }).join("");
  }

  /* quick emojis: tap one, it pops on your chip for everyone */
  function emojisHtml() {
    return '<div class="lf-emojis">' + EMOJIS.map((e) =>
      '<button type="button" data-emoji="' + e + '">' + e + "</button>").join("") + "</div>";
  }
  function showBubble(seat, emoji) {
    if (seat == null || !emoji || L.screen !== "board") return;
    const chip = card.querySelector('.lf-chip[data-seat="' + seat + '"]');
    if (!chip) return;
    const b = document.createElement("span");
    b.className = "lf-bubble";
    b.textContent = emoji;
    chip.appendChild(b);
    setTimeout(() => b.remove(), 3000);
  }
  async function sendEmoji(e) {
    if (L.emojiCool) return;
    L.emojiCool = true;
    setTimeout(() => { L.emojiCool = false; }, 1000);
    if (L.st) { showBubble(L.st.you, e); L.ownBubbles = (L.ownBubbles || 0) + 1; }
    try { await api.ludoReact(session.national_id, session.session_token, L.gameId, e); } catch { toast("Couldn't send the emoji.", 2200); }
    pollFeed();
  }

  /* chat */
  function chatHtml(st) {
    const bySeat = {};
    (st.players || []).forEach((p) => { bySeat[p.seat] = p; });
    const msgs = L.chat.map((m) => {
      if (m.warn) return '<div class="lf-msg warn">' + esc(m.body) + "</div>";
      const p = bySeat[m.seat];
      const name = m.seat === st.you ? "You" : firstName(p ? p.name : "?");
      const color = p ? COLORS[p.color] : "#b3a58c";
      return '<div class="lf-msg"><b style="color:' + color + '">' + esc(name) + '</b><span>' + esc(m.body) + "</span></div>";
    }).join("");
    return '<div class="lf-msgs" id="lf-msgs">' + (msgs || '<div class="lf-nomsg">No messages yet. Say hi!</div>') + "</div>" +
      '<div class="lf-send"><input id="lf-chat-in" maxlength="200" placeholder="Type a message\u2026" autocomplete="off" value="' + esc(L.draft) + '"/>' +
      '<button type="button" id="lf-chat-go" aria-label="Send">&#10148;</button></div>';
  }
  function appendChat(row) {
    if (!row || row.id == null) return;
    if (L.chat.some((m) => m.id === row.id)) return;
    L.chat.push(row);
    if (L.chat.length > 50) L.chat.shift();
    if (L.screen === "board" && L.tab === "chat" && L.st) {
      const box = card.querySelector("#lf-msgs");
      if (box) {
        const st = L.st, bySeat = {};
        (st.players || []).forEach((p) => { bySeat[p.seat] = p; });
        const p = bySeat[row.seat];
        const name = row.seat === st.you ? "You" : firstName(p ? p.name : "?");
        const color = p ? COLORS[p.color] : "#b3a58c";
        const d = document.createElement("div");
        d.className = "lf-msg";
        d.setAttribute("data-id", row.id);
        if (L.kind === "spy") { d.className = "lf-msg q"; d.innerHTML = spMsgName(st, row.seat) + "<span></span>"; if (row.seat !== st.you) SPY_SND.msg(); }
        else d.innerHTML = '<b style="color:' + color + '">' + esc(name) + '</b><span></span>';
        d.lastElementChild.textContent = row.body;
        const empty = box.querySelector(".lf-nomsg");
        if (empty) empty.remove();
        box.appendChild(d);
        box.scrollTop = box.scrollHeight;
      }
    } else {
      const dot = card.querySelector(".lf-dot");
      if (dot) dot.hidden = false;
    }
  }
  async function loadChat() {
    if (L.chatLoaded) return;
    L.chatLoaded = true;
    try {
      const r = await api.ludoChatList(session.national_id, session.session_token, L.gameId);
      if (r && !r.error) L.chat = r.messages || [];
    } catch {}
  }
  async function sendChat() {
    const inp = card.querySelector("#lf-chat-in");
    if (!inp) return;
    const body = inp.value.replace(SP_EMO_RE, "").trim();
    if (!body) return;
    inp.value = ""; L.draft = "";
    const tid = "t" + Date.now();
    (L.tmpChat = L.tmpChat || []).push({ tid, body });
    if (L.st) appendChat({ id: tid, seat: L.st.you, body, tmp: true });
    try {
      const r = await api.ludoSay(session.national_id, session.session_token, L.gameId, body);
      if (r && r.error) {
        /* the message was not sent: take my optimistic copy back out */
        L.chat = L.chat.filter((x) => x.id !== tid);
        L.tmpChat = (L.tmpChat || []).filter((x) => x.tid !== tid);
        card.querySelectorAll('.lf-msg[data-id="' + tid + '"]').forEach((n) => n.remove());
        if (r.error === "profanity") {
          const wtxt = "Message not sent. Insults are not allowed. One more and you are blocked from the Games Center for 2 hours.";
          L.chat.push({ id: "w" + Date.now(), warn: true, body: wtxt });
          const box = card.querySelector("#lf-msgs");
          if (box) {
            const w = document.createElement("div");
            w.className = "lf-msg warn";
            w.textContent = wtxt;
            const empty = box.querySelector(".lf-nomsg"); if (empty) empty.remove();
            box.appendChild(w); box.scrollTop = box.scrollHeight;
          }
          toast("Insults are not allowed. One more and you are blocked for 2 hours.", 5000);
        } else if (r.error !== "banned") toast("Couldn't send: " + r.error, 2600);
      }
    }
    catch { toast("Couldn't send. Try again.", 2600); }
    pollFeed();
  }

  function renderBoard() {
    if (L.kind === "skrew") { renderSkrew(); return; }
    if (L.kind === "spy") { renderSpy(); return; }
    if (L.kind === "snail") { renderSnail(); return; }
    const st = L.st;
    if (!st) return;
    ensurePhotos(st);
    const ae = document.activeElement, hadChat = ae && ae.id === "lf-chat-in";
    const selS = hadChat ? ae.selectionStart : 0;
    const myTurn = st.status === "active" && st.turn_seat === st.you;
    const dice = st.pending_roll;
    const meP = st.players.find((p) => p.seat === st.you);
    const myRank = meP && meP.finish_rank;
    let turnText, rollBtn = "";
    if (st.status === "finished") {
      turnText = "Game over";
    } else if (myRank) {
      turnText = "You finished " + ORD[myRank] + " - watching the rest";
    } else if (myTurn) {
      const again = !dice && st.last_dice_seat === st.you && !st.last_passed;
      turnText = dice ? "Your move, " + esc(firstName(session.full_name))
        : again ? "Roll again, " + esc(firstName(session.full_name)) + "!"
        : "Your roll, " + esc(firstName(session.full_name));
      rollBtn = dice ? "" : '<button class="lf-roll" type="button" id="lf-roll">Roll Dice</button>';
    } else {
      const cur = st.players.find((p) => p.seat === st.turn_seat);
      turnText = firstName(cur ? cur.name : "") + "&rsquo;s turn";
    }
    card.innerHTML = '<div class="lf-flow">' +
      chrome("leave", "Ludo · " + st.mode + " Players", st.status === "finished" ? "Game Over" : "Ludo") +
      '<div class="lf-bwrap"><div class="lf-board" id="lf-board">' + boardSvg() + "</div>" +
      '<div class="lf-side">' +
        '<div class="lf-tabs"><button type="button" data-tab="game" class="' + (L.tab === "game" ? "on" : "") + '">Game</button>' +
        '<button type="button" data-tab="chat" class="' + (L.tab === "chat" ? "on" : "") + '">Chat<i class="lf-dot" hidden></i></button></div>' +
        '<div class="lf-tabgame"' + (L.tab === "game" ? "" : " hidden") + ">" +
          '<div class="lf-turn"><b>Turn</b><span>' + turnText + "</span></div>" +
          '<div class="lf-dicebox">' + diceHtml(dice || st.last_dice || 6) + rollBtn +
            skipNote(st) +
            (myTurn && dice ? '<span class="lf-hint">tap a glowing piece</span>' : "") +
          "</div>" +
          '<div class="lf-chips">' + chipsHtml(st) + "</div>" +
          emojisHtml() +
        "</div>" +
        '<div class="lf-tatchat"' + (L.tab === "chat" ? "" : " hidden") + ">" + chatHtml(st) + "</div>" +
      "</div></div>" +
      (st.status === "finished" ? '<div class="lf-win"><div class="box"><b>' +
        (myRank === 1 ? TROPHY + "<span>You win!</span>" : "You lose") + "</b>" +
        resultsHtml(st) +
        '<button class="lf-start" type="button" id="lf-again">Back to Games</button></div></div>' : "") +
      "</div>";
    bindChrome();
    paintPieces(st);
    if (st.status === "finished" && L.winSoundGame !== L.gameId) {
      L.winSoundGame = L.gameId; /* result sound, once per game */
      if (!L.muted) { const a = myRank === 1 ? sndWin : sndLose; try { a.currentTime = 0; a.play().catch(() => {}); } catch {} }
    }
    const roll = card.querySelector("#lf-roll");
    if (roll) roll.addEventListener("click", doRoll);
    const pass = card.querySelector("#lf-pass");
    if (pass) pass.addEventListener("click", () => doMove(-1));
    const again = card.querySelector("#lf-again");
    if (again) again.addEventListener("click", exitFlow);
    card.querySelectorAll(".lf-tabs button").forEach((b) =>
      b.addEventListener("click", () => {
        L.tab = b.dataset.tab;
        if (L.tab === "chat") loadChat().then(renderBoard); else renderBoard();
      }));
    card.querySelectorAll(".lf-emojis button").forEach((b) =>
      b.addEventListener("click", () => sendEmoji(b.dataset.emoji)));
    const cin = card.querySelector("#lf-chat-in");
    if (cin) {
      cin.addEventListener("input", () => { const c = cin.value.replace(SP_EMO_RE, ""); if (c !== cin.value) cin.value = c; L.draft = cin.value; });
      cin.addEventListener("keydown", (e) => { if (e.key === "Enter") sendChat(); });
    }
    const cgo = card.querySelector("#lf-chat-go");
    if (cgo) cgo.addEventListener("click", sendChat);
    const mbox = card.querySelector("#lf-msgs");
    if (mbox) mbox.scrollTop = mbox.scrollHeight;
    if (hadChat && cin) { cin.focus(); try { cin.setSelectionRange(selS, selS); } catch {} }
  }


  function paintPieces(st) {
    const board = card.querySelector("#lf-board");
    if (!board) return;
    board.querySelectorAll(".lf-piece").forEach((el) => el.remove());
    const playable = st.status === "active" && st.turn_seat === st.you && st.pending_roll
      ? playablePieces(st, st.pending_roll) : [];
    /* stack offset per occupied cell */
    const seen = {};
    const finN = {};
    st.players.forEach((p) => {
      finN[p.seat] = (p.positions || []).reduce((n, x, i) => n + (((L.disp || {})[p.seat + "-" + i] === undefined ? x : L.disp[p.seat + "-" + i]) === 56 ? 1 : 0), 0);
    });
    st.players.forEach((p) => {
      if (p.status !== "accepted") return;
      (p.positions || [-1,-1,-1,-1]).forEach((apos, idx) => {
        const dk = (L.disp || {})[p.seat + "-" + idx];
        const pos = dk === undefined ? apos : dk;
        let rc;
        if (pos < 0) rc = YARDS[p.seat][idx];
        else if (pos <= 50) rc = TRACK[(OFFSETS[p.seat] + pos) % 52];
        else if (pos <= 55) rc = HOME_STRETCH[p.seat][pos - 51];
        else rc = CENTER[p.seat];
        const key = rc[0] + "," + rc[1];
        const k = (seen[key] = (seen[key] || 0) + 1) - 1;
        const el = document.createElement("div");
        if (pos >= 56) {
          const ax = CENTER_LAT[p.seat], off = (k - (finN[p.seat] - 1) / 2) * 0.42;
          el.className = "lf-piece fin";
          el.style.background = COLORS[p.color];
          el.style.left = ((rc[1] + 0.5 + ax[1] * off) / 15 * 100) + "%";
          el.style.top = ((rc[0] + 0.5 + ax[0] * off) / 15 * 100) + "%";
          board.appendChild(el);
          return;
        }
        el.className = "lf-piece" + (p.seat === st.you && playable.includes(idx) ? " can" : "");
        el.style.background = COLORS[p.color];
        const base = pos < 0 ? 0 : -0.55; /* yard pieces sit dead-center in their rings */
        el.style.left = ((rc[1] + 0.5) / 15 * 100 + (k % 2) * 1.1 + base) + "%";
        el.style.top = ((rc[0] + 0.5) / 15 * 100 + Math.floor(k / 2) * 1.1 + base) + "%";
        if (playable.includes(idx) && p.seat === st.you) {
          el.addEventListener("click", () => doMove(idx));
        }
        board.appendChild(el);
      });
    });
  }

  function myPlayer(st) { return st.players.find((p) => p.seat === st.you); }
  function playablePieces(st, dice) {
    const me = myPlayer(st);
    if (!me) return [];
    const out = [];
    (me.positions || []).forEach((pos, idx) => {
      if (pos === 56) return;
      if (pos === -1) { if (dice === 6) out.push(idx); }
      else if (pos + dice <= 56) out.push(idx);
    });
    return out;
  }
  function anyPlayable(st, dice) { return playablePieces(st, dice).length > 0; }

  function skipNote(st) {
    if (st.status !== "active" || !st.last_passed || st.pending_roll || st.last_dice == null) return "";
    const who = st.players.find((p) => p.seat === st.last_dice_seat);
    const mine = who && st.you === who.seat;
    return '<span class="lf-hint skip">' + (mine ? "You" : esc(firstName(who ? who.name : "Player"))) +
      " rolled " + st.last_dice + " - no move, turn skipped</span>";
  }

  async function doRoll() {
    if (L.rolling) return;
    L.rolling = true;
    const btn = card.querySelector("#lf-roll");
    if (btn) btn.disabled = true;
    playDiceSound(); /* sound starts the moment he presses Roll */
    const rollStart = Date.now();
    const diceEl = card.querySelector("#lf-dice");
    const anim = setInterval(() => {
      if (diceEl) diceEl.innerHTML = pipsHtml(1 + Math.floor(Math.random() * 6));
    }, 90);
    let r = null;
    try { r = await api.ludoRoll(session.national_id, session.session_token, L.gameId); }
    catch { toast("Couldn't roll. Check your connection.", 3000); }
    setTimeout(() => {
      clearInterval(anim);
      L.rolling = false;
      if (r && (r.ok || r.error === "already_rolled")) {
        if (r.passed) toast("Rolled " + r.dice + " - no move, turn skipped", 1800, true);
        refreshState(true);
      } else if (r && r.error === "not_your_turn") {
        refreshState(true);
      } else if (r) {
        toast("Couldn't roll. Try again.", 3000);
        refreshState(true);
      }
    }, Math.max(0, 450 - (Date.now() - rollStart)));
  }

  async function doMove(piece) {
    try {
      const r = await api.ludoMove(session.national_id, session.session_token, L.gameId, piece);
      if (r && r.ok) {
        if (r.bonus && !r.game_over) toast(r.captured ? "Captured! Roll again" : "Roll again!", 1800, true);
        refreshState(true); return;
      }
      if (r && r.error === "need_six") toast("You need a 6 to leave the yard.", 2600);
      else if (r && r.error === "overshoot") toast("That piece can't move this roll.", 2600);
      else if (r && r.error) refreshState(true);
    } catch { toast("Couldn't move. Try again.", 3000); }
  }

  async function pollFeed() {
    if (!L.gameId || document.hidden || (L.feedBusy && Date.now() - L.feedBusy < 4000)) return; /* no pile-up; a hung call frees itself after 4 s */
    L.feedBusy = Date.now();
    try {
      const lastChat = L.chat.reduce((m, x) => Math.max(m, typeof x.id === "number" ? x.id : 0), 0);
      const r = await api.ludoFeed(session.national_id, session.session_token, L.gameId, lastChat, L.reactAfter == null ? -1 : L.reactAfter);
      if (r && !r.error) {
        (r.reactions || []).forEach((x) => {
          if (L.st && x.seat === L.st.you && L.ownBubbles > 0) { L.ownBubbles--; return; }
          showBubble(x.seat, x.emoji);
        });
        if (r.react_max != null) L.reactAfter = r.react_max;
        (r.messages || []).forEach((m) => {
          /* replace my optimistic copy with the real row */
          if (L.st && m.seat === L.st.you && L.tmpChat && L.tmpChat.length) {
            const i = L.tmpChat.findIndex((t) => t.body === m.body);
            if (i >= 0) {
              const t = L.tmpChat.splice(i, 1)[0];
              const k = L.chat.findIndex((x) => x.id === t.tid);
              if (k >= 0) L.chat[k] = m;
              const nodes = card.querySelectorAll('.lf-msg[data-id="' + t.tid + '"]');
              nodes.forEach((n) => n.setAttribute("data-id", m.id));
              return;
            }
          }
          appendChat(m);
        });
      }
    } catch { /* keep going */ }
    L.feedBusy = 0;
  }

  async function refreshState(force) {
    if (!L.gameId) return;
    if (force !== true && (document.hidden || (L.stBusy && Date.now() - L.stBusy < 3000))) return; /* no pile-up, no polling in a hidden tab */
    L.stBusy = Date.now();
    const mySeq = ++L.stSeq;
    try {
      const sk = L.kind === "skrew", spy = L.kind === "spy", snail = L.kind === "snail";
      const r = snail ? await api.snailState(session.national_id, session.session_token, L.gameId) : spy ? await api.spyState(session.national_id, session.session_token, L.gameId) : sk ? await api.skrewState(session.national_id, session.session_token, L.gameId) : await api.ludoState(session.national_id, session.session_token, L.gameId);
      if (mySeq < L.stApplied) return; /* an older reply arrived late */
      L.stApplied = mySeq;
      if (r && r.error && snail && (r.error === "not_player")) { exitFlow(); return; }
      if (r && !r.error && snail) {
        L.st = r;
        if (L.screen === "board" && !(music.paused && musicS.paused)) stopMusic();
        if (r.status !== "active" && r.status !== "finished") { exitFlow(); toast("The game was closed.", 3000); L.stBusy = 0; return; }
        L.sn = L.sn || {};
        L.sn.dl = r.seconds_left == null ? null : Date.now() + r.seconds_left * 1000;
        if (L.screen === "board") snSounds(r);
        const o = Object.assign({}, r); delete o.seconds_left;
        const sig = JSON.stringify(o);
        if (L.screen === "board" && sig !== L.sig) { L.sig = sig; renderBoard(); }
        else if (L.screen === "board") snTick();
      } else if (r && !r.error && spy) {
        const prev = L.spPrev; L.spPrev = r; L.st = r;
        if (L.screen === "board" && !(music.paused && musicS.paused)) stopMusic();
        const now = Date.now();
        L.spT = { step: now + (r.seconds_left || 0) * 1000, round: now + (r.round_left || 0) * 1000, lastSl: L.spT ? L.spT.lastSl : null };
        if (L.screen === "board") spOnState(r, prev);
        const o = Object.assign({}, r); delete o.seconds_left; delete o.round_left;
        const sig = JSON.stringify(o);
        if (L.screen === "board" && sig !== L.sig) { L.sig = sig; renderBoard(); }
        else if (L.screen === "board") spTickLocal();
      } else if (r && !r.error && sk) {
        L.st = r;
        if (L.screen === "board" && !(music.paused && musicS.paused)) stopMusic();
        if (L.skGame !== L.gameId) { L.skGame = L.gameId; L.skSeq = null; }
        if (r.ev_seq !== L.skSeq) {
          const t = r.ev && r.ev.t;
          if ((L.skSeq != null || t === "round") && ["draw", "take", "swap", "discard", "round", "round_end"].indexOf(t) >= 0 && !L.muted && L.screen === "board") {
            try { sndCard.currentTime = 0; sndCard.play().catch(() => {}); } catch {}
          }
          L.skSeq = r.ev_seq;
        }
        const o = Object.assign({}, r); delete o.seconds_left;
        const sig = JSON.stringify(o);
        if (L.screen === "board" && sig !== L.sig) { L.sig = sig; renderBoard(); }
        else if (L.screen === "board") skTickTimers(r);
      } else if (r && !r.error) {
        L.st = r;
        if (L.screen === "board" && !(music.paused && musicS.paused)) stopMusic(); /* never music inside the match */
        syncAnim(r);
        const sig = JSON.stringify(r);
        if (L.screen === "board" && sig !== L.sig) { L.sig = sig; renderBoard(); }
      }
    } catch { /* keep last render */ }
    L.stBusy = 0;
  }

  /* pieces walk one cell at a time: L.disp holds what is drawn right now */
  function syncAnim(st) {
    if (!L.disp) L.disp = {};
    st.players.forEach((p) => (p.positions || []).forEach((pos, idx) => {
      const k = p.seat + "-" + idx;
      if (L.disp[k] === undefined) L.disp[k] = pos;
    }));
    if (!L.animT) L.animT = setInterval(animTick, 150);
  }
  function animTick() {
    const st = L.st;
    if (!st || L.screen !== "board") return;
    let moved = false;
    /* a hit only shows after the moving piece has landed */
    const walking = st.players.some((p) => (p.positions || []).some((pos, idx) => {
      const d = L.disp[p.seat + "-" + idx];
      return d !== undefined && d >= 0 && pos > d;
    }));
    st.players.forEach((p) => (p.positions || []).forEach((pos, idx) => {
      const k = p.seat + "-" + idx, d = L.disp[k];
      if (d === undefined || d === pos) return;
      if (pos > d && d >= 0) L.disp[k] = d + 1;
      else if (pos < d && walking) return; /* sent back: wait until the mover lands */
      else L.disp[k] = pos; /* leaving the yard or sent back: one jump */
      moved = true;
    }));
    if (moved) { paintPieces(st); playStepTick(); }
  }
  function playStepTick() {
    if (L.muted) return;
    try { sndStep.currentTime = 0; sndStep.play().catch(() => {}); } catch {}
  }

  function enterBoard() {
    setScreen("board");
    stopMusic(); // music plays outside the match only; inside it's dice sound
    L.stSeq = 0; L.stApplied = 0;
    L.tab = L.kind === "snail" ? "chat" : "game"; L.sn = { draft: "" }; L.chat = []; L.chatLoaded = false; L.spPrev = null; L.spT = null; if (L.sp) { L.sp.pick = null; L.sp.guess = false; L.sp.key = ""; L.sp.open = false; } L.draft = ""; L.reactAfter = -1; L.sig = ""; L.disp = {};
    card.innerHTML = '<div class="lf-flow">' + chrome("leave", gname(), gname()) +
      '<div class="lf-load">Setting up the board&hellip;</div></div>';
    bindChrome();
    if (L.kind === "spy" || L.kind === "snail") loadChat().then(() => { if (L.st) renderBoard(); });
    refreshState(true);
    clearInterval(L.poll);
    L.poll = setInterval(() => refreshState(), 500);
    clearInterval(L.spTick); L.spTick = L.kind === "spy" ? setInterval(spTickLocal, 250) : null;
    clearInterval(L.snT); L.snT = L.kind === "snail" ? setInterval(snTick, 250) : null;
    clearInterval(L.feedPoll);
    L.feedPoll = setInterval(pollFeed, 500);
  }

  /* ============================================================
     SKREW (card game). The server (skrew_* RPCs) owns the deck,
     the cards and the rules; this part only draws the table and
     sends the player's choices.
     ============================================================ */
  const SK_AR = { swap: "\u062e\u062f<br>\u0648\u0647\u0627\u062a", spy: "\u0643\u0639\u0628<br>\u062f\u0627\u064a\u0631", drop: "\u0628\u0635\u0631\u0629" };
  function skKind(c) {
    if (c <= 23) return "num";
    if (c <= 31) return "look_self";
    if (c <= 39) return "look_other";
    if (c <= 43) return "swap";
    if (c <= 45) return "spy";
    if (c <= 47) return "drop";
    if (c <= 51) return "p20";
    if (c === 52) return "m1";
    if (c <= 54) return "red";
    return "grn";
  }
  function skPts(c) {
    const k = skKind(c);
    return k === "num" ? 1 + Math.floor(c / 4) : k === "p20" ? 20 : k === "m1" ? -1 : k === "red" ? 25 : k === "grn" ? 0 : 10;
  }
  function isPhone() { return window.matchMedia && window.matchMedia("(max-width: 700px)").matches; }
  function skCard(c, o) {
    o = o || {};
    let size = o.size || [50, 70, 22];
    if (isPhone()) {
      /* phone: smaller opponent cards, full-size cards for my own hand */
      const f = size[0] <= 50 ? 0.7 : size[1] >= 88 ? 0.86 : 0.9;
      size = [Math.round(size[0] * f), Math.round(size[1] * f), Math.round(size[2] * f)];
    }
    const attr = ' style="--w:' + size[0] + "px;--h:" + size[1] + "px;--f:" + size[2] + 'px"' +
      (o.seat != null ? ' data-seat="' + o.seat + '" data-idx="' + o.idx + '"' : "") + (o.act ? ' data-act="' + o.act + '"' : "");
    const extra = (o.known ? " known" : "") + (o.pick ? " pick" : "") + (o.sel ? " sel" : "");
    if (c == null) return '<div class="sk-card bk' + extra + '"' + attr + "></div>";
    const k = skKind(c);
    let cls = "", h = "";
    if (k === "num") { const v = 1 + Math.floor(c / 4); h = '<i class="ix">' + v + '</i><b class="v">' + v + '</b><i class="ix2">' + v + "</i>"; }
    else if (k === "look_self" || k === "look_other") {
      const v = k === "look_self" ? (c >= 28 ? 8 : 7) : (c >= 36 ? 10 : 9);
      cls = " tl"; h = '<i class="ix">' + v + '</i><span class="cap">' + (k === "look_self" ? "\u0634\u0648\u0641 \u0643\u0627\u0631\u062a<br>\u0645\u0646 \u0643\u0631\u0648\u062a\u0643" : "\u0634\u0648\u0641 \u0643\u0627\u0631\u062a<br>\u0644\u0644\u0627\u0639\u0628") + '</span><b class="v">' + v + '</b><span class="dots"></span><i class="ix2">' + v + "</i>";
    }
    else if (k === "p20") { cls = " p20"; h = '<i class="ix">20</i><div class="blk"></div><span class="sp s1"></span><span class="sp s2"></span><span class="sp s3"></span><b class="big">+20</b><i class="ix2">20</i>'; }
    else if (k === "m1") { cls = " m1"; h = '<i class="ix">-1</i><div class="blk"></div><span class="st t1">\u2605</span><span class="st t2">\u2605</span><b class="big">-1</b><i class="ix2">-1</i>'; }
    else if (k === "red") { cls = " red"; h = '<i class="ix">25</i><span class="rt">\u0633\u0643\u0631\u0648</span><span class="screw"></span><i class="ix2">25</i>'; }
    else if (k === "grn") { cls = " grn"; h = '<i class="ix">0</i><span class="gt">\u0633\u0643\u0631\u0648<br>\u062f\u0631\u0627\u064a\u0641\u0631</span><i class="ix2">0</i>'; }
    else { h = '<span class="ar">' + SK_AR[k] + "</span>"; }
    return '<div class="sk-card' + cls + extra + '"' + attr + ">" + h + "</div>";
  }
  const SK_USE = {
    look_self: "Use: look at one of my cards", look_other: "Use: look at another player's card",
    swap: "Use: swap a card (blind)", spy: "Use: look at one card of every player", drop: "Use: get rid of one of my cards",
  };
  const SK_HINT = {
    look: "Tap one of your cards to look at it.", swap: "Tap the card of yours to replace.", basra: "Tap your card that matches the discard.",
    lookSelf: "Tap one of your cards to look at it.", lookOther: "Tap a card of another player.", drop: "Tap the card you want to get rid of.",
    swapA: "Tap one of your cards to give away.", swapB: "Now tap the card you take from another player.", spy: "Tap one card of every player.",
  };
  function skOrdered(st) {
    const act = st.players.filter((p) => p.status === "accepted");
    const n = 4;
    return act.filter((p) => p.seat !== st.you).sort((a, b) => ((a.seat - st.you + n) % n) - ((b.seat - st.you + n) % n));
  }
  function skMode() {
    const st = L.st;
    if (!st || st.status !== "active") return null;
    const me = st.players.find((p) => p.seat === st.you);
    if (st.phase === "peek" && me && me.peeks_left > 0) return "look";
    return L.sk && L.sk.mode || null;
  }
  function skEvText(st) {
    const e = st.ev; if (!e) return "";
    const who = (s) => { const p = st.players.find((x) => x.seat === s); return s === st.you ? "You" : firstName(p ? p.name : "Player"); };
    switch (e.t) {
      case "draw": return who(e.seat) + " drew from the deck";
      case "take": return who(e.seat) + " took the discard";
      case "swap": return who(e.seat) + " swapped a card";
      case "discard": return who(e.seat) + " threw the card away";
      case "timeout": return who(e.seat) + " ran out of time";
      case "skrew": return who(e.seat) + " said SKREW! One last turn each";
      case "basra": return e.ok ? who(e.seat) + " got rid of a card (Basra)" : who(e.seat) + " missed Basra and got an extra card";
      case "use": return who(e.seat) + " used a command card";
      case "round": return "Round " + e.round + " of 4";
      case "round_end": return "Round " + e.round + " finished";
    }
    return "";
  }
  function skBoardHtml(st) {
    const mode = skMode();
    const reveal = st.phase === "round_end" || st.status === "finished";
    const meP = st.players.find((p) => p.seat === st.you);
    const others = skOrdered(st);
    const pos = others.length === 1 ? ["top"] : others.length === 2 ? ["left", "right"] : ["left", "top", "right"];
    const lastLog = (st.round_log || [])[(st.round_log || []).length - 1];
    let h = '<div class="sk-table"><div class="sk-wm"></div>';
    others.forEach((p, i) => {
      const where = pos[i];
      const pickable = (mode === "lookOther" || mode === "swapB" || mode === "spy") && p.n > 0;
      const hand = Array.isArray(p.hand) ? p.hand : null;
      const side = !isPhone() && where !== "top";
      const sz = side ? [44, 62, 18] : [50, 70, 22];
      let cards = "";
      for (let k = 0; k < p.n; k++) {
        const sel = mode === "spy" && L.sk && L.sk.spy && L.sk.spy[p.seat] === k;
        const one = skCard(reveal && hand ? hand[k] : null, { size: sz, seat: p.seat, idx: k, pick: pickable, sel });
        cards += side ? '<span class="sk-sw ' + where + '">' + one + "</span>" : one;
      }
      const cur = st.turn_seat === p.seat && st.phase !== "round_end" ? " cur" : "";
      const style = where === "top" ? "top:16px;left:50%;transform:translateX(-50%)" : where === "left" ? "left:14px;top:50%;transform:translateY(-50%)" : "right:14px;top:50%;transform:translateY(-50%)";
      h += '<div class="sk-pos" style="' + style + '"><div class="sk-name' + cur + '">' + avHtml(p.student_id, p.name, "sk-av") + esc(firstName(p.name)) + " <i>" + p.total + ' pts</i></div><div class="' + (side ? "sk-col" : "sk-row") + '">' + cards + "</div></div>";
    });
    /* centre: deck, discard, the card in hand */
    const myDraw = st.phase === "drawn" && st.turn_seat === st.you && st.drawn != null;
    const canDraw = st.status === "active" && st.phase === "turn" && st.turn_seat === st.you && !(L.sk && L.sk.mode);
    const deckCard = skCard(null, { size: [62, 88, 28], pick: canDraw, act: "draw" });
    const disc = st.discard_top == null ? '<div class="sk-card" style="--w:62px;--h:88px;background:rgba(0,0,0,.25);border-color:rgba(255,255,255,.2)"></div>' : skCard(st.discard_top, { size: [62, 88, 28], pick: canDraw && st.discard_top != null, act: "take" });
    let third = "";
    if (myDraw) third = "<div>" + skCard(st.drawn, { size: [62, 88, 28], pick: false }) + '<div class="sk-name" style="margin:6px 0 0"><i>You drew</i></div></div>';
    else if (st.phase === "drawn" && st.drawn_src === "deck") {
      const t = st.players.find((p) => p.seat === st.turn_seat);
      third = "<div>" + skCard(null, { size: [62, 88, 28] }) + '<div class="sk-name" style="margin:6px 0 0"><i>' + esc(firstName(t ? t.name : "")) + " drew</i></div></div>";
    }
    h += '<div class="sk-mid"><div>' + deckCard + '<div class="sk-name">Deck \u00b7 ' + st.deck_n + "</div></div><div>" + disc + '<div class="sk-name">Discard</div></div>' + third + "</div>";
    /* my cards */
    let mine = "";
    const hand = meP && Array.isArray(meP.hand) ? meP.hand : [];
    const mineMode = mode === "look" || mode === "swap" || mode === "basra" || mode === "lookSelf" || mode === "drop" || mode === "swapA" || mode === "spy";
    for (let k = 0; k < (meP ? meP.n : 0); k++) {
      const c = hand[k];
      const known = c != null && !reveal;
      const canTap = mineMode && !(mode === "look" && c != null);
      const sel = (mode === "swapB" && L.sk && L.sk.a === k) || (mode === "spy" && L.sk && L.sk.spy && L.sk.spy[st.you] === k);
      mine += skCard(c, { size: [62, 86, 28], seat: st.you, idx: k, known, pick: canTap, sel });
    }
    const myCur = st.turn_seat === st.you && st.phase !== "round_end" ? " cur" : "";
    h += '<div class="sk-pos sk-me" style="bottom:14px;left:50%;transform:translateX(-50%)"><div class="sk-row">' + mine + '</div><div class="sk-name' + myCur + '" style="margin:8px 0 0">You <i>' + (meP ? meP.total : 0) + " pts</i> </div></div>";
    /* peek overlay: only I see it, a few seconds */
    if (st.peek && st.peek.length) {
      h += '<div class="sk-over"><div class="sk-name" style="font-size:12px"><i>Only you see this</i></div><div class="sk-peek">' + st.peek.map((x) => {
        const p = st.players.find((q) => q.seat === x.seat);
        return "<div>" + skCard(x.c, { size: [64, 90, 28] }) + '<div class="sk-name">' + (x.seat === st.you ? "Your card " : esc(firstName(p ? p.name : "")) + " card ") + (x.idx + 1) + "</div></div>";
      }).join("") + "</div></div>";
    } else if (st.phase === "round_end" && lastLog && st.status !== "finished") {
      h += '<div class="sk-over"><div class="sk-name" style="font-size:12px"><i>Round ' + lastLog.round + " finished</i></div><table><tr><th></th><th>HAND</th><th>ROUND</th><th>TOTAL</th></tr>" +
        lastLog.rows.map((r) => {
          const p = st.players.find((q) => q.seat === r.seat);
          return "<tr><td>" + (r.seat === st.you ? "You" : esc(firstName(p ? p.name : ""))) + (r.caller ? " (Skrew)" : "") + "</td><td>" + r.hand_pts + "</td><td>" + r.score + "</td><td>" + (p ? p.total : "") + "</td></tr>";
        }).join("") + '</table><div class="lf-hint" style="margin-top:8px">Round ' + (lastLog.round + 1) + ' starts in <span id="sk-count">' + (st.seconds_left || 0) + "</span> s</div></div>";
    }
    return h + "</div>";
  }
  function skPanel(st) {
    const myTurn = st.status === "active" && st.turn_seat === st.you;
    const meP = st.players.find((p) => p.seat === st.you);
    const mode = skMode();
    let turn = "", btns = "", hint = "";
    if (st.status === "finished") turn = "Game over";
    else if (st.phase === "peek") {
      turn = meP && meP.peeks_left > 0 ? "Look at " + meP.peeks_left + " of your cards" : "Waiting for the others\u2026";
      if (meP && meP.peeks_left > 0) hint = SK_HINT.look;
    } else if (st.phase === "round_end") turn = "Round " + st.round + " finished";
    else if (myTurn && st.phase === "turn") {
      turn = "Your turn, " + esc(firstName(session.full_name));
      if (L.sk && L.sk.mode) {
        hint = SK_HINT[L.sk.mode] || "";
        btns = '<button class="lf-roll alt" type="button" data-sk="cancel">Cancel</button>';
      } else {
        btns = '<button class="lf-roll" type="button" data-sk="draw">Draw from the deck</button>' +
          '<button class="lf-roll alt" type="button" data-sk="take"' + (st.discard_top == null ? " disabled" : "") + ">Take the discard</button>" +
          '<button class="lf-roll alt" type="button" data-sk="basra">Basra: get rid of a card</button>' +
          (st.caller_seat == null ? '<button class="lf-roll red" type="button" data-sk="skrew">Say Skrew</button>' : "");
        hint = "or tap the deck or the discard pile";
      }
    } else if (myTurn && st.phase === "drawn") {
      turn = "You drew a card";
      if (L.sk && L.sk.mode) {
        hint = SK_HINT[L.sk.mode] || "";
        btns = '<button class="lf-roll alt" type="button" data-sk="cancel">Cancel</button>';
      } else {
        const k = st.drawn != null ? skKind(st.drawn) : "";
        if (st.drawn_src === "deck" && SK_USE[k]) btns += '<button class="lf-roll" type="button" data-sk="use">' + SK_USE[k] + "</button>";
        btns += '<button class="lf-roll alt" type="button" data-sk="swap">Swap into my hand</button>';
        if (st.drawn_src === "deck") btns += '<button class="lf-roll alt" type="button" data-sk="discard">Throw it away</button>';
        hint = st.drawn_src === "deck" ? "command cards work only when drawn from the deck" : "you must swap it into your hand";
      }
    } else {
      const cur = st.players.find((p) => p.seat === st.turn_seat);
      turn = esc(firstName(cur ? cur.name : "")) + "&rsquo;s turn";
      if (st.caller_seat != null && st.phase !== "round_end") {
        const c = st.players.find((p) => p.seat === st.caller_seat);
        hint = (st.caller_seat === st.you ? "You" : esc(firstName(c ? c.name : ""))) + " said Skrew: last turns";
      }
    }
    const chips = st.players.filter((p) => p.status === "accepted").map((p) => {
      const cur = p.seat === st.turn_seat && st.status === "active" && st.phase !== "round_end" ? " cur" : "";
      const you = p.seat === st.you ? '<span class="you">You</span>' : "";
      const off = p.online ? "" : '<span class="off">offline</span>';
      return '<div class="lf-chip' + cur + '" data-seat="' + p.seat + '"><span class="pc" style="background:' + COLORS[p.color] + '"></span>' + avHtml(p.student_id, p.name, "lf-av") + '<span class="nm">' +
        esc(firstName(p.name)) + "</span>" + off + '<span class="rk">' + p.total + " pts</span>" + you + "</div>";
    }).join("");
    const secs = st.seconds_left != null && (st.phase === "turn" || st.phase === "drawn" || st.phase === "peek") ? '<span class="lf-hint" id="sk-timer">' + st.seconds_left + " s</span>" : "";
    const ev = skEvText(st);
    return '<div class="lf-turn"><b>Round ' + st.round + " of 4</b><span>" + turn + "</span></div>" +
      '<div class="lf-dicebox">' + btns + (hint ? '<span class="lf-hint">' + hint + "</span>" : "") + secs + (ev ? '<span class="lf-hint" id="sk-ev" style="display:block;margin-top:6px;color:#f7ecd7">' + esc(ev) + "</span>" : "") + "</div>" +
      '<div class="lf-chips">' + chips + "</div>" + emojisHtml();
  }
  function skResultsHtml(st) {
    const ranked = st.players.filter((p) => p.finish_rank).sort((a, b) => a.finish_rank - b.finish_rank);
    return '<ol class="lf-results">' + ranked.map((p) =>
      '<li class="r' + p.finish_rank + '"><span class="pl">' + ORD[p.finish_rank] + "</span>" + (p.finish_rank === 1 ? CROWN : "") +
      '<span class="pc" style="background:' + COLORS[p.color] + '"></span>' + avHtml(p.student_id, p.name, "lf-av") + '<span class="nm">' + (p.seat === st.you ? "You" : esc(firstName(p.name))) +
      '</span><span class="pts">' + p.total + " pts</span></li>").join("") + "</ol>";
  }

  const SK_HELP = [
    ["Round 3 of 4", "\u0627\u0644\u062c\u0648\u0644\u0629 3 \u0645\u0646 4", "The game has 4 rounds. The lowest total after round 4 wins.", "\u0627\u0644\u0644\u0639\u0628\u0629 4 \u062c\u0648\u0644\u0627\u062a. \u0627\u0644\u0644\u064a \u0645\u062c\u0645\u0648\u0639\u0647 \u0623\u0642\u0644 \u0628\u0639\u062f \u0627\u0644\u062c\u0648\u0644\u0629 4 \u064a\u0643\u0633\u0628."],
    ["Look at 2 of your cards", "\u0634\u0648\u0641 \u0643\u0627\u0631\u062a\u064a\u0646 \u0645\u0646 \u0643\u0631\u0648\u062a\u0643", "At the start you may look at 2 of your own 4 cards. Remember them.", "\u0641\u064a \u0623\u0648\u0644 \u0627\u0644\u062c\u0648\u0644\u0629 \u062a\u0634\u0648\u0641 \u0643\u0627\u0631\u062a\u064a\u0646 \u0645\u0646 \u0623\u0631\u0628\u0639\u0629 \u0628\u062a\u0648\u0639\u0643. \u0627\u062d\u0641\u0638\u0647\u0645."],
    ["Your turn / (name)'s turn", "\u062f\u0648\u0631\u0643 / \u062f\u0648\u0631 \u0627\u0644\u0644\u0627\u0639\u0628", "Whose turn it is. Each turn has a 30 second timer.", "\u0645\u0646 \u0627\u0644\u0644\u064a \u0639\u0644\u064a\u0647 \u0627\u0644\u062f\u0648\u0631. \u0643\u0644 \u062f\u0648\u0631 30 \u062b\u0627\u0646\u064a\u0629."],
    ["Draw from the deck", "\u0627\u0633\u062d\u0628 \u0645\u0646 \u0627\u0644\u062f\u0633\u062a\u0629", "Take the top card of the deck. Then swap it into your hand, or throw it away.", "\u062e\u062f \u0623\u0648\u0644 \u0643\u0627\u0631\u062a \u0645\u0646 \u0627\u0644\u062f\u0633\u062a\u0629. \u0628\u0639\u062f\u064a\u0646 \u0628\u062f\u0651\u0644\u0647 \u0645\u0639 \u0643\u0627\u0631\u062a \u0645\u0646 \u0625\u064a\u062f\u0643 \u0623\u0648 \u0627\u0631\u0645\u064a\u0647."],
    ["Take the discard", "\u062e\u062f \u0627\u0644\u0645\u0631\u0645\u064a", "Take the top card of the discard pile. You must swap it into your hand.", "\u062e\u062f \u0627\u0644\u0643\u0627\u0631\u062a \u0627\u0644\u0644\u064a \u0641\u0648\u0642 \u0627\u0644\u0645\u0631\u0645\u064a. \u0644\u0627\u0632\u0645 \u062a\u0628\u062f\u0644\u0647 \u0645\u0639 \u0643\u0627\u0631\u062a \u0645\u0646 \u0625\u064a\u062f\u0643."],
    ["Swap into my hand", "\u0628\u062f\u0651\u0644 \u0645\u0639 \u0643\u0627\u0631\u062a \u0645\u0646 \u0625\u064a\u062f\u064a", "Put the card you drew in place of one of your cards. Your old card goes to the discard.", "\u0627\u062d\u0637 \u0627\u0644\u0643\u0627\u0631\u062a \u0627\u0644\u062c\u062f\u064a\u062f \u0645\u0643\u0627\u0646 \u0648\u0627\u062d\u062f \u0645\u0646 \u0643\u0631\u0648\u062a\u0643. \u0627\u0644\u0642\u062f\u064a\u0645 \u064a\u0631\u0648\u062d \u0644\u0644\u0645\u0631\u0645\u064a."],
    ["Throw it away", "\u0627\u0631\u0645\u064a\u0647", "Put the drawn card on the discard pile (only for cards from the deck).", "\u0627\u0631\u0645\u064a \u0627\u0644\u0643\u0627\u0631\u062a \u0627\u0644\u0644\u064a \u0633\u062d\u0628\u062a\u0647 \u0644\u0644\u0645\u0631\u0645\u064a (\u0644\u0644\u0643\u0627\u0631\u062a \u0627\u0644\u0644\u064a \u0645\u0646 \u0627\u0644\u062f\u0633\u062a\u0629 \u0628\u0633)."],
    ["Use: (command card)", "\u0627\u0633\u062a\u062e\u062f\u0645 \u0627\u0644\u0643\u0627\u0631\u062a", "Command cards work only when drawn from the deck: 7/8 look at your card, 9/10 look at another player's card, take-and-give swaps blindly, the look card shows one card of every player.", "\u0643\u0631\u0648\u062a \u0627\u0644\u0623\u0648\u0627\u0645\u0631 \u0628\u062a\u0634\u062a\u063a\u0644 \u0644\u0645\u0627 \u062a\u0633\u062d\u0628\u0647\u0627 \u0645\u0646 \u0627\u0644\u062f\u0633\u062a\u0629 \u0628\u0633: 7 \u0648 8 \u062a\u0634\u0648\u0641 \u0643\u0627\u0631\u062a \u0644\u064a\u0643\u060c 9 \u0648 10 \u062a\u0634\u0648\u0641 \u0643\u0627\u0631\u062a \u0644\u0644\u0644\u0627\u0639\u0628 \u062a\u0627\u0646\u064a\u060c \u062e\u062f \u0648\u0647\u0627\u062a \u062a\u0628\u062f\u0644 \u0623\u0639\u0645\u0649\u060c \u0643\u0639\u0628 \u062f\u0627\u064a\u0631 \u062a\u0634\u0648\u0641 \u0643\u0627\u0631\u062a \u0644\u0643\u0644 \u0644\u0627\u0639\u0628."],
    ["Basra: get rid of a card", "\u0628\u0635\u0631\u0629: \u062a\u062e\u0644\u0635 \u0645\u0646 \u0643\u0627\u0631\u062a", "Pick one of your cards. If it matches the discard, it is removed. If not, you get an extra card.", "\u0627\u062e\u062a\u0627\u0631 \u0643\u0627\u0631\u062a \u0645\u0646 \u0643\u0631\u0648\u062a\u0643. \u0644\u0648 \u0645\u0637\u0627\u0628\u0642 \u0627\u0644\u0645\u0631\u0645\u064a \u0628\u064a\u062a\u0634\u0627\u0644\u060c \u0644\u0648 \u0644\u0627 \u0628\u062a\u0627\u062e\u062f \u0643\u0627\u0631\u062a \u0625\u0636\u0627\u0641\u064a."],
    ["Say Skrew", "\u0642\u0648\u0644 \u0633\u0643\u0631\u0648", "Use it on your turn when you think your total is the lowest. Everyone else gets one last turn. If you are not the lowest you add 10 points.", "\u0642\u0648\u0644\u0647\u0627 \u0641\u064a \u062f\u0648\u0631\u0643 \u0644\u0645\u0627 \u062a\u0641\u0643\u0631 \u0625\u0646 \u0645\u062c\u0645\u0648\u0639\u0643 \u0627\u0644\u0623\u0642\u0644. \u0643\u0644 \u0644\u0627\u0639\u0628 \u062a\u0627\u0646\u064a \u0644\u0647 \u062f\u0648\u0631 \u0623\u062e\u064a\u0631. \u0644\u0648 \u0645\u0634 \u0627\u0644\u0623\u0642\u0644 \u0628\u062a\u0636\u064a\u0641 10 \u0646\u0642\u0627\u0637."],
    ["Cancel", "\u0625\u0644\u063a\u0627\u0621", "Go back and choose again.", "\u0631\u062c\u0648\u0639 \u0648\u0627\u062e\u062a\u0627\u0631 \u062a\u0627\u0646\u064a."],
    ["Your cards stay face down", "\u0643\u0631\u0648\u062a\u0643 \u0628\u062a\u0641\u0636\u0644 \u0645\u0642\u0644\u0648\u0628\u0629", "You see your own cards only at the start of the round (and when a command card lets you look). After that, remember them.", "\u0628\u062a\u0634\u0648\u0641 \u0643\u0631\u0648\u062a\u0643 \u0641\u064a \u0623\u0648\u0644 \u0627\u0644\u062c\u0648\u0644\u0629 \u0628\u0633 (\u0623\u0648 \u0644\u0645\u0627 \u0643\u0627\u0631\u062a \u0623\u0645\u0631 \u062a\u062e\u0644\u064a\u0643 \u062a\u0634\u0648\u0641). \u0628\u0639\u062f \u0643\u062f\u0647 \u0627\u062d\u0641\u0638\u0647\u0627."],
    ["pts", "\u0646\u0642\u0637\u0629", "Your points. Lower is better. The round winner adds 0.", "\u0646\u0642\u0627\u0637\u0643. \u0627\u0644\u0623\u0642\u0644 \u0623\u062d\u0633\u0646. \u0643\u0627\u0633\u0628 \u0627\u0644\u062c\u0648\u0644\u0629 \u0628\u064a\u0636\u064a\u0641 0."],
  ];
  function skHelpHtml(tabIn) {
    const tab = tabIn != null ? tabIn : (L.skHelpTab || 0);
    const PG = { 1: 0, 2: 0, 3: 1, 4: 2, 5: 3 };
    const RAIL = [["The goal & start", "\u0627\u0644\u0647\u062f\u0641 \u0648\u0627\u0644\u0628\u062f\u0627\u064a\u0629"], ["Your turn", "\u062f\u0648\u0631\u0643"], ["Command cards", "\u0643\u0631\u0648\u062a \u0627\u0644\u0623\u0648\u0627\u0645\u0631"], ["Points", "\u0627\u0644\u0646\u0642\u0627\u0637"]];
    const mc = (c, w) => skCard(c, { size: [w || 38, Math.round((w || 38) * 1.42), Math.round((w || 38) * 0.42)] });
    const chip = (t, cls) => '<span class="hp-chip ' + (cls || "") + '">' + t + "</span>";
    const tile = (ic, title, tar, en, ar) => '<div class="hp-tile"><div class="hp-ic">' + ic + '</div><div><b>' + title + ' <em dir="rtl">' + tar + "</em></b><p>" + en + '</p><p dir="rtl">' + ar + "</p></div></div>";
    const sec = (n, en, ar, body) => '<section class="hp-sec" data-p="' + PG[n] + '"><h4><span class="hp-n">' + n + "</span>" + en + ' <em dir="rtl">' + ar + "</em></h4>" + body + "</section>";
    const pts = [[mc(0, 34), "1 - 6", "\u0628\u0642\u064a\u0645\u062a\u0647\u0627", "face value"], [mc(24, 34), "7 - 10", "10", "10 points"], [mc(48, 34), "+20", "20", "20 points"], [mc(52, 34), "-1", "-1", "-1 point"], [mc(53, 34), "25", "25", "25 points"], [mc(55, 34), "0", "0", "0 points"]];
    return '<div class="sk-help-ov" id="sk-help-ov"><div class="sk-help-box" data-tab="' + tab + '"><button type="button" class="sk-help-x" id="sk-help-x">&times;</button>' +
      '<div class="hp-head"><div class="hp-logo">' + skCard(null, { size: [46, 66, 20] }) + '</div><div><h3>How to play <span dir="rtl">\u0625\u0632\u0627\u064a \u062a\u0644\u0639\u0628</span></h3>' +
      '<div class="hp-sub">Lowest total wins &middot; <span dir="rtl">\u0627\u0644\u0644\u064a \u0645\u062c\u0645\u0648\u0639\u0647 \u0623\u0642\u0644 \u064a\u0643\u0633\u0628</span></div></div></div>' +
      '<div class="hp-layout"><nav class="hp-rail">' + RAIL.map((x, n) => '<button type="button" class="hp-step' + (n === tab ? " on" : "") + '" data-hptab="' + n + '"><span class="hp-n">' + (n + 1) + "</span><span>" + x[0] + '<em dir="rtl">' + x[1] + "</em></span></button>").join("") + '</nav><div class="hp-page">' +
      sec(1, "The goal", "\u0627\u0644\u0647\u062f\u0641", '<p>4 rounds. Each player holds 4 face-down cards. Finish with the lowest points. The best total after round 4 wins.</p><p dir="rtl">4 \u062c\u0648\u0644\u0627\u062a. \u0643\u0644 \u0644\u0627\u0639\u0628 \u0645\u0639\u0627\u0647 4 \u0643\u0631\u0648\u062a \u0645\u0642\u0644\u0648\u0628\u0629. \u062e\u0644\u0651\u064a \u0646\u0642\u0627\u0637\u0643 \u0623\u0642\u0644 \u062d\u0627\u062c\u0629. \u0623\u062d\u0633\u0646 \u0645\u062c\u0645\u0648\u0639 \u0628\u0639\u062f \u0627\u0644\u062c\u0648\u0644\u0629 4 \u064a\u0643\u0633\u0628.</p>') +
      sec(2, "Start of a round", "\u0623\u0648\u0644 \u0627\u0644\u062c\u0648\u0644\u0629", '<div class="hp-row">' + mc(null) + mc(null) + mc(null) + mc(null) + '</div><p>You may look at 2 of your own cards. Then they turn face down. Remember them.</p><p dir="rtl">\u062a\u0634\u0648\u0641 \u0643\u0627\u0631\u062a\u064a\u0646 \u0645\u0646 \u0643\u0631\u0648\u062a\u0643 \u0628\u0633. \u0628\u0639\u062f\u064a\u0646 \u0628\u064a\u0642\u0644\u0628\u0648\u0627 \u062a\u0627\u0646\u064a. \u0627\u062d\u0641\u0638\u0647\u0645.</p>') +
      sec(3, "Your turn (30 seconds)", "\u062f\u0648\u0631\u0643 (30 \u062b\u0627\u0646\u064a\u0629)", '<div class="hp-tiles">' +
        tile(mc(null, 30), chip("Draw from the deck"), "\u0627\u0633\u062d\u0628 \u0645\u0646 \u0627\u0644\u062f\u0633\u062a\u0629", "Take the top card, then swap it into your hand or throw it away.", "\u062e\u062f \u0623\u0648\u0644 \u0643\u0627\u0631\u062a \u0648\u0628\u062f\u0651\u0644\u0647 \u0645\u0639 \u0643\u0627\u0631\u062a \u0645\u0646 \u0625\u064a\u062f\u0643 \u0623\u0648 \u0627\u0631\u0645\u064a\u0647.") +
        tile(mc(4, 30), chip("Take the discard", "alt"), "\u062e\u062f \u0627\u0644\u0645\u0631\u0645\u064a", "Take the top discard. You must swap it into your hand.", "\u062e\u062f \u0627\u0644\u0644\u064a \u0641\u0648\u0642 \u0627\u0644\u0645\u0631\u0645\u064a. \u0644\u0627\u0632\u0645 \u062a\u0628\u062f\u0644\u0647 \u0645\u0639 \u0643\u0627\u0631\u062a \u0645\u0646 \u0625\u064a\u062f\u0643.") +
        tile('<span class="hp-big">\u2194</span>', chip("Swap into my hand", "alt"), "\u0628\u062f\u0651\u0644", "Your old card goes to the discard.", "\u0643\u0627\u0631\u062a\u0643 \u0627\u0644\u0642\u062f\u064a\u0645 \u064a\u0631\u0648\u062d \u0644\u0644\u0645\u0631\u0645\u064a.") +
        tile('<span class="hp-big">\u2715</span>', chip("Throw it away", "alt"), "\u0627\u0631\u0645\u064a\u0647", "Only for a card drawn from the deck.", "\u0644\u0644\u0643\u0627\u0631\u062a \u0627\u0644\u0644\u064a \u0645\u0646 \u0627\u0644\u062f\u0633\u062a\u0629 \u0628\u0633.") +
        tile(mc(46, 30), chip("Basra: get rid of a card", "alt"), "\u0628\u0635\u0631\u0629", "Pick a card of yours. If it matches the discard it is removed. If not, you get an extra card.", "\u0627\u062e\u062a\u0627\u0631 \u0643\u0627\u0631\u062a. \u0644\u0648 \u0645\u0637\u0627\u0628\u0642 \u0627\u0644\u0645\u0631\u0645\u064a \u0628\u064a\u062a\u0634\u0627\u0644\u060c \u0644\u0648 \u0644\u0627 \u0628\u062a\u0627\u062e\u062f \u0643\u0627\u0631\u062a \u0625\u0636\u0627\u0641\u064a.") +
        tile('<span class="hp-big red">!</span>', chip("Say Skrew", "red"), "\u0642\u0648\u0644 \u0633\u0643\u0631\u0648", "Say it when you think you have the lowest total. Everyone gets one last turn. If you are not the lowest you add 10.", "\u0642\u0648\u0644\u0647\u0627 \u0644\u0645\u0627 \u062a\u0641\u0643\u0631 \u0625\u0646\u0643 \u0627\u0644\u0623\u0642\u0644. \u0643\u0644 \u0644\u0627\u0639\u0628 \u0644\u0647 \u062f\u0648\u0631 \u0623\u062e\u064a\u0631. \u0644\u0648 \u0645\u0634 \u0627\u0644\u0623\u0642\u0644 \u0628\u062a\u0636\u064a\u0641 10.") +
      "</div>") +
      sec(4, "Command cards (only when drawn from the deck)", "\u0643\u0631\u0648\u062a \u0627\u0644\u0623\u0648\u0627\u0645\u0631 (\u0645\u0646 \u0627\u0644\u062f\u0633\u062a\u0629 \u0628\u0633)", '<div class="hp-tiles">' +
        tile(mc(24) + mc(28), "7 - 8", "", "Look at one of your own cards.", "\u0634\u0648\u0641 \u0643\u0627\u0631\u062a \u0645\u0646 \u0643\u0631\u0648\u062a\u0643.") +
        tile(mc(32) + mc(36), "9 - 10", "", "Look at one card of another player.", "\u0634\u0648\u0641 \u0643\u0627\u0631\u062a \u0644\u0644\u0627\u0639\u0628 \u062a\u0627\u0646\u064a.") +
        tile(mc(40), "", "\u062e\u062f \u0648\u0647\u0627\u062a", "Swap one of your cards with another player's, without looking.", "\u0628\u062f\u0651\u0644 \u0643\u0627\u0631\u062a \u0645\u0639 \u0644\u0627\u0639\u0628 \u062a\u0627\u0646\u064a \u0623\u0639\u0645\u0649.") +
        tile(mc(44), "", "\u0643\u0639\u0628 \u062f\u0627\u064a\u0631", "Look at one card of every player.", "\u0634\u0648\u0641 \u0643\u0627\u0631\u062a \u0644\u0643\u0644 \u0644\u0627\u0639\u0628.") +
        tile(mc(46), "", "\u0628\u0635\u0631\u0629", "Get rid of one of your cards.", "\u062a\u062e\u0644\u0635 \u0645\u0646 \u0643\u0627\u0631\u062a \u0645\u0646 \u0643\u0631\u0648\u062a\u0643.") +
      "</div>") +
      sec(5, "Points (lower is better)", "\u0627\u0644\u0646\u0642\u0627\u0637 (\u0627\u0644\u0623\u0642\u0644 \u0623\u062d\u0633\u0646)", '<div class="hp-pts">' + pts.map((x) => "<div>" + x[0] + "<b>" + x[1] + "</b><i>" + x[3] + "</i></div>").join("") + '</div><p>The round winner adds 0. Everyone else adds their hand.</p><p dir="rtl">\u0643\u0627\u0633\u0628 \u0627\u0644\u062c\u0648\u0644\u0629 \u0628\u064a\u0636\u064a\u0641 0. \u0628\u0627\u0642\u064a \u0627\u0644\u0644\u0627\u0639\u0628\u064a\u0646 \u0628\u064a\u0636\u064a\u0641\u0648\u0627 \u0646\u0642\u0627\u0637 \u0643\u0631\u0648\u062a\u0647\u0645.</p>') +
      '</div></div><div class="hp-foot"><button type="button" class="hp-nav" data-hptab="' + Math.max(0, tab - 1) + '"' + (tab === 0 ? " disabled" : "") + '>&lsaquo; Back <span dir="rtl">\u0631\u062c\u0648\u0639</span></button><span class="hp-dots">' + RAIL.map((x, n) => '<i class="' + (n === tab ? "on" : "") + '"></i>').join("") + '</span><button type="button" class="hp-nav go" data-hptab="' + Math.min(3, tab + 1) + '"' + (tab === 3 ? " disabled" : "") + '>Next <span dir="rtl">\u0627\u0644\u062a\u0627\u0644\u064a</span> &rsaquo;</button></div>' +
      "</div></div>";
  }
  function renderSkrew() {
    const st = L.st;
    if (!st) return;
    ensurePhotos(st);
    const ae = document.activeElement, hadChat = ae && ae.id === "lf-chat-in";
    const selS = hadChat ? ae.selectionStart : 0;
    const meP = st.players.find((p) => p.seat === st.you);
    const myRank = meP && meP.finish_rank;
    card.innerHTML = '<div class="lf-flow">' +
      chrome("leave", "Skrew \u00b7 " + st.mode + " Players \u00b7 Round " + st.round + " of 4", st.status === "finished" ? "Game Over" : "Skrew") +
      '<div class="lf-bwrap"><div class="lf-board sk" id="lf-board">' + skBoardHtml(st) + '<button type="button" class="sk-help-btn" id="sk-help-btn" title="How to play">!</button></div>' +
      '<div class="lf-side">' +
        '<div class="lf-tabs"><button type="button" data-tab="game" class="' + (L.tab === "game" ? "on" : "") + '">Game</button>' +
        '<button type="button" data-tab="chat" class="' + (L.tab === "chat" ? "on" : "") + '">Chat<i class="lf-dot" hidden></i></button></div>' +
        '<div class="lf-tabgame"' + (L.tab === "game" ? "" : " hidden") + ">" + skPanel(st) + "</div>" +
        '<div class="lf-tatchat"' + (L.tab === "chat" ? "" : " hidden") + ">" + chatHtml(st) + "</div>" +
      "</div></div>" +
      (st.status === "finished" ? '<div class="lf-win"><div class="box"><b>' +
        (myRank === 1 ? TROPHY + "<span>You win!</span>" : "You lose") + "</b>" + skResultsHtml(st) +
        '<button class="lf-start" type="button" id="lf-again">Back to Games</button></div></div>' : "") +
      (L.skHelp ? skHelpHtml() : "") +
      "</div>";
    bindChrome();
    { const hb = card.querySelector("#sk-help-btn"); if (hb) hb.addEventListener("click", () => { L.skHelp = true; renderSkrew(); });
      const hx = card.querySelector("#sk-help-x"), ho = card.querySelector("#sk-help-ov");
      if (hx) hx.addEventListener("click", () => { L.skHelp = false; renderSkrew(); });
      card.querySelectorAll("[data-hptab]").forEach((b) => b.addEventListener("click", () => { L.skHelpTab = +b.dataset.hptab; renderSkrew(); }));
      if (ho) ho.addEventListener("click", (e) => { if (e.target === ho) { L.skHelp = false; renderSkrew(); } }); }
    if (st.status === "finished" && L.winSoundGame !== L.gameId) {
      L.winSoundGame = L.gameId; /* result sound, once per game */
      if (!L.muted) { const a = myRank === 1 ? sndWin : sndLose; try { a.currentTime = 0; a.play().catch(() => {}); } catch {} }
    }
    const again = card.querySelector("#lf-again");
    if (again) again.addEventListener("click", exitFlow);
    card.querySelectorAll(".lf-tabs button").forEach((b) =>
      b.addEventListener("click", () => {
        L.tab = b.dataset.tab;
        if (L.tab === "chat") loadChat().then(renderBoard); else renderBoard();
      }));
    card.querySelectorAll(".lf-emojis button").forEach((b) => b.addEventListener("click", () => sendEmoji(b.dataset.emoji)));
    card.querySelectorAll("[data-sk]").forEach((b) => b.addEventListener("click", () => skButton(b.dataset.sk)));
    card.querySelector("#lf-board").addEventListener("click", (e) => {
      const el = e.target.closest(".sk-card");
      if (!el) return;
      if (el.dataset.act) { skButton(el.dataset.act); return; }
      if (el.dataset.seat != null) skTap(parseInt(el.dataset.seat, 10), parseInt(el.dataset.idx, 10));
    });
    const cin = card.querySelector("#lf-chat-in");
    if (cin) {
      cin.addEventListener("input", () => { L.draft = cin.value; });
      cin.addEventListener("keydown", (e) => { if (e.key === "Enter") sendChat(); });
    }
    const cgo = card.querySelector("#lf-chat-go");
    if (cgo) cgo.addEventListener("click", sendChat);
    const mbox = card.querySelector("#lf-msgs");
    if (mbox) mbox.scrollTop = mbox.scrollHeight;
    if (hadChat && cin) { cin.focus(); try { cin.setSelectionRange(selS, selS); } catch {} }
  }
  async function skAct(action, a, b, c, args) {
    if (L.skBusy) return;
    L.skBusy = true;
    try {
      const r = await api.skrewAct(session.national_id, session.session_token, L.gameId, action, a == null ? null : a, b == null ? null : b, c == null ? null : c, args || null);
      if (r && r.error && r.error !== "banned") {
        const m = { not_your_turn: "It is not your turn.", bad_card: "Pick one of the cards.", bad_target: "Pick a valid card.", cannot_look: "You already looked at 2 cards.", already_known: "You already know that card.", bad_phase: "You cannot do that now.", no_cards: "You have no cards left." };
        toast(m[r.error] || "Couldn't do that: " + r.error, 2600);
      } else if (r && r.ok && action === "basra") {
        toast(r.basra ? "Basra! You got rid of the card." : "Wrong card. You get an extra card.", 2600);
      }
    } catch { toast("Couldn't send. Check your connection.", 3000); }
    L.sk = null;
    L.skBusy = false;
    L.sig = "";
    await refreshState(true);
  }
  function skButton(name) {
    const st = L.st;
    if (!st || st.status !== "active") return;
    if (name === "cancel") { L.sk = null; L.sig = ""; renderSkrew(); return; }
    if (name === "draw" || name === "take" || name === "discard" || name === "skrew") {
      if (name === "skrew" && !confirm("Say Skrew? You stop playing and everyone else gets one last turn.")) return;
      skAct(name); return;
    }
    if (name === "swap") { L.sk = { mode: "swap" }; L.sig = ""; renderSkrew(); return; }
    if (name === "basra") { L.sk = { mode: "basra" }; L.sig = ""; renderSkrew(); return; }
    if (name === "use") {
      const k = st.drawn != null ? skKind(st.drawn) : "";
      const m = { look_self: "lookSelf", look_other: "lookOther", swap: "swapA", spy: "spy", drop: "drop" }[k];
      if (!m) return;
      L.sk = { mode: m, spy: {} }; L.sig = ""; renderSkrew();
    }
  }
  function skTap(seat, idx) {
    const st = L.st;
    const mode = skMode();
    if (!st || !mode) return;
    const mine = seat === st.you;
    if (mode === "look" && mine) skAct("look", idx);
    else if (mode === "swap" && mine) skAct("swap", idx);
    else if (mode === "basra" && mine) skAct("basra", idx);
    else if (mode === "lookSelf" && mine) skAct("use", idx);
    else if (mode === "drop" && mine) skAct("use", idx);
    else if (mode === "lookOther" && !mine) skAct("use", seat, idx);
    else if (mode === "swapA" && mine) { L.sk = { mode: "swapB", a: idx }; L.sig = ""; renderSkrew(); }
    else if (mode === "swapB" && !mine) skAct("use", L.sk.a, seat, idx);
    else if (mode === "spy") {
      L.sk.spy[seat] = idx;
      const need = st.players.filter((p) => p.status === "accepted" && p.n > 0).map((p) => p.seat);
      if (need.every((s) => L.sk.spy[s] != null)) skAct("use", null, null, null, L.sk.spy);
      else { L.sig = ""; renderSkrew(); }
    }
  }
  /* timers tick without redrawing the whole table */
  function skTickTimers(st) {
    const t = card.querySelector("#sk-timer"); if (t && st.seconds_left != null) t.textContent = st.seconds_left + " s";
    const c = card.querySelector("#sk-count"); if (c && st.seconds_left != null) c.textContent = st.seconds_left;
  }


  /* ============================================================
     SPY (online, exactly 5 players). The server (spy_* RPCs) owns
     the roles, the secret, the timers, the votes and the points.
     This part draws the table and sends the player's choices.
     ============================================================ */
  const SPY_ITEMS = ["برج إيفل","الأهرامات","تمثال الحرية","سور الصين","برج بيزا","كشري","بيتزا","شاورما","سوشي","برجر","شاي","قهوة","عصير مانجو","ينسون","عصير قصب","تلاجة","غسالة","مروحة","تكييف","ميكروويف","مغرفة","سكينة","حلة ضغط","مضرب بيض","مبشرة","طبيب","مهندس","مدرس","طيار","شرطي","مستشفى","مطار","مدرسة","شاطئ","سوبر ماركت","جامعة","ملعب كورة","مسجد","سينما","محطة قطار"];
  L.sp = { pick: null, guess: false, key: "", voteKey: "", open: false };
  const spPos = (rel, n) => { const a = 2 * Math.PI * rel / n; return [50 - 40 * Math.sin(a), 50 + 36 * Math.cos(a)]; };

  /* ---- sounds: small synthesized effects, no music inside the match ---- */
  let AC = null;
  function spAc() {
    try {
      if (!AC) AC = new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === "suspended") AC.resume();
    } catch { AC = null; }
    return AC;
  }
  function spTone(freq, dur, type, vol, delay, slide) {
    if (L.muted) return;
    const ac = spAc(); if (!ac) return;
    const t0 = ac.currentTime + (delay || 0);
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type || "sine";
    o.frequency.setValueAtTime(freq, t0);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.2, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(ac.destination);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }
  const SPY_SND = {
    tick(n) { spTone(620 + (6 - n) * 110, 0.07, "square", 0.16); },      /* 5,4,3,2,1: each tick a bit higher */
    buzz() { spTone(120, 0.38, "sawtooth", 0.2); },                       /* turn passes */
    chime() { spTone(880, 0.16, "sine", 0.22); spTone(1319, 0.26, "sine", 0.2, 0.13); },
    popAsk() { spTone(520, 0.09, "sine", 0.22, 0, 760); },
    popAnswer() { spTone(420, 0.09, "sine", 0.22, 0, 300); },
    sting() { spTone(330, 0.2, "triangle", 0.22); spTone(494, 0.2, "triangle", 0.22, 0.02); spTone(330, 0.3, "triangle", 0.22, 0.24); spTone(494, 0.3, "triangle", 0.22, 0.26); },
    click() { spTone(1700, 0.03, "square", 0.1); },
    drum() { for (let i = 0; i < 14; i++) spTone(130 + (i % 2) * 18, 0.07, "sine", 0.1 + i * 0.012, i * 0.07); },
    hit() { spTone(95, 0.5, "sine", 0.35, 0, 45); spTone(220, 0.12, "square", 0.1); },
    win() { [523, 659, 784, 1047].forEach((f, i) => spTone(f, 0.22, "triangle", 0.2, i * 0.1)); },
    sneak() { [330, 311, 262, 233].forEach((f, i) => spTone(f, 0.24, "sawtooth", 0.1, i * 0.18)); },
    msg() { spTone(1000, 0.04, "sine", 0.06); },
    flip() { if (L.muted) return; try { sndCard.currentTime = 0; sndCard.play().catch(() => {}); } catch {} },
  };
  window.addEventListener("pointerdown", () => { if (L.kind === "spy") spAc(); }, { passive: true });

  /* ---- small helpers ---- */
  const spSeats = (st) => st.players.filter((p) => p.status === "accepted").map((p) => p.seat);
  const spP = (st, seat) => st.players.find((p) => p.seat === seat);
  const spName = (st, seat) => { const p = spP(st, seat); return !p ? "?" : (seat === st.you ? "You" : firstName(p.name)); };
  const spMeStr = (st, seat) => (seat === st.you ? "You" : firstName((spP(st, seat) || {}).name));
  const spMMSS = (n) => pad2(Math.floor(Math.max(0, n) / 60)) + ":" + pad2(Math.max(0, n) % 60);
  function spRing(sz, frac, col, id) {
    const r = sz / 2 - 5, c = 2 * Math.PI * r;
    return '<svg width="' + sz + '" height="' + sz + '" viewBox="0 0 ' + sz + ' ' + sz + '"><circle cx="' + sz / 2 + '" cy="' + sz / 2 + '" r="' + r + '" fill="none" stroke="rgba(240,173,60,.18)" stroke-width="5"/>' +
      '<circle ' + (id ? 'id="' + id + '" ' : "") + 'data-c="' + c.toFixed(2) + '" cx="' + sz / 2 + '" cy="' + sz / 2 + '" r="' + r + '" fill="none" stroke="' + col + '" stroke-width="5" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + (c * (1 - Math.max(0, Math.min(1, frac)))).toFixed(2) + '" transform="rotate(-90 ' + sz / 2 + ' ' + sz / 2 + ')"/></svg>';
  }
  const SP_MAG = '<svg class="sp-mag" viewBox="0 0 24 24" fill="none" stroke="#f0ad3c" stroke-width="1"><circle cx="10" cy="10" r="6.5"/><path d="M15 15l6 6" stroke-linecap="round"/></svg>';
  function spAvatar(p) {
    const ini = (p.name || "").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "?";
    const bg = AVC[(parseInt(p.student_id, 10) || 0) % AVC.length];
    if (p.student_id && p.student_id === session.student_id && session.photo_url) PH[p.student_id] = session.photo_url;
    return '<div class="sp-av" style="background:' + bg + '">' + (PH[p.student_id] ? '<img src="' + esc(PH[p.student_id]) + '" alt="">' : esc(ini)) + "</div>";
  }
  function spPlayer(st, seat, rel, n, cls, sub) {
    const p = spP(st, seat); if (!p) return "";
    const q = spPos(rel, n);
    return '<div class="sp-pl ' + (cls || "") + '" data-seat="' + seat + '" style="left:' + q[0] + '%;top:' + q[1] + '%">' + spAvatar(p) +
      '<div class="sp-nm">' + esc(spName(st, seat)) + "</div>" + (sub ? '<div class="sp-sub">' + sub + "</div>" : "") + "</div>";
  }
  function spOthers(st, skipMe, mark) {
    const seats = spSeats(st), n = seats.length, mi = Math.max(0, seats.indexOf(st.you));
    let h = "";
    seats.forEach((s, i) => {
      if (skipMe && s === st.you) return;
      h += spPlayer(st, s, (i - mi + n) % n, n, mark ? mark(s) : "", "");
    });
    return h;
  }
  function spRankSorted(st) {
    return st.players.filter((p) => p.status === "accepted").slice().sort((a, b) => b.total - a.total || a.seat - b.seat);
  }
  function spTurnLine(st) {
    if (st.phase === "vote") return "Time to vote";
    if (st.phase === "result") return "Round result";
    return (st.asker === st.you ? "Your turn to write" : esc(spName(st, st.asker)) + " is writing");
  }
  function spChips(st) {
    return '<div class="lf-chips">' + spRankSorted(st).map((p) => {
      const cur = st.phase === "write" && p.seat === st.asker ? " cur" : "";
      return '<div class="lf-chip' + cur + '" data-seat="' + p.seat + '"><span class="pc" style="background:' + (COLORS[p.color] || "#a06be0") + '"></span>' + avHtml(p.student_id, p.name, "lf-av") +
        '<span class="nm">' + esc(spName(st, p.seat)) + '</span><span class="rk">' + p.total + " pts</span>" + (p.seat === st.you ? '<span class="you">You</span>' : "") + "</div>";
    }).join("") + "</div>";
  }
  function spRoleCard(st) {
    if (!L.sp.open) return '<div class="sp-rc" id="sp-rc"><div class="sp-rct"><img src="assets/spy-char.png" alt=""><span class="q">?</span></div><div class="sp-rcb"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#f0ad3c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10l5-5 5 5"/></svg><span>Swipe up to see your role</span></div></div>';
    const body = st.is_spy
      ? '<div class="lab">YOUR ROLE</div><div class="word en">You are the spy</div><div class="hint">Write something about the word without giving it away. Do not get caught.</div>'
      : '<div class="lab">YOUR ROLE: PLAYER</div><div class="lab2">THE SECRET WORD</div><div class="word">' + esc(SPY_ITEMS[st.secret] || "") + '</div><div class="hint">Write something about it. Do not describe it.</div>';
    return '<div class="sp-rc open' + (st.is_spy ? " spy" : "") + '" id="sp-rc"><div class="sp-rct big">' + body + '</div><div class="sp-rcb"><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#f0ad3c" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6l5 5 5-5"/></svg><span>Swipe down to hide</span></div></div>';
  }
  function spGamePanel(st) {
    return '<div class="sp-turn"><small>ROUND ' + st.round + " OF 5" + (st.phase === "write" ? " &middot; LAP " + (st.lap || 1) + " OF 4" : "") + "</small>" + spTurnLine(st) + "</div>" +
      spRoleCard(st) +
      '<div class="sp-rk">RANKING</div>' + spChips(st);
  }
  /* chat: avatar next to the name; emoji row types into the box */
  function spChatHtml(st) {
    const can = st.status === "active" && st.phase === "write" && st.asker === st.you;
    const ph = can ? "Your turn: write about the word" : st.phase === "write" ? esc(spName(st, st.asker)) + " is writing\u2026" : "Wait for your turn to write";
    const msgs = L.chat.map((m) => {
      if (m.warn) return '<div class="lf-msg warn">' + esc(m.body) + "</div>";
      return '<div class="lf-msg q" data-id="' + m.id + '">' + spMsgName(st, m.seat) + "<span>" + esc(m.body) + "</span></div>";
    }).join("");
    return '<div class="sp-ctitle">SPY CHAT</div><div class="lf-msgs" id="lf-msgs" style="max-height:340px">' +
      (msgs || '<div class="lf-nomsg">No messages yet.</div>') + "</div>" +
      '<div class="lf-send" style="margin-top:8px"><input id="lf-chat-in" maxlength="200" placeholder="' + ph + '" autocomplete="off" value="' + esc(L.draft) + '"' + (can ? "" : " disabled") + "/>" +
      '<button type="button" id="lf-chat-go" aria-label="Send"' + (can ? "" : " disabled") + ">&#10148;</button></div>";
  }
  function spMsgName(st, seat) {
    const p = spP(st, seat);
    const color = p ? (COLORS[p.color] || "#a06be0") : "#b3a58c";
    return '<b style="color:' + color + '">' + (p ? avHtml(p.student_id, p.name, "cav") : "") + esc(seat === st.you ? "You" : firstName(p ? p.name : "?")) + "</b>";
  }
  function spVoteModal(st) {
    const seats = spSeats(st).filter((s) => s !== st.you);
    const final = st.vote_final;
    const mine = st.my_vote != null ? st.my_vote : L.sp.pick;
    return '<div class="sp-ov"><div class="sp-modal" style="width:560px"><h4>' + "ROUND " + st.round + " &middot; VOTE" + "</h4>" +
      '<div class="big">Who is the spy?</div><p>Pick the player you suspect. You can change your vote until the 30 seconds end. Then the result shows who the spy was.</p>' +
      '<div class="sp-pick">' + seats.map((s) => { const p = spP(st, s); return '<div class="sp-pk' + (mine === s ? " on" : "") + '" data-pick="' + s + '">' + spAvatar(p) + '<div class="sp-nm">' + esc(spName(st, s)) + "</div></div>"; }).join("") + "</div>" +
      '<div class="sp-btns"><button class="sp-btn go" type="button" id="sp-vote-go"' + (mine == null ? " disabled" : "") + ">" + (st.my_vote != null ? "CHANGE VOTE" : "VOTE") + "</button></div>" +
      '<div class="sp-vfoot" id="sp-vfoot">VOTED: ' + st.voted.length + " OF " + spSeats(st).length + " &middot; <span id=\"sp-vs\">" + st.seconds_left + "</span> s LEFT</div></div></div>";
  }
  function spResultInfo(st) {
    const r = st.result; if (!r) return { head: "", sub: "" };
    const spy = spName(st, r.spy), sec = '<b style="color:#fff4cf">' + esc(SPY_ITEMS[r.secret] || "") + "</b>";
    let head, sub;
    if (r.kind === "guess") {
      head = r.right ? "&#128373;&#65039; " + esc(spy) + " guessed the secret!" : "&#128373;&#65039; " + esc(spy) + " guessed wrong!";
      sub = (r.right ? "" : esc(spy) + " said <b>" + esc(SPY_ITEMS[r.guess] || "") + "</b> &middot; ") + "The secret was " + sec;
    } else if (r.kind === "left") {
      head = "&#128373;&#65039; The spy left the game";
      sub = esc(spy) + (spy === "You" ? " were" : " was") + " the spy &middot; The secret was " + sec;
    } else if (r.outcome === "caught") {
      head = "&#128373;&#65039; " + esc(spy) + (spy === "You" ? " were" : " was") + " the spy!";
      const n = ((r.rows.find((x) => x.seat === r.spy) || {}).votes) || 0;
      sub = esc(spy) + " got the most votes (" + n + " of " + r.rows.length + ") &middot; The secret was " + sec;
    } else if (r.outcome === "innocent") {
      head = esc(spName(st, r.top)) + (spName(st, r.top) === "You" ? " were" : " was") + " innocent. The spy wins!";
      sub = esc(spy) + (spy === "You" ? " were" : " was") + " the spy &middot; The secret was " + sec;
    } else {
      head = r.outcome === "tie" ? "Tie vote. The spy wins the round!" : "Nobody voted. The spy wins the round!";
      sub = esc(spy) + (spy === "You" ? " were" : " was") + " the spy &middot; The secret was " + sec;
    }
    return { head, sub };
  }
  function spResultTable(st) {
    const r = st.result; if (!r) return "";
    return '<table class="sp-tbl"><tr><th>PLAYER</th><th>ROLE</th><th>VOTED FOR</th><th>VOTES</th><th>THIS ROUND</th><th>TOTAL</th></tr>' +
      r.rows.map((x) => '<tr' + (x.seat === r.spy ? ' class="spy"' : "") + "><td>" + esc(spName(st, x.seat)) + "</td><td>" + (x.seat === r.spy ? "Spy" : "Player") + "</td><td>" +
        (x.voted_for != null ? esc(spName(st, x.voted_for)) : "&ndash;") + "</td><td>" + x.votes + "</td><td>" + (x.pts > 0 ? "+" + x.pts : x.pts) + "</td><td>" + x.total + "</td></tr>").join("") + "</table>" +
      '<p class="sp-rule">' + (r.kind === "guess" ? "Spy guess: right = spy +4 &middot; wrong = other players +1" : "+2 for voting the spy &middot; +1 other players &middot; spy 0 &middot; tie = spy wins") + "</p>";
  }
  function spResultModal(st) {
    const info = spResultInfo(st);
    const ready = (st.ready || []).indexOf(st.you) >= 0;
    return '<div class="sp-ov" style="background:rgba(5,9,18,.5)"><div class="sp-modal sp-res"><h4>ROUND ' + st.round + " &middot; RESULT</h4>" +
      '<div class="big">' + info.head + "</div><p>" + info.sub + "</p>" + spResultTable(st) +
      '<div class="sp-btns"><button class="sp-btn go" type="button" id="sp-next"' + (ready ? " disabled" : "") + ">" + (ready ? "WAITING FOR OTHERS" : "NEXT ROUND") + "</button></div>" +
      '<div class="sp-vfoot">NEXT ROUND IN <span id="sp-vs">' + st.seconds_left + "</span> s</div></div></div>";
  }
  function spFinalHtml(st) {
    const maxT = Math.max.apply(null, st.players.filter((p) => p.status === "accepted").map((p) => p.total));
    const me = spP(st, st.you);
    const win = me && me.status === "accepted" && me.total === maxT;
    const info = spResultInfo(st);
    const ranked = st.players.slice().sort((a, b) => (a.finish_rank || 9) - (b.finish_rank || 9));
    return '<div class="lf-win"><div class="box sp-final"><b>' + (win ? TROPHY + "<span>You win!</span>" : "You lose") + "</b>" +
      '<div class="sp-last"><div class="t">ROUND 5 &middot; ' + info.head + "</div>" + spResultTable(st) + "</div>" +
      '<ol class="lf-results">' + ranked.map((p) => '<li class="r' + (p.finish_rank || 9) + '"><span class="pl">' + (p.finish_rank || "-") + "</span>" + (p.total === maxT && p.status === "accepted" ? CROWN : "") +
        avHtml(p.student_id, p.name, "lf-av") + '<span class="nm">' + esc(spName(st, p.seat)) + '</span><span class="sp-pts">' + p.total + " pts</span></li>").join("") + "</ol>" +
      '<button class="lf-start" type="button" id="lf-again">Back to Games</button></div></div>';
  }
  function spBoardHtml(st) {
    if (st.phase === "result" || st.phase === "vote") {
      let inner = st.phase === "vote" ? "" : spOthers(st, false, () => "");
      inner += st.phase === "vote" ? spVoteModal(st) : spResultModal(st);
      return '<div class="sp-board">' + inner + "</div>";
    }
    const sl = st.seconds_left || 0;
    const inner = spOthers(st, false, (s) => (s === st.asker ? "cur" : "")) +
      '<div class="sp-ct' + (sl <= 5 ? " low" : "") + '" id="sp-ct">' + spRing(150, sl / 20, sl <= 5 ? "#ff7a6b" : "#5fd4a0", "sp-ar") + '<b id="sp-cd">' + sl + "</b></div>";
    return '<div class="sp-board">' + inner + "</div>";
  }
  function spListHtml() {
    return '<div class="sp-list"><div class="t">' + (L.sp.guess ? "TAP THE SECRET TO GUESS" : "THE SECRET IS ONE OF THESE") + '</div><div class="g' + (L.sp.guess ? " tap" : "") + '">' +
      SPY_ITEMS.map((t, i) => '<span data-item="' + i + '">' + esc(t) + "</span>").join("") + "</div></div>";
  }
  function renderSpy() {
    const st = L.st;
    if (!st) return;
    ensurePhotos(st);
    const ae = document.activeElement, hadChat = ae && ae.id === "lf-chat-in";
    const selS = hadChat ? ae.selectionStart : 0;
    /* a new turn for me: open the chat tab once so I can type */
    const key = st.round + ":" + st.phase + ":" + st.asker + ":" + st.turn_no;
    if (key !== L.sp.key) {
      L.sp.key = key;
      if (st.phase === "write" && st.asker === st.you && L.tab !== "chat") { L.tab = "chat"; }
      if (L.sp.rnd !== st.round) { L.sp.rnd = st.round; L.sp.open = false; }
      if (st.phase !== "vote") L.sp.pick = null;
      L.sp.guess = false;
    }
    card.innerHTML = '<div class="lf-flow">' +
      chrome("leave", "Spy \u00b7 " + spSeats(st).length + " Players \u00b7 Round " + st.round + " of 5", st.status === "finished" ? "Game Over" : "Spy") +
      '<div class="lf-bwrap"><div class="lf-board sk" id="lf-board">' + spBoardHtml(st) + "</div>" +
      '<div class="lf-side">' +
        '<div class="lf-tabs"><button type="button" data-tab="game" class="' + (L.tab === "game" ? "on" : "") + '">Game</button>' +
        '<button type="button" data-tab="chat" class="' + (L.tab === "chat" ? "on" : "") + '">Chat<i class="lf-dot" hidden></i></button></div>' +
        '<div class="lf-tabgame"' + (L.tab === "game" ? "" : " hidden") + ">" + spGamePanel(st) + "</div>" +
        '<div class="lf-tatchat"' + (L.tab === "chat" ? "" : " hidden") + ">" + spChatHtml(st) + "</div>" +
      "</div></div>" +
      (st.status === "finished" ? spFinalHtml(st) : "") + "</div>";
    bindChrome();
    if (st.status === "finished" && L.winSoundGame !== L.gameId) {
      L.winSoundGame = L.gameId;
      const maxT = Math.max.apply(null, st.players.filter((p) => p.status === "accepted").map((p) => p.total));
      const me = spP(st, st.you);
      const win = me && me.status === "accepted" && me.total === maxT;
      if (!L.muted) setTimeout(() => { const a = win ? sndWin : sndLose; try { a.currentTime = 0; a.play().catch(() => {}); } catch {} }, 1800);
    }
    const again = card.querySelector("#lf-again");
    if (again) again.addEventListener("click", exitFlow);
    card.querySelectorAll(".lf-tabs button").forEach((b) =>
      b.addEventListener("click", () => {
        L.tab = b.dataset.tab;
        if (L.tab === "chat") loadChat().then(renderSpy); else renderSpy();
      }));
    const cin = card.querySelector("#lf-chat-in");
    if (cin) {
      cin.addEventListener("input", () => { L.draft = cin.value; });
      cin.addEventListener("keydown", (e) => { if (e.key === "Enter") spSend(); });
    }
    const cgo = card.querySelector("#lf-chat-go");
    if (cgo) cgo.addEventListener("click", spSend);
    const rc = card.querySelector("#sp-rc");
    if (rc) {
      let y0 = null;
      rc.addEventListener("touchstart", (e) => { y0 = e.touches[0].clientY; }, { passive: true });
      rc.addEventListener("touchend", (e) => {
        if (y0 == null) return;
        const dy = e.changedTouches[0].clientY - y0; y0 = null;
        if (Math.abs(dy) < 30) return;
        const want = dy < 0; if (want !== L.sp.open) { L.sp.open = want; SPY_SND.flip(); renderSpy(); }
      }, { passive: true });
      rc.addEventListener("click", () => { L.sp.open = !L.sp.open; SPY_SND.flip(); renderSpy(); });
    }
    card.querySelectorAll("[data-pick]").forEach((el) => el.addEventListener("click", () => {
      L.sp.pick = parseInt(el.dataset.pick, 10);
      card.querySelectorAll("[data-pick]").forEach((x) => x.classList.toggle("on", x === el));
      const go = card.querySelector("#sp-vote-go"); if (go) go.disabled = false;
    }));
    const vg = card.querySelector("#sp-vote-go");
    if (vg) vg.addEventListener("click", async () => {
      if (L.sp.pick == null) return;
      vg.disabled = true;
      try {
        const r = await api.spyVote(session.national_id, session.session_token, L.gameId, L.sp.pick);
        if (r && r.error && r.error !== "banned") toast("Couldn't vote: " + r.error, 2400);
        else if (r && r.ok) { SPY_SND.click(); toast("Vote sent. You can change it until the vote closes.", 2200); }
      } catch { toast("Couldn't send. Check your connection.", 3000); }
      L.sig = ""; refreshState(true);
    });
    const nx = card.querySelector("#sp-next");
    if (nx) nx.addEventListener("click", async () => {
      nx.disabled = true; nx.textContent = "WAITING FOR OTHERS";
      try { await api.spyReady(session.national_id, session.session_token, L.gameId); } catch {}
      L.sig = ""; refreshState(true);
    });
    const mbox = card.querySelector("#lf-msgs");
    if (mbox) mbox.scrollTop = mbox.scrollHeight;
    if (hadChat && cin && !cin.disabled) { cin.focus(); try { cin.setSelectionRange(selS, selS); } catch {} }
    spTickLocal();
  }
  const SP_EMO_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/gu;
  async function spSend() {
    const st = L.st, inp = card.querySelector("#lf-chat-in");
    if (!st || !inp || inp.disabled) return;
    const body = inp.value.trim();
    if (!body || L.spBusy) return;
    L.spBusy = true;
    try {
      const r = await api.spyWrite(session.national_id, session.session_token, L.gameId, body);
      if (r && r.error) {
        if (r.error === "profanity") toast("Message not sent. Insults are not allowed. One more and you are blocked from the Games Center for 2 hours.", 5200);
        else if (r.error === "not_your_turn") toast("Too late, the turn passed.", 2400);
        else if (r.error !== "banned") toast("Couldn't send: " + r.error, 2600);
      } else { inp.value = ""; L.draft = ""; }
    } catch { toast("Couldn't send. Check your connection.", 3000); }
    L.spBusy = false;
    L.sig = "";
    pollFeed();
    refreshState(true);
  }
  /* timers count down locally between polls; sounds for the last 5 s of my turn */
  function spTickLocal() {
    const st = L.st, T = L.spT;
    if (!st || !T || L.kind !== "spy" || L.screen !== "board") return;
    const sl = Math.max(0, Math.ceil((T.step - Date.now()) / 1000));
    const q = (id) => card.querySelector(id);
    let e;
    if ((e = q("#sp-cd"))) e.textContent = sl;
    if ((e = q("#sp-ar"))) { const c = parseFloat(e.dataset.c); e.setAttribute("stroke-dashoffset", (c * (1 - Math.min(1, sl / 20))).toFixed(2)); e.setAttribute("stroke", sl <= 5 ? "#ff7a6b" : "#5fd4a0"); }
    if ((e = q("#sp-ct"))) e.classList.toggle("low", sl <= 5);
    if ((e = q("#sp-vs"))) e.textContent = sl;
    if (st.status === "active" && st.phase === "write") {
      if (sl !== T.lastSl) {
        if (sl >= 1 && sl <= 5) SPY_SND.tick(sl);
        else if (sl === 0 && T.lastSl === 1 && st.asker === st.you) SPY_SND.buzz();
      }
    }
    T.lastSl = sl;
  }
  function spOnState(r, prev) {
    /* sounds from what changed since the last poll */
    const first = !prev;
    const myTurn = (s) => s && s.phase === "write" && s.asker === s.you;
    if (first || r.ev_seq !== prev.ev_seq) {
      const t = r.ev && r.ev.t;
      if (!first) {
        if (t === "round") SPY_SND.flip();
        else if (t === "write") SPY_SND.popAsk();
        else if (t === "vote") SPY_SND.sting();
        else if (t === "result") {
          const caught = r.ev && r.ev.caught;
          const drum = r.result && r.result.kind === "vote";
          if (drum) SPY_SND.drum();
          setTimeout(() => { SPY_SND.hit(); setTimeout(() => (caught ? SPY_SND.win() : SPY_SND.sneak()), 450); }, drum ? 1000 : 0);
        }
      } else if (t === "round") SPY_SND.flip();
    }
    if (!first && r.phase === "vote" && prev.phase === "vote" && r.voted.length > prev.voted.length) SPY_SND.click();
    if (myTurn(r) && (first || !myTurn(prev) || prev.asker !== r.asker || prev.turn_no !== r.turn_no || prev.phase !== r.phase)) SPY_SND.chime();
  }
  /* ---------- invite banner (guest side) ---------- */
  const banner = document.getElementById("ludo-invite");
  /* ============================================================
     SNAIL (word game, 2-8 players). The server (snail_* RPCs) owns
     rounds, timers, scoring and the host rules. The client picks
     the 7 cards of a round from the category with the server's
     seed, so everybody sees the same cards.
     ============================================================ */
  const SNS = {};
  ["tick", "lock", "start", "ok", "no", "hard"].forEach((k) => { const a = new Audio("assets/snail-" + k + ".mp3"); a.preload = "auto"; a.volume = k === "tick" ? 0.5 : 0.7; SNS[k] = a; });
  function snPlay(k) { if (L.muted || !SNS[k]) return; try { SNS[k].currentTime = 0; SNS[k].play().catch(() => {}); } catch {} }
  /* sounds follow state changes: new round, hard round, my result */
  function snSounds(r) {
    const S = L.sn; if (!S) return;
    const key = r.round + ":" + r.phase;
    if (S.sKey === key) return;
    const first = S.sKey == null; S.sKey = key;
    if (r.status === "finished") return;
    if (r.phase === "write") snPlay(r.round_pts > 5 ? "hard" : "start");
    else if (r.phase === "result" && !first) {
      const a = (r.answers || []).find((x) => x.seat === r.you);
      if (a && a.body) snPlay(a.ok ? "ok" : "no");
    }
  }
  const SNC = () => window.SNAIL_CATS || [];
  const snHex = (h) => { const n = parseInt((h || "#4a6fa5").slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
  const snLight = (h, k) => "rgb(" + snHex(h).map((v) => Math.round(v + (255 - v) * k)).join(",") + ")";
  const snDarkc = (h, k) => "rgb(" + snHex(h).map((v) => Math.round(v * (1 - k))).join(",") + ")";
  function snRng(seed) {
    let a = (Number(seed) >>> 0) || 1;
    return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function snItems(cat, seed) {
    const c = SNC()[cat];
    if (!c) return [];
    const idx = c.items.map((_, i) => i), r = snRng(seed);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); const t = idx[i]; idx[i] = idx[j]; idx[j] = t; }
    return idx.slice(0, 7).map((i) => c.items[i]);
  }
  function snCards(cat, seed) {
    const its = snItems(cat, seed), n = its.length;
    return '<div class="sn-cards">' + its.map((it, i) => {
      const mid = (n - 1) / 2, d = i - mid;
      const cls = it.t === "p" ? "ph" : it.t === "l" ? "bg lg" : "bg";
      return '<div class="sn-c" style="transform:rotate(' + (d * 5) + "deg) translateY(" + (Math.abs(d) * 6 + 4) + "px);background:linear-gradient(160deg," + snLight(it.c, .22) + "," + snDarkc(it.c, .38) + ')">' +
        '<img class="' + cls + '" src="assets/snail/' + it.i + '" alt="" draggable="false"><span>' + esc(it.n) + "</span></div>";
    }).join("") + "</div>";
  }
  const snMMSS = (n) => Math.floor(Math.max(0, n) / 60) + ":" + pad2(Math.max(0, n) % 60);
  const snP = (st, seat) => st.players.find((p) => p.seat === seat);
  const snAcc = (st) => st.players.filter((p) => p.status === "accepted");
  const snName = (st, seat) => { const p = snP(st, seat); return !p ? "?" : seat === st.you ? "You" : firstName(p.name); };
  function snRows(st, edit) {
    const ans = {}; (st.answers || []).forEach((a) => { ans[a.seat] = a; });
    const ranked = snAcc(st).slice().sort((a, b) => b.total - a.total);
    return '<div class="sn-tbl"><div class="sn-hd"><span style="width:44px"></span><span style="flex:1">PLAYER</span><span style="width:150px;text-align:center">ANSWER</span><span style="width:' + (edit ? 116 : 70) + 'px;text-align:center">' + (edit ? "MARK" : "RESULT") + '</span><span style="width:70px;text-align:right">TOTAL</span></div>' +
      snAcc(st).map((p) => {
        const a = ans[p.seat], has = a && a.body;
        const rank = ranked.findIndex((x) => x.seat === p.seat) + 1;
        let mk;
        if (edit) mk = '<span class="sn-mks"><button type="button" class="sn-mk ok' + (a && a.ok === true ? " sel" : "") + '" data-mark="' + p.seat + '" data-v="1"' + (has ? "" : " disabled") + '>&#10003;</button><button type="button" class="sn-mk no' + (a && a.ok === false ? " sel" : "") + '" data-mark="' + p.seat + '" data-v="0"' + (has ? "" : " disabled") + ">&#10007;</button></span>";
        else mk = '<span class="sn-res ' + (a && a.ok ? "ok" : "no") + '">' + (a && a.ok ? "&#10003; +" + (a.pts || st.round_pts) : "&#10007;") + "</span>";
        return '<div class="sn-row">' + avHtml(p.student_id, p.name, "lf-av") + '<b class="nm">' + esc(snName(st, p.seat)) + (p.seat === st.host_seat ? ' <em class="sn-host">&#9819; HOST</em>' : "") + "</b>" +
          '<div class="sn-word' + (has ? "" : " none") + '">' + (has ? esc(a.body) : "no answer") + "</div>" + mk + '<div class="sn-tot">' + p.total + ' <small>#' + rank + "</small></div></div>";
      }).join("") + "</div>";
  }
  function snFinal(st) {
    const players = snAcc(st);
    const maxT = Math.max.apply(null, players.map((p) => p.total));
    const me = snP(st, st.you);
    const win = me && me.status === "accepted" && me.total === maxT;
    const sorted = players.slice().sort((a, b) => b.total - a.total);
    let rk = 0, last = null;
    const ord = (n) => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : n + "th");
    return '<div class="lf-win"><div class="box"><b>' + (win ? TROPHY + "<span>You win!</span>" : "You lose") + "</b>" +
      '<ol class="lf-results">' + sorted.map((p, i) => {
        if (p.total !== last) { rk = i + 1; last = p.total; }
        return '<li class="r' + rk + '"><span class="pl">' + ord(rk) + "</span>" + (rk === 1 ? CROWN : "") + avHtml(p.student_id, p.name, "lf-av") +
          '<span class="nm">' + esc(snName(st, p.seat)) + '</span><span class="pts">' + p.total + " pts</span></li>";
      }).join("") + '</ol><button class="lf-start" type="button" id="lf-again">Back to Games</button></div></div>';
  }
  function snChatPanel(st) {
    const on = snAcc(st).filter((p) => p.online).length;
    return '<div class="sn-side"><div class="sn-ch"><i>CHAT</i><b>TALK <em>&#9679; ' + on + ' ONLINE</em></b></div>' + chatHtml(st) +
      '<p class="sn-cnote">Same chat as Spy and Ludo. Insults are blocked. <a href="credits.html" target="_blank" rel="noopener" style="color:#7ec8ff">Image credits</a></p></div>';
  }
  function snMain(st) {
    const S = L.sn, cat = SNC()[st.cat] || { title: "", items: [] };
    const title = cat.title || "";
    const total = snAcc(st).length;
    const top = '<div class="sn-top"><span class="sn-badge">ROUND ' + st.round + " / " + st.rounds + '</span>' +
      '<span class="sn-worth' + (st.round_pts > 5 ? " hard" : "") + '">' + st.round_pts + " POINTS</span>" +
      '<span class="sn-timer" id="sn-t">' + (st.seconds_left == null ? "" : snMMSS(st.seconds_left)) + "</span></div>";
    const hero = (sub) => '<div class="sn-hero"><small>CATEGORY</small><h2' + (title.length > 11 ? ' class="long"' : "") + ">" + esc(title) + '</h2><div class="sn-sub">' + sub + "</div></div>";
    const cards = snCards(st.cat, st.seed);
    if (st.phase === "write") {
      const my = st.my || {};
      const locked = !!my.locked;
      const nl = (st.locked || []).length;
      const input = locked
        ? '<div class="sn-tb locked"><span class="ar">' + esc(my.body || "") + "</span></div><div class=\"sn-lk\">&#10003; LOCKED IN &middot; " + nl + " of " + total + " players are done</div>"
        : '<div class="sn-tb"><input id="sn-in" class="ar" dir="rtl" maxlength="30" autocomplete="off" spellcheck="false" placeholder="اكتب كلمة" value="' + esc(S.draft || "") + '"></div>' +
          '<div style="text-align:center;margin-top:16px"><button type="button" class="lf-start sn-lock" id="sn-lock">LOCK IN</button></div>';
      return top + hero("WRITE A WORD") + input + cards;
    }
    if (st.phase === "mark") {
      if (st.host) return top + '<div class="sn-hero sm"><small>CATEGORY</small><h2>' + esc(title) + '</h2><div class="sn-sub">TIME&rsquo;S UP &middot; MARK EACH ANSWER</div></div>' + snRows(st, true) +
        '<div class="sn-foot"><span>Tap &#10003; or &#10007;. Unmarked answers count as wrong after the timer.</span><button type="button" class="lf-start sn-next" id="sn-next">NEXT ROUND &rsaquo;</button></div>';
      return top + hero("THE HOST IS CHECKING THE ANSWERS&hellip;") + (st.my && st.my.body ? '<div class="sn-tb locked"><span class="ar">' + esc(st.my.body) + "</span></div>" : "") + cards;
    }
    return top.replace(/<span class="sn-timer"[^>]*>.*?<\/span>/, '<span class="sn-timer" id="sn-t">' + (st.seconds_left == null ? "" : snMMSS(st.seconds_left)) + "</span>") +
      '<div class="sn-hero sm"><small>CATEGORY</small><h2>' + esc(title) + '</h2><div class="sn-sub">ROUND RESULT &middot; NEXT ROUND STARTS SOON</div></div>' + snRows(st, false);
  }
  function renderSnail() {
    const st = L.st;
    if (!st) return;
    ensurePhotos(st);
    const S = L.sn = L.sn || {};
    const ae = document.activeElement, fid = ae && ae.id, selS = ae && ae.selectionStart;
    card.classList.add("sn-on");
    card.innerHTML = '<div class="lf-flow sn-flow">' + chrome("leave", "Snail", "Snail") +
      '<div class="sn-wrap"><div class="sn-stage">' + snMain(st) + "</div>" + snChatPanel(st) + "</div>" +
      (st.status === "finished" ? snFinal(st) : "") + "</div>";
    bindChrome();
    if (st.status === "finished" && L.winSoundGame !== L.gameId) {
      L.winSoundGame = L.gameId;
      const mx = Math.max.apply(null, snAcc(st).map((p) => p.total)), me = snP(st, st.you);
      const win = me && me.total === mx;
      if (!L.muted) setTimeout(() => { const a = win ? sndWin : sndLose; try { a.currentTime = 0; a.play().catch(() => {}); } catch {} }, 900);
    }
    const again = card.querySelector("#lf-again");
    if (again) again.addEventListener("click", exitFlow);
    const inp = card.querySelector("#sn-in");
    if (inp) {
      inp.addEventListener("input", () => { S.draft = inp.value; });
      inp.addEventListener("keydown", (e) => { if (e.key === "Enter") snLock(); });
      if (fid === "sn-in" || (!fid || fid === "BODY")) { inp.focus(); try { inp.setSelectionRange(selS || inp.value.length, selS || inp.value.length); } catch {} }
    }
    const lk = card.querySelector("#sn-lock");
    if (lk) lk.addEventListener("click", snLock);
    card.querySelectorAll("[data-mark]").forEach((b) => b.addEventListener("click", async () => {
      b.disabled = true;
      snPlay(b.dataset.v === "1" ? "ok" : "no");
      try { await api.snailMark(session.national_id, session.session_token, L.gameId, parseInt(b.dataset.mark, 10), b.dataset.v === "1"); } catch { toast("Couldn't mark. Try again.", 2400); }
      L.sig = ""; refreshState(true);
    }));
    const nx = card.querySelector("#sn-next");
    if (nx) nx.addEventListener("click", async () => {
      nx.disabled = true;
      try { const r = await api.snailPublish(session.national_id, session.session_token, L.gameId); if (r && r.error) toast("Couldn't continue: " + r.error, 2600); } catch { toast("Couldn't continue. Try again.", 2600); }
      L.sig = ""; refreshState(true);
    });
    const cin = card.querySelector("#lf-chat-in");
    if (cin) {
      cin.addEventListener("input", () => { L.draft = cin.value; });
      cin.addEventListener("keydown", (e) => { if (e.key === "Enter") snSend(); });
      if (fid === "lf-chat-in") { cin.focus(); try { cin.setSelectionRange(selS, selS); } catch {} }
    }
    const cgo = card.querySelector("#lf-chat-go");
    if (cgo) cgo.addEventListener("click", snSend);
    const mbox = card.querySelector("#lf-msgs");
    if (mbox) mbox.scrollTop = mbox.scrollHeight;
    snTick();
  }
  async function snLock(auto) {
    const st = L.st, S = L.sn;
    if (!st || st.phase !== "write" || (st.my && st.my.locked) || S.busy) return;
    const inp = card.querySelector("#sn-in");
    const body = ((inp && inp.value) || S.draft || "").trim();
    if (!auto && !body) { toast("Write a word first.", 1800); return; }
    S.busy = true;
    try {
      const r = await api.snailSubmit(session.national_id, session.session_token, L.gameId, body, true);
      if (r && r.error && r.error === "profanity") toast("That word isn't allowed.", 2600);
      else if (r && r.error && r.error !== "banned") toast("Couldn't send: " + r.error, 2400);
      else { S.draft = ""; snPlay("lock"); }
    } catch { toast("Couldn't send. Check your connection.", 3000); }
    S.busy = false;
    L.sig = ""; refreshState(true);
  }
  function snTick() {
    const st = L.st, S = L.sn;
    if (!st || L.kind !== "snail" || L.screen !== "board" || !S) return;
    const el = card.querySelector("#sn-t");
    if (S.dl == null) { if (el) el.textContent = ""; return; }
    const left = Math.max(0, Math.ceil((S.dl - Date.now()) / 1000));
    if (st.phase === "write" && left > 0 && left <= 5 && !(st.my && st.my.locked) && S.tickAt !== left + ":" + st.round) { S.tickAt = left + ":" + st.round; snPlay("tick"); }
    if (el) { el.textContent = snMMSS(left); el.classList.toggle("low", st.phase === "write" && left <= 5); }
    if (st.phase === "write" && left <= 0 && !(st.my && st.my.locked)) {
      const key = st.round + ":" + L.gameId;
      if (S.autoKey !== key) { S.autoKey = key; snLock(true); }
    }
  }
  async function snSend() {
    const inp = card.querySelector("#lf-chat-in");
    if (!inp) return;
    const body = inp.value.replace(SP_EMO_RE, "").trim();
    if (!body) return;
    inp.value = ""; L.draft = "";
    try {
      const r = await api.snailChat(session.national_id, session.session_token, L.gameId, body);
      if (r && r.error) {
        if (r.error === "profanity") {
          const w = { id: "w" + Date.now(), warn: true, body: "Message not sent. Insults are not allowed. One more and you are blocked from the Games Center for 2 hours." };
          L.chat.push(w);
          const box = card.querySelector("#lf-msgs");
          if (box) { const d = document.createElement("div"); d.className = "lf-msg warn"; d.textContent = w.body; const e = box.querySelector(".lf-nomsg"); if (e) e.remove(); box.appendChild(d); box.scrollTop = box.scrollHeight; }
          toast("Insults are not allowed. One more and you are blocked for 2 hours.", 5000);
        } else if (r.error !== "banned") toast("Couldn't send: " + r.error, 2600);
      }
    } catch { toast("Couldn't send. Try again.", 2600); }
    pollFeed();
  }
  /* host picks the round timer, then the game starts */
  function renderSnailTimer() {
    setScreen("timer");
    const joined = ((L.lobby && L.lobby.players) || []).filter((p) => p.status === "accepted").length;
    L.snSecs = L.snSecs || 20;
    card.innerHTML = '<div class="lf-flow sn-flow">' + chrome("home", "Snail", "Snail") +
      '<div class="sn-tcard"><div class="sn-eb">HOST ONLY &middot; ' + joined + ' PLAYERS READY</div><h1>CHOOSE THE ROUND TIMER</h1>' +
      '<p>How long does each player get to write a word? The same timer is used for all 10 rounds.</p>' +
      '<div class="sn-big">' + [15, 20, 30].map((s) => '<button type="button" data-s="' + s + '" class="' + (s === L.snSecs ? "sel" : "") + '">' + s + "<small>SECONDS</small></button>").join("") + "</div>" +
      '<button type="button" class="lf-start" id="sn-go">&#9654; START WITH <span id="sn-gs">' + L.snSecs + "</span> s</button></div></div>";
    bindChrome();
    card.querySelector(".lf-back").dataset.back = "mode";
    card.querySelectorAll(".sn-big button").forEach((b) => b.addEventListener("click", () => {
      L.snSecs = parseInt(b.dataset.s, 10);
      card.querySelectorAll(".sn-big button").forEach((x) => x.classList.toggle("sel", x === b));
      card.querySelector("#sn-gs").textContent = L.snSecs;
    }));
    card.querySelector("#sn-go").addEventListener("click", async (e) => {
      e.target.disabled = true;
      try {
        const r = await api.snailStart(session.national_id, session.session_token, L.gameId, L.snSecs);
        if (r && r.ok) { enterBoard(); return; }
        toast(r && r.error === "need_one" ? "Wait for one friend to accept." : "Couldn't start.", 3200);
      } catch { toast("Couldn't start. Try again.", 3200); }
      e.target.disabled = false;
    });
  }

  /* ---------- Snail slide (page 4) + Skrew card-throw: animations ---------- */
  const SNAIL_HOME = '<div class="lft"><img src="assets/snail/snail.svg" alt="" class="snlogo"><h3>Snail</h3><button class="game-btn" id="game-snail-play" type="button">&#9654; Play</button></div>' +
    '<div class="brd sn-anim"><div class="sn-in"><div class="sn-gr2"></div><div class="sn-gr"></div>' +
    '<svg class="sn-rope" width="1282" height="692"><path id="snrp" d="" fill="none" stroke="#e0b866" stroke-width="4" stroke-linecap="round"/><circle id="snk1" r="4" fill="#c99a45"/><circle id="snk2" r="4" fill="#c99a45"/></svg>' +
    '<div id="snsnail"><img src="assets/snail/snail-only.svg" alt=""></div>' +
    '<div id="snowl"><img src="assets/snail/owl-gold-body.png" alt=""><img id="snwing" src="assets/snail/owl-gold-wing.png" alt=""></div></div></div>' +
    '<div class="gnav"><span class="garrow" data-page="spy">&#8249;</span><span class="gcount">4 / 4</span><span class="garrow dim">&#8250;</span></div>';
  let snAnimId = 0, skTimers = [];
  function snStopAnim() { snAnimId++; skTimers.forEach((t) => { clearInterval(t); clearTimeout(t); }); skTimers = []; }
  function snStartAnim() {
    const el = card.querySelector(".sn-anim");
    if (!el) return;
    const my = ++snAnimId;
    const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), sm = (x) => { x = clamp(x); return x * x * (3 - 2 * x); }, lerp = (a, b, t) => a + (b - a) * t;
    const OW = 190, OH = 215, SW = 120, SH = 103, GROUND = 600, AX = (132 - 40) / 250 * SW, AY = (86 - 55) / 215 * SH, FX = .38 * OW, FY = .93 * OH;
    const seg = (t, a, b) => clamp((t - a) / (b - a));
    const $ = (id) => document.getElementById(id);
    const sn = $("snsnail"), ow = $("snowl"), wing = $("snwing"), rp = $("snrp"), k1 = $("snk1"), k2 = $("snk2");
    const setT = (T) => {
      T = T % 28; const c = Math.floor(T / 14), t = T - 14 * c; const M = (x) => (c ? 1760 - x : x); const base = c ? -1 : 1;
      const face = base * (t >= 12.5 ? lerp(1, -1, sm(seg(t, 12.5, 12.9))) : 1);
      let ox, oy, sx, slack = 0, sway = 0; const ropeLen = 62; const carryA = [880, 230], carryB = [975, 215];
      if (t < 3) { const k = sm(seg(t, 0, 3)); ox = lerp(carryA[0], carryB[0], k); oy = lerp(carryA[1], carryB[1], k) + Math.sin(t * 3) * 8; sway = Math.sin(t * 3.2) * 7; }
      else if (t < 4) { const k = seg(t, 3, 4); ox = lerp(carryB[0], 1010, sm(k)); oy = carryB[1] - sm(k) * 40 + Math.sin(t * 3) * 8; sway = lerp(7, 0, k); slack = k; }
      else if (t < 9) { const k = seg(t, 4, 9); sx = lerp(960, 1135, k); const ph = k * Math.PI * 2 * 0.9; ox = sx - 40 + 90 * Math.cos(ph); oy = lerp(175, 340, sm(k * 3)) + 20 * Math.sin(ph) * sm(k * 3); slack = 1; }
      else if (t < 11) { const k = sm(seg(t, 9, 11)); ox = lerp(1135 - 40 + 90 * Math.cos(Math.PI * 2 * 0.9), 1135 - FX + OW / 2, k); oy = lerp(340 + 20 * Math.sin(Math.PI * 2 * 0.9), GROUND - SH - 8 - FY + OH / 2 - ropeLen * 0.1, k); sx = 1135; slack = 1 - k * 0.6; }
      else if (t < 12.5) { const k = seg(t, 11, 12.5); ox = 1135 - FX + OW / 2; oy = lerp(GROUND - SH - 8 - FY + OH / 2 - ropeLen * 0.1, 330, sm(k)); sx = 1135; slack = 0; }
      else { const k = sm(seg(t, 12.5, 14)); ox = lerp(1135 - FX + OW / 2, carryA[0], k); oy = lerp(330, carryA[1], k); sx = lerp(1135, carryA[0] - OW / 2 + FX, k); slack = 0; sway = Math.sin(t * 3.2) * 7 * k; }
      const fx = ox - OW / 2 + FX, fy = oy - OH / 2 + FY; let topY, attX;
      if (t < 3) { topY = fy + ropeLen; attX = fx; }
      else if (t < 4) { const k = seg(t, 3, 4); const fy0 = carryB[1] - OH / 2 + FY; topY = lerp(fy0 + ropeLen, GROUND - SH + AY, clamp(k * k)); attX = lerp(975 - OW / 2 + FX, 960, sm(k)); }
      else if (t < 9) { attX = sx; topY = GROUND - SH + AY; }
      else if (t < 11) { attX = 1135; topY = GROUND - SH + AY; }
      else if (t < 12.5) { const k = sm(seg(t, 11, 12.5)); attX = 1135; topY = Math.min(GROUND - SH + AY, fy + lerp(8, ropeLen, k)); }
      else { attX = sx; topY = fy + ropeLen; }
      const crawl = t >= 4 && t < 9, bob = crawl ? Math.sin(t * 9) * 2 : 0, sq = crawl ? 1 + Math.sin(t * 9) * 0.03 : 1;
      let rot = sway; if (t >= 3.0 && t < 4) rot = lerp(sway, 0, seg(t, 3.6, 4));
      sn.style.left = (M(attX) - AX) + "px"; sn.style.top = (topY - AY + bob) + "px";
      sn.style.transformOrigin = AX + "px " + AY + "px"; sn.style.transform = "scaleX(" + face + ") rotate(" + rot + "deg) scale(" + sq + "," + (1 / sq) + ")";
      ow.style.left = (M(fx) - FX) + "px"; ow.style.top = (oy - OH / 2) + "px"; ow.style.transformOrigin = FX + "px " + FY + "px"; ow.style.transform = "scaleX(" + face + ")";
      wing.style.transform = "rotate(" + Math.sin(t * 13) * 13 + "deg)";
      const x1 = M(fx), y1 = fy, x2 = M(attX), y2 = topY + bob; const dist = Math.hypot(x2 - x1, y2 - y1);
      const sag = slack > 0 ? Math.max(0, (ropeLen + 260 * slack) - dist) * 0.9 : 0;
      rp.setAttribute("d", "M" + x1 + " " + y1 + " Q" + (x1 + x2) / 2 + " " + ((y1 + y2) / 2 + sag) + " " + x2 + " " + y2);
      [[k1, x1, y1], [k2, x2, y2]].forEach(([e, x, y]) => { e.setAttribute("cx", x); e.setAttribute("cy", y); });
    };
    const t0 = performance.now();
    const frame = (now) => {
      if (my !== snAnimId || !document.body.contains(sn)) return;
      if (!document.hidden) setT((now - t0) / 1000);
      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
  }
  /* Skrew: the six cards fly up with a spin, overshoot, settle in the fan; replays every 10 s */
  function skStartThrow() {
    const fan = card.querySelector(".sk-fan");
    if (!fan) return;
    const my = snAnimId;
    const kids = Array.from(fan.children);
    const rest = kids.map((k) => k.style.transform);
    const play = () => {
      if (my !== snAnimId || !document.body.contains(fan)) return;
      const t0 = performance.now(), n = kids.length;
      const back = (u) => { const c1 = 2.7, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
      const step = (now) => {
        if (my !== snAnimId || !document.body.contains(fan)) return;
        const T = (now - t0) / 1000; let done = true;
        kids.forEach((k, i) => {
          const u = Math.min(1, Math.max(0, (T - i * 0.16) / 1.35));
          if (u < 1) done = false;
          if (u <= 0) { k.style.opacity = "0"; return; }
          const e = back(u), ang = (i - (n - 1) / 2) * 13, ty = Math.abs(i - (n - 1) / 2) * 10, side = i < n / 2 ? -1 : 1;
          k.style.opacity = "1";
          k.style.transform = "translate(" + (side * 70 * (1 - e)) + "px," + ((1 - e) * 620) + "px) rotate(" + (ang + side * 320 * (1 - e)) + "deg) translateY(" + ty + "px)";
        });
        if (done) { kids.forEach((k, i) => { k.style.transform = rest[i]; k.style.opacity = "1"; }); return; }
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    play();
    skTimers.push(setInterval(play, 10000));
  }

  let invites = [];
  function hideInviteBanner() { if (banner && !invites.length) banner.hidden = true; }
  function paintBanner() {
    if (!banner) return;
    // Any page of the site, except while he is already inside a game screen
    if (!invites.length || L.screen !== "home") { banner.hidden = true; return; }
    const inv = invites[0];
    banner.hidden = false;
    if (inv.host_photo) PH[inv.host_student_id] = inv.host_photo;
    banner.innerHTML = avHtml(inv.host_student_id, inv.host_name, "lf-av") + '<span class="txt">&#127922; <b>' + esc(firstName(inv.host_name)) +
      '</b> invites you to a ' + (inv.kind === "snail" ? "" : inv.mode + "-player ") + (inv.kind === "skrew" ? "Skrew" : inv.kind === "spy" ? "Spy" : inv.kind === "snail" ? "Snail" : "Ludo") + ' <i class="cd">' + Math.max(1, Math.ceil((inv._dl - Date.now()) / 1000)) + 's</i></span>' +
      '<button type="button" class="j">Join</button><button type="button" class="d">Decline</button>';
    banner.querySelector(".j").addEventListener("click", () => answerInvite(inv, true));
    banner.querySelector(".d").addEventListener("click", () => answerInvite(inv, false));
  }
  async function answerInvite(inv, accept) {
    try {
      const r = await api.ludoRespond(session.national_id, session.session_token, inv.game_id, accept);
      if (r && r.ok && accept) {
        invites = invites.filter((i) => i.game_id !== inv.game_id);
        banner.hidden = true;
        L.gameId = inv.game_id; L.mode = inv.mode; L.kind = inv.kind === "skrew" ? "skrew" : inv.kind === "spy" ? "spy" : inv.kind === "snail" ? "snail" : "ludo"; L.guest = true; L.st = null;
        if (location.hash !== "#games") location.hash = "#games";
        startMusic();
        subGame();
        renderInvite();
        return;
      }
    } catch {}
    checkInvites();
  }
  setInterval(() => {
    if (!invites.length) return;
    invites = invites.filter((i) => i._dl > Date.now());
    if (!invites.length) { paintBanner(); return; }
    const cd = banner && banner.querySelector(".cd");
    if (cd) cd.textContent = Math.max(1, Math.ceil((invites[0]._dl - Date.now()) / 1000)) + "s";
  }, 1000);
  async function checkInvites() {
    if (!session.session_token) return;
    try {
      const r = await api.ludoMyInvites(session.national_id, session.session_token);
      if (r && !r.error) {
        const prev = {}; invites.forEach((i) => { prev[i.game_id] = i._dl; });
        invites = (r.invites || []).map((i) => { i._dl = prev[i.game_id] || Date.now() + (i.left || 15) * 1000; return i; })
          .filter((i) => i._dl > Date.now());
        paintBanner();
      }
    } catch {}
  }
  if (session.session_token) {
    checkBan();
    checkInvites();
    setInterval(checkInvites, 1500);
    const nowCheck = () => { checkInvites(); if (L.screen === "invite") refreshInvite(); };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) nowCheck(); });
    window.addEventListener("focus", nowCheck);
    window.addEventListener("online", nowCheck);
    try {
      sb.channel("ludo-inv:" + session.national_id)
        .on("postgres_changes", { event: "*", schema: "public", table: "ludo_players", filter: "player_id=eq." + session.national_id }, checkInvites)
        .subscribe();
    } catch {}
  }

  /* ---------- entry ---------- */
  function bindPlay() {
    snStopAnim();
    if (card.querySelector(".sn-anim")) snStartAnim();
    if (card.querySelector(".sk-fan") && L.screen === "home") skStartThrow();
    const btn = document.getElementById("game-ludo-play");
    if (btn) btn.addEventListener("click", () => {
      L.kind = "ludo";
      startMusic();
      renderMode();
    });
    const sbtn = document.getElementById("game-skrew-play");
    if (sbtn) sbtn.addEventListener("click", () => {
      L.kind = "skrew";
      startMusic();
      renderMode();
    });
    const ybtn = document.getElementById("game-spy-play");
    if (ybtn) ybtn.addEventListener("click", () => {
      L.kind = "spy";
      spAc();
      startMusic();
      chooseMode(5);
    });
    const nbtn = document.getElementById("game-snail-play");
    if (nbtn) nbtn.addEventListener("click", () => {
      L.kind = "snail";
      startMusic();
      chooseMode(8);
    });
    card.querySelectorAll(".garrow[data-page]").forEach((a) => a.addEventListener("click", () => {
      snStopAnim();
      L.kind = a.dataset.page === "skrew" ? "skrew" : a.dataset.page === "spy" ? "spy" : a.dataset.page === "snail" ? "snail" : "ludo";
      card.innerHTML = homeHtml();
      bindPlay();
    }));
  }
  bindPlay();
  /* stop the music when the student leaves the Games section */
  window.addEventListener("hashchange", () => {
    paintBanner();
    if (location.hash !== "#games" && L.screen !== "home") exitFlow();
  });

  /* debug/screenshot hook (harmless in production) */
  window.__ludo = {
    mode: renderMode,
    invite: renderInvite,
    board(state) { L.gameId = state.game_id || "shot"; L.st = state; setScreen("board"); renderBoard(); },
    bubble: showBubble, sync: syncAnim,
    demoChat(msgs) { L.chat = msgs; L.chatLoaded = true; L.tab = "chat"; if (L.st) renderBoard(); },
    L,
  };
})();
