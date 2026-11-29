/* ============================================================
   NUSC Compass — Supabase backend (free tier)
   ------------------------------------------------------------
   Real accounts + one-time codes live in Supabase Postgres.
   The two values below are the project's PUBLIC anon key pair,
   designed to ship in front-end code. The tables are locked by
   Row Level Security; everything goes through SQL functions
   (RPC). Passwords travel only over HTTPS and are hashed
   server-side (SHA-256 salted with the student ID).
   ============================================================ */

"use strict";

const SUPABASE_URL = "https://tjigcltlpnqdvxhopxeo.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_5D-GRS3bK2FiYuRx1oSEjw_HW_D6hVp";

const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

/* Thin wrappers over the SQL functions. Each throws on transport
   error and returns the function's text/json result otherwise. */
async function rpc(name, params) {
  const { data, error } = await sb.rpc(name, params);
  if (error) throw new Error(error.message);
  return data;
}

const api = {
  signIn: (nationalId, password) =>
    rpc("sign_in", { p_national_id: nationalId, p_password: password }),
  signupStart: (account, password, code) =>
    rpc("signup_start", {
      p_national_id: account.nationalId,
      p_full_name: account.name,
      p_phone: account.phone,
      p_email: account.email,
      p_password: password,
      p_code: code,
    }),
  signupConfirm: (email, code) => rpc("signup_confirm", { p_email: email, p_code: code }),
  resetStart: (email, code) => rpc("reset_start", { p_email: email, p_code: code }),
  resetCheck: (email, code) => rpc("code_check", { p_email: email, p_purpose: "reset", p_code: code }),
  resetConfirm: (email, code, newPassword) =>
    rpc("reset_confirm", { p_email: email, p_code: code, p_password: newPassword }),
  getPhoto: (nationalId, sessionToken) =>
    rpc("get_photo", { p_national_id: nationalId, p_session_token: sessionToken }),
  setFaculty: (nationalId, sessionToken, faculty) =>
    rpc("set_faculty", { p_national_id: nationalId, p_session_token: sessionToken, p_faculty: faculty }),
  setPhoto: (nationalId, sessionToken, photo) =>
    rpc("set_photo", { p_national_id: nationalId, p_session_token: sessionToken, p_photo: photo }),
  gamesBanStatus: (nationalId, sessionToken) =>
    rpc("games_ban_status", { p_national_id: nationalId, p_session_token: sessionToken }),
  friendLookup: (nationalId, sessionToken, friendStudentId) =>
    rpc("friend_lookup", { p_national_id: nationalId, p_session_token: sessionToken, p_friend_student_id: friendStudentId }),
  friendRequest: (nationalId, sessionToken, friendStudentId) =>
    rpc("friend_request", { p_national_id: nationalId, p_session_token: sessionToken, p_friend_student_id: friendStudentId }),
  friendRespond: (nationalId, sessionToken, friendStudentId, accept) =>
    rpc("friend_respond", { p_national_id: nationalId, p_session_token: sessionToken, p_friend_student_id: friendStudentId, p_accept: accept }),
  friendsList: (nationalId, sessionToken) =>
    rpc("friends_list", { p_national_id: nationalId, p_session_token: sessionToken }),
  friendHeartbeat: (nationalId, sessionToken) =>
    rpc("friend_heartbeat", { p_national_id: nationalId, p_session_token: sessionToken }),
  ludoCreate: (nationalId, sessionToken, mode) =>
    rpc("ludo_create", { p_national_id: nationalId, p_session_token: sessionToken, p_mode: mode }),
  ludoInvite: (nationalId, sessionToken, gameId, friendStudentId) =>
    rpc("ludo_invite", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_friend_student_id: friendStudentId }),
  ludoRespond: (nationalId, sessionToken, gameId, accept) =>
    rpc("ludo_respond", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_accept: accept }),
  ludoLobby: (nationalId, sessionToken) =>
    rpc("ludo_lobby", { p_national_id: nationalId, p_session_token: sessionToken }),
  ludoStart: (nationalId, sessionToken, gameId) =>
    rpc("ludo_start", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  ludoState: (nationalId, sessionToken, gameId) =>
    rpc("ludo_state", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  ludoRoll: (nationalId, sessionToken, gameId) =>
    rpc("ludo_roll", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  ludoMove: (nationalId, sessionToken, gameId, piece) =>
    rpc("ludo_move", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_piece: piece }),
  ludoMyInvites: (nationalId, sessionToken) =>
    rpc("ludo_my_invites", { p_national_id: nationalId, p_session_token: sessionToken }),
  ludoLeave: (nationalId, sessionToken, gameId) =>
    rpc("ludo_leave", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  ludoReact: (nationalId, sessionToken, gameId, emoji) =>
    rpc("ludo_react", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_emoji: emoji }),
  ludoSay: (nationalId, sessionToken, gameId, body) =>
    rpc("ludo_say", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_body: body }),
  ludoFeed: (nationalId, sessionToken, gameId, afterChat, afterReact) =>
    rpc("ludo_feed", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_after_chat: afterChat, p_after_react: afterReact }),
  skrewCreate: (nationalId, sessionToken, mode) =>
    rpc("skrew_create", { p_national_id: nationalId, p_session_token: sessionToken, p_mode: mode }),
  skrewLobby: (nationalId, sessionToken) =>
    rpc("skrew_lobby", { p_national_id: nationalId, p_session_token: sessionToken }),
  skrewStart: (nationalId, sessionToken, gameId) =>
    rpc("skrew_start", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  gamePhotos: (nationalId, sessionToken, gameId, kind) =>
    rpc("game_photos", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_kind: kind }),
  skrewState: (nationalId, sessionToken, gameId) =>
    rpc("skrew_state", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  skrewAct: (nationalId, sessionToken, gameId, action, a, b, c, args) =>
    rpc("skrew_act", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_action: action, p_a: a, p_b: b, p_c: c, p_args: args }),
  skrewLeave: (nationalId, sessionToken, gameId) =>
    rpc("skrew_leave", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  spyCreate: (nationalId, sessionToken) =>
    rpc("spy_create", { p_national_id: nationalId, p_session_token: sessionToken }),
  spyLobby: (nationalId, sessionToken) =>
    rpc("spy_lobby", { p_national_id: nationalId, p_session_token: sessionToken }),
  spyStart: (nationalId, sessionToken, gameId) =>
    rpc("spy_start", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  spyState: (nationalId, sessionToken, gameId) =>
    rpc("spy_state", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  spyWrite: (nationalId, sessionToken, gameId, body) =>
    rpc("spy_write", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_body: body }),
  spyAsk: (nationalId, sessionToken, gameId, body) =>
    rpc("spy_ask", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_body: body }),
  spyAnswer: (nationalId, sessionToken, gameId, body) =>
    rpc("spy_answer", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_body: body }),
  spyCallVote: (nationalId, sessionToken, gameId) =>
    rpc("spy_call_vote", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  spyVote: (nationalId, sessionToken, gameId, target) =>
    rpc("spy_vote", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_target: target }),
  spyGuess: (nationalId, sessionToken, gameId, item) =>
    rpc("spy_guess", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_item: item }),
  spyReady: (nationalId, sessionToken, gameId) =>
    rpc("spy_ready", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  spyLeave: (nationalId, sessionToken, gameId) =>
    rpc("spy_leave", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  snailCreate: (nationalId, sessionToken) =>
    rpc("snail_create", { p_national_id: nationalId, p_session_token: sessionToken }),
  snailLobby: (nationalId, sessionToken) =>
    rpc("snail_lobby", { p_national_id: nationalId, p_session_token: sessionToken }),
  snailInvite: (nationalId, sessionToken, gameId, friendStudentId) =>
    rpc("snail_invite", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_friend_student_id: friendStudentId }),
  snailStart: (nationalId, sessionToken, gameId, secs) =>
    rpc("snail_start", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_secs: secs }),
  snailState: (nationalId, sessionToken, gameId) =>
    rpc("snail_state", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  snailSubmit: (nationalId, sessionToken, gameId, body, lock) =>
    rpc("snail_submit", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_body: body, p_lock: lock }),
  snailMark: (nationalId, sessionToken, gameId, seat, ok) =>
    rpc("snail_mark", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_seat: seat, p_ok: ok }),
  snailPublish: (nationalId, sessionToken, gameId) =>
    rpc("snail_publish", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  snailChat: (nationalId, sessionToken, gameId, body) =>
    rpc("snail_chat", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId, p_body: body }),
  snailLeave: (nationalId, sessionToken, gameId) =>
    rpc("snail_leave", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
  ludoChatList: (nationalId, sessionToken, gameId) =>
    rpc("ludo_chat_list", { p_national_id: nationalId, p_session_token: sessionToken, p_game_id: gameId }),
};

/* accounts used to live in localStorage in the demo build; clean up. */
localStorage.removeItem("campus-portal-accounts");
