/* ============================================================
   NUSC Compass — Phase 1: Authentication
   ------------------------------------------------------------
   BACKEND: accounts and one-time codes live in Supabase
   (see js/supabase.js); the browser calls locked SQL functions.
   EMAIL: sign-up confirmation and password-reset codes are sent
   as REAL emails via EmailJS (see js/email.js).
   Demo account (seeded by the SQL setup): National ID 00000000000000 (placeholder),
   password mahmoud1234#, Gmail mahmoudadel123xx@gmail.com.
   ============================================================ */

"use strict";

/* ---------- Validators ---------- */
const isNationalId = (v) => /^\d{14}$/.test(v.trim());
const isEgyptianMobile = (v) => /^01[0-9]{9}$/.test(v.trim());
const isGmail = (v) => /^[a-zA-Z0-9._%+-]+@gmail\.com$/i.test(v.trim());
const isPassword = (v) => v.length >= 8 && /[A-Za-z]/.test(v) && /\d/.test(v);

function passwordStrength(v) {
  let score = 0;
  if (v.length >= 8) score++;
  if (v.length >= 12) score++;
  if (/[a-z]/.test(v) && /[A-Z]/.test(v)) score++;
  if (/\d/.test(v)) score++;
  if (/[^A-Za-z0-9]/.test(v)) score++;
  return Math.min(score, 4); // 0..4
}

/* ---------- View router ---------- */
const views = ["login", "signup", "confirm", "forgot", "code", "newpass", "success", "locked"];
function show(name) {
  views.forEach((v) => {
    document.getElementById(`view-${v}`).classList.toggle("hidden", v !== name);
  });
  const first = document.querySelector(`#view-${name} input, #view-${name} select`);
  if (first) first.focus();
  if (location.hash !== `#${name}`) history.replaceState(null, "", `#${name}`);
}

document.querySelectorAll("[data-goto]").forEach((el) => {
  el.addEventListener("click", () => show(el.dataset.goto));
});

/* Deep-link for previews/screenshots: #login #signup #forgot ... */
const initial = location.hash.replace("#", "");
if (views.includes(initial) && initial !== "locked") show(initial);

/* ---------- Field error helpers ---------- */
function setError(input, message) {
  const field = input.closest(".field");
  const slot = field.querySelector(`[data-error-for="${input.id}"]`);
  if (message) {
    field.classList.add("invalid");
    if (slot) slot.textContent = message;
  } else {
    field.classList.remove("invalid");
    if (slot) slot.textContent = "";
  }
}
function shakeCard() {
  const card = document.querySelector(".auth-card");
  card.classList.remove("shake");
  void card.offsetWidth;
  card.classList.add("shake");
}

/* clear error as the user types */
document.querySelectorAll("input, select").forEach((el) => {
  el.addEventListener("input", () => setError(el, ""));
});

/* digits-only where needed */
["login-nid", "su-nid", "su-phone", "fp-code", "cf-code"].forEach((id) => {
  const el = document.getElementById(id);
  el.addEventListener("input", () => { el.value = el.value.replace(/\D/g, ""); });
});

/* show/hide password */
document.querySelectorAll(".toggle-pass").forEach((btn) => {
  btn.addEventListener("click", () => {
    const input = document.getElementById(btn.dataset.target);
    const showing = input.type === "text";
    input.type = showing ? "password" : "text";
    btn.setAttribute("aria-label", showing ? "Show password" : "Hide password");
    btn.style.color = showing ? "" : "#1b3355";
  });
});

/* ---------- Shared helpers ---------- */
const genCode = () => String(Math.floor(100000 + Math.random() * 900000));

function setBusy(btn, busy, busyText) {
  if (busy) {
    btn.dataset.label = btn.textContent;
    btn.textContent = busyText;
    btn.disabled = true;
  } else {
    btn.textContent = btn.dataset.label || btn.textContent;
    btn.disabled = false;
  }
}

function codeError(input, result) {
  if (result === "expired") setError(input, "This code expired. Resend a new one.");
  else if (result === "mismatch") setError(input, "That code doesn't match. Check and try again.");
  else setError(input, "No active code. Resend a new one.");
  shakeCard();
}

/* ---------- Sign in ---------- */
document.getElementById("form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("login-nid");
  const pass = document.getElementById("login-password");
  let ok = true;

  if (!isNationalId(id.value)) { setError(id, "National ID is exactly 14 digits."); ok = false; }
  if (!pass.value) { setError(pass, "Enter your password."); ok = false; }
  if (!ok) return shakeCard();

  const btn = e.target.querySelector("button[type=submit]");
  setBusy(btn, true, "Signing in…");
  try {
    const res = await api.signIn(id.value.trim(), pass.value);
    if (res.error === "no_account") {
      setError(id, "No account with this National ID. Create one first.");
      shakeCard();
    } else if (res.error === "locked") {
      showLocked(res.retry_after_minutes || 60);
    } else if (res.error === "wrong_password") {
      const left = res.attempts_left;
      setError(pass, left ? `Wrong password. ${left} attempt${left === 1 ? "" : "s"} left, then a one-hour lock.` : "Wrong password. Try again or reset it.");
      shakeCard();
    } else if (res && res.full_name) {
      sessionStorage.setItem("nusc-session", JSON.stringify(res));
      location.href = "dashboard.html";
    } else {
      setError(pass, "Unexpected response. Try again in a moment.");
      shakeCard();
    }
  } catch {
    setError(pass, "Connection problem. Check your internet and try again.");
    shakeCard();
  } finally {
    setBusy(btn, false);
  }
});

/* ---------- Sign up ---------- */
const strengthFill = document.getElementById("strength-fill");
const strengthLabel = document.getElementById("strength-label");
document.getElementById("su-password").addEventListener("input", (e) => {
  const s = passwordStrength(e.target.value);
  const widths = ["4%", "25%", "50%", "75%", "100%"];
  const colors = ["#d92d20", "#d92d20", "#f79009", "#12805c", "#12805c"];
  const labels = ["Password strength", "Weak", "Fair", "Good", "Strong"];
  strengthFill.style.width = e.target.value ? widths[s] : "0";
  strengthFill.style.background = colors[s];
  strengthLabel.textContent = e.target.value ? labels[s] : labels[0];
});

/* account waiting for its Gmail confirmation code */
let pendingSignup = null;

document.getElementById("form-signup").addEventListener("submit", async (e) => {
  e.preventDefault();
  const name = document.getElementById("su-name");
  const nid = document.getElementById("su-nid");
  const phone = document.getElementById("su-phone");
  const email = document.getElementById("su-email");
  const pass = document.getElementById("su-password");
  const confirm = document.getElementById("su-confirm");
  let ok = true;

  if (name.value.trim().split(/\s+/).length < 2) { setError(name, "Enter your full name (first and last)."); ok = false; }
  if (!isNationalId(nid.value)) { setError(nid, "National ID is exactly 14 digits."); ok = false; }
  if (!isEgyptianMobile(phone.value)) { setError(phone, "Enter a valid Egyptian mobile (11 digits, starts with 01)."); ok = false; }
  if (!isGmail(email.value)) { setError(email, "Enter a valid Gmail address (name@gmail.com)."); ok = false; }
  if (!isPassword(pass.value)) { setError(pass, "At least 8 characters, with letters and numbers."); ok = false; }
  if (confirm.value !== pass.value) { setError(confirm, "Passwords don't match."); ok = false; }
  if (!ok) return shakeCard();

  const account = {
    name: name.value.trim(),
    nationalId: nid.value.trim(), // demo only — hash or verify server-side in production
    phone: phone.value.trim(),
    email: email.value.trim().toLowerCase(),
  };

  const btn = e.target.querySelector("button[type=submit]");
  setBusy(btn, true, "Sending code…");
  try {
    pendingSignup = { account, password: pass.value, code: genCode() };
    const res = await api.signupStart(account, pass.value, pendingSignup.code);
    if (res === "duplicate_national_id") {
      setError(nid, "This National ID already has an account. Sign in instead.");
      return shakeCard();
    }
    if (res === "duplicate_email") {
      setError(email, "This Gmail already has an account. Sign in instead.");
      return shakeCard();
    }
    await sendCodeEmail(account.email, account.name, pendingSignup.code);
    document.getElementById("confirm-email-label").textContent = account.email;
    document.getElementById("cf-code").value = "";
    show("confirm");
  } catch {
    setError(email, "Couldn't send the email. Check your connection and try again.");
    shakeCard();
  } finally {
    setBusy(btn, false);
  }
});

document.getElementById("resend-confirm").addEventListener("click", async () => {
  if (!pendingSignup) return show("signup");
  pendingSignup.code = genCode();
  const btn = document.getElementById("resend-confirm");
  setBusy(btn, true, "Sending…");
  try {
    await api.signupStart(pendingSignup.account, pendingSignup.password, pendingSignup.code);
    await sendCodeEmail(pendingSignup.account.email, pendingSignup.account.name, pendingSignup.code);
  } catch {
    setError(document.getElementById("cf-code"), "Couldn't resend. Try again.");
  } finally {
    setBusy(btn, false);
  }
});

document.getElementById("form-confirm").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = document.getElementById("cf-code");
  if (!pendingSignup) return show("signup");

  const btn = e.target.querySelector("button[type=submit]");
  setBusy(btn, true, "Confirming…");
  try {
    const res = await api.signupConfirm(pendingSignup.account.email, code.value.trim());
    if (res !== "ok") return codeError(code, res);
    pendingSignup = null;
    succeed("Account created", "Your Gmail is confirmed and your account is ready. Sign in with your National ID and password.");
  } catch {
    setError(code, "Connection problem. Try again.");
    shakeCard();
  } finally {
    setBusy(btn, false);
  }
});

/* ---------- Forgot password (real email code) ---------- */
let resetState = { email: null, code: null };

async function issueResetCode(email, btn) {
  const code = genCode();
  const res = await api.resetStart(email, code);
  if (res === "ok") {
    await sendCodeEmail(email, "there", code);
  }
  return res;
}

document.getElementById("form-forgot").addEventListener("submit", async (e) => {
  e.preventDefault();
  const email = document.getElementById("fp-email");
  if (!isGmail(email.value)) {
    setError(email, "Enter a valid Gmail address (name@gmail.com).");
    return shakeCard();
  }

  const btn = e.target.querySelector("button[type=submit]");
  setBusy(btn, true, "Sending…");
  try {
    const res = await issueResetCode(email.value.trim().toLowerCase(), btn);
    if (res === "no_account") {
      setError(email, "No account registered with this Gmail.");
      return shakeCard();
    }
    resetState = { email: email.value.trim().toLowerCase(), code: null };
    document.getElementById("code-target-label").textContent = resetState.email;
    document.getElementById("fp-code").value = "";
    show("code");
  } catch {
    setError(email, "Couldn't send the email. Check your connection and try again.");
    shakeCard();
  } finally {
    setBusy(btn, false);
  }
});

document.getElementById("resend-code").addEventListener("click", async () => {
  if (!resetState.email) return show("forgot");
  const btn = document.getElementById("resend-code");
  setBusy(btn, true, "Sending…");
  try {
    await issueResetCode(resetState.email, btn);
    document.getElementById("fp-code").value = "";
    document.getElementById("fp-code").focus();
  } catch {
    setError(document.getElementById("fp-code"), "Couldn't resend. Try again.");
  } finally {
    setBusy(btn, false);
  }
});

document.getElementById("form-code").addEventListener("submit", async (e) => {
  e.preventDefault();
  const code = document.getElementById("fp-code");
  if (!resetState.email) return show("forgot");

  const btn = e.target.querySelector("button[type=submit]");
  setBusy(btn, true, "Verifying…");
  try {
    const res = await api.resetCheck(resetState.email, code.value.trim());
    if (res !== "ok") return codeError(code, res);
    resetState.code = code.value.trim();
    show("newpass");
  } catch {
    setError(code, "Connection problem. Try again.");
    shakeCard();
  } finally {
    setBusy(btn, false);
  }
});

document.getElementById("form-newpass").addEventListener("submit", async (e) => {
  e.preventDefault();
  const pass = document.getElementById("np-password");
  const confirm = document.getElementById("np-confirm");
  let ok = true;

  if (!isPassword(pass.value)) { setError(pass, "At least 8 characters, with letters and numbers."); ok = false; }
  if (confirm.value !== pass.value) { setError(confirm, "Passwords don't match."); ok = false; }
  if (!ok) return shakeCard();
  if (!resetState.email || !resetState.code) return show("forgot");

  const btn = e.target.querySelector("button[type=submit]");
  setBusy(btn, true, "Saving…");
  try {
    const res = await api.resetConfirm(resetState.email, resetState.code, pass.value);
    if (res !== "ok") {
      codeError(document.getElementById("fp-code"), res);
      show("code");
      return;
    }
    succeed("Password updated", "You can now sign in with your new password.");
  } catch {
    setError(confirm, "Connection problem. Try again.");
    shakeCard();
  } finally {
    setBusy(btn, false);
  }
});

/* ---------- Locked out (live countdown) ---------- */
let lockInterval = null;
function showLocked(minutes) {
  const endAt = Date.now() + minutes * 60000;
  const el = document.getElementById("lock-timer");
  const tick = () => {
    const left = Math.max(0, Math.round((endAt - Date.now()) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0");
    const ss = String(left % 60).padStart(2, "0");
    el.textContent = `${mm}:${ss}`;
    if (left <= 0) {
      clearInterval(lockInterval);
      lockInterval = null;
      show("login");
    }
  };
  if (lockInterval) clearInterval(lockInterval);
  tick();
  lockInterval = setInterval(tick, 1000);
  show("locked");
}

/* ---------- Success ---------- */
function succeed(title, text) {
  document.getElementById("success-title").textContent = title;
  document.getElementById("success-text").textContent = text;
  show("success");
}
