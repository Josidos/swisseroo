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
    dlg.querySelector(".m2").textContent = d.m2 + " m²"; dlg.querySelector(".pr").textContent = d.pr;
    dlg.querySelector(".eplan").replaceChildren(document.querySelector(`template[data-plan=${d.plan}]`).content.cloneNode(true));
    dlg.querySelector("[data-doku]").hidden = d.st === "verkauft";
    dlg.dataset.nr = nr; dlg.showModal();
  }
  for (const li of liste) li.querySelector("button").addEventListener("click", e => oeffne(li.dataset.nr, e.currentTarget));
  dlg.querySelector("[data-zu]").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  dlg.addEventListener("close", () => { if (von) von.focus({ preventScroll: true }); });
  dlg.querySelector("[data-doku]").addEventListener("click", () => {
    const o = [...wahl.options].find(o => o.text.startsWith(dlg.dataset.nr + " ")); if (o) wahl.value = o.value; dlg.close();
  });
})();
