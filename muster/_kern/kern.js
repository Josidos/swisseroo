// Gemeinsamer Kern der Swisseroo-Musterseiten: Scroll-Flug, Drehansicht, Materialwahl, Logo-Intro, Musterhinweis.
// Technik wie bei der BBC-Seite: Bildserien auf einer Leinwand, immer ein ganzes, scharfes Bild.
(() => {
  window.__kern = 1;   // Sicherheitsnetz im Head: läuft dieses Script nicht, blendet ein Zeitgeber das Intro aus
  const M = window.M || {}, BILDER = M.bilder || "../_bilder/";
  const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const $ = (s, w = document) => w.querySelector(s), $$ = (s, w = document) => [...w.querySelectorAll(s)];
  // K-011/K-012: Ring am Intro-Knopf und an der Hauptüberschrift nach dem Intro nur, wenn die Tastatur im Spiel ist (Klasse html.taste, CSS in basis.css)
  addEventListener("keydown", e => { if (!["Shift", "Control", "Alt", "Meta"].includes(e.key)) document.documentElement.classList.add("taste"); }, true);
  addEventListener("pointerdown", () => document.documentElement.classList.remove("taste"), true);
  const breite = m => m.naturalWidth || m.width, hoehe = m => m.naturalHeight || m.height;

  // Bild fertig entschlüsselt und nur so gross wie nötig (iPhone-Safari entschlüsselt <img> sonst bei jedem Zeichnen neu)
  function vorbereiten(m, ziel, fertig) {
    if (!window.createImageBitmap) return fertig(m);
    const r = ziel && ziel.clientWidth ? [ziel.clientWidth, ziel.clientHeight] : [innerWidth, innerHeight];
    const q = Math.min(devicePixelRatio || 1, 1.5), s = Math.min(1, Math.max(r[0] * q / m.naturalWidth, r[1] * q / m.naturalHeight));
    const o = s < 0.98 ? { resizeWidth: Math.round(m.naturalWidth * s), resizeHeight: Math.round(m.naturalHeight * s), resizeQuality: "high" } : {};
    // Entschlüsseln aus dem Blob läuft neben dem Hauptthread (aus dem <img> blockiert es 35 bis 70 ms je Bild); Datei kommt aus dem Cache
    const ausImg = () => createImageBitmap(m, o).then(fertig, () => fertig(m));
    if (!window.fetch) return ausImg();
    fetch(m.currentSrc || m.src).then(r => r.ok ? r.blob() : Promise.reject()).then(b => createImageBitmap(b, o)).then(fertig, ausImg);
  }

  // Alle Bildanfragen der Seite in einer Schlange: höchstens 6 gleichzeitig, ein Fehler wird nach 1, 3 und 8 s wiederholt (Q-027, K-010, GitHub Pages 503)
  const PAUSEN = [1000, 3000, 8000];
  const schlange = [];
  let aktiv = 0;
  function holeBild(src, ok, fehler) { schlange.push({ src, ok, fehler, versuch: 0 }); pumpe(); }
  function pumpe() {
    while (aktiv < 6 && schlange.length) {
      const a = schlange.shift(), m = new Image(); aktiv++;
      m.onload = () => { aktiv--; a.ok(m); pumpe(); };
      m.onerror = () => {
        aktiv--;
        if (a.versuch < PAUSEN.length) setTimeout(() => { schlange.unshift(a); pumpe(); }, PAUSEN[a.versuch++]); else a.fehler();
        pumpe();
      };
      m.src = a.src;
    }
  }

  // Bildserie: zuerst grob, dann fein. bei(i) liefert das nächste schon geladene Bild.
  function serie(ordner, n, ziel) {
    const bild = Array(n).fill(null), quelle = Array(n).fill(null), laedt = new Set();
    let gestartet = false, hier = 0, offen = 0, melde = null, geladen = 0, fehl = 0, ausfall = false, runde = 0;
    // K-003: begrenzte Zahl entschlüsselter Bitmaps (480 Bilder wären über 1 GB). Weit entfernte werden geschlossen und
    // fehlen dann (paar/bei nehmen das nächste vorhandene); gezeichnet wird nie aus dem <img>, das entschlüsselt sonst
    // bei jedem Zeichnen neu auf dem Hauptthread (Runde 3: lange Aufgaben am Computer).
    const GRENZE = innerWidth >= 900 && (navigator.deviceMemory || 8) >= 4 ? 240 : 90;
    const istBitmap = b => window.ImageBitmap && b instanceof ImageBitmap;
    function aufraeumen() {
      while (offen > GRENZE) {
        let w = -1, d = -1;
        for (let i = 0; i < n; i++) if (bild[i] && istBitmap(bild[i]) && Math.abs(i - hier) > d) { d = Math.abs(i - hier); w = i; }
        if (w < 0 || d < 24) return;
        bild[w].close(); bild[w] = null; offen--;
      }
    }
    function auffrischen(i) {
      if (bild[i] || !quelle[i] || laedt.has(i)) return;
      laedt.add(i);
      vorbereiten(quelle[i], ziel, b => { laedt.delete(i); if (bild[i] || !istBitmap(b)) { if (istBitmap(b) && bild[i] !== b) b.close(); return; } b.nr = i; bild[i] = b; offen++; aufraeumen(); if (melde) melde(); });
    }
    const fenster = p => { const m = Math.round(p); for (let d = 0; d <= 10; d++) { if (m + d < n) auffrischen(m + d); if (m - d >= 0) auffrischen(m - d); } };
    return {
      n,
      get ausfall() { return ausfall; },
      // K-010: nach dem Hinweis «Das Bild kommt nicht an» von vorn laden
      nochmal() { if (!ausfall) return; ausfall = false; fehl = 0; gestartet = false; this.start(melde); },
      start(fertig) {
        if (gestartet) return;
        gestartet = true; melde = fertig; const r = ++runde;
        const folge = [0, n - 1];
        for (const s of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += s) if (!folge.includes(i)) folge.push(i);
        const sparen = (n > 60 && innerWidth < 700) || !!(navigator.connection && navigator.connection.saveData);
        const liste = sparen ? folge.filter(i => i % 2 === 0 || i === n - 1) : folge;
        let k = 0, erst = true;
        const hol = () => {
          if (k >= liste.length || r !== runde || ausfall) return;
          const i = liste[k++];
          const weiter = () => { if (r !== runde) return; if (erst) { erst = false; for (let j = 0; j < 6; j++) hol(); } else hol(); };
          if (bild[i]) return weiter();
          const weg = () => { if (r === runde && !geladen && ++fehl >= 1 && !ausfall) { ausfall = true; fertig(); } weiter(); };
          holeBild(BILDER + ordner + "/" + String(i).padStart(3, "0") + ".webp", m => vorbereiten(m, ziel, b => { b.nr = i; if (b !== m) { quelle[i] = m; offen++; } bild[i] = b; geladen++; aufraeumen(); fertig(); weiter(); }), weg);
        };
        hol();
      },
      // Regel 24 FPS: die zwei nächsten geladenen Bilder um p und der Mischanteil dazwischen
      paar(p, weit = 14) {
        hier = p; fenster(p);
        let a = Math.floor(p), b = a + 1;
        while (a >= 0 && !bild[a] && p - a < weit) a--;
        while (b < n && !bild[b] && b - p < weit) b++;
        const ma = bild[a], mb = bild[b];
        if (!ma) return mb ? [mb, null, 0] : [this.bei(Math.round(p), n), null, 0];
        if (!mb) return [ma, null, 0];
        return [ma, mb, (p - a) / (b - a)];
      },
      bei(i, weit = n) {
        hier = i; fenster(i);
        for (let d = 0; d < weit; d++) { if (bild[i - d]) return bild[i - d]; if (bild[i + d]) return bild[i + d]; }
        return null;
      },
    };
  }

  function malen(c, m, deckung = 1, ay = 0.5) {
    const q = Math.min(devicePixelRatio || 1, 1.5);
    const w = Math.round(c.clientWidth * q), h = Math.round(c.clientHeight * q);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext("2d"), s = Math.max(w / breite(m), h / hoehe(m)), bw = breite(m) * s, bh = hoehe(m) * s;
    x.globalAlpha = deckung; x.drawImage(m, (w - bw) / 2, (h - bh) * ay, bw, bh); x.globalAlpha = 1;
  }
  // Hängt eine Datei und load kommt nie: spätestens nach 4 s trotzdem starten
  const nachLaden = f => {
    if (document.readyState === "complete") return f();
    let los = false; const g = () => { if (!los) { los = true; f(); } };
    addEventListener("load", g, { once: true }); setTimeout(g, 4000);
  };
  const mischen = (c, s, p, weit = 14, ay = 0.5) => { const m = s.bei(Math.round(p), weit); if (m) malen(c, m, 1, ay); return m; };

  // ---------- Scroll-Flug mit Halt bei jedem Text ----------
  function fahrt(ort) {
    const leinwand = $("canvas", ort), balken = $(".fortschritt", ort), sprueche = $$(".spruch", ort);
    const F = M.fahrt, quer = serie(...F.quer, leinwand), hoch = F.hoch ? serie(...F.hoch, leinwand) : quer;
    const satz = () => (innerWidth / innerHeight <= 0.8 ? hoch : quer);
    let ist = 0, soll = 0, aus = 1, letztes = null, laeuft = false, zuletzt = 0, auto = false;
    // Sprüche mit Bedienelementen (Knöpfe, Links): unsichtbar nicht fokussierbar, aber nie aus dem Accessibility-Tree genommen, solange sie sichtbar sind
    const bedien = new Set(sprueche.filter(e => e.querySelector("a,button,input,select,textarea")));
    function schritt(t) {
      // Glättung (170 ms); im Auto-Flug holt `ist` in wenigen Bildern auf, statt auf `soll` zu springen; reduzierte Bewegung: keine Glättung
      const k = ruhig ? 1 : 1 - Math.exp(-Math.min(400, t - zuletzt) / 170);
      ist = ist + (soll - ist) * (auto ? Math.max(k, 0.35) : k);
      zuletzt = t;
      if (Math.abs(soll - ist) < 0.0004) ist = soll;
      // Kennung mit Bildnummer: ist das Zielbild noch nicht geladen, wird es nach dem Laden ersetzt
      let s = satz(), p = ist * (s.n - 1), [m, m2, u] = s.paar(p);
      // Taste F Nr. 1: hoch ist bei «gleich» nur der Mittelausschnitt von quer (gleiche Pixeldichte, gleiches cover-Bild). Nach dem Drehen
      // des Geräts fehlt im neuen Satz noch das Bild an dieser Stelle: so lange das passende Bild aus dem anderen Satz zeichnen.
      // Gewählt wird der Satz, dessen geladene Bilder näher an p liegen (fenster() entschlüsselt nur schon Geladenes, lädt nichts nach).
      // Abstand mit dem Mischanteil gewichtet (ein kaum beigemischter ferner Nachbar zählt kaum). Nur quer -> hoch: ein Hochbild auf der Querleinwand wäre zu stark vergrössert.
      const fehl = (a, b, w) => (a ? (b ? (1 - w) * (p - a.nr) + w * (b.nr - p) : Math.abs(a.nr - p)) : 1e9);
      if (F.gleich && s === hoch && hoch !== quer && quer.n === s.n && fehl(m, m2, u) > 0.5) { const r = quer.paar(p); if (fehl(r[0], r[1], r[2]) < fehl(m, m2, u)) { s = quer; [m, m2, u] = r; } }
      const sig = (s === hoch ? "h" : "q") + (m && m.nr) + ":" + (m2 && m2.nr) + ":" + p.toFixed(2) + ":" + innerWidth + "x" + innerHeight;
      if (m && sig !== letztes) { const ay = s === hoch && F.hochY != null ? F.hochY : 0.5; malen(leinwand, m, 1, ay); if (m2 && u > 0.02) malen(leinwand, m2, u, ay); letztes = sig; ort.classList.add("bereit"); }
      if (balken) balken.style.transform = `scaleX(${ist})`;
      for (const e of sprueche) {
        const w = +e.dataset.weich || 0.05, o = Math.max(0, Math.min(1, (ist - e.dataset.von) / w, (e.dataset.bis - ist) / w));
        // D1: nur Deckkraft, nie visibility (Screenreader sollen alle Sprüche finden); Gruppe: alle Sprüche blenden am Ende gemeinsam aus
        e.style.opacity = o * aus; e.style.transform = ruhig ? "" : `translateY(${(1 - o) * 18}px)`;
        e.style.pointerEvents = o * aus > 0.05 ? "" : "none";
        if (bedien.has(e)) {
          // inert wirft den Fokus auf body (h1 nach dem Intro, Link im Spruch): vorher auf die Bühne setzen; Tab geht von dort zum sichtbaren Spruch.
          // Ring an der Bühne nur, wenn das bisherige Ziel einen zeigte (Link per Tab), nicht beim h1 nach dem Intro (data-still). Beim Verlassen tabindex wieder weg (sonst fokussiert ein Mausklick die Bühne)
          const a = document.activeElement;
          if (o === 0 && !e.inert && e.contains(a)) {
            if (a.hasAttribute("data-still") || !a.matches(":focus-visible")) ort.dataset.still = "";
            ort.tabIndex = -1; ort.addEventListener("blur", () => { delete ort.dataset.still; ort.removeAttribute("tabindex"); }, { once: true }); ort.focus({ preventScroll: true });
          }
          e.inert = o === 0;
        }
      }
      if (ist !== soll) requestAnimationFrame(schritt); else laeuft = false;
    }
    function weck() {
      const r = ort.getBoundingClientRect();
      soll = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      // A5: scrollt die Bühne nach dem letzten Spruch nach oben weg, blendet der Text vorher aus (kein Text unter der Kopfzeile)
      aus = Math.max(0, Math.min(1, (r.bottom - innerHeight * 0.72) / (innerHeight * 0.28)));
      if (!laeuft) { laeuft = true; zuletzt = performance.now() - 16; requestAnimationFrame(schritt); }
    }
    nachLaden(() => satz().start(weck));
    addEventListener("resize", () => { letztes = null; nachLaden(() => satz().start(weck)); weck(); });
    addEventListener("scroll", weck, { passive: true });
    weck();
    if (ruhig) return;
    // Jeder Wisch fährt flüssig zum nächsten Text (wie auf der BBC-Seite)
    const halte = [...new Set([0, 1, ...sprueche.map(e => e.dataset.halt ? +e.dataset.halt : +e.dataset.von < 0 ? 0 : +e.dataset.bis > 1 ? 1 : (+e.dataset.von + +e.dataset.bis) / 2)])].sort((a, b) => a - b);
    const masse = () => { const r = ort.getBoundingClientRect(); return { oben: scrollY + r.top, lang: Math.max(1, r.height - innerHeight), r }; };
    const drin = () => { const { r } = masse(); return r.top <= 2 && r.bottom >= innerHeight - 2; };
    const ziel = dir => {
      const { oben, lang } = masse(), p = (scrollY - oben) / lang;
      const k = dir > 0 ? halte.find(h => h > p + .004) : [...halte].reverse().find(h => h < p - .004);
      return k === undefined ? null : oben + k * lang;
    };
    let fahrNr = 0, fahrDir = 0, frei = 0, fahrEnde = 0, vY = 0, vT = 0, vV = 0;   // vV: aktuelle Geschwindigkeit der Fahrt in px/ms
    const fahrAus = () => { auto = false; fahrEnde = performance.now(); dispatchEvent(new CustomEvent("fahrziel", { detail: null })); };
    function fahrZu(y, dir) {
      // Q-026: «fahrziel» meldet der Musterleiste das Ziel schon beim Start (und null am Ende)
      // Gegenrichtung mitten in der Fahrt: Start mit der Geschwindigkeit der laufenden Fahrt, bremst weich, kehrt um (kubische Hermite-Kurve)
      const umkehr = auto && vT > 0, v0 = umkehr ? vV : 0;
      const y0 = scrollY, d = y - y0, { lang } = masse(), dauer = Math.min(1800, 650 + Math.abs(d) / lang * 2000), t0 = performance.now(), nr = ++fahrNr;
      const m0 = umkehr && d ? Math.max(-1.5, Math.min(1.5, v0 * dauer / d)) : 0;
      auto = true; fahrDir = dir; clearTimeout(frei); weck(); dispatchEvent(new CustomEvent("fahrziel", { detail: y })); let gesetzt = null; if (!umkehr) vT = 0;
      requestAnimationFrame(function f(t) {
        if (nr !== fahrNr) return;
        const u = Math.max(0, Math.min(1, (t - t0) / dauer));
        const e = umkehr ? (u ** 3 - 2 * u ** 2 + u) * m0 + (-2 * u ** 3 + 3 * u ** 2) : 1 - (1 - u) ** 4;
        if (gesetzt !== null && Math.abs(scrollY - gesetzt) > 2) { fahrAus(); fahrNr++; return; }
        gesetzt = Math.round(y0 + d * e); scrollTo({ top: y0 + d * e, behavior: "instant" }); gesetzt = scrollY;
        vV = vT ? (scrollY - vY) / Math.max(1, t - vT) : v0; vY = scrollY; vT = t;
        if (u < 1) requestAnimationFrame(f); else frei = setTimeout(() => { if (nr === fahrNr) fahrAus(); }, 200);
      });
    }
    const schub = dir => {
      if (auto && dir === -fahrDir) { const y = ziel(dir); if (y !== null) { fahrZu(y, dir); return true; } }
      if (auto) return true; if (!drin()) return false; const y = ziel(dir); if (y === null) return false; fahrZu(y, dir); return true; };
    let rad = 0, radZeit = 0, radLetzt = 0, radStaerke = 0;
    addEventListener("wheel", e => {
      if (e.ctrlKey || !drin()) return;
      // Trackpad-Schwung: Ereignisse nach dem Flug zählen erst wieder, wenn der Radstrom pausiert hat oder die Stärke wieder wächst
      const t = performance.now(), st = Math.abs(e.deltaY), pause = t - radLetzt > 140, waechst = st > radStaerke * 1.4 + 4;
      radLetzt = t; radStaerke = st;
      if (auto) { e.preventDefault(); const r = Math.sign(e.deltaY); if (r === -fahrDir) schub(r); return; }
      const dir = Math.sign(e.deltaY); if (!dir || ziel(dir) === null) return;
      e.preventDefault();
      if (!pause && !waechst && t - fahrEnde < 900) { rad = 0; return; }
      if (t - radZeit > 250) rad = 0; radZeit = t; rad += e.deltaY;
      if (Math.abs(rad) > 25) { rad = 0; schub(dir); }
    }, { passive: false });
    let fy = null, gefahren = false;
    addEventListener("touchstart", e => { fy = (drin() || auto) && !e.target.closest(".muster") ? e.touches[0].clientY : null; gefahren = false; }, { passive: true });
    addEventListener("touchmove", e => {
      if (fy === null || e.touches.length > 1) return;
      const dy = fy - e.touches[0].clientY, dir = Math.sign(dy);
      if (auto && !gefahren && dir === -fahrDir && Math.abs(dy) > 14) { gefahren = true; schub(dir); return e.preventDefault(); }
      if (auto || gefahren) return e.preventDefault();
      if (!dir || ziel(dir) === null) return;
      e.preventDefault();
      if (Math.abs(dy) > 14) { gefahren = true; schub(dir); }
    }, { passive: false });
    addEventListener("touchend", () => { fy = null; }, { passive: true });
    addEventListener("keydown", e => {
      // Home/End mitten im Flug: Flug vor dem Browser-Sprung beenden. Chrome rechnet den Sprung beim Tastendruck als Strecke; ein weiteres Flugbild verschob sonst das Ende um 26 bis 44 px
      if (auto && (e.key === "Home" || e.key === "End") && !(e.target.closest && e.target.closest("input,textarea,select,[role=slider],[contenteditable]"))) { fahrNr++; fahrAus(); }
      if (e.target.closest && e.target.closest("input,textarea,select,button,a,summary,[role=slider],dialog")) return;
      const dir = { ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (dir && document.documentElement.style.overflow !== "hidden" && schub(dir)) e.preventDefault();
    });
  }

  // ---------- Ziehen zum Drehen, mit Schwung ----------
  function dreher(feld, n, start, zeichne, rund = false) {
    let pos = start, zug = null, tempo = 0, hand = false;
    const regler = $("[role=slider]", feld);
    const dreh = p => {
      pos = rund ? ((p % n) + n) % n : Math.max(0, Math.min(n - 1, p));
      zeichne(Math.round(pos) % n, pos);
      regler.setAttribute("aria-valuenow", Math.round(pos) % n);
      regler.setAttribute("aria-valuetext", Math.round(((Math.round(pos) % n) / n) * 360) + "°");
    };
    feld.addEventListener("pointerdown", e => {
      if (e.target.closest("button,a") || !e.isPrimary) return;
      hand = true; zug = { x: e.clientX, p: pos, t: performance.now() }; tempo = 0; feld.setPointerCapture(e.pointerId); feld.classList.add("gezogen");
    });
    feld.addEventListener("pointermove", e => {
      if (!zug || !e.isPrimary) return;
      // Totzone 6 px: Antippen (mit Fingerzittern) dreht nicht
      if (!zug.weg) { if (Math.abs(e.clientX - zug.x) < 6) return; zug.weg = true; zug.x = e.clientX; }
      // Tempo in Bildern pro Millisekunde, leicht geglättet: Ausrollen dauert bei jeder Bildrate gleich lang
      const t = performance.now(), dt = Math.max(1, t - zug.t), v = pos; dreh(zug.p - ((e.clientX - zug.x) / feld.clientWidth) * n * 1.1);
      tempo = Math.abs(pos - v) > n / 2 ? 0 : tempo * 0.4 + ((pos - v) / dt) * 0.6; zug.t = t;
    });
    const los = () => {
      if (!zug) return; if (performance.now() - zug.t > 80) tempo = 0; zug = null; if (ruhig) return;
      let tz = performance.now();
      (function aus(t = tz + 16.7) { if (zug || Math.abs(tempo) < 0.003) return; const dt = Math.min(64, t - tz); tz = t; dreh(pos + tempo * dt); tempo *= 0.93 ** (dt / 16.7); requestAnimationFrame(aus); })();
    };
    feld.addEventListener("pointerup", los); feld.addEventListener("pointercancel", los);
    regler.addEventListener("keydown", e => {
      const d = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2 }[e.key];
      if (d) { e.preventDefault(); hand = true; dreh(pos + d); }
      else if (e.key === "Home" || e.key === "End") { e.preventDefault(); hand = true; dreh(e.key === "Home" ? 0 : n - 1); }   // ARIA-Regler: Home/End auf Min/Max, nicht die Seite
    });
    return { dreh, get pos() { return pos; }, get gezogen() { return feld.classList.contains("gezogen"); }, get hand() { return hand; } };
  }

  // ---------- Drehansicht mit Varianten (Tag/Abend, Zifferblatt, Material) ----------
  function drehansicht(feld) {
    const D = M.dreh, c = $("canvas", feld), knoepfe = $$("[data-variante]", feld.closest("section") || document);
    // Optional eigene Hochformat-Serien (D.hoch) für schmale Bildschirme, gleiche Grenze wie im CSS
    const schmal = D.hoch ? matchMedia("(max-width:40rem)") : null;
    const ordner = v => (schmal && schmal.matches && D.hoch[v]) || D.varianten[v];
    const cache = {}, satzvon = v => (cache[ordner(v)] ||= serie(ordner(v), D.n, c));
    let jetzt = D.standard, letzt = null, vor = null;   // vor: Schnappschuss des alten Bilds, blendet über der neuen Variante aus
    const leiste = $(".drehleiste i", feld);
    function zeichne(i, p = i) {
      const s = satzvon(jetzt), a = Math.floor(p), u = p - a;
      // Regel 24 FPS: zwischen zwei Drehbildern weich überblenden, damit Schwenk und Ziehen in jedem Frame neu zeichnen
      const ia = ((a % D.n) + D.n) % D.n, ib = D.rund ? (ia + 1) % D.n : Math.min(ia + 1, D.n - 1);
      const m = s.bei(ia, D.n), m2 = u > 0.02 && ib !== ia ? s.bei(ib, D.n) : null;
      // K-008: neue Variante noch nicht geladen: altes Bild bleibt, mit Ladehinweis
      const weg = !m && s.ausfall;
      feld.classList.toggle("laedt", !m && !weg); if (m || weg) feld.removeAttribute("aria-busy"); else feld.setAttribute("aria-busy", "true");
      hinweis(weg ? s : null);
      if (!m) return;
      const sig = ordner(jetzt) + ":" + m.nr + ":" + (m2 ? m2.nr : "") + ":" + p.toFixed(2) + ":" + c.clientWidth + "x" + c.clientHeight;
      if (sig !== letzt) { malen(c, m); if (m2 && m2.nr === ib) malen(c, m2, u); letzt = sig; feld.classList.add("bereit"); if (vor) blende(); }
      if (leiste) leiste.style.transform = `translateX(${(i / (D.n - 1)) * (leiste.parentElement.clientWidth || 0)}px)`;
    }
    // K-010: Hinweis «Das Bild kommt nicht an» mit Knopf «Nochmals» (im Feld, nicht in der Leinwand: role=slider hat keine bedienbaren Kinder)
    const fr = /^fr/i.test(document.documentElement.lang);
    // Live-Region steht von Anfang an leer im Feld; nur der Inhalt wechselt, damit Bildschirmleser den Hinweis vorlesen
    const ansage = document.createElement("div"); ansage.className = "ausfall"; ansage.setAttribute("role", "status"); feld.append(ansage);
    function hinweis(s) {
      const el = ansage;
      if (!s) { if (el.firstChild) el.replaceChildren(); return; }
      if (el.firstChild) return;
      const t = document.createElement("p"), k = document.createElement("button");
      t.textContent = fr ? "L’image n’arrive pas." : "Das Bild kommt nicht an."; k.type = "button"; k.className = "knopf"; k.textContent = fr ? "Réessayer" : "Nochmals";
      k.addEventListener("click", () => { const f = document.activeElement === k; el.replaceChildren(); s.nochmal(); letzt = null; zeichne(Math.round(d.pos) % D.n, d.pos); if (f) c.focus(); });
      el.append(t, k);
    }
    // Variantenwechsel wie bei der Materialwahl weich (280 ms): altes Bild als Schnappschuss darüber, blendet aus, sobald die neue Variante gezeichnet ist
    function schnappschuss() {
      if (ruhig || !feld.classList.contains("bereit") || !c.width) return;
      const b = document.createElement("canvas"), x = b.getContext("2d"); b.width = c.width; b.height = c.height; b.className = "blende"; b.setAttribute("aria-hidden", "true");
      x.drawImage(c, 0, 0);
      const alt = $(".blende", feld);   // mitten in einer Blende: das gerade Sichtbare (neu plus halb ausgeblendetes Altes) festhalten
      if (alt) { x.globalAlpha = parseFloat(getComputedStyle(alt).opacity) || 0; x.drawImage(alt, 0, 0, b.width, b.height); alt.remove(); }
      vor = b;
    }
    function blende() {
      const b = vor; vor = null; c.after(b); void b.offsetWidth; b.style.opacity = 0;
      setTimeout(() => b.remove(), 360);
    }
    const d = dreher(feld, D.n, D.start || 0, zeichne, !!D.rund);
    // start() läuft pro Serie nur einmal (Vorladen); deshalb nach dem Wechsel sofort selbst zeichnen
    const laden = () => { letzt = null; satzvon(jetzt).start(() => zeichne(Math.round(d.pos) % D.n, d.pos)); zeichne(Math.round(d.pos) % D.n, d.pos); };
    for (const k of knoepfe) k.addEventListener("click", () => {
      if (k.dataset.variante !== jetzt) schnappschuss();
      jetzt = k.dataset.variante;
      for (const j of knoepfe) j.setAttribute("aria-pressed", j === k);
      feld.dataset.variante = jetzt; laden();
      document.dispatchEvent(new CustomEvent("variante", { detail: jetzt }));
    });
    addEventListener("resize", () => { letzt = null; zeichne(Math.round(d.pos) % D.n, d.pos); });
    if (schmal) schmal.addEventListener("change", () => { if (feld.classList.contains("bereit")) laden(); });
    new IntersectionObserver((e, o) => {
      if (!e[0].isIntersecting) return; o.disconnect(); laden();
      // andere Varianten leise vorladen, damit der Wechsel sofort sitzt
      // Z-003: erst nach 700 ms Scroll-Ruhe und im Leerlauf, eine Variante nach der anderen
      // Taste F Nr. 1: D.handy_still: am Handy andere Varianten nicht vorladen (projekt: villa-tag teilt sich am Handy nicht mehr den Flug)
      const rest = D.handy_still && innerWidth < 700 ? [] : Object.keys(D.varianten).filter(v => v !== jetzt);
      let still = 0; const scr = () => { still = performance.now(); }; addEventListener("scroll", scr, { passive: true }); scr();
      const leer = f => window.requestIdleCallback ? requestIdleCallback(f, { timeout: 4000 }) : setTimeout(f, 200);
      (function naechste() {
        if (!rest.length) return removeEventListener("scroll", scr);
        if (performance.now() - still < 700) return setTimeout(naechste, 300);
        leer(() => { const v = rest.shift(); satzvon(v).start(() => v === jetzt && zeichne(Math.round(d.pos) % D.n, d.pos)); setTimeout(naechste, 600); });
      })();
    }, { rootMargin: "600px" }).observe(feld);
    if (!ruhig && D.schwenk) new IntersectionObserver((e, o) => {
      if (!e[0].isIntersecting) return; o.disconnect();
      // Schwenk ab dem gezeigten Bild hinaus und zurück (kein Sprung), Weite wie D.schwenk
      const a = d.pos, w = D.schwenk[0] - D.schwenk[1], t0 = performance.now();
      requestAnimationFrame(function f(t) { const u = Math.min(1, (t - t0) / 2400); if (d.gezogen || d.hand) return; d.dreh(a + w * Math.sin(Math.PI * (1 - Math.cos(Math.PI * u)) / 2)); if (u < 1) requestAnimationFrame(f); });
    }, { threshold: 0.5 }).observe(feld);
  }

  // ---------- Materialwahl mit Standbildern: weiches Überblenden ----------
  function wahl(feld) {
    const bilder = $$("img[data-wert]", feld), knoepfe = $$("[data-wert]", feld.closest("section")).filter(k => k.tagName === "BUTTON");
    for (const k of knoepfe) k.addEventListener("click", () => {
      for (const j of knoepfe) j.setAttribute("aria-pressed", j === k);
      // W-004: neues Bild blendet über dem alten ein; das alte bleibt sichtbar, bis das neue deckt
      const alt = bilder.find(b => b.classList.contains("an")), neu = bilder.find(b => b.dataset.wert === k.dataset.wert);
      const nr = feld.__nr = (feld.__nr || 0) + 1;
      if (neu) { neu.loading = "eager"; }
      const zeigen = () => { if (nr !== feld.__nr) return; feld.removeAttribute("aria-busy"); feld.classList.remove("laedt"); wechsel(bilder.find(b => b.classList.contains("an")), neu); };
      if (neu && neu !== alt && !(neu.complete && neu.naturalWidth)) { feld.setAttribute("aria-busy", "true"); feld.classList.add("laedt"); (neu.decode ? neu.decode() : Promise.reject()).then(zeigen, () => neu.addEventListener("load", zeigen, { once: true })); }
      else zeigen();
      document.dispatchEvent(new CustomEvent("variante", { detail: k.dataset.wert }));
    });
    function wechsel(alt, neu) {
      if (neu && alt && neu !== alt && neu.classList.contains("war") && parseFloat(getComputedStyle(neu).opacity) > 0.99) {
        // Rückweg (A, B, A schnell): A liegt noch voll darunter, also nur B oben ausblenden statt hart schneiden
        // andere ältere Bilder sofort unter neu legen, sonst decken sie es bis zum Aufräumen (Runde 3: A,B,C,A)
        for (const b of bilder) if (b !== neu && b !== alt) { b.classList.remove("war"); b.style.opacity = ""; b.style.zIndex = ""; }
        neu.classList.remove("war"); neu.style.opacity = ""; neu.style.zIndex = "0"; neu.classList.add("an");
        alt.style.opacity = getComputedStyle(alt).opacity; alt.style.zIndex = "1"; alt.classList.remove("an"); void alt.offsetWidth; alt.style.opacity = "0";
        clearTimeout(feld.__weg); feld.__weg = setTimeout(() => { for (const b of bilder) { b.style.zIndex = ""; if (b !== neu) { b.classList.remove("war"); b.style.opacity = ""; } } }, 600);
      } else if (neu && neu !== alt) {
        if (alt) { alt.style.opacity = getComputedStyle(alt).opacity; alt.classList.remove("an"); alt.classList.add("war"); }
        neu.classList.remove("war"); neu.style.opacity = ""; void neu.offsetWidth; neu.classList.add("an");
        clearTimeout(feld.__weg); feld.__weg = setTimeout(() => { for (const b of bilder) { b.style.zIndex = ""; if (b !== neu) { b.classList.remove("war"); b.style.opacity = ""; } } }, 600);
      }
    }
  }

  // ---------- Logo-Intro: Wortmarke baut sich auf, ein Tipp überspringt ----------
  function intro() {
    const el = $("#intro"), html = document.documentElement;
    if (!el) return;
    // Entscheid Joss 18.12.: Intro nur beim ersten Betreten der Seite
    const schluessel = "intro:" + location.pathname.replace(/fr\/$/, "");
    let gesehen = false; try { gesehen = !!localStorage.getItem(schluessel); localStorage.setItem(schluessel, "1"); } catch (x) {}
    if (ruhig || gesehen || !window.gsap || /ohneintro/.test(location.search) || html.classList.contains("ohne-intro")) { el.remove(); html.classList.add("intro-aus"); return; }
    const hinten = $$("header, main, footer, .muster");
    html.style.overflow = "hidden"; for (const x of hinten) x.inert = true;
    let zu = false;
    const ende = () => {
      if (zu) return; zu = true; tl.kill();
      // erst inert lösen, sonst schlägt der Fokus auf #inhalt fehl und landet auf body
      html.style.overflow = ""; html.classList.add("intro-aus", "intro-ein"); for (const x of hinten) x.inert = false;
      // Fokus auf die Hauptüberschrift (Screenreader lesen den Seitentitel statt den ganzen Bereich), sonst auf #inhalt
      if (el.contains(document.activeElement)) { const z = $("main h1") || $("#inhalt"); if (z) { z.tabIndex = -1; if (!html.classList.contains("taste")) { z.dataset.still = ""; z.addEventListener("blur", () => delete z.dataset.still, { once: true }); } z.focus({ preventScroll: true }); } else document.activeElement.blur(); }
      setTimeout(() => el.remove(), 700);
      removeEventListener("keydown", taste);
    };
    const taste = e => { if (["Escape", " ", "Enter"].includes(e.key)) { e.preventDefault(); ende(); } };
    el.addEventListener("click", ende); addEventListener("keydown", taste);
    const knopf = $(".weiter", el); if (knopf) knopf.focus({ preventScroll: true });
    el.classList.add("los");
    const tl = gsap.timeline({ defaults: { ease: "expo.out" }, onComplete: ende });
    tl.from($$(".zeichen > *", el), { scale: .4, autoAlpha: 0, rotate: -12, transformOrigin: "50% 50%", duration: 1.1, stagger: .08 })
      .from($$(".wort span", el), { yPercent: 110, duration: 1, stagger: .035 }, .25)
      .from($(".linie", el), { scaleX: 0, transformOrigin: "0 50%", duration: 1.1 }, .5)
      .from($(".claim", el), { autoAlpha: 0, y: 12, duration: .9 }, .85)
      .to({}, { duration: .9 });
    setTimeout(ende, 4200);   // Sicherheitsnetz: nie länger als gut 4 Sekunden
  }

  // ---------- Kopfzeile: hell, sobald sie nicht mehr über einem dunklen Bild liegt ----------
  function kopf() {
    const k = $("#kopf"); if (!k) return;
    const dunkel = $$("[data-dunkel]");
    const pruef = () => {
      const unter = e => { const r = e.getBoundingClientRect(); return r.top < 56 && r.bottom >= 56; };
      k.classList.toggle("fest", !dunkel.some(unter));
      k.classList.toggle("nacht", dunkel.some(e => e.dataset.dunkel === "fest" && unter(e)));
    };
    addEventListener("scroll", pruef, { passive: true }); addEventListener("resize", pruef); pruef();
  }

  // ---------- Kaputte Bilder: dezent (Hintergrundfarbe der Fläche statt Fehlersymbol) ----------
  const bildWeg = i => { i.style.visibility = "hidden"; };
  addEventListener("error", e => { if (e.target && e.target.tagName === "IMG") bildWeg(e.target); }, true);
  addEventListener("DOMContentLoaded", () => { for (const i of $$("img")) if (i.complete && !i.naturalWidth && (i.currentSrc || i.getAttribute("src"))) bildWeg(i); });

  // ---------- Formulare der Musterseite senden nichts ----------
  for (const f of $$("form[data-muster]")) f.addEventListener("submit", e => {
    e.preventDefault();
    const a = $(".antwort", f); a.hidden = false; a.focus();
  });

  // ---------- Musterhinweis unten: aufklappbar, nie ganz weg ----------
  function musterleiste() {
  const hinweis = $(".muster");
  if (hinweis && $(".muster-knopf", hinweis)) {
    const k = $(".muster-knopf", hinweis), b = $(".muster-blatt", hinweis);
    const em = $("em", k), offen = em.textContent;
    // Blatt blendet weich ein (CSS-Animation) und aus (Klasse .geht, dann hidden); unterbrechbar: erneutes Öffnen bricht das Schliessen ab
    let zeit = 0;
    const setze = (auf, sofort) => {
      k.setAttribute("aria-expanded", auf); em.textContent = auf ? hinweis.dataset.zu : offen; clearTimeout(zeit);
      if (auf) { b.classList.remove("geht"); b.hidden = false; }
      else if (b.hidden) b.classList.remove("geht");
      else if (ruhig || sofort) { b.classList.remove("geht"); b.hidden = true; }
      else { b.classList.add("geht"); zeit = setTimeout(() => { b.hidden = true; b.classList.remove("geht"); }, 170); }
    };
    k.addEventListener("click", () => setze(k.getAttribute("aria-expanded") !== "true"));   // D3: Blatt steht im DOM direkt nach dem Knopf, Tab erreicht die Links
    addEventListener("keydown", e => { if (e.key === "Escape" && !b.hidden && k.getAttribute("aria-expanded") === "true") { setze(false); k.focus(); } });
    // Verkleinern (Q-022): bleibt als kleines Schild «Muster» sichtbar, Wahl gilt für die Sitzung
    const zu = $(".muster-zu", hinweis), auf = $(".muster-auf", hinweis);
    let frei = false;   // Schild angeklickt: volle Leiste auch oben zeigen
    const klein = an => { hinweis.classList.toggle("klein", an); setze(false); try { sessionStorage.setItem("musterKlein", an ? "1" : ""); } catch (x) {} };
    if (zu && auf) {
      zu.addEventListener("click", () => { klein(true); auf.focus(); });
      auf.addEventListener("click", () => { frei = true; klein(false); lage(); k.focus(); });
    }
    if (zu && auf) try { if (sessionStorage.getItem("musterKlein")) klein(true); } catch (x) {}
    // Q-026: volle Leiste erst ab 120 px Scrollen; darunter nur das kleine Schild «Muster» (Hinweis ab dem Laden). Kein Zeitgeber.
    // Während einer Flugfahrt zählt das Ziel der Fahrt, nicht die laufende Lage (sonst reagiert die Leiste erst am Ende, ca. 1 s).
    // «Muster» oben angetippt: volle Leiste bis zum nächsten Weg nach unten; wer danach wieder an den Anfang kommt, sieht wieder nur das Schild.
    let zielY = null;
    addEventListener("fahrziel", e => { zielY = e.detail; lage(); });
    const lage = () => {
      const y = zielY ?? scrollY;
      if (frei && y > 120) frei = false;
      const weg = y <= 120 && !frei; if (weg === hinweis.classList.contains("wartet")) return;
      const fokus = hinweis.contains(document.activeElement);
      if (weg && k.getAttribute("aria-expanded") === "true") setze(false);
      hinweis.classList.toggle("wartet", weg);
      // Fokus nicht verlieren: auf das jetzt sichtbare Element setzen
      if (fokus) (weg || hinweis.classList.contains("klein") ? auf : k).focus({ preventScroll: true });
    };
    addEventListener("scroll", lage, { passive: true }); lage();
  }
  }

  // Jedes Teil einzeln: ein Fehler in einem Teil darf das Intro und den Rest nicht aufhalten (Q-025)
  const sicher = f => { try { f(); } catch (x) { console.error(x); } };
  sicher(intro);
  sicher(musterleiste);
  sicher(kopf);
  sicher(() => { const flug = $("[data-fahrt]"); if (flug && M.fahrt) fahrt(flug); });
  sicher(() => { const dfeld = $("[data-dreh]"); if (dfeld && M.dreh) drehansicht(dfeld); });
  sicher(() => { for (const w of $$("[data-wahl]")) wahl(w); });
  window.Kern = { serie, malen, dreher, ruhig };
})();
