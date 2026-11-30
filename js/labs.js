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
  const FLASK = '<svg viewBox="0 1 24 24" fill="none" stroke="#e8f1f2" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.6 2.6L5.6 5.4l3 2.8M15.4 2.6l3 2.8-3 2.8M13.1 2.4l-2.2 6"/><path d="M8.6 8.2v2.3L4.6 18.2A2 2 0 0 0 6.3 21h3.5M15 21h2.7a2 2 0 0 0 1.7-2.8l-4-7.7V8.2"/><path d="M9.8 18.8v4.4l3.8-2.2z" fill="#e8f1f2" stroke-width="1.4"/><path d="M14.6 18.8v4.4" stroke-width="1.8"/></svg>';
  const CODE = '<svg viewBox="0 0 64 64" fill="none" stroke="#d9efe9" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="6" y="10" width="52" height="44" rx="7"/><path d="M6 21h52"/><path d="M26 31l-7 7 7 7"/><path d="M38 31l7 7-7 7"/><circle cx="13" cy="15.5" r=".8" fill="#d9efe9"/><circle cx="18" cy="15.5" r=".8" fill="#d9efe9"/></svg>';
  const CIRC = '<svg viewBox="0 0 64 64" fill="none" stroke="#d9efe9" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 32h12"/><path d="M18 32l4-9 6 18 6-18 4 9"/><path d="M38 32h8"/><circle cx="52" cy="32" r="6"/><path d="M52 14v12M52 38v12"/></svg>';
  const tb = () => { const t = document.querySelector(".topbar"); if (t) root.style.setProperty("--tb", t.offsetHeight + "px"); };
  tb(); window.addEventListener("resize", tb);
  root.innerHTML = '<link rel="stylesheet" href="labs/labs.css?v=7"><div class="hub">' +
    '<a class="hub-p hub-a" href="labs/cpp.html?v=4" aria-label="C++ Compiler"><div class="hub-in">' + CODE + '<h2>C++ Compiler</h2></div></a>' +
    '<a class="hub-p hub-b" href="labs/circuit.html?v=3" aria-label="Circuit Simulator"><div class="hub-in">' + CIRC + '<h2>Circuit Simulator</h2></div></a></div>';
})();
