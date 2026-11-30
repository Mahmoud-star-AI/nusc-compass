/* Virtual Labs hub: shown only to Computers & AI students */
(function () {
  "use strict";
  let s = null;
  try { s = JSON.parse(sessionStorage.getItem("nusc-session") || "null"); } catch (e) {}
  if (!s || !/comput/i.test(s.faculty || "")) return;
  const item = document.getElementById("drawer-labs"); if (item) item.hidden = false;
  const root = document.getElementById("labs-root"); if (!root) return;
  /* safety net: if an older cached dashboard.js routed us to the empty section view, fix it here */
  const fixView = () => { if (location.hash === "#virtual-labs" && document.body.dataset.view !== "labs") document.body.dataset.view = "labs"; };
  window.addEventListener("hashchange", () => setTimeout(fixView, 0)); fixView();
  const FLASK = '<svg viewBox="0 0 64 64" fill="none" stroke="#e8f1f2" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M22 6v16L8 50a4 4 0 0 0 3.6 6h40.8A4 4 0 0 0 56 50L42 22V6"/><path d="M18 6h28"/><path d="M15 40h34"/></svg>';
  const CODE = '<svg viewBox="0 0 64 64" fill="none" stroke="#d9efe9" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="10" width="52" height="44" rx="7"/><path d="M6 21h52"/><path d="M26 31l-7 7 7 7"/><path d="M38 31l7 7-7 7"/><circle cx="13" cy="15.5" r=".8" fill="#d9efe9"/><circle cx="18" cy="15.5" r=".8" fill="#d9efe9"/></svg>';
  const CIRC = '<svg viewBox="0 0 64 64" fill="none" stroke="#d9efe9" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 32h12"/><path d="M18 32l4-9 6 18 6-18 4 9"/><path d="M38 32h8"/><circle cx="52" cy="32" r="6"/><path d="M52 14v12M52 38v12"/></svg>';
  root.innerHTML = '<link rel="stylesheet" href="labs/labs.css?v=1"><div class="vl"><h1>' + FLASK + ' Virtual Labs</h1><div class="lab-grid">' +
    '<a class="lab-card" href="labs/cpp.html?v=3">' + CODE + '<div><b>C++ Compiler</b></div><small>Write, compile and run</small></a>' +
    '<div class="lab-card off">' + CIRC + '<div style="display:flex;align-items:center"><b>Circuit Simulator</b><span class="lab-tag">Soon</span></div><small>Electronics</small></div></div></div>';
})();
