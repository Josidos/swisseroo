(() => {
  const BILDER = document.currentScript.dataset.wurzel + "bilder/";
  const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const $ = s => document.querySelector(s);
  const wurzel = document.documentElement, T = document.body.dataset;   // Texte für Meldungen stehen als data-Attribute am body (DE und FR)

  const breite = m => m.naturalWidth || m.width, hoehe = m => m.naturalHeight || m.height;
  const schliessen = b => { if (b && b.close) b.close(); };   // ImageBitmap gibt seinen Speicher erst mit close() frei
  // Bild fertig entschlüsselt und höchstens so gross wie nötig: iPhone-Safari entschlüsselt <img> sonst bei jedem Zeichnen neu
  // F-008: ?diag=1 zeigt eine Textzeile (Weg der Bilder, Strecke, letzte Fahrt); ohne den Parameter nichts, es wird nichts gesendet oder gespeichert
  const DIAG = /[?&]diag=1(&|$)/.test(location.search) ? { weg: { blob: 0, img: 0, roh: 0 }, strecke: "", fahrt: "", el: null } : null;
  const diagZeig = () => {
    if (!DIAG) return;
    if (!DIAG.el) { DIAG.el = document.createElement("div"); DIAG.el.setAttribute("aria-hidden", "true"); DIAG.el.style.cssText = "position:fixed;left:4px;bottom:4px;z-index:99999;font:11px/1.3 monospace;color:#fff;background:rgba(0,0,0,.7);padding:3px 6px;border-radius:4px;pointer-events:none;max-width:calc(100vw - 8px)"; document.body.append(DIAG.el); }
    const w = DIAG.weg; DIAG.el.textContent = `Bitmap aus Blob ${w.blob} · aus img ${w.img} · rohes img ${w.roh} | Strecke ${DIAG.strecke} | ${DIAG.fahrt} | ${DIAG.stufe || "Stufe -"}`;
  };
  const zaehl = (weg, f) => x => { if (DIAG) { DIAG.weg[weg]++; diagZeig(); } f(x); };
  function masz(w, h, ziel, qmax = 1) {
    const r = ziel && ziel.clientWidth ? [ziel.clientWidth, ziel.clientHeight] : [innerWidth, innerHeight];
    const q = Math.min(devicePixelRatio || 1, qmax), s = Math.min(1, Math.max(r[0] * q / w, r[1] * q / h));
    return s < 0.9 ? { resizeWidth: Math.round(w * s), resizeHeight: Math.round(h * s), resizeQuality: "low" } : {};   // fast Zielgrösse: nicht verkleinern
  }
  function vorbereiten(m, ziel, fertig, qmax = 1) {
    if (!window.createImageBitmap) return zaehl("roh", fertig)(m);
    const o = masz(m.naturalWidth, m.naturalHeight, ziel, qmax);
    // Entschlüsseln aus dem Blob läuft neben dem Hauptfaden (aus dem <img> blockiert es je Bild 35 bis 70 ms); die Datei kommt aus dem Cache. Schlägt fetch oder der Blob-Weg fehl: wie bisher aus dem <img>
    const ausImg = () => createImageBitmap(m, o).then(zaehl("img", fertig), () => zaehl("roh", fertig)(m));
    if (!window.fetch) return ausImg();
    fetch(m.currentSrc || m.src).then(r => r.ok ? r.blob() : Promise.reject()).then(b => createImageBitmap(b, o)).then(zaehl("blob", fertig), ausImg);
  }

  // Speicherfenster überall (auch Safari ohne deviceMemory): lange Folgen halten nur das grobe Raster plus ein Fenster um die aktuelle Stelle.
  // Handy und wenig Speicher: ±30 Bilder, Tablet und Computer: ±RADIUS Bilder
  const RADIUS_BREIT = 40;
  const kurz = innerWidth < 700 || (navigator.deviceMemory && navigator.deviceMemory < 4);
  const RADIUS = kurz ? 30 : RADIUS_BREIT, RASTER = 16;   // F-008: die Fahrten laufen über geplante Strecken, das ferne Raster bleibt grob (spart Speicher)
  // Feine Bilder erst nach dem load-Ereignis (und im Leerlauf) nachladen: vorher nur das erste Bild jeder Serie, sonst hält der Bilderstrom das Laden der Seite auf
  const alle = []; let nachLoad = false;
  const freigabe = () => (window.requestIdleCallback || (f => setTimeout(f, 300)))(() => { nachLoad = true; alle.forEach(x => x.anstossen()); }, { timeout: 1500 });
  if (document.readyState === "complete") freigabe(); else addEventListener("load", freigabe, { once: true });
  // Während aktiven Scrollens nichts nachladen oder dekodieren: erst nach 150 ms Ruhe
  let scrollZeit = 0, scrollMerk = false, bewegt = false, ueberblendet = false; const beiScroll = [];   // ueberblendet: F-008 Stufe 3 läuft, nur ein Bild gleichzeitig laden
  // ein einziger Scroll-Lauscher: merkt sich nur die Zeit, die Arbeit läuft einmal pro Bild in requestAnimationFrame
  addEventListener("scroll", () => { scrollZeit = performance.now(); bewegt = true; if (!scrollMerk) { scrollMerk = true; requestAnimationFrame(() => { scrollMerk = false; for (const f of beiScroll) f(); }); } }, { passive: true });
  // erst nach 150 ms Scroll-Ruhe und im Leerlauf starten
  const spaeter = f => { const t = () => performance.now() - scrollZeit < 150 ? setTimeout(t, 160) : (window.requestIdleCallback || (g => setTimeout(g, 50)))(f, { timeout: 1500 }); t(); };
  const einmal = f => { let a = false; return () => { if (!a) { a = true; requestAnimationFrame(() => { a = false; f(); }); } }; };   // höchstens ein Malen pro Bild

  // Bildserie: lädt zuerst grob, dann fein. bei(i) liefert das nächste schon geladene Bild.
  // fenster=true (lange Folgen): dauerhaft nur jedes 8. Bild plus ±RADIUS Bilder um die Stelle, an der man gerade ist.
  // Alles andere wird mit close() freigegeben und kommt wieder, sobald man hinscrollt.
  // Handy-Serien 800x450 (F-006): nur wenn die Leinwand höchstens 800 Bildpunkte breit gezeichnet wird, also gleich scharf, aber 4-mal weniger zu dekodieren
  // klein/: dreh 800x450, Fahrt-Serien hoch 360x640 (immer) und quer 800x450 (F-008: in der Fahrt klein, im Stand blendet das grosse Bild des Halts darüber)
  const klein = (ordner, ziel) => {
    if (!ziel || !(ziel.clientWidth > 0)) return false;
    if (/^(flug|uhr)477-hoch$/.test(ordner)) return true;
    return /^(dreh-(tag|abend)|(flug|uhr)477)$/.test(ordner) && Math.max(ziel.clientWidth / 800, ziel.clientHeight / 450) <= 1;
  };
  function serie(ordner, n, ziel, fenster = false) {
    let quelle = BILDER;
    // F-008: roh = Vorrat der Dateien (Blob, je rund 36 KB) für die geplanten Strecken; entschlüsselt wird erst, wenn die Strecke als nächste gefahren wird
    const roh = Array(n).fill(null), holt = new Set(), rohFehl = new Set(); let format = null;
    const bild = Array(n).fill(null), laedt = new Set(), fehl = new Set(), sperre = new Map();   // sperre: Bild -> {n Versuche, bis Zeitpunkt}: Wiederholung wartet ohne Ladeplatz
    let warte = 0, grobDa = false, gen = 0, gestartet = false, erst = true, laufend = 0, liste = [], mitte = 0, merk = -99, fertigFn = () => {}, uhr = 0, gemeldet = false;
    const halt = new Set(), grob = i => i % RASTER === 0 || i === n - 1 || halt.has(i);   // F-008: die Halte liegen im groben Raster (Ziel der Überblendung, Stufe 3)
    // F-008 Mindestsatz einer Fahrt a→b: Landezone (16 Bilder vor dem Ziel, jedes) und jedes 4. Bild der Strecke
    const mindest = (i, a, b) => (i - a) * (i - b) <= 0 && (Math.abs(i - b) < 16 || i % 4 === 0);
    let scharfBild = null, scharfNr = -1, scharfAn = false, scharfP = null;
    // F-008: geplante Strecken [von, bis, dicht, nurAnfang] in Vorrang-Reihenfolge, str[0] ist die nächste Fahrt.
    // dicht: je 16 Bilder an beiden Halten jedes Bild (dort ist die Kamera langsam), dazwischen jedes 2.; sonst halb so dicht
    let str = [];
    const inStrecke = (i, [a, b, dicht, anfang]) => {
      const lo = Math.min(a, b), hi = Math.max(a, b);
      if (i < lo || i > hi || anfang < 0 || (anfang && Math.abs(i - a) > anfang)) return false;
      const rand = Math.min(i - lo, hi - i) < 16;
      return dicht ? rand || i % 2 === 0 : i % (rand ? 2 : 4) === 0;
    };
    const gewollt = i => !fenster || grob(i) || (str.length ? str.some(x => inStrecke(i, x)) : Math.abs(i - mitte) <= RADIUS);
    const s = { n, ausfall: null, anstossen: () => pumpe() }; alle.push(s);
    const melde = an => { if (an !== gemeldet) { gemeldet = an; if (s.ausfall) s.ausfall(an); } };
    // nächstes Bild und sein Rang: unter 1000 = Strecke der nächsten Fahrt (vom Start her), 1000 = grobes Raster, dann die übrigen Strecken, zuletzt das Fenster
    function naechstes() {
      let best, rang = Infinity;
      for (const i of liste) {
        if (bild[i] || laedt.has(i) || holt.has(i) || fehl.has(i) || !gewollt(i) || (sperre.has(i) && sperre.get(i).bis > performance.now())) continue;
        if (!fenster) return [i, 5000];
        let r = halt.has(i) ? -1 : grob(i) ? 1000 : 9000 + Math.abs(i - mitte);   // F-008: die Halte zuerst (Ziel jeder Überblendung)
        for (let k = 0; k < str.length; k++) if (inStrecke(i, str[k])) { r = Math.min(r, k ? 1000 * (k + 1) + Math.abs(i - str[k][0]) : mindest(i, str[0][0], str[0][1]) ? (Math.abs(i - str[0][1]) <= 16 ? Math.abs(i - str[0][1]) : 20 + Math.abs(i - str[0][0]) / 4) : 400 + Math.abs(i - str[0][0])); break; }
        if (r < rang) { rang = r; best = i; }
      }
      return best === undefined ? undefined : [best, rang];
    }
    const adresse = i => quelle + ordner + "/" + String(i).padStart(3, "0") + ".webp";
    // Datei nur holen (Netz, ohne Entschlüsseln), auch während der Fahrt
    function holen(i, g) {
      holt.add(i);
      fetch(adresse(i)).then(r => r.ok ? r.blob() : Promise.reject()).then(b => { holt.delete(i); if (g === gen) { roh[i] = b; pumpe(); } }, () => { holt.delete(i); if (g === gen) { rohFehl.add(i); pumpe(); } });
    }
    function laden(i, g) {
      laedt.add(i); laufend++;
      if (roh[i] && format && window.createImageBitmap) {   // Datei schon da: nur entschlüsseln, neben dem Hauptfaden
        const b0 = roh[i];
        createImageBitmap(b0, masz(format[0], format[1], ziel)).then(zaehl("blob", b => { if (roh[i] === b0) roh[i] = null; if (g === gen) { laedt.delete(i); laufend--; } if (g !== gen) return schliessen(b); erst = false; if (gewollt(i)) { b.nr = i; bild[i] = b; melde(false); fertigFn(); if (DIAG) s.stand(); } else schliessen(b); pumpe(); }),
          () => { if (g !== gen) return; roh[i] = null; laedt.delete(i); laufend--; const e = sperre.get(i) || { n: 0, bis: 0 }; if (e.n < 3) { const p = 1000 * ++e.n; e.bis = performance.now() + p; sperre.set(i, e); setTimeout(() => { if (g === gen) pumpe(); }, p + 20); } else { fehl.add(i); erst = false; } pumpe(); });   // Befund 1: kein Endlos-Abruf
        return;
      }
      // F-008: Format bekannt: Datei einmal holen (fetch), dann wie oben aus dem Blob entschlüsseln (kein zweiter Abruf über <img>)
      if (fenster && format && window.createImageBitmap && window.fetch && !sperre.has(i)) {
        fetch(adresse(i)).then(r => r.ok ? r.blob() : Promise.reject()).then(b => { if (g !== gen) return; laedt.delete(i); laufend--; roh[i] = b; laden(i, g); },
          () => { if (g !== gen) return; laedt.delete(i); laufend--; sperre.set(i, { n: 1, bis: performance.now() + 1000 }); setTimeout(() => { if (g === gen) pumpe(); }, 1020); });
        return;
      }
      const m = new Image();
      const frei = () => { if (g === gen) { laedt.delete(i); laufend--; } };
      const ok = b => {
        frei();
        if (g !== gen) return schliessen(b);
        erst = false;
        if (gewollt(i)) { b.nr = i; bild[i] = b; melde(false); fertigFn(); if (DIAG) s.stand(); } else schliessen(b);
        pumpe();
      };
      const pausen = [1000, 3000, 8000];
      m.onload = () => { format = [m.naturalWidth, m.naturalHeight]; vorbereiten(m, ziel, ok); };
      m.onerror = () => {
        const e = sperre.get(i) || { n: 0, bis: 0 }; if (e.n < pausen.length) { const p = pausen[e.n++]; e.bis = performance.now() + p; sperre.set(i, e); frei(); setTimeout(() => { if (g === gen) pumpe(); }, p + 20); pumpe(); return; }   // 503 von GitHub: nach 1 s, 3 s und 8 s wiederholen
        frei();
        if (g === gen) { fehl.add(i); erst = false; pumpe(); }
      };
      m.src = adresse(i) + (sperre.has(i) ? "?w=" + sperre.get(i).n : "");
    }
    function pumpe() {
      if (!gestartet) return;
      const g = gen;
      // Bild 0 lädt allein. Fenster-Serien: ist das grobe Raster da, kommen die übrigen Bilder nur noch zu zweit nach, damit das Scrollen nicht ruckelt
      if (fenster && !grobDa) grobDa = liste.every(i => !grob(i) || bild[i] || fehl.has(i));
      const scrollt = performance.now() - scrollZeit < 150;
      // F-008: ist jedes Bild der nächsten Fahrt angefordert, holen bis zu vier weitere Dateien der übrigen Strecken (dicht, ganz) in den Vorrat
      const vorrat = () => {
        if (!fenster || erst || !str.length) return;
        while (g === gen && holt.size < 4) {
          let best, rang = Infinity;
          for (let i = 0; i < n; i++) {
            if (roh[i] || bild[i] || holt.has(i) || laedt.has(i) || rohFehl.has(i) || (sperre.has(i) && sperre.get(i).bis > performance.now()) || fehl.has(i)) continue;
            for (let k = 1; k < str.length; k++) if (inStrecke(i, [str[k][0], str[k][1], true, 0])) { const r = k * 1000 + Math.abs(i - str[k][0]); if (r < rang) { rang = r; best = i; } break; }
          }
          if (best === undefined) return;
          holen(best, g);
        }
      };
      while (g === gen) {
        const x = naechstes();
        if (!x) { if (nachLoad && !ueberblendet) { if (scrollt) { if (fenster && !erst && str.length > 1) { clearTimeout(warte); warte = setTimeout(pumpe, 160); } } else vorrat(); } return; }   // Befund 8: Vorrat erst nach den Prüfungen
        // F-008: Bilder der nächsten Fahrt laden sofort (im Intro, vor load, auch während der Fahrt) und sechs gleichzeitig; alles andere wie bisher erst nach load und Scroll-Ruhe
        const vor = x[1] < 1000;
        if (!erst && !vor && !nachLoad) return;   // wird nach load wieder angestossen
        if (!erst && !vor && scrollt) { clearTimeout(warte); warte = setTimeout(pumpe, 160); return; }
        const maximal = erst || ueberblendet ? 1 : vor ? 6 : fenster && grobDa ? 2 : bewegt ? 3 : 2;   // erst nach Wisch/Scrollen drei gleichzeitig (sechs ruckelten beim Wischen durch warum und referenz2), sonst ruckelt der Seiteneinstieg
        if (laufend >= maximal) { if (!vor && !ueberblendet) vorrat(); return; }
        laden(x[0], g);
      }
    }
    Object.assign(s, {
      start(fertig) {
        if (gestartet) return;
        gestartet = true; if (fertig) fertigFn = fertig;
        if (!bild.some(Boolean)) quelle = klein(ordner, ziel) ? BILDER.replace(/bilder\/$/, "klein/") : BILDER;
        const folge = [0, n - 1];
        for (const st of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += st) if (!folge.includes(i)) folge.push(i);
        // lange Serien auf dem Handy und bei Datensparen nur jedes zweite Bild, das Überblenden füllt die Lücke
        const sparen = (n > 60 && innerWidth < 700) || !!(navigator.connection && navigator.connection.saveData);
        liste = sparen && !fenster ? folge.filter(i => i % 2 === 0 || i === n - 1) : folge;   // F-008: Fahrt-Folgen laden nach Plan (an den Halten jedes Bild)
        const g = gen;
        clearTimeout(uhr);
        uhr = setTimeout(() => { if (g === gen && !bild.some(Boolean)) melde(true); }, 8000);   // nach 8 s ohne ein einziges Bild: Meldung mit «Nochmals»
        pumpe();
      },
      nochmal() { gen++; schliessen(scharfBild); scharfBild = null; scharfNr = -1; scharfAn = false; scharfP = null; laedt.clear(); fehl.clear(); holt.clear(); rohFehl.clear(); sperre.clear(); laufend = 0; erst = true; grobDa = false; gestartet = false; melde(false); s.start(); },
      // Speicher zurückgeben: alle Bitmaps schliessen, die Serie kann später neu gestartet werden
      freigeben() {
        if (!gestartet) return;
        clearTimeout(uhr); clearTimeout(warte); gen++;
        for (let j = 0; j < n; j++) { schliessen(bild[j]); bild[j] = null; roh[j] = null; }
        schliessen(scharfBild); scharfBild = null; scharfNr = -1; scharfAn = false;
        laedt.clear(); fehl.clear(); holt.clear(); rohFehl.clear(); sperre.clear(); scharfP = null; laufend = 0; erst = true; grobDa = false; gestartet = false; merk = -99; melde(false);
      },
      // F-008: Strecken planen (Liste [von, bis, dicht, nurAnfang], die erste ist die nächste Fahrt); was keine Strecke und kein Raster braucht, gibt Speicher zurück
      plan(neu) {
        if (!fenster) return;
        const k = x => Math.max(0, Math.min(n - 1, Math.round(x)));
        neu = neu.map(([a, b, d, f]) => [k(a), k(b), !!d, f || 0]);
        if (JSON.stringify(neu) === JSON.stringify(str)) return;
        str = neu;
        for (let j = 0; j < n; j++) if (bild[j] && !gewollt(j)) { schliessen(bild[j]); bild[j] = null; }
        s.stand();
        if (gestartet) pumpe();
      },
      // F-008: bis zu welchem Bild die Strecke a→b ab a lückenlos geladen ist
      front(a, b) {
        if (!fenster) return b;
        a = Math.round(a); b = Math.round(b);
        const d = Math.sign(b - a) || 1, x = [a, b, true, 0];
        let f = a;
        for (let i = a; i !== b + d; i += d) { if (!inStrecke(i, x)) continue; if (!bild[i] && !fehl.has(i)) return f; f = i; }
        return b;
      },
      halte(l) { for (const i of l) halt.add(i); },
      // F-008: ist der Mindestsatz der Fahrt a→b geladen?
      mindestDa(a, b) { return s.fehlt(a, b) === 0; },
      // F-008: wie viele Bilder des Mindestsatzes fehlen noch
      fehlt(a, b, dicht) {   // dicht: jedes 2. Bild (an den Halten jedes), sonst der Mindestsatz
        a = Math.max(0, Math.min(n - 1, Math.round(a))); b = Math.max(0, Math.min(n - 1, Math.round(b)));   // Befund 12
        const x = [a, b, true, 0];
        let z = 0; for (let i = Math.min(a, b); i <= Math.max(a, b); i++) if ((dicht ? inStrecke(i, x) : mindest(i, a, b)) && !bild[i] && !fehl.has(i)) z++;
        return z;
      },
      // F-008: grosses Bild eines Halts (nur wenn die Fahrt aus klein/ läuft)
      scharf(i) {
        if (!gestartet || quelle === BILDER) return Promise.resolve(null);
        if (scharfNr === i) return scharfP || Promise.resolve(scharfBild);   // Befund 5: läuft der Abruf noch, auf ihn warten
        const g = gen; schliessen(scharfBild); scharfBild = null; scharfAn = false; scharfNr = i;
        const pr = scharfP = fetch(BILDER + ordner + "/" + String(i).padStart(3, "0") + ".webp").then(r => r.ok ? r.blob() : Promise.reject()).then(b => createImageBitmap(b))
          .then(m => { if (g !== gen || scharfP !== pr) { schliessen(m); return null; } m.nr = i; scharfBild = m; return m; }, () => { if (g === gen && scharfP === pr) { scharfNr = -1; scharfP = null; } return null; });   // nur der eigene Abruf zählt
        return pr;
      },
      zeigeScharf(i) { scharfAn = scharfNr === i && !!scharfBild; },
      scharfBei(i) { return scharfAn && scharfNr === i ? scharfBild : null; },
      stand() {
        if (!DIAG || !fenster || !str.length) return;
        let da = 0, alle = 0;
        for (let i = 0; i < n; i++) if (inStrecke(i, str[0])) { alle++; if (bild[i]) da++; }
        let md = 0, ma = 0; for (let i = 0; i < n; i++) if (mindest(i, str[0][0], str[0][1])) { ma++; if (bild[i]) md++; }
        DIAG.strecke = `${ordner}${quelle === BILDER ? "" : " klein"} ${str[0][0]}→${str[0][1]}: ${da}/${alle}, Mindest ${md}/${ma}, fehl ${fehl.size}`; diagZeig();
      },
      fokus(i) {
        if (!fenster || !gestartet || Math.abs(i - merk) < 4) return;
        merk = mitte = i;
        for (let j = 0; j < n; j++) if (bild[j] && !gewollt(j)) { schliessen(bild[j]); bild[j] = null; }
        pumpe();
      },
      bei(i, weit = n, p = i) {
        const z = p > i ? 1 : -1;   // F-008: liegt die Stelle über i, zuerst das Bild darüber (Abweichung höchstens ein Bild)
        for (let d = 0; d < weit; d++) {
          if (bild[i + z * d]) return bild[i + z * d];
          if (bild[i - z * d]) return bild[i - z * d];
        }
        return null;
      },
    });
    return s;
  }

  // Meldung «Das Bild kommt nicht an» mit Knopf «Nochmals». unten=true: unter dem Feld statt darüber (Felder mit role=slider haben keine bedienbaren Kinder).
  function meldung(ort, s, unten) {
    let el = unten ? ort.nextElementSibling : ort.querySelector(":scope > .ausfall");
    if (!el || !el.classList.contains("ausfall")) {
      el = document.createElement("div"); el.className = "ausfall" + (unten ? " unten" : ""); el.setAttribute("role", "status");
      if (unten) ort.after(el); else ort.append(el);
    }
    s.ausfall = an => {
      if (an) {
        const p = document.createElement("p"), k = document.createElement("button");
        p.textContent = T.ausfall; k.type = "button"; k.textContent = T.nochmal;
        k.addEventListener("click", () => s.nochmal());
        el.replaceChildren(p, k); el._von = s; ort.classList.add("ausfall-an");
      } else if (el._von === s) { el.replaceChildren(); el._von = null; ort.classList.remove("ausfall-an"); }
    };
  }

  // Text in die Zwischenablage (auch ohne Berechtigung für die neue Schnittstelle)
  async function kopieren(text) {
    try { await navigator.clipboard.writeText(text); }
    catch { const t = document.createElement("textarea"); t.value = text; t.setAttribute("readonly", ""); t.style.cssText = "position:fixed;opacity:0"; document.body.append(t); t.select(); document.execCommand("copy"); t.remove(); }
  }

  function malen(c, m, deckung = 1) {
    const q = Math.min(devicePixelRatio || 1, 1);
    const k = Math.min(1, 1600 / Math.max(1, c.clientWidth * q)), w = Math.round(c.clientWidth * q * k), h = Math.round(c.clientHeight * q * k);   // Leinwand höchstens 1600 px breit
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext("2d", { alpha: false }), s = Math.max(w / breite(m), h / hoehe(m));
    const bw = breite(m) * s, bh = hoehe(m) * s;
    x.globalAlpha = deckung;
    x.drawImage(m, (w - bw) / 2, (h - bh) / 2, bw, bh);
    x.globalAlpha = 1;
  }

  // Bild zur Position: das nächstgelegene ganze Bild
  function mischen(c, s, p, weit = 14) {
    // immer ein ganzes, scharfes Bild: Überblenden zweier Bilder wirkt verschwommen (Rückmeldung Joss 18.12.)
    s.fokus(Math.round(p));
    const m0 = (s.scharfBei && s.scharfBei(Math.round(p))) || s.bei(Math.round(p), weit, p);
    if (m0) malen(c, m0);
    return m0;
  }

  // ---------- Bildfahrt beim Scrollen: einmal für das Haus, einmal für die Uhr ----------
  function fahrt(ort, sofort) {
    const leinwand = ort.querySelector("canvas"), balken = ort.querySelector(".fortschritt");
    const sprueche = [...ort.querySelectorAll(".spruch")];
    // feine Folgen (477 Bilder): nur ein Fenster um die aktuelle Stelle im Speicher halten
    const nq = +ort.dataset.nq || 120, nh = +ort.dataset.nh || 120, buehne = ort.querySelector(".buehne");
    const quer = serie(ort.dataset.quer, nq, leinwand, nq > 200), hoch = serie(ort.dataset.hoch, nh, leinwand, nh > 200);
    meldung(buehne, quer); meldung(buehne, hoch);
    const satz = () => (innerWidth / innerHeight < 0.8 ? hoch : quer);
    let ist = 0, soll = 0, letztes = null, laeuft = false, zuletzt = 0, bereit = sofort, auto = false, fahrtNr = 0, ruheBis = 0, blendet = false, scharfLauf = -1, warteBlende = null, schonBis = 0;

    function schritt(t) {
      // zeitbasiert, damit langsame Geräte nicht hinterherhinken
      ist = auto ? soll : ist + (soll - ist) * (1 - Math.exp(-Math.min(400, t - zuletzt) / 170));   // bei der Fahrt zum nächsten Text exakt mitlaufen
      zuletzt = t;
      if (Math.abs(soll - ist) < 0.0004) ist = soll;
      // Bildnummer gehört zur Signatur: ein feineres Bild, das nachgeladen wurde, ersetzt das grobe
      const s = satz(), p = ist * (s.n - 1), b = s.bei(Math.round(p), 14, p), sig = s.n + ":" + p.toFixed(2) + ":" + innerWidth + ":" + (b && b.nr);
      if (!blendet && scharfLauf < 0 && sig !== letztes && mischen(leinwand, s, p)) letztes = sig;
      if (DIAG && auto) DIAG.z.push([t, b ? b.nr : -1]);
      balken.style.transform = `scaleX(${ist})`;
      for (const e of sprueche) {
        const o = Math.max(0, Math.min(1, (ist - e.dataset.von) / 0.05, (e.dataset.bis - ist) / 0.05));
        e.style.opacity = o;
        e.style.transform = `translateY(${(1 - o) * 18}px)`;
      }
      if (ist !== soll) requestAnimationFrame(schritt); else { laeuft = false; plane(); }
    }
    function weck() {
      const r = ort.getBoundingClientRect();
      soll = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      if (!laeuft && (r.bottom < -50 || r.top > innerHeight + 50) && ist !== soll && Math.abs(ist - soll) > 0) { ist = soll; letztes = null; return; }   // Bühne ausser Bild: nicht malen
      if (!laeuft) { laeuft = true; zuletzt = performance.now() - 16; requestAnimationFrame(schritt); }
    }
    if (ruhig) return;
    beiScroll.push(weck);
    // Halt nur bei den Texten: jeder Wisch fährt flüssig zum nächsten Text, dazwischen kann man nicht anhalten (Wunsch Joss 18.12.)
    const halte = [...new Set([0, 1, ...sprueche.map(e => +e.dataset.von < 0 ? 0 : +e.dataset.bis > 1 ? 1 : (+e.dataset.von + +e.dataset.bis) / 2)])].sort((a, b) => a - b);
    for (const s of [quer, hoch]) s.halte(halte.map(h => Math.round(h * (s.n - 1))));
    const masse = () => { const r = ort.getBoundingClientRect(); return { oben: scrollY + r.top, lang: Math.max(1, r.height - innerHeight), r }; };
    const gesperrt = () => wurzel.style.overflow === "hidden" || wurzel.classList.contains("menue-offen") || wurzel.classList.contains("offen") || !!document.querySelector("dialog[open]");
    const drin = () => { if (gesperrt()) return false; const { r } = masse(); return r.top <= 2 && r.bottom >= innerHeight - 2; };
    const ziel = dir => {
      const { oben, lang } = masse(), p = (scrollY - oben) / lang;
      const k = dir > 0 ? halte.find(h => h > p + .004) : [...halte].reverse().find(h => h < p - .004);
      return k === undefined ? null : oben + k * lang;
    };
    // F-008: Strecken ab einer Stelle p (0 bis 1): zum nächsten Halt dicht, zurück zum vorigen halb so dicht, vom nächsten zum übernächsten nur der Anfang
    function strecken(p, n1) {
      const i = halte.findIndex(h => Math.abs(h - p) < .004);
      const vor = i >= 0 ? halte[i + 1] : halte.find(h => h > p), zur = i >= 0 ? halte[i - 1] : [...halte].reverse().find(h => h < p), vor2 = vor === undefined ? undefined : halte[halte.indexOf(vor) + 1];
      const l = [];
      if (vor !== undefined) l.push([p * n1, vor * n1, true]);
      if (zur !== undefined) l.push([p * n1, zur * n1, vor === undefined]);   // am Ende ist zurück die nächste Fahrt
      if (vor2 !== undefined) l.push([vor * n1, vor2 * n1, true, 24]);   // schnelles Wischen: die übernächste Fahrt kann sofort anfahren
      // alle weiteren Strecken vorwärts nur als Dateien im Vorrat (-1: kein Bitmap), nicht bei Datensparen
      if (!(navigator.connection && navigator.connection.saveData)) for (let j = halte.indexOf(vor2) + 1; vor2 !== undefined && j > 0 && j < halte.length; j++) l.push([halte[j - 1] * n1, halte[j] * n1, true, -1]);
      return l;
    }
    // steht die Fahrt: die Strecken ab hier planen
    function plane() {
      if (ruhig || !bereit || auto) return;
      const s = satz(); s.plan(strecken(ist, s.n - 1)); scharfStand(s);
    }
    // F-008: im Stand an einem Halt das grosse Bild in 200 ms über das kleine blenden (gleicher Ausschnitt)
    function scharfStand(s, nr) {
      if (!halte.some(h => Math.abs(h - ist) < .004)) return;
      const i = Math.round(ist * (s.n - 1)), auto2 = () => nr ? nr !== fahrtNr : auto;   // nr: Überblendung schon in der letzten, fast stehenden Phase der Fahrt
      s.scharf(i).then(m => {
        if (!m || auto2() || satz() !== s || Math.round(ist * (s.n - 1)) !== i || s.scharfBei(i) || scharfLauf === i) return;
        let t0 = 0; scharfLauf = i;
        requestAnimationFrame(function f(t) {
          if (!t0) t0 = t;
          if (auto2() || satz() !== s || Math.round(ist * (s.n - 1)) !== i) { scharfLauf = -1; letztes = null; return; }
          const u = Math.min(1, (t - t0) / 110), b = s.bei(i, 14);
          if (u < 1) { if (b) malen(leinwand, b); malen(leinwand, m, u); requestAnimationFrame(f); }
          else { malen(leinwand, m); s.zeigeScharf(i); scharfLauf = -1; }   // Schluss: nur noch das grosse Bild
        });
      });
    }
    // F-008, drei Stufen: 1 Mindestsatz da: sofort fliegen. 2 fehlt: sichtbare Antwort, warten bis höchstens 1.2 s, dann fliegen. 3 immer noch nicht: ruhige Überblendung zum Zielbild (700 ms)
    function fahrZu(y) {
      const { oben: o0, lang } = masse(), s = satz(), n1 = s.n - 1, k = (y - o0) / lang, a = (scrollY - o0) / lang * n1, b = k * n1, dir = Math.sign(b - a);
      const ab = strecken(k, n1), weiter = ab.find(x => Math.sign(x[1] - x[0]) === dir && Math.abs(x[0] - b) < 1);
      s.plan([[a, b, true], ...(weiter ? [[weiter[0], weiter[1], true, 24]] : []), ...ab.filter(x => x[3] === -1 && dir > 0)]);
      const nr = ++fahrtNr, t0 = performance.now();
      auto = true; if (DIAG) DIAG.z = [];
      if (halte.some(h => Math.abs(h - k) < .004)) s.scharf(Math.round(b));   // F-008: grosses Bild des Ziel-Halts schon beim Losfahren holen
      const stufe = (st, ms) => { ort.dataset.stufe = st; if (DIAG) { DIAG.stufe = "Stufe " + st + (ms == null ? "" : " (" + Math.round(ms) + " ms)"); diagZeig(); } };
      const kurve = u => u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      function fliege() {
        const y0 = scrollY, d = y - y0, dauer = Math.min(1800, 700 + Math.abs(d) / lang * 2200);
        let tv = 0, tl = performance.now(), scharfLos = false; weck();
        requestAnimationFrame(function f(t) {
          if (nr !== fahrtNr) return;   // neue Eingabe hat die Fahrt abgebrochen
          const dt = Math.max(0, Math.min(50, t - tl)); tl = t;
          const u = Math.min(1, (tv + dt) / dauer), e = kurve(u); tv = u * dauer;
          const y1 = y0 + d * e; scrollTo({ top: y1, behavior: "instant" });
          // gleich in diesem Bildschirmbild malen (über das Scroll-Ereignis käme das Bild ein Bild zu spät)
          soll = Math.min(1, Math.max(0, (y1 - o0) / lang)); if (soll !== ist) { ist = soll; laeuft = true; zuletzt = t; schritt(t); }
          if (!scharfLos && u > .5 && Math.round(ist * n1) === Math.round(b)) { scharfLos = true; scharfStand(s, nr); }
          if (u < 1) requestAnimationFrame(f); else { auto = false; diagFahrt(); plane(); }   // angekommen: gleich planen und scharf überblenden
        });
      }
      function blende() {
        const m0 = s.bei(Math.round(a), 14), m1 = s.bei(Math.round(b), s.n), tb = performance.now();
        blendet = ueberblendet = true; ort.classList.add("blendet");
        scrollTo({ top: y, behavior: "instant" }); soll = ist = k; laeuft = true; zuletzt = tb; schritt(tb);
        let t1 = 0;
        requestAnimationFrame(function f(t) {
          if (nr !== fahrtNr) { blendet = ueberblendet = false; ort.classList.remove("blendet"); letztes = null; return; }
          if (!t1) { t1 = t; requestAnimationFrame(f); return; }   // erst nach dem Sprung überblenden
          const u = Math.min(1, (t - t1) / 700);
          if (m0) malen(leinwand, m0); if (m1) malen(leinwand, m1, u < .5 ? 2 * u * u : 1 - (-2 * u + 2) ** 2 / 2);
          if (u < 1) requestAnimationFrame(f);
          else { blendet = ueberblendet = false; ort.classList.remove("blendet"); letztes = null; auto = false; laeuft = true; zuletzt = t; schritt(t); plane(); }
        });
      }
      const los = ms => s.mindestDa(a, b) && (ms >= 250 || s.fehlt(a, b, true) === 0);   // fehlt nur die Verfeinerung, höchstens 250 ms auf sie warten (flüssige Mitte)
      if (los(0)) { stufe("1"); fliege(); return; }
      stufe("2"); ort.classList.add("wartet");
      const jetzt = () => { warteBlende = null; ort.classList.remove("wartet"); stufe("3"); blende(); };
      warteBlende = jetzt;
      const f0 = s.fehlt(a, b); let geschaetzt = false;
      requestAnimationFrame(function w() {
        if (nr !== fahrtNr || warteBlende !== jetzt) { if (nr !== fahrtNr) ort.classList.remove("wartet"); if (warteBlende === jetzt) warteBlende = null; return; }
        const ms = performance.now() - t0;
        if (los(ms)) { warteBlende = null; ort.classList.remove("wartet"); stufe("2", ms); fliege(); return; }
        // nach 300 ms schätzen: reicht das Tempo bis 1.2 s nicht, gleich überblenden statt zu warten
        if (!geschaetzt && ms >= 300) { const f = s.fehlt(a, b); if (f < f0 || ms >= 600) { geschaetzt = true; const tempo = (f0 - f) / ms; if (f > 2 * tempo * (1200 - ms)) { jetzt(); return; } } }   // Befund 7   // nur wenn es klar nicht reicht
        if (ms >= 1200) { jetzt(); return; }
        requestAnimationFrame(w);
      });
    }
    function diagFahrt() {
      if (!DIAG || !DIAG.z || DIAG.z.length < 2) return;
      const z = DIAG.z; let still = 0, max = 0;
      for (let i = 1; i < z.length; i++) if (z[i][1] === z[i - 1][1]) { still += z[i][0] - z[i - 1][0]; max = Math.max(max, still); } else still = 0;
      DIAG.fahrt = `Fahrt: ${new Set(z.map(x => x[1])).size} verschiedene Bilder / ${z.length} Bildschirmbilder, längster Stillstand ${Math.round(max)} ms`; diagZeig();
    }
    // Jede neue Eingabe (Rad, Finger, Taste, Mausklick) bricht die Fahrt ab und lässt den Browser selbst weiterscrollen
    // F-008: ein neuer Wisch, während die Fahrt noch auf Bilder wartet, blendet sofort zum Ziel über (statt die Fahrt abzubrechen)
    const stopp = () => { if (!auto) return false; if (warteBlende) { warteBlende(); schonBis = performance.now() + 400; return true; } if (blendet || performance.now() < schonBis) return true; fahrtNr++; auto = false; ruheBis = performance.now() + 400; weck(); diagFahrt(); plane(); return true; };
    const schub = dir => { if (auto) return true; if (!drin()) return false; const y = ziel(dir); if (y === null) return false; fahrZu(y); return true; };
    let rad = 0, radZeit = 0;
    // Befund 6: Klicks auf Links, Knöpfe und Menü brechen keine Fahrt ab
    addEventListener("pointerdown", e => { if (e.target.closest && e.target.closest("a,button,input,select,textarea,summary,label,header,nav,[role=dialog]")) return; stopp(); }, { passive: true });
    addEventListener("wheel", e => {
      if (e.ctrlKey || !drin()) return;
      // Befund 4: eine Geste endet erst nach 250 ms Ruhe; ihr Nachlauf (Trackpad) bricht nichts ab und scrollt nicht frei weiter
      // während der Fahrt: Rad schlucken; nur eine neue Geste (nach 250 ms Pause) bricht ab, der Nachlauf derselben Geste nicht
      const t = performance.now(), neu = t - radZeit > 250; radZeit = t;
      if (neu) rad = 0;
      if (auto) { e.preventDefault(); if (neu) stopp(); return; }
      if (t < ruheBis) return;   // nach einem Abbruch 400 ms frei scrollen wie bisher
      const dir = Math.sign(e.deltaY); if (!dir || ziel(dir) === null) return;
      e.preventDefault();
      rad += e.deltaY;
      if (Math.abs(rad) > 25) { rad = 0; schub(dir); }
    }, { passive: false });
    let fy = null, gefahren = false;
    addEventListener("touchstart", e => { if (e.target.closest && e.target.closest("a,button,input,select,textarea,summary,label,header,nav,[role=dialog]")) { fy = null; return; } stopp(); fy = drin() ? e.touches[0].clientY : null; gefahren = false; }, { passive: true });   // F-008: ein neuer Wisch während der Fahrt fährt ab hier weiter (kein freies Scrollen durch ungeladene Bilder)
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
      if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
      // Knöpfe, Links, Formularfelder, Regler und offene Dialoge behalten ihre eigenen Tasten
      if (e.target.closest && e.target.closest("input,textarea,select,button,a,summary,[role=slider],[contenteditable]")) return;
      if (gesperrt()) return;
      const dir = { ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (!dir) return;
      if (stopp() && e.repeat) return e.preventDefault();
      if (schub(dir)) e.preventDefault();
    });
    let satzJetzt = satz();
    addEventListener("resize", () => {
      letztes = null;
      const s = satz();
      if (s !== satzJetzt) {   // Befund 2: Drehen während Blende oder Scharf: Bitmaps des alten Satzes werden gleich geschlossen
        satzJetzt = s;
        if (auto || blendet || scharfLauf >= 0) { fahrtNr++; auto = blendet = ueberblendet = false; scharfLauf = -1; warteBlende = null; ort.classList.remove("wartet", "blendet"); }
      } (s === hoch ? quer : hoch).freigeben();   // die Serie, die nicht gebraucht wird, gibt ihren Speicher zurück
      if (bereit && frei) { plane(); s.start(weck); }
      weck();
    });
    // Flugbilder erst nach dem Logo-Intro anfordern, damit das Intro schnell lädt
    const h0 = document.documentElement;
    let frei = !(h0.classList.contains("mitintro") && !h0.classList.contains("intro-aus"));   // false, solange das Intro läuft
    // F-008: Das Intro ist die Ladezeit: sobald das Logo spielt (seine Bilder sind da), lädt die erste Strecke; übersprungen: sofort
    const los = () => { if (frei) return; frei = true; if (bereit) { plane(); satz().start(weck); } };
    if (!frei) { addEventListener("intro-spielt", los, { once: true }); addEventListener("intro-ende", los, { once: true }); }
    if (sofort) { if (frei) { plane(); satz().start(weck); } }
    else new IntersectionObserver((e, o) => {
      if (!e[0].isIntersecting) return;
      o.disconnect();
      bereit = true;
      if (frei) { plane(); satz().start(weck); }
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
      removeEventListener("keydown", taste); dispatchEvent(new Event("intro-ende")); setTimeout(() => { el.remove(); for (const b of Object.values(bild)) schliessen(b); }, 1000);   // Logo-Bilder werden nicht mehr gebraucht
    };
    el.addEventListener("click", ende);
    const knopf = el.querySelector(".weiter"); if (knopf) { try { knopf.focus({ preventScroll: true, focusVisible: false }); } catch { knopf.focus({ preventScroll: true }); }
      addEventListener("keydown", () => document.documentElement.classList.add("tast"), { once: true, capture: true }); }   // Ring am Knopf nur bei Tastaturbenutzung
    addEventListener("keydown", taste);
    // ganzes Logo zeigen (einpassen statt beschneiden), auch am Handy
    const passen = (m, d = 1) => { const q = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(c.clientWidth * q), h = Math.round(c.clientHeight * q); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const x = c.getContext("2d"), s = Math.min(w / breite(m), h / hoehe(m)) * 0.94, bw = breite(m) * s, bh = hoehe(m) * s; if (d === 1) x.clearRect(0, 0, w, h); x.globalAlpha = d; x.drawImage(m, (w - bw) / 2, (h - bh) / 2.4, bw, bh); x.globalAlpha = 1; };
    const zeigen = i => { if (bild[i]) passen(bild[i]); };
    const spielen = () => {
      if (zu) return;
      el.classList.add("spielt"); dispatchEvent(new Event("intro-spielt"));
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
      m.onload = () => vorbereiten(m, c, b => { bild[i] = b; fertig(); }, 1.5); m.onerror = fertig;
      if (window.BILD) { if (window.BILD[p]) m.src = window.BILD[p]; else fertig(); } else m.src = BILDER + p + ".webp";
    }
    setTimeout(() => { if (!el.classList.contains("spielt")) spielen(); }, 1200);
    setTimeout(() => { if (!zu) ende(); }, Math.max(0, 3500 - performance.now()));   // harte Obergrenze: 3.5 s nach Ladebeginn   // langsame Verbindung: nach 1.5 s mit dem, was da ist
  })();

  fahrt($("#flug"), $("#flug") === document.querySelector("main section"));   // sofort nur, wenn die Kamerafahrt zuoberst steht
  fahrt($("#uhr"), false);

  const kopf = $("#kopf"), drehort = $("#drehen"), fahrten = [$("#flug"), $("#uhr")];
  // neue Startseite: über dem grossen Bild bleibt die Kopfzeile durchsichtig (gleiche Bedingung wie in stil.css)
  const ueberBild = drehort.classList.contains("start") ? matchMedia("(min-width:48rem) and (min-aspect-ratio:5/4) and (min-height:30rem)") : null;
  if (ueberBild) fahrten.push(drehort.querySelector(".start-buehne"));
  function kopffarbe() {
    const unter = e => { const r = e.getBoundingClientRect(); return r.top < 60 && r.bottom >= 60; };
    const nacht = unter(drehort) && !(ueberBild && ueberBild.matches && drehort.querySelector(".start-buehne").getBoundingClientRect().bottom >= 60);
    kopf.classList.toggle("nacht", nacht);
    kopf.classList.toggle("fest", !nacht && !fahrten.some(unter));
  }
  beiScroll.push(kopffarbe);
  addEventListener("resize", () => { kopffarbe(); zeig(); });

  // ---------- Drehansicht ----------
  const feld = $("#drehbild"), drehcanvas = $("#drehcanvas"), punkt = $(".drehleiste i");
  const sets = { tag: serie("dreh-tag", 60, drehcanvas), abend: serie("dreh-abend", 60, drehcanvas) };
  meldung(feld, sets.tag, true); meldung(feld, sets.abend, true);
  let art = feld.dataset.start || "tag", vorher = null, misch = 1, pos = 22, zug = null, tempo = 0;

  function zeig() {
    const i = Math.round(pos), m = sets[art].bei(i);
    if (!m) return;
    const a = misch < 1 && vorher ? sets[vorher].bei(i) : null;
    if (a) { malen(drehcanvas, a); malen(drehcanvas, m, misch); } else mischen(drehcanvas, sets[art], pos, 60);
    punkt.style.left = (pos / 59) * 100 + "%";
    feld.setAttribute("aria-valuenow", i);
  }
  const malZeig = einmal(zeig), dreh = p => { pos = Math.max(0, Math.min(59, p)); malZeig(); };

  new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return;
    o.disconnect();
    spaeter(() => sets[art].start(zeig));
  }, { rootMargin: "300px" }).observe(feld);

  feld.addEventListener("pointerdown", e => { if (e.target.closest("button")) return; zug = { x: e.clientX, p: pos }; tempo = 0; feld.setPointerCapture(e.pointerId); });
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
    const alt = vorher, fertig = () => { if (vorher === alt && alt !== art) { sets[alt].freigeben(); vorher = null; } };   // die andere Tageszeit gibt ihren Speicher zurück, sobald die Überblendung vorbei ist
    if (ruhig) { misch = 1; zeig(); fertig(); return; }
    const t0 = performance.now();
    misch = 0;
    requestAnimationFrame(function f(t) {
      misch = Math.min(1, Math.max(0, (t - t0) / 600));
      zeig();
      if (misch < 1) requestAnimationFrame(f); else fertig();
    });
  });

  // ---------- Anfrage: öffnet das Mailprogramm, sendet selbst nichts ----------
  $("#anfrage").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, d = new FormData(f);
    const text = f.dataset.text.replaceAll("\\n", "\r\n").replace("{was}", d.get("was")).replace("{stand}", d.get("stand"));
    location.href = `mailto:${f.dataset.mail}?subject=${encodeURIComponent(f.dataset.betreff)}&body=${encodeURIComponent(text)}`;
    mailhilfe(f.querySelector(".mailhilfe"), text, f.dataset.mail);
  });
  // Hinweis nach dem Absenden: ohne Mailprogramm passiert sonst sichtbar nichts. Der Text lässt sich kopieren.
  function mailhilfe(el, text, adresse) {
    const p = document.createElement("p"), k = document.createElement("button");
    p.textContent = T.mailhinweis.replace("{mail}", adresse);
    k.type = "button"; k.textContent = T.textkopieren;
    let uhr = 0;
    k.addEventListener("click", async () => {
      await kopieren(text);
      clearTimeout(uhr); k.textContent = T.kopiert;
      uhr = setTimeout(() => { k.textContent = T.textkopieren; }, 1800);
    });
    el.replaceChildren(p, k);
  }

  kopffarbe();

  // ---------- Beispiel mit Varianten (Musteruhr): ziehen zum Drehen, Knopf wählt die Variante ----------
  for (const vfeld of document.querySelectorAll(".variantenbild")) {
    const c = vfeld.querySelector("canvas"), vknoepfe = [...vfeld.closest("section").querySelectorAll("[data-variante]")], vpunkt = vfeld.querySelector(".drehleiste i");
    const n = +vfeld.dataset.n || 60, vsets = {};
    let art = vknoepfe[0].dataset.variante, pos = +vfeld.dataset.start || 0, zug = null, tempo = 0;
    const quadrat = () => c.clientWidth / Math.max(1, c.clientHeight) < 1.3;   // Handy: quadratische Fläche, eigene Serie mit mittiger Uhr
    const satz = a => {
      const s = quadrat() ? a + "-q" : a;
      if (!vsets[s]) { vsets[s] = serie(s, n, c); meldung(vfeld, vsets[s], true); }
      for (const [k, x] of Object.entries(vsets)) if (k !== s) x.freigeben();   // nur die gezeigte Variante bleibt im Speicher
      return vsets[s];
    };
    const zeig = () => { const m = satz(art).bei(Math.round(pos) % n); if (m) malen(c, m); vpunkt.style.left = (pos / (n - 1)) * 100 + "%"; vfeld.setAttribute("aria-valuenow", Math.round(pos)); };
    const malZeig = einmal(zeig), dreh = p => { pos = ((p % n) + n) % n; malZeig(); };   // ganze Drehung, läuft ringsum
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); spaeter(() => satz(art).start(zeig)); } }, { rootMargin: "300px" }).observe(vfeld);
    vfeld.addEventListener("pointerdown", e => { if (e.target.closest("button")) return; zug = { x: e.clientX, p: pos }; tempo = 0; vfeld.setPointerCapture(e.pointerId); });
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
  for (const k of document.querySelectorAll(".kopie")) {
    const alt = k.textContent, st = k.parentElement.querySelector("[role=status]");   // Originaltext nur einmal sichern
    let uhr = 0;
    k.addEventListener("click", async () => {
      await kopieren(k.dataset.kopie);
      clearTimeout(uhr);   // zwei schnelle Klicks: Zeitgeber neu starten
      k.textContent = k.dataset.ok; if (st) st.textContent = k.dataset.ok;
      uhr = setTimeout(() => { k.textContent = alt; if (st) st.textContent = ""; }, 1800);
    });
  }

  // Abos: am Computer gleich offen, am Handy eingeklappt
  const ak = document.querySelector(".aboklappe"); if (ak && innerWidth >= 700) ak.open = true;
})();
