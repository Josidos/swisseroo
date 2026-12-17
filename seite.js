(() => {
  const BILDER = document.currentScript.dataset.wurzel + "bilder/";
  const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const $ = s => document.querySelector(s);

  // Bildserie: lädt zuerst grob, dann fein. bei(i) liefert das nächste schon geladene Bild.
  function serie(ordner, n) {
    const bild = Array(n).fill(null);
    let gestartet = false;
    return {
      n,
      start(fertig) {
        if (gestartet) return;
        gestartet = true;
        const folge = [0, n - 1];
        for (const s of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += s) if (!folge.includes(i)) folge.push(i);
        // auf dem Handy und bei Datensparen nur jedes zweite Bild
        const sparen = innerWidth < 700 || (navigator.connection && navigator.connection.saveData);
        const liste = sparen ? folge.filter(i => i % 2 === 0 || i === n - 1) : folge;
        let k = 0, erst = true;
        const hol = () => {
          if (k >= liste.length) return;
          const i = liste[k++], m = new Image();
          // Bild 0 lädt allein, erst danach sechs Bilder gleichzeitig
          const weiter = () => { if (erst) { erst = false; for (let j = 0; j < 6; j++) hol(); } else hol(); };
          const ok = () => { bild[i] = m; fertig(); weiter(); };
          m.onload = () => (m.decode ? m.decode().then(ok, ok) : ok());
          m.onerror = weiter;
          m.src = BILDER + ordner + "/" + String(i).padStart(3, "0") + ".webp";
        };
        hol();
      },
      bei(i, weit = n) {
        for (let d = 0; d < weit; d++) {
          if (bild[i - d]) return bild[i - d];
          if (bild[i + d]) return bild[i + d];
        }
        return null;
      },
    };
  }

  function malen(c, m, deckung = 1) {
    const r = c.getBoundingClientRect(), q = Math.min(devicePixelRatio || 1, 2);
    const w = Math.round(r.width * q), h = Math.round(r.height * q);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext("2d"), s = Math.max(w / m.naturalWidth, h / m.naturalHeight);
    const bw = m.naturalWidth * s, bh = m.naturalHeight * s;
    x.imageSmoothingQuality = "high";
    x.globalAlpha = deckung;
    x.drawImage(m, (w - bw) / 2, (h - bh) / 2, bw, bh);
    x.globalAlpha = 1;
  }

  // ---------- Bildfahrt beim Scrollen: einmal für das Haus, einmal für die Uhr ----------
  function fahrt(ort, sofort) {
    const leinwand = ort.querySelector("canvas"), balken = ort.querySelector(".fortschritt");
    const sprueche = [...ort.querySelectorAll(".spruch")];
    const quer = serie(ort.dataset.quer, 120), hoch = serie(ort.dataset.hoch, 120);
    const satz = () => (innerWidth / innerHeight < 0.8 ? hoch : quer);
    let ist = 0, soll = 0, letztes = null, laeuft = false, zuletzt = 0, bereit = sofort;

    function schritt(t) {
      // zeitbasiert, damit langsame Geräte nicht hinterherhinken
      ist += (soll - ist) * (1 - Math.exp(-Math.min(400, t - zuletzt) / 95));
      zuletzt = t;
      if (Math.abs(soll - ist) < 0.0004) ist = soll;
      const s = satz(), m = s.bei(Math.round(ist * (s.n - 1)), 14);
      if (m && m !== letztes) { malen(leinwand, m); letztes = m; }
      balken.style.transform = `scaleX(${ist})`;
      for (const e of sprueche) {
        const o = Math.max(0, Math.min(1, (ist - e.dataset.von) / 0.05, (e.dataset.bis - ist) / 0.05));
        e.style.opacity = o;
        e.style.transform = `translateY(${(1 - o) * 18}px)`;
        e.style.visibility = o ? "visible" : "hidden";
      }
      if (ist !== soll) requestAnimationFrame(schritt); else laeuft = false;
    }
    function weck() {
      const r = ort.getBoundingClientRect();
      soll = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      if (!laeuft) { laeuft = true; zuletzt = performance.now() - 16; requestAnimationFrame(schritt); }
    }
    if (ruhig) return;
    addEventListener("scroll", weck, { passive: true });
    addEventListener("resize", () => { letztes = null; if (bereit) satz().start(weck); weck(); });
    if (sofort) satz().start(weck);
    else new IntersectionObserver((e, o) => {
      if (!e[0].isIntersecting) return;
      o.disconnect();
      bereit = true;
      satz().start(weck);
    }, { rootMargin: "1500px" }).observe(ort);
    weck();
  }
  fahrt($("#flug"), true);
  fahrt($("#uhr"), false);

  const kopf = $("#kopf"), drehort = $("#drehen"), fahrten = [$("#flug"), $("#uhr")];
  function kopffarbe() {
    const unter = e => { const r = e.getBoundingClientRect(); return r.top < 60 && r.bottom >= 60; };
    const nacht = unter(drehort);
    kopf.classList.toggle("nacht", nacht);
    kopf.classList.toggle("fest", !nacht && !fahrten.some(unter));
  }
  addEventListener("scroll", kopffarbe, { passive: true });
  addEventListener("resize", () => { kopffarbe(); zeig(); });

  // ---------- Drehansicht ----------
  const feld = $("#drehbild"), drehcanvas = $("#drehcanvas"), punkt = $(".drehleiste i");
  const sets = { tag: serie("dreh-tag", 60), abend: serie("dreh-abend", 60) };
  let art = "tag", vorher = null, misch = 1, pos = 22, zug = null, tempo = 0;

  function zeig() {
    const i = Math.round(pos), m = sets[art].bei(i);
    if (!m) return;
    const a = misch < 1 && vorher ? sets[vorher].bei(i) : null;
    if (a) malen(drehcanvas, a);
    malen(drehcanvas, m, a ? misch : 1);
    punkt.style.left = (pos / 59) * 100 + "%";
    feld.setAttribute("aria-valuenow", i);
  }
  const dreh = p => { pos = Math.max(0, Math.min(59, p)); zeig(); };

  new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return;
    o.disconnect();
    sets.tag.start(zeig);
    setTimeout(() => sets.abend.start(zeig), 1200);
  }, { rootMargin: "900px" }).observe(feld);

  feld.addEventListener("pointerdown", e => { zug = { x: e.clientX, p: pos }; tempo = 0; feld.setPointerCapture(e.pointerId); });
  feld.addEventListener("pointermove", e => {
    if (!zug) return;
    const v = pos;
    dreh(zug.p - ((e.clientX - zug.x) / feld.clientWidth) * 70);
    tempo = pos - v;
  });
  const los = () => {
    if (!zug) return;
    zug = null;
    if (ruhig) return;
    (function aus() {
      if (zug || Math.abs(tempo) < 0.05) return;
      dreh(pos + tempo);
      tempo *= 0.93;
      requestAnimationFrame(aus);
    })();
  };
  feld.addEventListener("pointerup", los);
  feld.addEventListener("pointercancel", los);
  feld.addEventListener("keydown", e => {
    const d = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2, Home: -99, End: 99 }[e.key];
    if (d) { e.preventDefault(); dreh(pos + d); }
  });
  const knoepfe = [...document.querySelectorAll("[data-licht]")];
  for (const k of knoepfe) k.addEventListener("click", () => {
    if (k.dataset.licht === art) return;
    vorher = art;
    art = k.dataset.licht;
    sets[art].start(zeig);
    for (const j of knoepfe) j.setAttribute("aria-pressed", j === k);
    if (ruhig) { misch = 1; zeig(); return; }
    const t0 = performance.now();
    misch = 0;
    requestAnimationFrame(function f(t) {
      misch = Math.min(1, Math.max(0, (t - t0) / 600));
      zeig();
      if (misch < 1) requestAnimationFrame(f);
    });
  });

  // ---------- Anfrage: öffnet das Mailprogramm, sendet selbst nichts ----------
  $("#anfrage").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, d = new FormData(f);
    const text = f.dataset.text.replaceAll("\\n", "\r\n").replace("{was}", d.get("was")).replace("{stand}", d.get("stand"));
    location.href = `mailto:${f.dataset.mail}?subject=${encodeURIComponent(f.dataset.betreff)}&body=${encodeURIComponent(text)}`;
  });

  kopffarbe();
})();
