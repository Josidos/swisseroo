// Wohnungswahl: Filter nach Zimmern, nur freie, Detail mit Grundriss
(() => {
  const D = window.EINHEITEN, liste = [...document.querySelectorAll(".einheiten li")], knoepfe = [...document.querySelectorAll(".filter [data-zi]")];
  const nurfrei = document.getElementById("nurfrei"), zaehler = document.querySelector(".zaehler"), keine = document.querySelector(".keine");
  let zi = "";
  function filtern() {
    let n = 0;
    for (const li of liste) { const an = (!zi || li.dataset.zi === zi) && (!nurfrei.checked || li.dataset.st === "frei"); li.hidden = !an; n += an; }
    zaehler.textContent = zaehler.dataset.text.replace("%n", n); keine.hidden = n > 0;
  }
  for (const k of knoepfe) k.addEventListener("click", () => { zi = k.dataset.zi; for (const j of knoepfe) j.setAttribute("aria-pressed", j === k); filtern(); });
  nurfrei.addEventListener("change", filtern); filtern();

  const dlg = document.getElementById("einheit"), wahl = document.getElementById("wahlwohnung");
  let von = null;
  function oeffne(nr, knopf) {
    const d = D[nr]; von = knopf;
    dlg.querySelector("h2").textContent = document.querySelector(".einheitkopf span").textContent + " " + nr;
    dlg.querySelector(".eunter").textContent = knopf.querySelector(".zi").textContent + " · " + knopf.querySelector(".g").textContent;
    const st = dlg.querySelector(".ekopf .st"); st.className = "st " + d.st; st.textContent = d.st_t;
    dlg.querySelector(".m2").textContent = d.m2 + "\u00a0m²"; dlg.querySelector(".pr").textContent = d.pr;
    dlg.querySelector(".eplan").replaceChildren(document.querySelector(`template[data-plan=${d.plan}]`).content.cloneNode(true));
    dlg.querySelector("[data-doku]").hidden = d.st === "verkauft";
    dlg.dataset.nr = nr; dlg.showModal();
  }
  for (const li of liste) li.querySelector("button").addEventListener("click", e => oeffne(li.dataset.nr, e.currentTarget));
  // Schliessen mit kurzem Ausblenden (Knopf, Escape, Klick daneben); ein zweiter Auslöser während des Ausblendens schliesst sofort
  let geht = false;
  const fertig = () => { geht = false; dlg.classList.remove("geht"); if (dlg.open) dlg.close(); };
  function zumachen() {
    if (!dlg.open) return;
    if (geht || matchMedia("(prefers-reduced-motion:reduce)").matches) return fertig();
    geht = true; dlg.classList.add("geht");
    dlg.addEventListener("animationend", e => { if (e.target === dlg) fertig(); }, { once: true });
    setTimeout(() => { if (geht) fertig(); }, 400);
  }
  dlg.addEventListener("cancel", e => { e.preventDefault(); zumachen(); });
  dlg.querySelector("[data-zu]").addEventListener("click", zumachen);
  // nur echter Klick neben das Panel schliesst (nicht der Innenrand)
  dlg.addEventListener("click", e => { if (e.target !== dlg) return; const r = dlg.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) zumachen(); });
  // Nach «Dokumentation anfragen» liegt das Feld weit unten: dorthin scrollen (scroll-padding hält es frei von der Musterleiste)
  dlg.addEventListener("close", () => { if (!von) return; if (von === wahl) { von.focus({ preventScroll: true }); von.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" }); } else von.focus({ preventScroll: true }); });
  dlg.querySelector("[data-doku]").addEventListener("click", () => {
    const o = [...wahl.options].find(o => o.text.startsWith(dlg.dataset.nr + " ")); if (o) wahl.value = o.value; von = wahl; zumachen();
  });
})();
