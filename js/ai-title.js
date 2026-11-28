/* AI Assistant header: the owl stays in place, flaps her wing, blows the title out of her beak,
   the letters get sucked back in one by one, and she blows it out again. */
(function () {
  const h = document.getElementById("ai-title"); if (!h) return;
  const owl = document.querySelector(".ai-head .ai-hd"); if (!owl) return;
  const text = h.textContent;
  h.textContent = "";
  const L = [...text].map((ch, i) => { const s = document.createElement("span"); s.className = "ai-l"; s.setAttribute("aria-hidden", "true"); s.textContent = ch === " " ? "\u00a0" : ch; s.style.animationDelay = (i * 0.075).toFixed(3) + "s"; h.appendChild(s); return s; });
  function place() {
    const o = owl.getBoundingClientRect(); if (!o.width) return;
    const bx = o.left + o.width * 0.8, by = o.top + o.height * 0.84; /* the beak */
    L.forEach((s) => {
      s.style.setProperty("--dx", "0px"); s.style.setProperty("--dy", "0px");
    });
    L.forEach((s) => {
      const r = s.getBoundingClientRect();
      s.style.setProperty("--dx", (bx - (r.left + r.width / 2)).toFixed(1) + "px");
      s.style.setProperty("--dy", (by - (r.top + r.height / 2)).toFixed(1) + "px");
    });
  }
  const go = () => { if (document.body.getAttribute("data-view") === "ai") { place(); setTimeout(place, 120); } };
  window.addEventListener("hashchange", go); window.addEventListener("resize", go); go();
})();
