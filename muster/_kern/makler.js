// Kopfvideo: hoch auf dem Handy, quer auf dem Computer. Formatwahl beim Inserat-Video.
(() => {
  const B = window.M.bilder, V = window.M.video, ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const film = document.querySelector(".kopfvideo video");
  const passend = () => (innerWidth / innerHeight < 0.8 ? V.hoch : V.quer);
  // Taste F Nr. 8: bei Datensparmodus oder langsamem Netz nur das Standbild
  const c = navigator.connection, spar = !!c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""));
  if (spar) { film.removeAttribute("autoplay"); film.preload = "none"; document.querySelector(".pause").hidden = true; }
  else {
    film.src = B + passend();
    if (ruhig) { film.removeAttribute("autoplay"); film.pause(); }
    matchMedia("(max-aspect-ratio:4/5)").addEventListener("change", () => { film.src = B + passend(); if (!ruhig) film.play().catch(() => {}); });
  }
  const spieler = document.querySelector(".spieler"), v = spieler.querySelector("video"), knoepfe = [...document.querySelectorAll("[data-format]")].filter(k => k.tagName === "BUTTON");
  for (const k of knoepfe) k.addEventListener("click", () => {
    for (const j of knoepfe) j.setAttribute("aria-pressed", j === k);
    spieler.dataset.format = k.dataset.format; const lief = !v.paused;
    v.src = B + V[k.dataset.format]; v.poster = B + (k.dataset.format === "hoch" ? "villa-flug-hoch/000.webp" : "villa-flug/000.webp");
    if (lief) v.play().catch(() => {});
  });
})();
// Kopfvideo anhalten und weiter abspielen
(() => {
  const k = document.querySelector(".pause"), v = document.querySelector(".kopfvideo video");
  const zeig = () => { const steht = v.paused; k.textContent = steht ? k.dataset.aus : k.dataset.an; };
  k.addEventListener("click", () => { if (v.paused) v.play().catch(() => {}); else v.pause(); });
  v.addEventListener("play", zeig); v.addEventListener("pause", zeig); zeig();
})();
