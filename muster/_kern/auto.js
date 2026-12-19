// Ausstattung übernehmen, Lager filtern, Anfrage vorbelegen
(() => {
  const alle = s => [...document.querySelectorAll(s)];
  // M-002: Ausstattung ist fest (nur das Gerechnete), der Knopf übernimmt sie ins Formular
  const mit = document.querySelector("[data-mitaus]"), aus = document.querySelector(".aus2 b");
  if (mit && aus) mit.addEventListener("click", () => { document.getElementById("wahlaus").value = aus.textContent; });
  const filter = alle(".filter button"), autos = alle(".liste-auto li");
  const zaehler = document.querySelector(".zaehler");
  for (const f of filter) f.addEventListener("click", () => {
    let n = 0;
    for (const j of filter) j.setAttribute("aria-pressed", j === f);
    for (const a of autos) { a.hidden = !!f.dataset.k && a.dataset.k !== f.dataset.k; n += !a.hidden; }
    if (zaehler) zaehler.textContent = n ? zaehler.dataset.text.replace("%n", n) : zaehler.dataset.keine;
  });
  for (const a of alle("[data-fz]")) a.addEventListener("click", () => { document.getElementById("wahlfz").value = a.dataset.fz; });
})();
