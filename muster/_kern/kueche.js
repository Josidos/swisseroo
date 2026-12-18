// Gewählte Front: Name und Preis nachführen, Offerte vorbelegen
document.addEventListener("variante", e => {
  const k = document.querySelector(`.fronten [data-wert="${e.detail}"]`); if (!k) return;
  document.querySelector("[data-name]").textContent = k.textContent.trim();
  document.querySelector("[data-preis]").textContent = k.dataset.preis;
  document.getElementById("wahlfront").value = k.textContent.trim();
});
