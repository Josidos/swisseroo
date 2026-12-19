// Kopfvideo: hoch auf dem Handy, quer auf dem Computer. Formatwahl beim Inserat-Video.
(() => {
  const B = window.M.bilder, V = window.M.video, ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const film = document.querySelector(".kopfvideo video");
  // K-009: beim Formatwechsel an gleicher Stelle weiterlaufen statt von vorn (Anteil der Länge, falls die Fassungen verschieden lang sind)
  const weiter = (el, datei, spielen) => {
    const anteil = el.duration > 0 && el.currentTime > 0 ? el.currentTime / el.duration : 0;
    el.src = B + datei;
    if (anteil) el.preload = "metadata";   // sonst lädt ein pausiertes Video (preload=none) nichts und die Stelle ginge verloren
    if (anteil) el.addEventListener("loadedmetadata", () => { if (el.duration > 0) el.currentTime = anteil * el.duration; }, { once: true });
    if (spielen) el.play().catch(() => {});
  };
  const passend = () => (innerWidth / innerHeight < 0.8 ? V.hoch : V.quer);
  // Taste F Nr. 8: bei Datensparmodus oder langsamem Netz nur das Standbild
  const c = navigator.connection, spar = !!c && (c.saveData || /(^|-)2g$/.test(c.effectiveType || ""));
  if (spar) { film.removeAttribute("autoplay"); film.preload = "none"; document.querySelector(".pause").hidden = true; }
  else {
    film.src = B + passend();
    if (ruhig) { film.removeAttribute("autoplay"); film.pause(); film.dataset.halt = ""; }
    matchMedia("(max-aspect-ratio:4/5)").addEventListener("change", () => { const lief = !("halt" in film.dataset); film.autoplay = lief; weiter(film, passend(), lief); });   // Merker statt film.paused: in der Ladezeit ist paused noch true, obwohl das Video anlaufen soll
  }
  const spieler = document.querySelector(".spieler"), v = spieler.querySelector("video"), knoepfe = [...document.querySelectorAll("[data-format]")].filter(k => k.tagName === "BUTTON");
  for (const k of knoepfe) k.addEventListener("click", () => {
    for (const j of knoepfe) j.setAttribute("aria-pressed", j === k);
    spieler.dataset.format = k.dataset.format;
    v.poster = B + (k.dataset.format === "hoch" ? "villa-flug-hoch/000.webp" : "villa-flug/000.webp");
    weiter(v, V[k.dataset.format], !v.paused);
  });
})();
// Kopfvideo anhalten und weiter abspielen
(() => {
  const k = document.querySelector(".pause"), v = document.querySelector(".kopfvideo video");
  const zeig = () => { const steht = v.paused; k.textContent = steht ? k.dataset.aus : k.dataset.an; };
  k.addEventListener("click", () => { if (v.paused) { delete v.dataset.halt; v.play().catch(() => {}); } else { v.dataset.halt = ""; v.pause(); } });   // halt: von Hand oder wegen reduzierter Bewegung angehalten
  v.addEventListener("play", zeig); v.addEventListener("pause", zeig); v.addEventListener("emptied", zeig); zeig();   // emptied: neues src hält an ohne pause-Ereignis
})();
