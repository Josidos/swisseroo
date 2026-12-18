// Ausstattung wählen (Text im Platzhalter), Lager filtern, Anfrage vorbelegen
(() => {
  const alle = s => [...document.querySelectorAll(s)];
  const teile = alle(".ausstattung fieldset").map(f => [...f.querySelectorAll("button")]);
  const text = () => teile.map(t => t.find(b => b.getAttribute("aria-pressed") === "true").dataset.wert).join(" · ");
  for (const gruppe of teile) for (const b of gruppe) b.addEventListener("click", () => {
    for (const j of gruppe) j.setAttribute("aria-pressed", j === b);
    document.querySelector(".platz .aus").textContent = text(); document.querySelector(".aus2 b").textContent = text();
  });
  document.querySelector("[data-mitaus]").addEventListener("click", () => { document.getElementById("wahlaus").value = text(); });
  const filter = alle(".filter button"), autos = alle(".liste-auto li");
  for (const f of filter) f.addEventListener("click", () => {
    for (const j of filter) j.setAttribute("aria-pressed", j === f);
    for (const a of autos) a.hidden = !!f.dataset.k && a.dataset.k !== f.dataset.k;
  });
  for (const a of alle("[data-fz]")) a.addEventListener("click", () => { document.getElementById("wahlfz").value = a.dataset.fz; });
})();
