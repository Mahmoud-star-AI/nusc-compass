/* ============================================================
   NUSC Compass — Phase 2: Dashboard logic
   Reads the session saved at sign-in (sessionStorage), fills the
   top bar and My Info with the student's real data only, routes
   the drawer sections, and signs out.
   ============================================================ */

"use strict";

/* ---------- Session guard ---------- */
const session = (() => {
  try { return JSON.parse(sessionStorage.getItem("nusc-session") || "null"); }
  catch { return null; }
})();
if (!session || !session.full_name) {
  location.replace("index.html");
}

/* ---------- Fill real data ---------- */
const initials = (session.full_name || "")
  .trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "·";
const orDash = (v) => (v && String(v).trim()) || "—";

/* avatars show the saved photo when there is one, initials otherwise */
function paintAvatars() {
  ["tb-avatar", "mi-avatar"].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (session.photo_url) {
      el.innerHTML = "";
      const img = document.createElement("img");
      img.src = session.photo_url;
      img.alt = "Profile photo";
      el.appendChild(img);
    } else {
      el.textContent = initials;
    }
  });
}

function paintProfile() {
  document.getElementById("tb-name").textContent = orDash(session.full_name);
  document.getElementById("tb-student-id").textContent = orDash(session.student_id);
  document.getElementById("mi-name").textContent = orDash(session.full_name);
  document.getElementById("mi-student-id").textContent = orDash(session.student_id);
  document.getElementById("mi-faculty").textContent = orDash(session.faculty);
  document.getElementById("mi-email").textContent = orDash(session.email);
  document.getElementById("mi-phone").textContent = orDash(session.phone);
  document.getElementById("mi-nid").textContent = orDash(session.national_id);
  paintAvatars();
}
function saveSession() { sessionStorage.setItem("nusc-session", JSON.stringify(session)); }
paintProfile();

/* ---------- Section titles ---------- */
const SECTIONS = {
  "myinfo": "My Info",
  "results": "Results",
  "registration": "Academic Registration",
  "schedules": "Schedules",
  "fees": "Fees",
  "appeals": "Appeals",
  "surveys": "Surveys",
  "email": "University Email",
  "warnings": "Academic Warnings",
  "courses": "Courses",
  "study-spots": "Study Spots",
  "academic-help": "Academic Help",
  "virtual-labs": "Virtual Labs",
  "ai-assistant": "Athena",
  "announcements": "Announcements",
  "services": "Services & Requests",
  "map": "Campus Map",
  "accessibility": "Accessibility",
  "transport": "Transport",
  "food": "Food & Cafeterias",
  "activities": "Activities & Clubs",
  "lost-found": "Lost & Found",
  "community": "Student Community",
  "internships": "Internships & Jobs",
  "teams": "Project Teams",
  "complaints": "Complaints & Suggestions",
  "games": "Games Center",
  "community": "Student Community",
};

/* ---------- Router ---------- */
function route() {
  const slug = location.hash.replace("#", "") || "home";
  if (slug === "home") {
    document.body.dataset.view = "home";
  } else if (slug === "myinfo") {
    document.body.dataset.view = "myinfo";
  } else if (slug === "games") {
    document.body.dataset.view = "games";
  } else if (slug === "community") {
    document.body.dataset.view = "community";
  } else if (slug === "map") {
    document.body.dataset.view = "map";
  } else if (slug === "lost-found") {
    document.body.dataset.view = "lf";
  } else if (slug === "virtual-labs") {
    /* Virtual Labs: Computers & AI students only */
    if (/comput/i.test(session.faculty || "")) { document.body.dataset.view = "labs"; }
    else { location.hash = "#home"; return; }
  } else if (slug === "ai-assistant") {
    document.body.dataset.view = "ai";
  } else {
    document.body.dataset.view = "section";
    document.getElementById("section-title").textContent = SECTIONS[slug] || "Section";
  }
  document.querySelectorAll(".drawer-item").forEach((el) => {
    el.classList.toggle("active", el.dataset.section === slug);
  });
  closeMenu();
}
window.addEventListener("hashchange", route);
route();

/* ---------- Games: friends rail (Supabase v11) ---------- */
/* the Ludo Play button is wired in js/ludo.js (v12) */

const AV_COLORS = ["#ff9d94", "#8fdd9f", "#ffd97a", "#9db8ff", "#c9a8ff", "#8fd3d9"];
const avColor = (sid) => AV_COLORS[(parseInt(sid, 10) || 0) % AV_COLORS.length];
const initialsOf = (name) => (name || "").trim().split(/\s+/).slice(0, 2)
  .map((w) => w[0] || "").join("").toUpperCase() || "?";
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g,
  (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));

window.NUSC_PH = window.NUSC_PH || {};
function avInner(f) { return f.photo_url ? '<img src="' + esc(f.photo_url) + '" alt="">' : esc(initialsOf(f.full_name)); }
const friendsListEl = document.getElementById("friends-list");
const friendsEmptyEl = document.getElementById("friends-empty");
const friendsOnlineEl = document.getElementById("friends-online");
const requestsListEl = document.getElementById("requests-list");
const requestsEmptyEl = document.getElementById("requests-empty");
const friendInput = document.getElementById("friend-id-input");
const friendAddBtn = document.getElementById("friend-add");

function friendRow(f, dot) {
  return '<div class="friend"><div class="av" style="background:' + avColor(f.student_id) + '">' +
    avInner(f) + '</div><div><div class="nm">' + esc(f.full_name) +
    '</div><div class="id">' + esc(f.student_id) + '</div></div>' +
    (dot ? '<div class="dot ' + (f.in_game ? "gm" : f.online ? "on" : "off") + '"' + (f.in_game ? ' title="In a game"' : "") + '></div>' : "") + '</div>';
}

function renderFriends(data) {
  [].concat(data.friends || [], data.incoming || [], data.outgoing || []).forEach((f) => { if (f.photo_url) window.NUSC_PH[f.student_id] = f.photo_url; });
  const friends = data.friends || [];
  const incoming = data.incoming || [];
  const outgoing = data.outgoing || [];
  const online = friends.filter((f) => f.online).length;

  friendsListEl.innerHTML = friends.map((f) => friendRow(f, true)).join("");
  friendsEmptyEl.style.display = friends.length ? "none" : "";
  friendsOnlineEl.hidden = !friends.length;
  if (friends.length) friendsOnlineEl.innerHTML = "&#9632; ONLINE NOW - " + online;

  let rq = "";
  incoming.forEach((f) => {
    rq += '<div class="req"><div class="row"><div class="av" style="background:' + avColor(f.student_id) + '">' +
      avInner(f) + '</div><div><div class="nm">' + esc(f.full_name) +
      '</div><div class="id">' + esc(f.student_id) + '</div></div></div>' +
      '<div class="act"><button class="ok" data-accept="' + esc(f.student_id) + '">Accept</button>' +
      '<button class="no" data-decline="' + esc(f.student_id) + '">Decline</button></div></div>';
  });
  outgoing.forEach((f) => {
    rq += '<div class="friend sent"><div class="av" style="background:' + avColor(f.student_id) + '">' +
      avInner(f) + '</div><div><div class="nm">' + esc(f.full_name) +
      '</div><div class="id">' + esc(f.student_id) + '</div></div><div class="tag">Sent</div></div>';
  });
  requestsListEl.innerHTML = rq;
  requestsEmptyEl.style.display = (incoming.length || outgoing.length) ? "none" : "";
}

async function loadFriends() {
  if (!session.session_token) return;
  try {
    const r = await api.friendsList(session.national_id, session.session_token);
    if (r && !r.error) renderFriends(r);
  } catch { /* SQL not run yet or offline: keep the empty state */ }
}

requestsListEl.addEventListener("click", async (e) => {
  const sid = e.target.dataset.accept || e.target.dataset.decline;
  if (!sid) return;
  const accept = !!e.target.dataset.accept;
  e.target.closest(".req").style.opacity = ".5";
  try {
    const r = await api.friendRespond(session.national_id, session.session_token, sid, accept);
    if (r && r.ok) {
      toast(accept ? "Friend added." : "Request declined.", 2600, true);
    } else {
      toast("Couldn't answer that request. Try again.", 4000);
    }
  } catch {
    toast("Couldn't answer that request. Try again.", 4000);
  }
  loadFriends();
});

const friendResultEl = document.getElementById("friend-result");
function hideFriendResult() { friendResultEl.hidden = true; friendResultEl.innerHTML = ""; }
friendInput.addEventListener("input", hideFriendResult);

async function searchFriend() {
  const sid = friendInput.value.trim();
  hideFriendResult();
  if (!/^\d{8}$/.test(sid)) {
    toast("Enter the 8-digit Student ID.", 3000, true);
    return;
  }
  if (!session.session_token) {
    toast("Sign out and back in once, then add friends.");
    return;
  }
  friendAddBtn.disabled = true;
  try {
    const r = await api.friendLookup(session.national_id, session.session_token, sid);
    if (r && r.found) {
      const labels = { friends: "Already friends", pending_out: "Request sent", pending_in: "Sent you a request (see Requests)", self: "That's you" };
      const rel = r.relation || "none";
      friendResultEl.innerHTML = '<div class="fres"><div class="av" style="background:' + avColor(r.student_id) + '">' +
        esc(initialsOf(r.full_name)) + '</div><div class="who"><div class="nm">' + esc(r.full_name) + '</div><div class="id">' +
        esc(r.student_id) + '</div>' + (rel !== "none" ? '<div class="st">' + esc(labels[rel] || "") + '</div>' : "") + '</div>' +
        (rel === "none" ? '<button type="button" class="fadd" aria-label="Send friend request">+</button><button type="button" class="fno" aria-label="Not now">&#10005;</button>' : "") + '</div>';
      friendResultEl.hidden = false;
      const add = friendResultEl.querySelector(".fadd");
      const no = friendResultEl.querySelector(".fno");
      if (add) add.addEventListener("click", () => sendFriendRequest(sid, add));
      if (no) no.addEventListener("click", () => { hideFriendResult(); friendInput.value = ""; });
    } else if (r && r.error === "not_found") {
      toast("No student with that ID.", 3000);
    } else {
      toast("Couldn't search. Try again.", 3000);
    }
  } catch {
    toast("Couldn't search. Check your connection.", 4000);
  }
  friendAddBtn.disabled = false;
}

async function sendFriendRequest(sid, btn) {
  btn.disabled = true;
  try {
    const r = await api.friendRequest(session.national_id, session.session_token, sid);
    if (r && r.ok) {
      friendInput.value = "";
      hideFriendResult();
      toast("Friend request sent.", 2600, true);
      loadFriends();
      return;
    } else if (r && r.error === "not_found") {
      toast("No student with that ID.", 3000);
    } else if (r && r.error === "self") {
      toast("That's your own Student ID.", 3000);
    } else if (r && r.error === "already") {
      toast("Already friends, or a request is pending.", 3000);
    } else {
      toast("Couldn't send the request. Try again.", 4000);
    }
  } catch {
    toast("Couldn't send the request. Check your connection.", 4000);
  }
  btn.disabled = false;
}
friendAddBtn.addEventListener("click", searchFriend);
friendInput.addEventListener("keydown", (e) => { if (e.key === "Enter") searchFriend(); });

loadFriends();
let friendsBusy = 0;
const loadFriendsNow = async () => { if (document.hidden || (friendsBusy && Date.now() - friendsBusy < 4000)) return; friendsBusy = Date.now(); try { await loadFriends(); } finally { friendsBusy = 0; } };
setInterval(loadFriendsNow, 2000);
document.addEventListener("visibilitychange", () => { if (!document.hidden) loadFriendsNow(); });
window.addEventListener("focus", loadFriendsNow);
if (session.session_token) {
  const beat = () => api.friendHeartbeat(session.national_id, session.session_token).catch(() => {});
  beat();
  setInterval(beat, 10000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) beat(); });
  window.addEventListener("focus", beat);
  /* tab closed or page left: mark offline right away (works while the page unloads) */
  const goOffline = () => {
    try {
      fetch(SUPABASE_URL + "/rest/v1/rpc/friend_offline", {
        method: "POST", keepalive: true,
        headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON_KEY, Authorization: "Bearer " + SUPABASE_ANON_KEY },
        body: JSON.stringify({ p_national_id: session.national_id, p_session_token: session.session_token }),
      });
    } catch {}
  };
  window.addEventListener("pagehide", goOffline);
  window.addEventListener("pageshow", beat);
  window.addEventListener("online", beat);
  window.__goOffline = goOffline;
}

/* home when clicking the emblem or wordmark */
document.querySelector(".tb-emblem").addEventListener("click", () => { location.hash = "#home"; });
document.querySelector(".tb-title").addEventListener("click", () => { location.hash = "#home"; });

/* ---------- Drawer ---------- */
function closeMenu() { document.body.classList.remove("menu-open"); }
document.getElementById("hamburger").addEventListener("click", () => {
  document.body.classList.toggle("menu-open");
});
document.getElementById("scrim").addEventListener("click", closeMenu);
document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });

/* ---------- Sign out ---------- */
document.getElementById("signout").addEventListener("click", () => {
  sessionStorage.removeItem("nusc-session");
  location.replace("index.html");
});

/* ---------- Toast ---------- */
let toastTimer = null;
function toast(msg, ms, plain) {
  const el = document.getElementById("toast");
  el.classList.toggle("plain", !!plain);
  el.textContent = msg;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms || 2600);
}

/* ---------- Change photo (real upload) ---------- */
const photoInput = document.createElement("input");
photoInput.type = "file";
photoInput.accept = "image/*";
photoInput.hidden = true;
document.body.appendChild(photoInput);

/* ---------- Crop step: drag + zoom inside a circle, then save ---------- */
const VIEW = 280;            /* on-screen circle size (px) */
const cropEl = document.createElement("div");
cropEl.className = "crop-overlay";
cropEl.hidden = true;
cropEl.innerHTML =
  '<div class="crop-card" role="dialog" aria-label="Adjust photo">' +
  '<h3>Adjust your photo</h3>' +
  '<p>Drag to move, use the slider to zoom.</p>' +
  '<div class="crop-view" id="crop-view"><img id="crop-img" alt="" draggable="false" /></div>' +
  '<input type="range" id="crop-zoom" min="1" max="4" step="0.01" value="1" aria-label="Zoom" />' +
  '<div class="crop-actions">' +
  '<button type="button" class="crop-btn ghost" id="crop-cancel">Cancel</button>' +
  '<button type="button" class="crop-btn" id="crop-save">Save photo</button>' +
  '</div></div>';
document.body.appendChild(cropEl);

const cropView = cropEl.querySelector("#crop-view");
const cropImg = cropEl.querySelector("#crop-img");
const cropZoom = cropEl.querySelector("#crop-zoom");
const crop = { w: 0, h: 0, base: 1, scale: 1, x: 0, y: 0 };

function clampCrop() {
  const dw = crop.w * crop.base * crop.scale;
  const dh = crop.h * crop.base * crop.scale;
  crop.x = Math.min(0, Math.max(VIEW - dw, crop.x));
  crop.y = Math.min(0, Math.max(VIEW - dh, crop.y));
}
function paintCrop() {
  clampCrop();
  const k = crop.base * crop.scale;
  cropImg.style.width = crop.w * k + "px";
  cropImg.style.height = crop.h * k + "px";
  cropImg.style.transform = "translate(" + crop.x + "px," + crop.y + "px)";
}
function setZoom(newScale) {
  /* zoom around the centre of the circle */
  const old = crop.base * crop.scale;
  const cx = (VIEW / 2 - crop.x) / old;
  const cy = (VIEW / 2 - crop.y) / old;
  crop.scale = newScale;
  const k = crop.base * crop.scale;
  crop.x = VIEW / 2 - cx * k;
  crop.y = VIEW / 2 - cy * k;
  paintCrop();
}
cropZoom.addEventListener("input", () => setZoom(parseFloat(cropZoom.value)));

let drag = null;
cropView.addEventListener("pointerdown", (e) => {
  drag = { px: e.clientX, py: e.clientY, x: crop.x, y: crop.y };
  cropView.setPointerCapture(e.pointerId);
});
cropView.addEventListener("pointermove", (e) => {
  if (!drag) return;
  crop.x = drag.x + (e.clientX - drag.px);
  crop.y = drag.y + (e.clientY - drag.py);
  paintCrop();
});
["pointerup", "pointercancel"].forEach((ev) =>
  cropView.addEventListener(ev, () => { drag = null; }));
cropView.addEventListener("wheel", (e) => {
  e.preventDefault();
  const v = Math.min(4, Math.max(1, crop.scale * (e.deltaY < 0 ? 1.08 : 0.92)));
  cropZoom.value = v;
  setZoom(v);
}, { passive: false });

function openCropper(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onerror = () => resolve(null);
    reader.onload = () => {
      cropImg.onload = () => {
        crop.w = cropImg.naturalWidth;
        crop.h = cropImg.naturalHeight;
        crop.base = VIEW / Math.min(crop.w, crop.h);   /* fills the circle */
        crop.scale = 1;
        crop.x = (VIEW - crop.w * crop.base) / 2;
        crop.y = (VIEW - crop.h * crop.base) / 2;
        cropZoom.value = 1;
        paintCrop();
        cropEl.hidden = false;
      };
      cropImg.onerror = () => resolve(null);
      cropImg.src = reader.result;
    };
    reader.readAsDataURL(file);
    const done = (val) => { cropEl.hidden = true; resolve(val); };
    cropEl.querySelector("#crop-cancel").onclick = () => done(null);
    cropEl.querySelector("#crop-save").onclick = () => {
      const k = crop.base * crop.scale;
      const sx = -crop.x / k, sy = -crop.y / k, sw = VIEW / k;
      const canvas = document.createElement("canvas");
      canvas.width = 256;
      canvas.height = 256;
      canvas.getContext("2d").drawImage(cropImg, sx, sy, sw, sw, 0, 0, 256, 256);
      done(canvas.toDataURL("image/jpeg", 0.82));
    };
  });
}

document.getElementById("change-photo").addEventListener("click", () => {
  if (!session.session_token) {
    toast("Sign out and back in once, then change your photo.");
    return;
  }
  photoInput.click();
});

photoInput.addEventListener("change", async () => {
  const file = photoInput.files && photoInput.files[0];
  photoInput.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    toast("Pick an image file.");
    return;
  }
  const dataUrl = await openCropper(file);
  if (!dataUrl) return;
  /* show the new photo right away, save in the background */
  const previous = session.photo_url;
  session.photo_url = dataUrl;
  paintAvatars();
  const circles = ["tb-avatar", "mi-avatar"].map((id) => document.getElementById(id));
  circles.forEach((c) => c.classList.add("saving"));
  toast("Saving photo...", 60000);
  try {
    const res = await api.setPhoto(session.national_id, session.session_token, dataUrl);
    if (res === "ok") {
      sessionStorage.setItem("nusc-session", JSON.stringify(session));
      toast("Photo saved.");
    } else {
      session.photo_url = previous;
      paintAvatars();
      toast(res === "no_session"
        ? "Your account was signed in somewhere else. Sign out, sign in again, then retry."
        : "Couldn't save the photo. Try again.", 6000);
    }
  } catch {
    session.photo_url = previous;
    paintAvatars();
    toast("Couldn't save the photo. Check your connection and try again.", 6000);
  }
  circles.forEach((c) => c.classList.remove("saving"));
});

/* ---------- One-time faculty choice (locked on the server) ---------- */
const FACULTIES = [
  "Computers & Artificial Intelligence", "Science", "Sports Science", "Pharmacy",
  "Business Administration", "Veterinary Medicine", "Tourism & Hotels",
];
let facultyEl = null;
function closeFacultyGate() {
  document.body.classList.add("hero-go");
  if (facultyEl) { facultyEl.remove(); facultyEl = null; }
  document.body.classList.remove("gated");
}
function openFacultyGate() {
  if (facultyEl) return;
  document.body.classList.add("gated");
  facultyEl = document.createElement("div");
  facultyEl.className = "faculty-page";
  const hasToken = !!session.session_token;
  facultyEl.innerHTML =
    '<div class="fp-top"><img src="assets/emblem.png" alt="" /><b>NUSC Compass</b></div>' +
    '<div class="fp-wrap" role="dialog" aria-label="Select your faculty">' +
    '<h1>Select your faculty</h1>' +
    '<p class="fp-sub">You choose this once, when you first sign in. It cannot be changed afterwards.</p>' +
    '<div class="faculty-list" role="radiogroup"></div>' +
    '<p class="faculty-err" id="faculty-err" hidden></p>' +
    (hasToken
      ? '<button class="fp-btn" id="faculty-ok" disabled>Continue</button>'
      : '<button class="fp-btn" id="faculty-out">Sign in again to continue</button>') +
    '</div>';
  document.body.appendChild(facultyEl);
  if (!hasToken) {
    facultyEl.querySelector("#faculty-out").addEventListener("click", () => {
      sessionStorage.removeItem("nusc-session"); location.replace("index.html");
    });
    return;
  }
  const list = facultyEl.querySelector(".faculty-list");
  const ok = facultyEl.querySelector("#faculty-ok");
  const err = facultyEl.querySelector("#faculty-err");
  let chosen = null;
  FACULTIES.forEach((name) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "faculty-opt"; b.setAttribute("role", "radio");
    b.setAttribute("aria-checked", "false");
    b.innerHTML = "<i></i><span></span>"; b.lastChild.textContent = name;
    b.addEventListener("click", () => {
      chosen = name; ok.disabled = false;
      list.querySelectorAll(".faculty-opt").forEach((x) => x.setAttribute("aria-checked", String(x === b)));
    });
    list.appendChild(b);
  });
  ok.addEventListener("click", async () => {
    if (!chosen) return;
    ok.disabled = true; ok.textContent = "Saving...";
    err.hidden = true;
    try {
      const r = await api.setFaculty(session.national_id, session.session_token, chosen);
      if (r && r.faculty) {
        session.faculty = r.faculty; saveSession(); paintProfile(); closeFacultyGate();
        toast(r.error === "locked" ? "Your faculty was already set." : "Faculty saved.", 2600, true);
        return;
      }
      err.textContent = r && r.error === "no_session"
        ? "You signed in somewhere else. Sign out and sign in again."
        : "Couldn't save your faculty. Try again.";
    } catch {
      err.textContent = "Couldn't save. Check your connection and try again.";
    }
    err.hidden = false; ok.disabled = false; ok.textContent = "Continue";
  });
}
if (!session.faculty) openFacultyGate();
else document.body.classList.add("hero-go");

/* ---------- Pull the latest profile (photo, student ID, faculty) ---------- */
(async () => {
  if (!session.session_token) return;
  try {
    const r = await api.getPhoto(session.national_id, session.session_token);
    if (!r || r.error) return;
    let changed = false;
    ["photo_url", "student_id", "faculty"].forEach((k) => {
      if (Object.prototype.hasOwnProperty.call(r, k) && r[k] !== session[k]) { session[k] = r[k]; changed = true; }
    });
    if (changed) { saveSession(); paintProfile(); }
    if (session.faculty) closeFacultyGate();
  } catch { /* offline: keep what we have */ }
})();
