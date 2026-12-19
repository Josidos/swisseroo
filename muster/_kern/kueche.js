// Gewählte Front: Name und Preis nachführen, Offerte vorbelegen
document.addEventListener("variante", e => {
  const k = document.querySelector(`.fronten [data-wert="${e.detail}"]`); if (!k) return;
  // F-001: nur die eigenen Anzeige-Elemente ändern, nie die Knöpfe (die tragen data-preis)
  const name = document.querySelector("[data-summe-name]"), preis = document.querySelector("[data-summe-preis]");
  for (const b of document.querySelectorAll(".ueberblend img")) { if (b.dataset.wert === e.detail) b.removeAttribute("aria-hidden"); else b.setAttribute("aria-hidden", "true"); }
  if (name) name.textContent = k.textContent.trim();
  if (preis) preis.textContent = k.dataset.preis;
  document.getElementById("wahlfront").value = k.textContent.trim();
});
