(() => {
  const BILDER = document.currentScript.dataset.wurzel + "bilder/";
  const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const $ = s => document.querySelector(s);

  const breite = m => m.naturalWidth || m.width, hoehe = m => m.naturalHeight || m.height;
  // Bild fertig entschlüsselt und höchstens so gross wie nötig: iPhone-Safari entschlüsselt <img> sonst bei jedem Zeichnen neu
  function vorbereiten(m, ziel, fertig) {
    if (!window.createImageBitmap) return fertig(m);
    const r = ziel && ziel.clientWidth ? [ziel.clientWidth, ziel.clientHeight] : [innerWidth, innerHeight];
    const q = Math.min(devicePixelRatio || 1, 1.5), s = Math.min(1, Math.max(r[0] * q / m.naturalWidth, r[1] * q / m.naturalHeight));
    const o = s < 0.98 ? { resizeWidth: Math.round(m.naturalWidth * s), resizeHeight: Math.round(m.naturalHeight * s), resizeQuality: "high" } : {};
    createImageBitmap(m, o).then(fertig, () => fertig(m));
  }

  // Bildserie: lädt zuerst grob, dann fein. bei(i) liefert das nächste schon geladene Bild.
  function serie(ordner, n, ziel) {
    const bild = Array(n).fill(null);
    let gestartet = false;
    return {
      n,
      start(fertig) {
        if (gestartet) return;
        gestartet = true;
        const folge = [0, n - 1];
        for (const s of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += s) if (!folge.includes(i)) folge.push(i);
        // lange Serien auf dem Handy und bei Datensparen nur jedes zweite Bild, das Überblenden füllt die Lücke
        const sparen = (n > 60 && innerWidth < 700) || !!(navigator.connection && navigator.connection.saveData);
        const liste = sparen ? folge.filter(i => i % 2 === 0 || i === n - 1) : folge;
        let k = 0, erst = true;
        const hol = () => {
          if (k >= liste.length) return;
          const i = liste[k++], m = new Image();
          // Bild 0 lädt allein, erst danach sechs Bilder gleichzeitig
          const weiter = () => { if (erst) { erst = false; for (let j = 0; j < 6; j++) hol(); } else hol(); };
          const ok = b => { b.nr = i; bild[i] = b; fertig(); weiter(); };
          m.onload = () => vorbereiten(m, ziel, ok);
          let nochmal = true;
          m.onerror = () => { if (nochmal) { nochmal = false; const q = m.src; setTimeout(() => { m.src = q + (q.includes("?") ? "&" : "?") + "w=1"; }, 1000); } else weiter(); };   // 503 von GitHub: einmal wiederholen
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
    const q = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(c.clientWidth * q), h = Math.round(c.clientHeight * q);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext("2d"), s = Math.max(w / breite(m), h / hoehe(m));
    const bw = breite(m) * s, bh = hoehe(m) * s;
    x.globalAlpha = deckung;
    x.drawImage(m, (w - bw) / 2, (h - bh) / 2, bw, bh);
    x.globalAlpha = 1;
  }

  // Bild zur Position: das nächstgelegene ganze Bild
  function mischen(c, s, p, weit = 14) {
    // immer ein ganzes, scharfes Bild: Überblenden zweier Bilder wirkt verschwommen (Rückmeldung Joss 18.12.)
    const m0 = s.bei(Math.round(p), weit);
    if (m0) malen(c, m0);
    return m0;
  }

  // ---------- Bildfahrt beim Scrollen: einmal für das Haus, einmal für die Uhr ----------
  function fahrt(ort, sofort) {
    const leinwand = ort.querySelector("canvas"), balken = ort.querySelector(".fortschritt");
    const sprueche = [...ort.querySelectorAll(".spruch")];
    const quer = serie(ort.dataset.quer, +ort.dataset.nq || 120, leinwand), hoch = serie(ort.dataset.hoch, +ort.dataset.nh || 120, leinwand);
    const satz = () => (innerWidth / innerHeight < 0.8 ? hoch : quer);
    let ist = 0, soll = 0, letztes = null, laeuft = false, zuletzt = 0, bereit = sofort, auto = false;

    function schritt(t) {
      // zeitbasiert, damit langsame Geräte nicht hinterherhinken
      ist = auto ? soll : ist + (soll - ist) * (1 - Math.exp(-Math.min(400, t - zuletzt) / 170));   // bei der Fahrt zum nächsten Text exakt mitlaufen
      zuletzt = t;
      if (Math.abs(soll - ist) < 0.0004) ist = soll;
      const s = satz(), p = ist * (s.n - 1), sig = s.n + ":" + p.toFixed(2) + ":" + innerWidth;
      if (sig !== letztes && mischen(leinwand, s, p)) letztes = sig;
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
    // Halt nur bei den Texten: jeder Wisch fährt flüssig zum nächsten Text, dazwischen kann man nicht anhalten (Wunsch Joss 18.12.)
    const halte = [...new Set([0, 1, ...sprueche.map(e => +e.dataset.von < 0 ? 0 : +e.dataset.bis > 1 ? 1 : (+e.dataset.von + +e.dataset.bis) / 2)])].sort((a, b) => a - b);
    const masse = () => { const r = ort.getBoundingClientRect(); return { oben: scrollY + r.top, lang: Math.max(1, r.height - innerHeight), r }; };
    const drin = () => { const { r } = masse(); return r.top <= 2 && r.bottom >= innerHeight - 2; };
    const ziel = dir => {
      const { oben, lang } = masse(), p = (scrollY - oben) / lang;
      const k = dir > 0 ? halte.find(h => h > p + .004) : [...halte].reverse().find(h => h < p - .004);
      return k === undefined ? null : oben + k * lang;
    };
    function fahrZu(y) {
      const y0 = scrollY, d = y - y0, { lang } = masse(), dauer = Math.min(1800, 700 + Math.abs(d) / lang * 2200), t0 = performance.now();
      auto = true; weck();
      requestAnimationFrame(function f(t) {
        const u = Math.min(1, (t - t0) / dauer), e = u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
        scrollTo({ top: y0 + d * e, behavior: "instant" });
        if (u < 1) requestAnimationFrame(f); else setTimeout(() => (auto = false), 120);
      });
    }
    const schub = dir => { if (auto) return true; if (!drin()) return false; const y = ziel(dir); if (y === null) return false; fahrZu(y); return true; };
    let rad = 0, radZeit = 0;
    addEventListener("wheel", e => {
      if (e.ctrlKey || !drin()) return;
      if (auto) return e.preventDefault();
      const dir = Math.sign(e.deltaY); if (!dir || ziel(dir) === null) return;
      e.preventDefault();
      const t = performance.now(); if (t - radZeit > 250) rad = 0; radZeit = t; rad += e.deltaY;
      if (Math.abs(rad) > 25) { rad = 0; schub(dir); }
    }, { passive: false });
    let fy = null, gefahren = false;
    addEventListener("touchstart", e => { fy = drin() || auto ? e.touches[0].clientY : null; gefahren = false; }, { passive: true });
    addEventListener("touchmove", e => {
      if (fy === null || e.touches.length > 1) return;
      const dy = fy - e.touches[0].clientY, dir = Math.sign(dy);
      if (auto || gefahren) return e.preventDefault();
      if (!dir || ziel(dir) === null) return;
      e.preventDefault();
      if (Math.abs(dy) > 14) { gefahren = true; schub(dir); }
    }, { passive: false });
    addEventListener("touchend", () => { fy = null; }, { passive: true });
    addEventListener("keydown", e => {
      if (e.target.closest && e.target.closest("input,textarea,select,[role=slider]")) return;
      const dir = { ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (dir && document.documentElement.style.overflow !== "hidden" && schub(dir)) e.preventDefault();
    });
    addEventListener("resize", () => { letztes = null; if (bereit) satz().start(weck); weck(); });
    // Flugbilder erst nach dem Logo-Intro anfordern, damit das Intro schnell lädt
    const h0 = document.documentElement;
    if (sofort) { if (h0.classList.contains("mitintro") && !h0.classList.contains("intro-aus")) addEventListener("intro-ende", () => satz().start(weck), { once: true }); else satz().start(weck); }
    else new IntersectionObserver((e, o) => {
      if (!e[0].isIntersecting) return;
      o.disconnect();
      bereit = true;
      satz().start(weck);
    }, { rootMargin: "700px" }).observe(ort);
    weck();
  }
  // ---------- Logo-Intro: spielt bei jedem Laden, ein Tipp überspringt ----------
  (function intro() {
    const el = $("#intro"), html = document.documentElement;
    if (!el || !html.classList.contains("mitintro")) return;
    // nur beim ersten Betreten in dieser Sitzung (Wunsch Joss: nicht jedes Mal überspringen müssen)
    let schon = false; try { schon = sessionStorage.getItem("intro-gesehen") === "1"; sessionStorage.setItem("intro-gesehen", "1"); } catch (e) {}
    if (ruhig || schon) { html.classList.add("intro-aus"); el.remove(); dispatchEvent(new Event("intro-ende")); return; }
    const hinten = [...document.querySelectorAll("header, main, footer")];
    html.style.overflow = "hidden"; for (const x of hinten) x.inert = true;
    const c = el.querySelector("canvas"), hoch = innerWidth / innerHeight < 0.8, ordner = hoch ? "logo-hoch" : "logo", N = 72;
    const schritt = innerWidth < 700 || window.BILD ? 2 : 1, liste = [];
    for (let i = 0; i < N; i += schritt) liste.push(i);
    if (liste[liste.length - 1] !== N - 1) liste.push(N - 1);
    const da = ((window.OBJ || {}).da || {})[ordner];
    if (da) { for (let j = liste.length - 1; j >= 0; j--) if (!da.includes(liste[j])) liste.splice(j, 1); }
    if (!liste.length) { html.classList.add("intro-aus"); el.remove(); return; }
    let zu = false, geladen = 0;
    const bild = {};
    const taste = e => { if (e.key === "Escape" || e.key === " " || e.key === "Enter") { e.preventDefault(); ende(); } };
    const ende = () => {
      if (zu) return; zu = true; html.classList.add("intro-aus"); html.style.overflow = ""; for (const x of hinten) x.inert = false;
      removeEventListener("keydown", taste); dispatchEvent(new Event("intro-ende")); setTimeout(() => el.remove(), 1000);
    };
    el.addEventListener("click", ende);
    const knopf = el.querySelector(".weiter"); if (knopf) knopf.focus({ preventScroll: true });
    addEventListener("keydown", taste);
    // ganzes Logo zeigen (einpassen statt beschneiden), auch am Handy
    const passen = (m, d = 1) => { const q = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(c.clientWidth * q), h = Math.round(c.clientHeight * q); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const x = c.getContext("2d"), s = Math.min(w / breite(m), h / hoehe(m)) * 0.94, bw = breite(m) * s, bh = hoehe(m) * s; if (d === 1) x.clearRect(0, 0, w, h); x.globalAlpha = d; x.drawImage(m, (w - bw) / 2, (h - bh) / 2.4, bw, bh); x.globalAlpha = 1; };
    const zeigen = i => { if (bild[i]) passen(bild[i]); };
    const spielen = () => {
      if (zu) return;
      el.classList.add("spielt");
      const da = liste.filter(i => bild[i]);
      if (!da.length) return ende();
      if (ruhig) { zeigen(da[da.length - 1]); el.classList.add("fertig"); return setTimeout(ende, 1600); }
      const t0 = performance.now(), dauer = 1700;
      requestAnimationFrame(function f(t) {
        if (zu) return;
        const u = Math.min(1, (t - t0) / dauer), soll = u * (N - 1);
        let best = da[0], nachher = null; for (const i of da) { if (i <= soll) best = i; else if (nachher === null) nachher = i; }
        zeigen(best);
        if (nachher !== null && bild[nachher]) passen(bild[nachher], (soll - best) / (nachher - best));
        if (u < 1) requestAnimationFrame(f); else { el.classList.add("fertig"); setTimeout(ende, 500); }
      });
    };
    for (const i of liste) {
      const m = new Image(), p = ordner + "/" + String(i).padStart(3, "0");
      const fertig = () => { geladen++; el.style.setProperty("--anteil", geladen / liste.length); if (geladen === liste.length) spielen(); };
      m.onload = () => vorbereiten(m, c, b => { bild[i] = b; fertig(); }); m.onerror = fertig;
      if (window.BILD) { if (window.BILD[p]) m.src = window.BILD[p]; else fertig(); } else m.src = BILDER + p + ".webp";
    }
    setTimeout(() => { if (!el.classList.contains("spielt")) spielen(); }, 1200);
    setTimeout(() => { if (!zu) ende(); }, Math.max(0, 3500 - performance.now()));   // harte Obergrenze: 3.5 s nach Ladebeginn   // langsame Verbindung: nach 1.5 s mit dem, was da ist
  })();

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
  const sets = { tag: serie("dreh-tag", 60, drehcanvas), abend: serie("dreh-abend", 60, drehcanvas) };
  let art = "tag", vorher = null, misch = 1, pos = 22, zug = null, tempo = 0;

  function zeig() {
    const i = Math.round(pos), m = sets[art].bei(i);
    if (!m) return;
    const a = misch < 1 && vorher ? sets[vorher].bei(i) : null;
    if (a) { malen(drehcanvas, a); malen(drehcanvas, m, misch); } else mischen(drehcanvas, sets[art], pos, 60);
    punkt.style.left = (pos / 59) * 100 + "%";
    feld.setAttribute("aria-valuenow", i);
  }
  const dreh = p => { pos = Math.max(0, Math.min(59, p)); zeig(); };

  new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return;
    o.disconnect();
    sets.tag.start(zeig);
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

  // ---------- Beispiel mit Varianten (Musteruhr): ziehen zum Drehen, Knopf wählt die Variante ----------
  for (const vfeld of document.querySelectorAll(".variantenbild")) {
    const c = vfeld.querySelector("canvas"), vknoepfe = [...vfeld.closest("section").querySelectorAll("[data-variante]")], vpunkt = vfeld.querySelector(".drehleiste i");
    const n = +vfeld.dataset.n || 60, vsets = {};
    let art = vknoepfe[0].dataset.variante, pos = +vfeld.dataset.start || 0, zug = null, tempo = 0;
    const quadrat = () => c.clientWidth / Math.max(1, c.clientHeight) < 1.3;   // Handy: quadratische Fläche, eigene Serie mit mittiger Uhr
    const satz = a => { const s = quadrat() ? a + "-q" : a; return (vsets[s] ||= serie(s, n, c)); };
    const zeig = () => { const m = satz(art).bei(Math.round(pos) % n); if (m) malen(c, m); vpunkt.style.left = (pos / (n - 1)) * 100 + "%"; vfeld.setAttribute("aria-valuenow", Math.round(pos)); };
    const dreh = p => { pos = ((p % n) + n) % n; zeig(); };   // ganze Drehung, läuft ringsum
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); satz(art).start(zeig); } }, { rootMargin: "700px" }).observe(vfeld);
    vfeld.addEventListener("pointerdown", e => { zug = { x: e.clientX, p: pos }; tempo = 0; vfeld.setPointerCapture(e.pointerId); });
    vfeld.addEventListener("pointermove", e => { if (!zug) return; const v = pos; dreh(zug.p - ((e.clientX - zug.x) / vfeld.clientWidth) * 70); tempo = pos - v; });
    const los = () => { if (!zug) return; zug = null; if (ruhig) return; (function aus() { if (zug || Math.abs(tempo) < 0.05) return; dreh(pos + tempo); tempo *= 0.93; requestAnimationFrame(aus); })(); };
    vfeld.addEventListener("pointerup", los); vfeld.addEventListener("pointercancel", los);
    vfeld.addEventListener("keydown", e => { const d = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2, Home: -99, End: 99 }[e.key]; if (d) { e.preventDefault(); dreh(pos + d); } });
    for (const k of vknoepfe) k.addEventListener("click", () => { art = k.dataset.variante; for (const j of vknoepfe) j.setAttribute("aria-pressed", j === k); satz(art).start(zeig); zeig(); });
    addEventListener("resize", zeig);
  }

  // ---------- Menü am Handy: Knopf öffnet alle Abschnitte, ein Link oder Esc schliesst ----------
  (() => {
    const mk = document.querySelector(".menue"), hn = document.querySelector("#hauptnav"), h = document.documentElement;
    if (!mk || !hn) return;
    const zu = () => { h.classList.remove("menue-offen"); mk.setAttribute("aria-expanded", "false"); };
    mk.addEventListener("click", () => mk.setAttribute("aria-expanded", h.classList.toggle("menue-offen")));
    hn.addEventListener("click", e => { if (e.target.closest("a")) zu(); });
    addEventListener("keydown", e => { if (e.key === "Escape" && h.classList.contains("menue-offen")) { zu(); mk.focus(); } });
  })();

  // E-Mail-Adresse kopieren (für Büros ohne Mailprogramm)
  for (const k of document.querySelectorAll(".kopie")) k.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(k.dataset.kopie); } catch { const t = document.createElement("textarea"); t.value = k.dataset.kopie; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
    const alt = k.textContent; k.textContent = k.dataset.ok; setTimeout(() => (k.textContent = alt), 1800);
  });

  // Abos: am Computer gleich offen, am Handy eingeklappt
  const ak = document.querySelector(".aboklappe"); if (ak && innerWidth >= 700) ak.open = true;
})();
