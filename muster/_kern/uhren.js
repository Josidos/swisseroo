// Gewähltes Zifferblatt auch im Terminformular vorwählen
document.addEventListener("variante", e => {
  const s = document.getElementById("wahlblatt"), k = document.querySelector(`button[data-variante="${e.detail}"]`);
  if (s && k) s.value = k.textContent.trim();
});
