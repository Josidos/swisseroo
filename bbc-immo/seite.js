(() => {
  const BILDER = document.currentScript.dataset.wurzel + "bilder/";
  const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const $ = s => document.querySelector(s);
  const wurzel = document.documentElement, T = document.body.dataset;   // Texte für Meldungen stehen als data-Attribute am body (DE und FR)

  // Stücke an den Browser zurückgeben und Leerlauf nach der Start-Arbeit erkennen
  const abgeben = () => (window.scheduler && scheduler.yield ? scheduler.yield() : new Promise(r => setTimeout(r, 0)));
  const leerlauf = f => (window.requestIdleCallback ? requestIdleCallback(f, { timeout: 300 }) : setTimeout(f, 0));
  let introAktiv = false, introLaeuft = false;
  let introEndeLoesen = () => {};
  const nachIntro = new Promise(r => { introEndeLoesen = r; });

  const breite = m => m.naturalWidth || m.width, hoehe = m => m.naturalHeight || m.height;
  const schliessen = b => { if (b && b.close) b.close(); };   // ImageBitmap gibt seinen Speicher erst mit close() frei
  // Bild fertig entschlüsselt und höchstens so gross wie nötig: iPhone-Safari entschlüsselt <img> sonst bei jedem Zeichnen neu
  function vorbereiten(m, ziel, fertig, qmax = 1, abbruch) {
    if (abbruch && abbruch()) return;
    if (!window.createImageBitmap) return fertig(m);
    const r = Array.isArray(ziel) ? ziel : (ziel && ziel.clientWidth ? [ziel.clientWidth, ziel.clientHeight] : [innerWidth, innerHeight]);
    const q = Math.min(devicePixelRatio || 1, qmax), s = Math.min(1, Math.max(r[0] * q / m.naturalWidth, r[1] * q / m.naturalHeight));
    const o = s < 0.9 ? { resizeWidth: Math.round(m.naturalWidth * s), resizeHeight: Math.round(m.naturalHeight * s), resizeQuality: "low" } : {};   // fast Zielgrösse: nicht verkleinern
    const ok = b => { if (abbruch && abbruch()) schliessen(b); else fertig(b); };
    // Entschlüsseln aus dem Blob läuft neben dem Hauptfaden (aus dem <img> blockiert es je Bild 35 bis 70 ms); die Datei kommt aus dem Cache. Schlägt fetch oder der Blob-Weg fehl: wie bisher aus dem <img>
    const ausImg = () => { if (abbruch && abbruch()) return; createImageBitmap(m, o).then(ok, () => ok(m)); };
    if (!window.fetch) return ausImg();
    fetch(m.currentSrc || m.src)
      .then(res => (abbruch && abbruch()) ? Promise.reject("ab") : res.ok ? res.blob() : Promise.reject())
      .then(b => (abbruch && abbruch()) ? Promise.reject("ab") : createImageBitmap(b, o))
      .then(ok, e => { if (e !== "ab") ausImg(); });
  }

  // Speicherfenster überall (auch Safari ohne deviceMemory): lange Folgen halten nur das grobe Raster plus ein Fenster um die aktuelle Stelle.
  // Handy und wenig Speicher: ±30 Bilder, Tablet und Computer: ±RADIUS Bilder
  const RADIUS_BREIT = 40;
  const kurz = innerWidth < 700 || (navigator.deviceMemory && navigator.deviceMemory < 4);
  const RADIUS = kurz ? 30 : RADIUS_BREIT, RASTER = kurz ? 8 : 16;   // Computer und Tablet: gröberes Raster spart Speicher
  // Feine Bilder erst nach dem load-Ereignis (und nach dem Intro im Leerlauf) nachladen: vorher nur das erste Bild jeder Serie, sonst hält der Bilderstrom das Laden der Seite auf
  const alle = []; let nachLoad = false, geladenSeite = document.readyState === "complete";
  const freigabe = () => {
    if (!geladenSeite || introAktiv || nachLoad) return;
    (window.requestIdleCallback || (f => setTimeout(f, 300)))(() => {
      if (introAktiv || nachLoad) return;
      nachLoad = true; alle.forEach(x => x.anstossen());
    }, { timeout: 1500 });
  };
  if (!geladenSeite) addEventListener("load", () => { geladenSeite = true; freigabe(); }, { once: true });
  // Während aktiven Scrollens nichts nachladen oder dekodieren: erst nach 150 ms Ruhe
  let scrollZeit = 0, scrollMerk = false, bewegt = false; const beiScroll = [];
  // ein einziger Scroll-Lauscher: merkt sich nur die Zeit, die Arbeit läuft einmal pro Bild in requestAnimationFrame
  addEventListener("scroll", () => {
    if (introAktiv) return;
    scrollZeit = performance.now(); bewegt = true;
    if (!scrollMerk) { scrollMerk = true; requestAnimationFrame(() => { scrollMerk = false; if (!introAktiv) for (const f of beiScroll) f(); }); }
  }, { passive: true });
  // erst nach 150 ms Scroll-Ruhe und im Leerlauf starten
  const spaeter = f => { const t = () => performance.now() - scrollZeit < 150 ? setTimeout(t, 160) : (window.requestIdleCallback || (g => setTimeout(g, 50)))(f, { timeout: 1500 }); t(); };
  const einmal = f => { let a = false; return () => { if (!a) { a = true; requestAnimationFrame(() => { a = false; f(); }); } }; };   // höchstens ein Malen pro Bild

  // Bildserie: lädt zuerst grob, dann fein. bei(i) liefert das nächste schon geladene Bild.
  // fenster=true (lange Folgen): dauerhaft nur jedes 8. Bild plus ±RADIUS Bilder um die Stelle, an der man gerade ist.
  // Alles andere wird mit close() freigegeben und kommt wieder, sobald man hinscrollt.
  // Handy-Serien 800x450 (F-006): nur wenn die Leinwand höchstens 800 Bildpunkte breit gezeichnet wird, also gleich scharf, aber 4-mal weniger zu dekodieren
  const KLEIN = /^(dreh-(tag|abend)|karte|karteweit|(daederiz|postgasse|sonnenblick|orpund|lausanne|evilard|angebaut)-(tag|abend))$/;
  const klein = (ordner, ziel, qmax) => KLEIN.test(ordner) && !window.BILD && ziel && ziel.clientWidth > 0 && (q => Math.max(ziel.clientWidth * q / 800, ziel.clientHeight * q / 450) <= 1)(Math.min(devicePixelRatio || 1, qmax));   // wie vorbereiten(): klein/ nur, wenn 800x450 für Breite UND Höhe reicht
  function serie(ordner, n, ziel, fenster = false, qmax = 1) {
    let quelle = BILDER;
    const bild = Array(n).fill(null), laedt = new Set(), fehl = new Set(), sperre = new Map();   // sperre: Bild -> {n Versuche, bis Zeitpunkt}: Wiederholung wartet ohne Ladeplatz
    let warte = 0, grobDa = false, gen = 0, gestartet = false, erst = true, laufend = 0, liste = [], mitte = 0, merk = -99, fertigFn = () => {}, uhr = 0, gemeldet = false;
    const grob = i => i % RASTER === 0 || i === n - 1;
    const gewollt = i => !fenster || grob(i) || Math.abs(i - mitte) <= RADIUS;
    const s = { n, ausfall: null, anstossen: () => pumpe() }; alle.push(s);
    const melde = an => { if (an !== gemeldet) { gemeldet = an; if (s.ausfall) s.ausfall(an); } };
    // nächstes Bild: erst das grobe Raster, dann die Bilder nahe der aktuellen Stelle
    function naechstes() {
      let best, rang = Infinity;
      for (const i of liste) {
        if (bild[i] || laedt.has(i) || fehl.has(i) || !gewollt(i) || (sperre.has(i) && sperre.get(i).bis > performance.now())) continue;
        if (!fenster) return i;
        const r = grob(i) ? -1 : Math.abs(i - mitte);
        if (r < 0) return i;
        if (r < rang) { rang = r; best = i; }
      }
      return best;
    }
    function laden(i, g) {
      if (window.BILD && !window.BILD[ordner + "/" + String(i).padStart(3, "0")]) { fehl.add(i); return; }   // Vorschau in einer Datei: nur jedes zweite Bild
      const m = new Image();
      laedt.add(i); laufend++;
      const frei = () => { if (g === gen) { laedt.delete(i); laufend--; } };
      const ok = b => {
        frei();
        if (g !== gen) return schliessen(b);
        erst = false;
        if (gewollt(i)) { b.nr = i; bild[i] = b; melde(false); fertigFn(); } else schliessen(b);
        pumpe();
      };
      const pausen = [1000, 3000, 8000];
      m.onload = () => vorbereiten(m, ziel, ok, qmax);
      m.onerror = () => {
        const e = sperre.get(i) || { n: 0, bis: 0 }; if (e.n < pausen.length) { const p = pausen[e.n++]; e.bis = performance.now() + p; sperre.set(i, e); frei(); setTimeout(() => { if (g === gen) pumpe(); }, p + 20); pumpe(); return; }   // 503 von GitHub: nach 1 s, 3 s und 8 s wiederholen
        frei();
        if (g === gen) { fehl.add(i); erst = false; pumpe(); }
      };
      const p = ordner + "/" + String(i).padStart(3, "0");
      m.src = window.BILD ? window.BILD[p] : quelle + p + ".webp" + (sperre.has(i) ? "?w=" + sperre.get(i).n : "");
    }
    function pumpe() {
      if (!gestartet) return;
      const g = gen;
      if (!erst && !nachLoad) return;   // wird nach load wieder angestossen
      if (!erst && performance.now() - scrollZeit < 150) { clearTimeout(warte); warte = setTimeout(pumpe, 160); return; }
      // Bild 0 lädt allein, erst danach sechs Bilder gleichzeitig
      // Fenster-Serien: ist das grobe Raster da, kommen die feinen Bilder nur noch zu zweit nach, damit das Scrollen nicht ruckelt
      if (fenster && !grobDa) grobDa = liste.every(i => !grob(i) || bild[i] || fehl.has(i));
      const maximal = erst ? 1 : fenster && grobDa ? 2 : bewegt ? 6 : 2;   // erst nach Wisch/Scrollen sechs gleichzeitig, sonst ruckelt der Seiteneinstieg
      while (g === gen && laufend < maximal) { const i = naechstes(); if (i === undefined) return; laden(i, g); }
    }
    Object.assign(s, {
      start(fertig) {
        if (gestartet) return;
        gestartet = true; if (fertig) fertigFn = fertig;
        if (!bild.some(Boolean)) quelle = klein(ordner, ziel, qmax) ? BILDER.replace(/bilder\/$/, "klein/") : BILDER;
        const folge = [0, n - 1];
        for (const st of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += st) if (!folge.includes(i)) folge.push(i);
        // lange Serien auf dem Handy und bei Datensparen nur jedes zweite Bild, das Überblenden füllt die Lücke
        const sparen = (n > 60 && innerWidth < 700) || !!(navigator.connection && navigator.connection.saveData);
        liste = sparen ? folge.filter(i => i % 2 === 0 || i === n - 1) : folge;
        const da = ((window.OBJ || {}).da || {})[ordner.split("/").pop()];
        if (da) liste = liste.filter(i => da.includes(i));
        const g = gen;
        clearTimeout(uhr);
        uhr = setTimeout(() => { if (g === gen && !bild.some(Boolean)) melde(true); }, 8000);   // nach 8 s ohne ein einziges Bild: Meldung mit «Nochmals»
        pumpe();
      },
      nochmal() { gen++; laedt.clear(); fehl.clear(); laufend = 0; erst = true; grobDa = false; gestartet = false; melde(false); s.start(); },
      // Speicher zurückgeben: alle Bitmaps schliessen, die Serie kann später neu gestartet werden
      freigeben() {
        if (!gestartet) return;
        clearTimeout(uhr); clearTimeout(warte); gen++;
        for (let j = 0; j < n; j++) { schliessen(bild[j]); bild[j] = null; }
        laedt.clear(); fehl.clear(); laufend = 0; erst = true; grobDa = false; gestartet = false; merk = -99; melde(false);
      },
      fokus(i) {
        if (!fenster || !gestartet || Math.abs(i - merk) < 4) return;
        merk = mitte = i;
        for (let j = 0; j < n; j++) if (bild[j] && !gewollt(j)) { schliessen(bild[j]); bild[j] = null; }
        pumpe();
      },
      bei(i, weit = n) {
        for (let d = 0; d < weit; d++) {
          if (bild[i - d]) return bild[i - d];
          if (bild[i + d]) return bild[i + d];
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

  // Hausansicht (Raum-Dialog): auf schmalen Bildschirmen bis Faktor 2 (Leinwand unter 700 CSS-px, also höchstens ca. 1400 Bildpunkte), sonst 1
  const hausq = c => c.clientWidth && c.clientWidth < 700 ? 1.5 : 1;
  function malen(c, m, deckung = 1, qmax = 1) {
    const q = Math.min(devicePixelRatio || 1, qmax);
    const k = Math.min(1, 1600 / Math.max(1, c.clientWidth * q)), w = Math.round(c.clientWidth * q * k), h = Math.round(c.clientHeight * q * k);   // Leinwand höchstens 1600 px breit
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
    const x = c.getContext("2d", { alpha: false }), s = Math.max(w / breite(m), h / hoehe(m));
    const bw = breite(m) * s, bh = hoehe(m) * s;
    x.globalAlpha = deckung;
    x.drawImage(m, (w - bw) / 2, (h - bh) / 2, bw, bh);
    x.globalAlpha = 1;
  }

  // Bild zur Position: das nächstgelegene ganze Bild
  function mischen(c, s, p, weit = 14, qmax = 1) {
    // immer ein ganzes, scharfes Bild: Überblenden zweier Bilder wirkt verschwommen (Rückmeldung Joss 18.12.)
    s.fokus(Math.round(p));
    const m0 = s.bei(Math.round(p), weit);
    if (m0) malen(c, m0, 1, qmax);
    return m0;
  }

  // ---------- Bildfahrt beim Scrollen ----------
  function fahrt(ort, sofort) {
    const leinwand = ort.querySelector("canvas"), balken = ort.querySelector(".fortschritt");
    const sprueche = [...ort.querySelectorAll(".spruch")];
    // feine Folgen (480 Bilder): nur ein Fenster um die aktuelle Stelle im Speicher halten
    const D0 = window.OBJ || {}, fq = D0.fq || ["flug", 120], fh = D0.fh || ["flug-hoch", 120], buehne = ort.querySelector(".buehne");
    const quer = serie(fq[0], fq[1], leinwand, fq[1] > 200), hoch = serie(fh[0], fh[1], leinwand, fh[1] > 200);
    meldung(buehne, quer); meldung(buehne, hoch);
    const satz = () => (innerWidth / innerHeight < 0.8 && (window.OBJ || {}).flughoch ? hoch : quer);
    let ist = 0, soll = 0, letztes = null, laeuft = false, zuletzt = 0, bereit = sofort, auto = false, fahrtNr = 0, ruheBis = 0;

    function schritt(t) {
      if (introLaeuft) { laeuft = false; return; }
      // zeitbasiert, damit langsame Geräte nicht hinterherhinken
      ist = auto ? soll : ist + (soll - ist) * (1 - Math.exp(-Math.min(400, t - zuletzt) / 170));   // bei der Fahrt zum nächsten Text exakt mitlaufen
      zuletzt = t;
      if (Math.abs(soll - ist) < 0.0004) ist = soll;
      // Bildnummer gehört zur Signatur: ein feineres Bild, das nachgeladen wurde, ersetzt das grobe
      const s = satz(), p = ist * (s.n - 1), b = s.bei(Math.round(p), 14), sig = s.n + ":" + p.toFixed(2) + ":" + innerWidth + ":" + (b && b.nr);
      if (sig !== letztes && mischen(leinwand, s, p)) letztes = sig;
      balken.style.transform = `scaleX(${ist})`;
      for (const e of sprueche) {
        const o = Math.max(0, Math.min(1, (ist - e.dataset.von) / 0.05, (e.dataset.bis - ist) / 0.05));
        e.style.opacity = o;
        e.style.transform = `translateY(${(1 - o) * 18}px)`;
        const kn = e.querySelector(".taten");   // inaktive Sprüche bleiben im Lesefluss; nur ihre Knöpfe sind dann nicht bedienbar
        if (kn && kn.inert !== !o) kn.inert = !o;
      }
      if (ist !== soll) requestAnimationFrame(schritt); else laeuft = false;
    }
    function weck() {
      if (introLaeuft) return;
      const r = ort.getBoundingClientRect();
      soll = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      if (!laeuft && (r.bottom < -50 || r.top > innerHeight + 50) && ist !== soll && Math.abs(ist - soll) > 0) { ist = soll; letztes = null; return; }   // Bühne ausser Bild: nicht malen
      if (!laeuft) { laeuft = true; zuletzt = performance.now() - 16; requestAnimationFrame(schritt); }
    }
    if (ruhig) return;
    beiScroll.push(weck);
    // Halt nur bei den Texten: jeder Wisch fährt flüssig zum nächsten Text, dazwischen kann man nicht anhalten (Wunsch Joss 18.12.)
    const halte = [...new Set([0, 1, ...sprueche.map(e => +e.dataset.von < 0 ? 0 : +e.dataset.bis > 1 ? 1 : (+e.dataset.von + +e.dataset.bis) / 2)])].sort((a, b) => a - b);
    const masse = () => { const r = ort.getBoundingClientRect(); return { oben: scrollY + r.top, lang: Math.max(1, r.height - innerHeight), r }; };
    const gesperrt = () => wurzel.style.overflow === "hidden" || wurzel.classList.contains("menue-offen") || wurzel.classList.contains("offen") || !!document.querySelector("dialog[open]");
    const drin = () => { if (gesperrt()) return false; const { r } = masse(); return r.top <= 2 && r.bottom >= innerHeight - 2; };
    const ziel = dir => {
      const { oben, lang } = masse(), p = (scrollY - oben) / lang;
      const k = dir > 0 ? halte.find(h => h > p + .004) : [...halte].reverse().find(h => h < p - .004);
      return k === undefined ? null : oben + k * lang;
    };
    function fahrZu(y) {
      const y0 = scrollY, d = y - y0, { lang } = masse(), dauer = Math.min(1800, 700 + Math.abs(d) / lang * 2200), t0 = performance.now(), nr = ++fahrtNr;
      auto = true; weck();
      requestAnimationFrame(function f(t) {
        if (nr !== fahrtNr) return;   // neue Eingabe hat die Fahrt abgebrochen
        const u = Math.min(1, Math.max(0, (t - t0) / dauer)), e = u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
        scrollTo({ top: y0 + d * e, behavior: "instant" });
        if (u < 1) requestAnimationFrame(f); else setTimeout(() => { if (nr === fahrtNr) auto = false; }, 120);
      });
    }
    // Jede neue Eingabe (Rad, Finger, Taste, Mausklick) bricht die Fahrt ab und lässt den Browser selbst weiterscrollen
    const stopp = () => { if (!auto) return false; fahrtNr++; auto = false; ruheBis = performance.now() + 400; weck(); return true; };
    const schub = dir => { if (auto) return true; if (!drin()) return false; const y = ziel(dir); if (y === null) return false; fahrZu(y); return true; };
    let rad = 0, radZeit = 0;
    addEventListener("pointerdown", stopp, { passive: true });
    addEventListener("wheel", e => {
      if (e.ctrlKey || !drin()) return;
      if (stopp() || performance.now() < ruheBis) return;
      const dir = Math.sign(e.deltaY); if (!dir || ziel(dir) === null) return;
      e.preventDefault();
      const t = performance.now(); if (t - radZeit > 250) rad = 0; radZeit = t; rad += e.deltaY;
      if (Math.abs(rad) > 25) { rad = 0; schub(dir); }
    }, { passive: false });
    let fy = null, gefahren = false;
    addEventListener("touchstart", e => { if (stopp()) { fy = null; gefahren = false; return; } fy = drin() ? e.touches[0].clientY : null; gefahren = false; }, { passive: true });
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
    addEventListener("resize", () => {
      if (introAktiv) return;
      letztes = null;
      const s = satz(); (s === hoch ? quer : hoch).freigeben();   // die Serie, die nicht gebraucht wird, gibt ihren Speicher zurück
      if (bereit && frei) s.start(weck);
      weck();
    });
    // Flugbilder erst nach dem Logo-Intro anfordern, damit das Intro schnell lädt
    const h0 = document.documentElement;
    let frei = !(h0.classList.contains("mitintro") && !h0.classList.contains("intro-aus"));   // false, solange das Intro läuft
    // Flugbilder erst nach der Überblendung des Intros laden (auch über resize und den Beobachter), sonst ruckelt sie auf dem Handy
    if (!frei) addEventListener("intro-ende", () => { weck(); setTimeout(() => { frei = true; if (bereit) satz().start(weck); }, 600); }, { once: true });
    if (sofort) { if (frei) satz().start(weck); }
    else new IntersectionObserver((e, o) => {
      if (!e[0].isIntersecting) return;
      o.disconnect();
      bereit = true;
      if (frei) satz().start(weck);
    }, { rootMargin: "700px" }).observe(ort);
    if (!introAktiv) weck();
  }
  // ---------- Logo-Intro: spielt bei jedem Laden, ein Tipp überspringt ----------
  let startBereit = false, pruefeStart = () => {};
  (function intro() {
    const el = $("#intro"), html = document.documentElement;
    if (!el || !html.classList.contains("mitintro")) { introEndeLoesen(); return; }
    // nur beim ersten Betreten in dieser Sitzung (Wunsch Joss: nicht jedes Mal überspringen müssen)
    let schon = false; try { schon = sessionStorage.getItem("bbc-intro-gesehen") === "1"; sessionStorage.setItem("bbc-intro-gesehen", "1"); } catch (e) {}
    if (ruhig || schon) { html.classList.add("intro-aus"); el.remove(); introEndeLoesen(); dispatchEvent(new Event("intro-ende")); return; }
    const c = el.querySelector("canvas"), hoch = innerWidth / innerHeight < 0.8, ordner = hoch ? "logo-hoch" : "logo", N = 72;
    const schritt = innerWidth < 700 || window.BILD ? 2 : 1, liste = [];
    for (let i = 0; i < N; i += schritt) liste.push(i);
    if (liste[liste.length - 1] !== N - 1) liste.push(N - 1);
    const da = ((window.OBJ || {}).da || {})[ordner];
    if (da) { for (let j = liste.length - 1; j >= 0; j--) if (!da.includes(liste[j])) liste.splice(j, 1); }
    if (!liste.length) { html.classList.add("intro-aus"); el.remove(); introEndeLoesen(); dispatchEvent(new Event("intro-ende")); return; }

    introAktiv = true;
    const hinten = [...document.querySelectorAll("header, main, footer")];
    html.style.overflow = "hidden"; for (const x of hinten) x.inert = true;
    let zu = false, laeuft = false, geladen = 0, bilderBereit = false;
    const bild = {}, lade = el.querySelector(".lade"), ctx = c.getContext("2d");
    let cw = c.clientWidth || innerWidth, ch = c.clientHeight || innerHeight;
    const abbruch = () => zu || laeuft;
    let startFrist = 0, notAus = 0, endeUhr = 0;

    const taste = e => { if (e.key === "Escape" || e.key === " " || e.key === "Enter") { e.preventDefault(); ende(); } };
    const neuMessen = () => {
      if (zu || laeuft) return;
      cw = c.clientWidth || innerWidth; ch = c.clientHeight || innerHeight;
      if (bild[liste[0]]) passen(bild[liste[0]]);
    };
    const ende = () => {
      if (zu) return;
      zu = true; laeuft = false; introLaeuft = false; introAktiv = false;
      clearTimeout(startFrist); clearTimeout(notAus); clearTimeout(endeUhr);
      removeEventListener("keydown", taste); removeEventListener("resize", neuMessen);
      html.classList.add("intro-aus"); html.style.overflow = ""; for (const x of hinten) x.inert = false;
      introEndeLoesen(); dispatchEvent(new Event("intro-ende")); freigabe();
      setTimeout(() => { el.remove(); for (const b of Object.values(bild)) schliessen(b); }, 1000);   // Logo-Bilder werden nicht mehr gebraucht
    };
    el.addEventListener("click", ende);
    const knopf = el.querySelector(".weiter"); if (knopf) { try { knopf.focus({ preventScroll: true, focusVisible: false }); } catch { knopf.focus({ preventScroll: true }); }
      addEventListener("keydown", () => document.documentElement.classList.add("tast"), { once: true, capture: true }); }   // Ring am Knopf nur bei Tastaturbenutzung
    addEventListener("keydown", taste);
    addEventListener("resize", neuMessen);
    // ganzes Logo zeigen (einpassen statt beschneiden), auch am Handy — ohne Layout-Lesen während spielen()
    const passen = (m, d = 1) => {
      const q = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(cw * q), h = Math.round(ch * q);
      if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const s = Math.min(w / breite(m), h / hoehe(m)) * 0.94, bw = breite(m) * s, bh = hoehe(m) * s;
      if (d === 1) ctx.clearRect(0, 0, w, h);
      ctx.globalAlpha = d; ctx.drawImage(m, (w - bw) / 2, (h - bh) / 2.4, bw, bh); ctx.globalAlpha = 1;
    };
    const zeigen = i => { if (bild[i]) passen(bild[i]); };
    let spielWartet = false;
    const spielen = () => {   // Bewegung erst nach dem ersten Layout und zwei Frames, bis dahin Standbild
      if (zu || laeuft || spielWartet) return;
      spielWartet = true; requestAnimationFrame(() => requestAnimationFrame(spielenJetzt));
    };
    const spielenJetzt = () => {
      if (zu || laeuft) return;
      laeuft = true; introLaeuft = true;
      clearTimeout(startFrist); removeEventListener("resize", neuMessen);
      clearTimeout(notAus); notAus = setTimeout(() => { if (!zu) ende(); }, 1700 + 500 + 400);   // Obergrenze ab Bewegungsbeginn: Lauf + Standzeit nicht abschneiden
      el.classList.add("spielt");
      const da = liste.filter(i => bild[i]);
      if (!da.length) return ende();
      if (ruhig) { zeigen(da[da.length - 1]); el.classList.add("fertig"); endeUhr = setTimeout(ende, 1600); return; }
      let t0 = 0, zuletztBild = -1;
      const dauer = 1700;
      requestAnimationFrame(function f(t) {
        if (zu) return;
        if (!t0) t0 = t;
        const u = Math.min(1, Math.max(0, (t - t0) / dauer)), soll = u * (N - 1);
        let best = da[0], nachher = null; for (const i of da) { if (i <= soll) best = i; else if (nachher === null) nachher = i; }
        if (nachher !== null && bild[nachher]) {
          zeigen(best);
          passen(bild[nachher], (soll - best) / (nachher - best));
          zuletztBild = -1;
        } else if (best !== zuletztBild) {
          zeigen(best);
          zuletztBild = best;
        }
        if (u < 1) requestAnimationFrame(f); else { el.classList.add("fertig"); endeUhr = setTimeout(ende, 500); }
      });
    };
    pruefeStart = () => { if (!zu && !laeuft && bilderBereit && startBereit) spielen(); };

    const pfad = i => ordner + "/" + String(i).padStart(3, "0");
    const ladeEins = (i, vorFertig, danach) => {
      if (zu || laeuft) return;
      const m = new Image(), p = pfad(i);
      const fertig = () => {
        if (zu || laeuft) return;
        geladen++;
        if (lade) lade.style.setProperty("--anteil", geladen / liste.length);
        if (geladen === liste.length) { bilderBereit = true; pruefeStart(); }
        if (danach) danach();
      };
      m.onload = () => {
        if (zu || laeuft) return;
        vorbereiten(m, [cw, ch], b => {
          if (zu || laeuft) { schliessen(b); return; }
          bild[i] = b;
          if (vorFertig) vorFertig(b);
          fertig();
        }, 1.5, abbruch);
      };
      m.onerror = fertig;
      if (window.BILD) { if (window.BILD[p]) m.src = window.BILD[p]; else fertig(); }
      else { if (i === liste[0]) m.fetchPriority = "high"; m.src = BILDER + p + ".webp"; }
    };

    const rest = [];
    if (liste.length > 1) {
      const ges = new Set([0]);
      const nimm = idx => { if (idx > 0 && idx < liste.length && !ges.has(idx)) { ges.add(idx); rest.push(liste[idx]); } };
      nimm(liste.length - 1);
      for (const st of [16, 8, 4, 2, 1]) for (let k = st; k < liste.length; k += st) nimm(k);
    }
    let pos = 0, aktiv = 0, pumpt = false;
    const naechste = () => {
      if (pumpt) return;
      pumpt = true;
      while (!zu && !laeuft && aktiv < 6 && pos < rest.length) {
        aktiv++;
        ladeEins(rest[pos++], null, () => { aktiv--; naechste(); });
      }
      pumpt = false;
    };
    // Zuerst Index 0 laden und sofort als Standbild zeigen, erst danach die übrigen
    ladeEins(liste[0], b => passen(b), naechste);

    startFrist = setTimeout(() => { if (!zu && !laeuft) spielen(); }, Math.max(0, 1500 - performance.now()));   // spätestens 1,5 s mit den Bildern, die da sind
    notAus = setTimeout(() => { if (!zu) ende(); }, Math.max(0, 3500 - performance.now()));   // harte Obergrenze: 3.5 s nach Ladebeginn
  })();
  if (geladenSeite && !introAktiv) freigabe();

  const kopf = $("#kopf"), welt = $("#welt"), fahrten = [$("#flug")];
  function kopffarbe() {
    if (introLaeuft) return;
    const unter = e => { const r = e.getBoundingClientRect(); return r.top < 60 && r.bottom >= 60; };
    const nacht = unter(welt);
    kopf.classList.toggle("nacht", nacht);
    kopf.classList.toggle("fest", !nacht && !fahrten.some(unter));
  }
  beiScroll.push(kopffarbe);

  // Bildort eines 3D-Punkts auf einer Leinwand mit "cover"-Zuschnitt
  function lage(c, m) {
    const w = c.clientWidth, h = c.clientHeight, s = Math.max(w / breite(m), h / hoehe(m));
    const bw = breite(m) * s, bh = hoehe(m) * s;
    return (x, y) => [(w - bw) / 2 + x * bw, (h - bh) / 2 + y * bh, w, h];
  }
  function punkte(knoepfe, daten, i, c, m, rand = 10) {
    const f = lage(c, m);
    for (const k of knoepfe) {
      const d = daten[k.dataset.k];
      if (!d) { k.hidden = true; continue; }
      const [x, y, v] = d[Math.min(i, d.length - 1)], [px, py, w, h] = f(x, y);
      const weg = !(v && px > rand && px < w - rand && py > rand && py < h - rand), tr = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
      if (k.hidden !== weg) k.hidden = weg;
      if (k._tr !== tr) { k.style.transform = k._tr = tr; } k._x = px; k._y = py;
      if (k.dataset.seite) { const kp = k.dataset.seite === "l" ? px < 230 : px > w - 230; if (k.classList.contains("kipp") !== kp) k.classList.toggle("kipp", kp); }
    }
  }

  // Beschriftungen, die sich überdecken: zuerst auf die andere Seite, sonst nur der Punkt
  // Die Kasten stehen relativ zum Punkt und ändern sich nur bei Grössenwechsel oder wenn die Schrift nachlädt: je Seite (kipp) einmal messen, nicht in jedem Bild
  let kmasse = null;
  function ausweichen(liste) {
    const feld = liste[0] && liste[0].closest(".karte"); if (!feld) return;
    if (!kmasse) { const fr = feld.getBoundingClientRect(), zk = feld.querySelector(".zoom"), z = zk && zk.getBoundingClientRect(); kmasse = { breit: fr.width, zoom: z ? { left: z.left - fr.left, right: z.right - fr.left, top: z.top - fr.top, bottom: z.bottom - fr.top } : null, kasten: new Map() }; }
    const fest = kmasse.zoom ? [kmasse.zoom] : [], deckt = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const raus = r => r.left < 4 || r.right > kmasse.breit - 4;
    for (const k of liste) if (k.classList.contains("gruppe")) fest.push({ left: k._x - 22, right: k._x + 22, top: k._y - 22, bottom: k._y + 22 });
    const kasten = k => {
      const seite = +k.classList.contains("kipp"), e = kmasse.kasten.get(k) || [];
      if (!e[seite]) {   // erst messen, wenn diese Seite gebraucht wird (ohne «still», das die Schrift ausblendet)
        const war = k.classList.contains("still"); if (war) k.classList.remove("still");
        const fr = feld.getBoundingClientRect(), o = k.getBoundingClientRect(), r = k.querySelector("b").getBoundingClientRect(), s = k.querySelector("span"), t = s && getComputedStyle(s).display !== "none" ? s.getBoundingClientRect() : r;
        e[seite] = { dl: Math.min(r.left, t.left) - o.left, dr: Math.max(r.right, t.right) - o.left, dt: r.top - o.top, db: Math.max(r.bottom, t.bottom) - o.top, ox: o.left - fr.left - k._x, oy: o.top - fr.top - k._y };
        kmasse.kasten.set(k, e); if (war) k.classList.add("still");
      }
      const m = e[seite], x = m.ox + k._x, y = m.oy + k._y;
      return { left: x + m.dl, right: x + m.dr, top: y + m.dt, bottom: y + m.db };
    };
    // Klassen nur bei echtem Wechsel setzen: jede Änderung macht das Layout der Karte ungültig (F-006, Wischen über #welt)
    const still = (k, ja) => { if (k.classList.contains("still") !== ja) k.classList.toggle("still", ja); };
    for (const k of liste) {
      if (k.classList.contains("gruppe")) continue;
      if (k.hidden || k.classList.contains("in-gruppe")) { still(k, false); continue; }
      let r = kasten(k);
      if (raus(r) || fest.some(f => deckt(f, r))) { k.classList.toggle("kipp"); r = kasten(k); }
      if (raus(r) || fest.some(f => deckt(f, r))) { still(k, true); continue; }
      still(k, false); fest.push(r);
    }
  }

  // Ziehen zum Drehen, mit Schwung. Klicks auf Knöpfe bleiben Klicks.
  function dreher(feld, n, start, zeichne, beiStart) {
    let pos = start, zug = null, tempo = 0;
    const regler = feld.querySelector("[role=slider]");
    const malZeig = einmal(() => zeichne(Math.round(pos), pos)), dreh = p => { pos = Math.max(0, Math.min(n - 1, p)); malZeig(); regler.setAttribute("aria-valuenow", Math.round(pos)); };
    feld.addEventListener("pointerdown", e => {
      if (e.target.closest("button,a") || !e.isPrimary) return;
      if (beiStart) beiStart();   // offene Liste beim Zug-Beginn (auch Touch) schliessen
      zug = { x: e.clientX, p: pos }; tempo = 0; feld.setPointerCapture(e.pointerId); feld.classList.add("gezogen");
    });
    feld.addEventListener("pointermove", e => {
      if (!zug || !e.isPrimary) return;
      const v = pos;
      dreh(zug.p - ((e.clientX - zug.x) / feld.clientWidth) * n * 1.1);
      tempo = pos - v;
    });
    const los = () => {
      if (!zug) return;
      zug = null;
      if (ruhig) return;
      if (Math.abs(tempo) >= 0.05 && beiStart) beiStart();   // Restschwung schliesst eine offene Liste
      (function aus() {
        if (zug || Math.abs(tempo) < 0.05) return;
        dreh(pos + tempo); tempo *= 0.93; requestAnimationFrame(aus);
      })();
    };
    feld.addEventListener("pointerup", los);
    feld.addEventListener("pointercancel", los);
    feld.addEventListener("keydown", e => {
      const d = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2, Home: -99, End: 99 }[e.key];
      if (d && e.target === regler) { e.preventDefault(); dreh(pos + d); }
    });
    return { dreh, stopp: () => { tempo = 0; }, get pos() { return pos; } };
  }

  let D, objekte, nach, oeffne, kfeld, kc, orte, karte, weit, kletzt = null, kzeichne, zoome, kd;
  const waehle = id => { if (oeffne && nach && nach[id]) oeffne(id); };

  // ---------- Start-Arbeit nach intro-ende (Karte, Raum, Listen, Beobachter, Schrift-Lauscher) in Stücken ----------
  const nachStart = [
    () => {
      D = window.OBJ; objekte = D.objekte; nach = Object.fromEntries(objekte.map(o => [o.id, o]));

      // ---------- Karte: das Seeland als Modell ----------
      kfeld = $("#karte"); kc = kfeld.querySelector("canvas"); orte = [...kfeld.querySelectorAll(".ort")];
      karte = serie("karte", 60, kc); weit = serie("karteweit", 60, kc);
      meldung(kfeld, karte);
      for (let idx = 0; idx < orte.length; idx++) { orte[idx].hidden = true; orte[idx]._i = idx; }
  // Gruppenmarker für nahe Kartenpunkte (< 40 px, transitiv verkettet)
  const GRUPPE_DIST = 40;
  const gruppen = new Map();
  let gruppenListe = null, aktiveGruppe = null, listeScrollY = 0;
  const ortName = o => ((o.querySelector("b") || o).textContent || "").trim();
  const ortTitel = o => {   // Titel wie im Objektfenster: Text zwischen <b> und <span> der Liste
    const l = document.querySelector(`.liste button[data-id="${o.dataset.id}"] b`);
    const t = l && l.nextSibling && l.nextSibling.nodeType === 3 ? l.nextSibling.textContent.trim() : "";
    if (t) return t;
    const s = o.querySelector("span"); return s ? s.textContent.split(",")[0].trim() : "";
  };
  function positioniereListe(knopf) {
    if (!gruppenListe || !knopf) return;
    const pad = 8, abstand = 28, w = kfeld.clientWidth, h = kfeld.clientHeight;
    const lw = gruppenListe.offsetWidth, lh = gruppenListe.offsetHeight;
    let lx = knopf._x + abstand;
    if (lx + lw > w - pad) lx = knopf._x - abstand - lw;
    lx = Math.max(pad, Math.min(lx, w - lw - pad));
    let ly = knopf._y - lh / 2;
    ly = Math.max(pad, Math.min(ly, h - lh - pad));
    gruppenListe.style.left = Math.round(lx) + "px";
    gruppenListe.style.top = Math.round(ly) + "px";
  }
  function beiListeTaste(e) {
    if (!gruppenListe) return;
    if (e.key === "Escape") { e.preventDefault(); schliesseListe(true); return; }
    if (e.key !== "Tab") return;
    const kn = [...gruppenListe.querySelectorAll("button")];
    if (!kn.length) return;
    const erstes = kn[0], letztes = kn[kn.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === erstes || !gruppenListe.contains(document.activeElement)) { e.preventDefault(); letztes.focus(); }
    } else if (document.activeElement === letztes || !gruppenListe.contains(document.activeElement)) {
      e.preventDefault(); erstes.focus();
    }
  }
  function beiListeScroll() {
    if (!gruppenListe) return;
    if (Math.abs(scrollY - listeScrollY) > 80) schliesseListe(false, true);
  }
  function beiAussenKlick(e) {
    if (!gruppenListe || gruppenListe.contains(e.target) || (aktiveGruppe && aktiveGruppe.contains(e.target))) return;
    const z = e.target.closest ? e.target : e.target.parentElement;
    const bedienbar = z && z.closest("a,button,input,select,textarea,summary,label,details,[tabindex],[role=slider],[contenteditable]");
    schliesseListe(!bedienbar, true);   // Klick auf leere Fläche: Fokus zurück auf den Marker; auf Bedienbares: Fokus bleibt dort
  }
  function schliesseListe(fokusZurueck = false, aussen = false) {
    if (!gruppenListe) return;
    const knopf = aktiveGruppe, hatteFokus = gruppenListe.contains(document.activeElement);
    gruppenListe.remove();
    gruppenListe = null;
    aktiveGruppe = null;
    document.removeEventListener("keydown", beiListeTaste);
    document.removeEventListener("click", beiAussenKlick);
    removeEventListener("scroll", beiListeScroll);
    if (knopf) {
      knopf.setAttribute("aria-expanded", "false");
      if ((fokusZurueck || (hatteFokus && !aussen)) && knopf.isConnected) knopf.focus({ preventScroll: true });
    }
    if (hatteFokus && !aussen && !kfeld.contains(document.activeElement)) { const z = kfeld.querySelector("[data-zoom]:not([disabled]), [role=slider]"); if (z) z.focus({ preventScroll: true }); }
  }
  function oeffneListe(knopf) {
    schliesseListe(false);
    if (kd) kd.stopp();   // laufenden Restschwung beim Öffnen stoppen
    const el = document.createElement("div");
    el.className = "gruppenliste";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", knopf.getAttribute("aria-label") || "");
    el.addEventListener("pointerdown", e => e.stopPropagation());
    for (const o of knopf._mitglieder) {
      const b = document.createElement("button");
      b.type = "button";
      if (o.dataset.bild) {
        const img = document.createElement("img");
        img.src = o.dataset.bild;
        img.alt = "";
        img.width = 40;
        img.height = 40;
        b.append(img);
      }
      const ort = ortName(o), titel = ortTitel(o);
      const text = document.createElement("span");
      const fett = document.createElement("b");
      if (titel) fett.dataset.ort = ort; else fett.textContent = ort;   // Ort nur per CSS, Text = Objekttitel
      text.append(fett);
      if (titel) {
        const sub = document.createElement("span");
        sub.textContent = titel;
        text.append(sub);
      }
      b.append(text);
      b.setAttribute("aria-label", titel ? `${ort}, ${titel}` : ort);
      b.addEventListener("click", () => {
        const id = o.dataset.id, href = o.getAttribute("href");
        schliesseListe(true);   // Fokus zuerst zurück an den Gruppenmarker, damit der Dialog ihn als Rücksprungziel hat
        if (id) waehle(id);
        else if (href) location.href = href;
      });
      el.append(b);
    }
    gruppenListe = el;
    aktiveGruppe = knopf;
    listeScrollY = scrollY;
    knopf.setAttribute("aria-expanded", "true");
    kfeld.append(el);
    positioniereListe(knopf);
    document.addEventListener("keydown", beiListeTaste);
    document.addEventListener("click", beiAussenKlick);
    addEventListener("scroll", beiListeScroll, { passive: true });
    const erst = el.querySelector("button");
    if (erst) erst.focus({ preventScroll: true });
  }
  function gruppiere(liste) {
    const sichtbar = [];
    for (const o of liste) if (!o.hidden) sichtbar.push(o);
    const n = sichtbar.length, besucht = new Uint8Array(n), qdist = GRUPPE_DIST * GRUPPE_DIST;
    const ergebnis = [], neueGruppen = [], inGruppe = new Set();
    for (let i = 0; i < n; i++) {
      if (besucht[i]) continue;
      const stapel = [i], idxs = [];
      besucht[i] = 1;
      while (stapel.length) {
        const a = stapel.pop();
        idxs.push(a);
        const oa = sichtbar[a];
        for (let b = 0; b < n; b++) {
          if (besucht[b]) continue;
          const ob = sichtbar[b], dx = oa._x - ob._x, dy = oa._y - ob._y;
          if (dx * dx + dy * dy < qdist) { besucht[b] = 1; stapel.push(b); }
        }
      }
      if (idxs.length === 1) {
        ergebnis.push(sichtbar[idxs[0]]);
      } else {
        idxs.sort((a, b) => a - b);
        const mitglieder = idxs.map(j => sichtbar[j]);
        for (const o of mitglieder) inGruppe.add(o);
        const key = mitglieder.map(o => o._i).join(",");
        const eintrag = { key, mitglieder };
        neueGruppen.push(eintrag);
        ergebnis.push(eintrag);
      }
    }
    let fokusWeg = false;
    for (const o of liste) {
      const drin = inGruppe.has(o);
      if (o.classList.contains("in-gruppe") !== drin) {
        if (drin && o.contains(document.activeElement)) fokusWeg = true;
        o.classList.toggle("in-gruppe", drin); o.inert = drin;
        if (drin && o.classList.contains("still")) o.classList.remove("still");
      }
    }
    const neueKeys = new Set(neueGruppen.map(g => g.key));
    for (const [key, knopf] of gruppen) {
      if (!neueKeys.has(key)) {
        if (aktiveGruppe === knopf) schliesseListe(false);
        if (knopf.contains(document.activeElement)) fokusWeg = true;
        knopf.remove();
        gruppen.delete(key);
      }
    }
    for (let k = 0; k < ergebnis.length; k++) {
      const item = ergebnis[k];
      if (item instanceof Element) continue;
      const { key, mitglieder } = item;
      let knopf = gruppen.get(key);
      if (!knopf) {
        knopf = document.createElement("button");
        knopf.className = "gruppe";
        knopf.type = "button";
        knopf.textContent = String(mitglieder.length);
        knopf.setAttribute("aria-label", `${mitglieder.length} Objekte: ${mitglieder.map(ortName).join(", ")}`);
        knopf.setAttribute("aria-haspopup", "dialog");
        knopf.setAttribute("aria-expanded", "false");
        knopf._mitglieder = mitglieder;
        knopf.addEventListener("pointerdown", () => { if (kd) kd.stopp(); });   // Tipp auf Gruppenmarker stoppt Restschwung
        knopf.addEventListener("click", () => {
          if (aktiveGruppe === knopf && gruppenListe) schliesseListe(true);
          else oeffneListe(knopf);
        });
        mitglieder[0].before(knopf);
        gruppen.set(key, knopf);
      }
      let sx = 0, sy = 0;
      for (const o of mitglieder) { sx += o._x; sy += o._y; }
      const mx = sx / mitglieder.length, my = sy / mitglieder.length;
      const tr = `translate(${mx.toFixed(1)}px,${my.toFixed(1)}px)`;
      if (knopf._tr !== tr) { knopf.style.transform = knopf._tr = tr; }
      knopf._x = mx; knopf._y = my;
      ergebnis[k] = knopf;
    }
    if (gruppenListe && aktiveGruppe) positioniereListe(aktiveGruppe);
    if (fokusWeg && !kfeld.contains(document.activeElement)) { const z = kfeld.querySelector("[data-zoom]:not([disabled]), [role=slider]"); if (z) z.focus({ preventScroll: true }); }
    return ergebnis;
  }
  // v: 0 = nah (Biel bis Grenchen), 1 = weit (ganzes Seeland und Lausanne). Dazwischen nur während des Zooms.
  let v = 0, vziel = 0, zoomNr = 0;
  function lagen(c, m, deckung, s) {
    const w = c.width, h = c.height;
    const x = c.getContext("2d"), f = Math.max(w / breite(m), h / hoehe(m)) * s, bw = breite(m) * f, bh = hoehe(m) * f;
    x.globalAlpha = deckung; x.drawImage(m, (w - bw) / 2, (h - bh) / 2, bw, bh); x.globalAlpha = 1;
  }
  kzeichne = (i, p = i) => {
    const a = karte.bei(Math.round(p)), b = weit.bei(Math.round(p));
    if (!a && !b) return;
    const ruhe = v === 0 || v === 1, sig = `${p.toFixed(2)}|${a && a.nr}|${b && b.nr}|${v.toFixed(3)}|${ruhe}|${kc.clientWidth}x${kc.clientHeight}`;
    if (sig !== kletzt) {
      kletzt = sig;
      const q = Math.min(devicePixelRatio || 1, 1), w = Math.round(kc.clientWidth * q), h = Math.round(kc.clientHeight * q);
      if (kc.width !== w || kc.height !== h) { kc.width = w; kc.height = h; } else kc.getContext("2d").clearRect(0, 0, w, h);
      const e = v * v * (3 - 2 * v), j = Math.floor(p), f = p - j;
      // eine Ebene mit Überblendung zum nächsten Bild
      const ebene = (s, m, d, z) => lagen(kc, m, d, z);
      if (b && e > 0) ebene(weit, b, a ? Math.min(1, e * 1.6) : 1, 1 + 0.75 * (1 - e));
      if (a && e < 1) ebene(karte, a, b ? 1 - e : 1, 1 - 0.45 * e);
      if (!kfeld.classList.contains("bereit")) kfeld.classList.add("bereit");
      // Punkte und Beschriftungen nur, wenn sich das Bild geändert hat (nicht bei jedem nachgeladenen Bild der Serie)
      const m = v === 1 && b ? b : a || b;
      if (kfeld.classList.contains("zoomt") === ruhe) kfeld.classList.toggle("zoomt", !ruhe);
      if (ruhe) { punkte(orte, m === b ? D.kartew : D.karte, m.nr ?? i, kc, m, 4); ausweichen(gruppiere(orte)); }
      else if (gruppenListe) schliesseListe(false);
    }
  };
  zoome = function zoome(ziel) {
    if (ziel === vziel || (ziel === 1 && !weit.bei(0, 60))) return;
    vziel = ziel;
    const aktiv = document.activeElement;
    const fokusRetten = !!gruppenListe || !!(aktiv && kfeld.contains(aktiv) && aktiv.closest && aktiv.closest(".gruppe, .ort, [data-zoom]"));
    const zoomKnoepfe = [...kfeld.querySelectorAll("[data-zoom]")];
    const zielFokus = zoomKnoepfe.find(k => (+k.dataset.zoom > 0) !== (ziel === 0)) || kfeld.querySelector("[role=slider]");
    // Fokus vor dem Deaktivieren, Schliessen und Setzen von .zoomt auf den aktiv bleibenden Zoomknopf setzen
    if (zielFokus && zielFokus.disabled) zielFokus.disabled = false;
    if (fokusRetten && zielFokus) zielFokus.focus({ preventScroll: true });
    for (const k of zoomKnoepfe) k.disabled = (+k.dataset.zoom > 0) === (ziel === 0);
    if (gruppenListe) schliesseListe(false);
    const v0 = v, t0 = performance.now(), dauer = ruhig ? 0 : 900, nr = ++zoomNr;   // neuer Zoom bricht den laufenden ab
    requestAnimationFrame(function f(t) {
      if (nr !== zoomNr) return;
      const u = dauer ? Math.min(1, Math.max(0, (t - t0) / dauer)) : 1;
      v = v0 + (ziel - v0) * u;
      kzeichne(Math.round(kd.pos), kd.pos);
      if (u < 1) requestAnimationFrame(f);
    });
  };
  kd = dreher(kfeld, 60, 30, kzeichne, () => schliesseListe(false, true));
    },
    () => {
  for (const k of kfeld.querySelectorAll("[data-zoom]")) k.addEventListener("click", () => zoome(+k.dataset.zoom > 0 ? 0 : 1));
  kfeld.addEventListener("wheel", e => { if (!e.ctrlKey) return; e.preventDefault(); zoome(e.deltaY > 0 ? 1 : 0); }, { passive: false });
  const finger = new Map();
  let abstand = 0;
  kfeld.addEventListener("pointerdown", e => { finger.set(e.pointerId, e); if (finger.size === 2) { const [p, r] = [...finger.values()]; abstand = Math.hypot(p.clientX - r.clientX, p.clientY - r.clientY); } });
  kfeld.addEventListener("pointermove", e => {
    if (!finger.has(e.pointerId)) return;
    finger.set(e.pointerId, e);
    if (finger.size !== 2 || !abstand) return;
    const [p, r] = [...finger.values()], d = Math.hypot(p.clientX - r.clientX, p.clientY - r.clientY);
    if (d / abstand > 1.25) { zoome(0); abstand = 0; } else if (d / abstand < 0.8) { zoome(1); abstand = 0; }
  });
  for (const t of ["pointerup", "pointercancel"]) kfeld.addEventListener(t, e => { finger.delete(e.pointerId); if (finger.size < 2) abstand = 0; });
  kfeld.addEventListener("keydown", e => { if (e.key === "+" || e.key === "=") zoome(0); if (e.key === "-") zoome(1); });
  // Kartenpunkte liegen am Handy teils 15 px auseinander, ihre 44-px-Trefferflächen überlappen: ein Tipp auf Punkt oder Fläche (nicht auf den Text) gilt dem nächsten Punkt, auch wenn der Pulsring des Nachbarn darüber liegt
  const naechster = (e, k) => { let id = k.dataset.id, d0 = Infinity; for (const o of orte) { if (o.hidden || o.classList.contains("in-gruppe") || !o.dataset.id) continue; const r = o.querySelector("i").getBoundingClientRect(), d = Math.hypot(r.x + r.width / 2 - e.clientX, r.y + r.height / 2 - e.clientY); if (d < d0) { d0 = d; id = o.dataset.id; } } return id; };
  for (const k of document.querySelectorAll("[data-id]")) k.addEventListener("click", e => waehle(k.classList.contains("ort") && e.detail && !e.target.closest("b,span") ? naechster(e, k) : k.dataset.id));
    },
    () => {
  const kmasseVergessen = () => { kmasse = null; kletzt = null; kzeichne(Math.round(kd.pos), kd.pos); };   // Signatur leeren: Beschriftungen neu ausrichten
  addEventListener("resize", kmasseVergessen);
  if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener("loadingdone", kmasseVergessen);
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); spaeter(() => karte.start(() => kzeichne(Math.round(kd.pos), kd.pos))); setTimeout(() => weit.start(() => kzeichne(Math.round(kd.pos), kd.pos)), 1500); } }, { rootMargin: "300px" }).observe(kfeld);
  // ein sanftes Einschwenken, sobald die Karte ins Bild kommt
  if (!ruhig) new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return;
    o.disconnect();
    const t0 = performance.now();
    requestAnimationFrame(function f(t) { if (kfeld.classList.contains("gezogen") || kfeld.querySelector(".gruppenliste")) return; const u = Math.min(1, Math.max(0, (t - t0) / 2200)); kd.dreh(14 + 16 * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(f); });
  }, { threshold: 0.45 }).observe(kfeld);
    },
    () => {
  // ---------- Raum: eine Liegenschaft zum Drehen ----------
  const raum = $("#raum"), rbild = raum.querySelector(".raumbild"), rc = rbild.querySelector("canvas"), infos = raum.querySelector(".infos");
  const knoepfe = [...raum.querySelectorAll("[data-licht]")], cache = {};
  let jetzt = null, licht = "abend", rletzt = null, hinweise = [];
  const satzvon = (o, z) => {
    if (!cache[o.serie + z]) { cache[o.serie + z] = serie(o.serie + "-" + z, 60, rc, false, hausq(rc)); meldung(rbild, cache[o.serie + z]); }
    return cache[o.serie + z];
  };
  function rzeichne(i, p = i) {
    if (!jetzt) return;
    const s = satzvon(jetzt, licht), m = s.bei(i);
    if (!m) return;
    const sig = jetzt.id + licht + p.toFixed(2) + rc.clientWidth + "|" + (m.nr ?? i);   // Bildnummer gehört dazu: feineres Bild ersetzt das grobe
    if (sig !== rletzt) { mischen(rc, s, p, 60, hausq(rc)); rletzt = sig; rbild.classList.add("bereit"); }
    punkte(hinweise, D.punkte[jetzt.id] || {}, m.nr ?? i, rc, m, 24);
    rbild.querySelector(".drehleiste i").style.left = (i / 59) * 100 + "%";
  }
  const rd = dreher(rbild, 60, 22, rzeichne);
  function laden() {
    rletzt = null; rbild.classList.remove("bereit");
    rc.getContext("2d").clearRect(0, 0, rc.width, rc.height);
    if (!jetzt.hat.tag && !jetzt.hat.abend) return;
    const neu = satzvon(jetzt, licht);
    for (const s of Object.values(cache)) if (s !== neu) s.freigeben();   // alles, was nicht gezeigt wird, gibt seine Bitmaps frei
    neu.start(() => rzeichne(Math.round(rd.pos), rd.pos));
    rzeichne(Math.round(rd.pos), rd.pos);   // schon geladene Serie sofort zeigen (zweites Öffnen, Tag/Abend zurück)
  }
  oeffne = function oeffne(id) {
    jetzt = nach[id];
    if (!jetzt.hat[licht]) licht = jetzt.hat.abend ? "abend" : "tag";
    raum.classList.toggle("ohne", !jetzt.hat.tag && !jetzt.hat.abend);
    for (const k of knoepfe) { k.setAttribute("aria-pressed", k.dataset.licht === licht); k.hidden = !jetzt.hat[k.dataset.licht]; }
    raum.querySelector(".status").textContent = `${jetzt.ort} · ${jetzt.status}`;
    raum.querySelector("h2").textContent = jetzt.titel;
    raum.querySelector(".raumfakten").innerHTML = "";
    infos.innerHTML = "";
    for (const [k, text] of jetzt.fakten) {
      const b = document.createElement("span"); b.className = "info"; b.hidden = true; b.dataset.k = k; b.innerHTML = "<i></i><b></b>"; b.querySelector("b").textContent = text; infos.append(b);
      const l = document.createElement("li"); l.textContent = text; raum.querySelector(".raumfakten").append(l);
    }
    hinweise = [...infos.children];
    if (!raum.open) { raum.showModal(); document.documentElement.classList.add("offen"); }
    history.replaceState(null, "", "#" + id);
    rd.dreh(22);
    laden();
  }
  raum.querySelector("[data-zu]").addEventListener("click", () => raum.close());
  raum.addEventListener("close", () => { document.documentElement.classList.remove("offen"); history.replaceState(null, "", "#welt"); jetzt = null; });
  for (const k of knoepfe) k.addEventListener("click", () => { licht = k.dataset.licht; for (const j of knoepfe) j.setAttribute("aria-pressed", j === k); laden(); });
  for (const k of raum.querySelectorAll("[data-schritt]")) k.addEventListener("click", () => {
    const i = objekte.indexOf(jetzt);
    oeffne(objekte[(i + +k.dataset.schritt + objekte.length) % objekte.length].id);
  });
  addEventListener("resize", () => { rletzt = null; rzeichne(Math.round(rd.pos), rd.pos); kopffarbe(); });
  const anfang = location.hash.slice(1);
  if (nach[anfang]) setTimeout(() => oeffne(anfang), 50);
    },
  ];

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

  // ---------- Start-Arbeit vor dem Start der Bewegung in kurzen Stücken ----------
  const vorStart = [
    () => { fahrt($("#flug"), true); },
    () => {
      // Anfrage: öffnet das Mailprogramm, sendet selbst nichts
      $("#anfrage").addEventListener("submit", e => {
        e.preventDefault();
        const f = e.target, d = new FormData(f);
        const text = f.dataset.text.replaceAll("\\n", "\r\n").replace("{was}", d.get("was")).replace("{ort}", d.get("ort")).replace("{name}", d.get("name"));
        location.href = `mailto:info@bbc-immo.ch?subject=${encodeURIComponent(f.dataset.betreff)}&body=${encodeURIComponent(text)}`;
        mailhilfe(f.querySelector(".mailhilfe"), text, "info@bbc-immo.ch");
      });
      // Menü am Handy: Knopf öffnet alle Abschnitte, ein Link oder Esc schliesst
      const mk = document.querySelector(".menue"), hn = document.querySelector("#hauptnav"), h = document.documentElement;
      if (mk && hn) {
        const zu = () => { h.classList.remove("menue-offen"); mk.setAttribute("aria-expanded", "false"); };
        mk.addEventListener("click", () => mk.setAttribute("aria-expanded", h.classList.toggle("menue-offen")));
        hn.addEventListener("click", e => { if (e.target.closest("a")) zu(); });
        addEventListener("keydown", e => { if (e.key === "Escape" && h.classList.contains("menue-offen")) { zu(); mk.focus(); } });
      }
      if (!introLaeuft) kopffarbe();
    },
  ];

  // Stücke abarbeiten: vorStart vor der Bewegung (mit Leerlauf-Signal), nachStart erst nach intro-ende
  (async () => {
    if (introAktiv) await abgeben();
    for (const fn of vorStart) {
      if (introLaeuft) await nachIntro;
      fn();
      await abgeben();
    }
    if (introAktiv && !introLaeuft) {
      if (document.fonts && document.fonts.status !== "loaded" && document.fonts.ready) {
        await Promise.race([document.fonts.ready, nachIntro, new Promise(r => setTimeout(r, 600))]);
      }
      if (introAktiv && !introLaeuft) await Promise.race([nachIntro, new Promise(r => leerlauf(r))]);
      if (introAktiv && !introLaeuft) { startBereit = true; pruefeStart(); }
    }
    await nachIntro;
    kopffarbe();
    for (const fn of nachStart) {
      fn();
      await abgeben();
    }
  })();
})();
