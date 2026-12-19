// Gemeinsamer Kern der Swisseroo-Musterseiten: Scroll-Flug, Drehansicht, Materialwahl, Logo-Intro, Musterhinweis.
// Technik wie bei der BBC-Seite: Bildserien auf einer Leinwand, immer ein ganzes, scharfes Bild.
(() => {
  const M = window.M || {}, BILDER = M.bilder || "../_bilder/";
  const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const $ = (s, w = document) => w.querySelector(s), $$ = (s, w = document) => [...w.querySelectorAll(s)];
  const breite = m => m.naturalWidth || m.width, hoehe = m => m.naturalHeight || m.height;

  // Bild fertig entschlüsselt und nur so gross wie nötig (iPhone-Safari entschlüsselt <img> sonst bei jedem Zeichnen neu)
  function vorbereiten(m, ziel, fertig) {
    if (!window.createImageBitmap) return fertig(m);
    const r = ziel && ziel.clientWidth ? [ziel.clientWidth, ziel.clientHeight] : [innerWidth, innerHeight];
    const q = Math.min(devicePixelRatio || 1, 1.5), s = Math.min(1, Math.max(r[0] * q / m.naturalWidth, r[1] * q / m.naturalHeight));
    const o = s < 0.98 ? { resizeWidth: Math.round(m.naturalWidth * s), resizeHeight: Math.round(m.naturalHeight * s), resizeQuality: "high" } : {};
    createImageBitmap(m, o).then(fertig, () => fertig(m));
  }

  // Alle Bildanfragen der Seite in einer Schlange: höchstens 6 gleichzeitig, ein Fehler wird einmal nach 1 s wiederholt (Q-027, GitHub Pages 503)
  const schlange = [];
  let aktiv = 0;
  function holeBild(src, ok, fehler) { schlange.push({ src, ok, fehler, versuch: 0 }); pumpe(); }
  function pumpe() {
    while (aktiv < 6 && schlange.length) {
      const a = schlange.shift(), m = new Image(); aktiv++;
      m.onload = () => { aktiv--; a.ok(m); pumpe(); };
      m.onerror = () => {
        aktiv--;
        if (a.versuch++ < 1) setTimeout(() => { schlange.unshift(a); pumpe(); }, 1000); else a.fehler();
        pumpe();
      };
      m.src = a.src;
    }
  }

  // Bildserie: zuerst grob, dann fein. bei(i) liefert das nächste schon geladene Bild.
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
        const sparen = (n > 60 && innerWidth < 700) || !!(navigator.connection && navigator.connection.saveData);
        const liste = sparen ? folge.filter(i => i % 2 === 0 || i === n - 1) : folge;
        let k = 0, erst = true;
        const hol = () => {
          if (k >= liste.length) return;
          const i = liste[k++];
          const weiter = () => { if (erst) { erst = false; for (let j = 0; j < 6; j++) hol(); } else hol(); };
          holeBild(BILDER + ordner + "/" + String(i).padStart(3, "0") + ".webp", m => vorbereiten(m, ziel, b => { b.nr = i; bild[i] = b; fertig(); weiter(); }), weiter);
        };
        hol();
      },
      bei(i, weit = n) {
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
  const mischen = (c, s, p, weit = 14, ay = 0.5) => { const m = s.bei(Math.round(p), weit); if (m) malen(c, m, 1, ay); return m; };

  // ---------- Scroll-Flug mit Halt bei jedem Text ----------
  function fahrt(ort) {
    const leinwand = $("canvas", ort), balken = $(".fortschritt", ort), sprueche = $$(".spruch", ort);
    const F = M.fahrt, quer = serie(...F.quer, leinwand), hoch = F.hoch ? serie(...F.hoch, leinwand) : quer;
    const satz = () => (innerWidth / innerHeight <= 0.8 ? hoch : quer);
    let ist = 0, soll = 0, letztes = null, laeuft = false, zuletzt = 0, auto = false;
    function schritt(t) {
      ist = auto ? soll : ist + (soll - ist) * (1 - Math.exp(-Math.min(400, t - zuletzt) / 170));
      zuletzt = t;
      if (Math.abs(soll - ist) < 0.0004) ist = soll;
      // Kennung mit Bildnummer: ist das Zielbild noch nicht geladen, wird es nach dem Laden ersetzt
      const s = satz(), p = ist * (s.n - 1), m = s.bei(Math.round(p), 14), sig = (s === hoch ? "h" : "q") + (m && m.nr) + ":" + p.toFixed(2) + ":" + innerWidth + "x" + innerHeight;
      if (m && sig !== letztes) { malen(leinwand, m, 1, s === hoch && F.hochY != null ? F.hochY : 0.5); letztes = sig; ort.classList.add("bereit"); }
      if (balken) balken.style.transform = `scaleX(${ist})`;
      for (const e of sprueche) {
        const w = +e.dataset.weich || 0.05, o = Math.max(0, Math.min(1, (ist - e.dataset.von) / w, (e.dataset.bis - ist) / w));
        e.style.opacity = o; e.style.transform = `translateY(${(1 - o) * 18}px)`; e.style.visibility = o ? "visible" : "hidden";
      }
      if (ist !== soll) requestAnimationFrame(schritt); else laeuft = false;
    }
    function weck() {
      const r = ort.getBoundingClientRect();
      soll = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - innerHeight)));
      if (!laeuft) { laeuft = true; zuletzt = performance.now() - 16; requestAnimationFrame(schritt); }
    }
    satz().start(weck);
    addEventListener("resize", () => { letztes = null; satz().start(weck); weck(); });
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
    addEventListener("touchstart", e => { fy = (drin() || auto) && !e.target.closest(".muster") ? e.touches[0].clientY : null; gefahren = false; }, { passive: true });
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
      if (e.target.closest && e.target.closest("input,textarea,select,[role=slider],dialog")) return;
      const dir = { ArrowDown: 1, PageDown: 1, " ": 1, ArrowUp: -1, PageUp: -1 }[e.key];
      if (dir && document.documentElement.style.overflow !== "hidden" && schub(dir)) e.preventDefault();
    });
  }

  // ---------- Ziehen zum Drehen, mit Schwung ----------
  function dreher(feld, n, start, zeichne, rund = false) {
    let pos = start, zug = null, tempo = 0;
    const regler = $("[role=slider]", feld);
    const dreh = p => {
      pos = rund ? ((p % n) + n) % n : Math.max(0, Math.min(n - 1, p));
      zeichne(Math.round(pos) % n, pos);
      regler.setAttribute("aria-valuenow", Math.round(pos) % n);
    };
    feld.addEventListener("pointerdown", e => {
      if (e.target.closest("button,a") || !e.isPrimary) return;
      zug = { x: e.clientX, p: pos }; tempo = 0; feld.setPointerCapture(e.pointerId); feld.classList.add("gezogen");
    });
    feld.addEventListener("pointermove", e => {
      if (!zug || !e.isPrimary) return;
      // Totzone 6 px: Antippen (mit Fingerzittern) dreht nicht
      if (!zug.weg) { if (Math.abs(e.clientX - zug.x) < 6) return; zug.weg = true; zug.x = e.clientX; }
      const v = pos; dreh(zug.p - ((e.clientX - zug.x) / feld.clientWidth) * n * 1.1);
      tempo = pos - v; if (Math.abs(tempo) > n / 2) tempo = 0;
    });
    const los = () => {
      if (!zug) return; zug = null; if (ruhig) return;
      (function aus() { if (zug || Math.abs(tempo) < 0.05) return; dreh(pos + tempo); tempo *= 0.93; requestAnimationFrame(aus); })();
    };
    feld.addEventListener("pointerup", los); feld.addEventListener("pointercancel", los);
    regler.addEventListener("keydown", e => {
      const d = { ArrowLeft: -2, ArrowDown: -2, ArrowRight: 2, ArrowUp: 2 }[e.key];
      if (d) { e.preventDefault(); dreh(pos + d); }
    });
    return { dreh, get pos() { return pos; }, get gezogen() { return feld.classList.contains("gezogen"); } };
  }

  // ---------- Drehansicht mit Varianten (Tag/Abend, Zifferblatt, Material) ----------
  function drehansicht(feld) {
    const D = M.dreh, c = $("canvas", feld), knoepfe = $$("[data-variante]", feld.closest("section") || document);
    // Optional eigene Hochformat-Serien (D.hoch) für schmale Bildschirme, gleiche Grenze wie im CSS
    const schmal = D.hoch ? matchMedia("(max-width:40rem)") : null;
    const ordner = v => (schmal && schmal.matches && D.hoch[v]) || D.varianten[v];
    const cache = {}, satzvon = v => (cache[ordner(v)] ||= serie(ordner(v), D.n, c));
    let jetzt = D.standard, letzt = null;
    const leiste = $(".drehleiste i", feld);
    function zeichne(i, p = i) {
      const s = satzvon(jetzt), a = Math.floor(p), u = p - a;
      // Regel 24 FPS: zwischen zwei Drehbildern weich überblenden, damit Schwenk und Ziehen in jedem Frame neu zeichnen
      const ia = ((a % D.n) + D.n) % D.n, ib = D.rund ? (ia + 1) % D.n : Math.min(ia + 1, D.n - 1);
      const m = s.bei(ia, D.n), m2 = u > 0.02 && ib !== ia ? s.bei(ib, D.n) : null;
      if (!m) return;
      const sig = ordner(jetzt) + ":" + m.nr + ":" + (m2 ? m2.nr : "") + ":" + p.toFixed(2) + ":" + c.clientWidth + "x" + c.clientHeight;
      if (sig !== letzt) { malen(c, m); if (m2 && m2.nr === ib) malen(c, m2, u); letzt = sig; feld.classList.add("bereit"); }
      if (leiste) leiste.style.left = (i / (D.n - 1)) * 100 + "%";
    }
    const d = dreher(feld, D.n, D.start || 0, zeichne, !!D.rund);
    // start() läuft pro Serie nur einmal (Vorladen); deshalb nach dem Wechsel sofort selbst zeichnen
    const laden = () => { letzt = null; satzvon(jetzt).start(() => zeichne(Math.round(d.pos) % D.n, d.pos)); zeichne(Math.round(d.pos) % D.n, d.pos); };
    for (const k of knoepfe) k.addEventListener("click", () => {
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
      setTimeout(() => { for (const v in D.varianten) satzvon(v).start(() => v === jetzt && zeichne(Math.round(d.pos) % D.n, d.pos)); }, 2500);
    }, { rootMargin: "900px" }).observe(feld);
    if (!ruhig && D.schwenk) new IntersectionObserver((e, o) => {
      if (!e[0].isIntersecting) return; o.disconnect();
      const [a, b] = D.schwenk, t0 = performance.now();
      requestAnimationFrame(function f(t) { const u = Math.min(1, (t - t0) / 2400); if (d.gezogen) return; d.dreh(a + (b - a) * (1 - (1 - u) ** 3)); if (u < 1) requestAnimationFrame(f); });
    }, { threshold: 0.5 }).observe(feld);
  }

  // ---------- Materialwahl mit Standbildern: weiches Überblenden ----------
  function wahl(feld) {
    const bilder = $$("img[data-wert]", feld), knoepfe = $$("[data-wert]", feld.closest("section")).filter(k => k.tagName === "BUTTON");
    for (const k of knoepfe) k.addEventListener("click", () => {
      for (const j of knoepfe) j.setAttribute("aria-pressed", j === k);
      // W-004: neues Bild blendet über dem alten ein; das alte bleibt sichtbar, bis das neue deckt
      const alt = bilder.find(b => b.classList.contains("an")), neu = bilder.find(b => b.dataset.wert === k.dataset.wert);
      if (neu && neu !== alt) {
        for (const b of bilder) if (b !== alt && b !== neu) b.classList.remove("an", "war");
        if (alt) { alt.classList.remove("an"); alt.classList.add("war"); }
        neu.classList.remove("war"); void neu.offsetWidth; neu.classList.add("an");
        clearTimeout(feld.__weg); feld.__weg = setTimeout(() => { for (const b of bilder) b.classList.remove("war"); }, 800);
      }
      document.dispatchEvent(new CustomEvent("variante", { detail: k.dataset.wert }));
    });
  }

  // ---------- Logo-Intro: Wortmarke baut sich auf, ein Tipp überspringt ----------
  function intro() {
    const el = $("#intro"), html = document.documentElement;
    if (!el) return;
    // Entscheid Joss 18.12.: Intro nur beim ersten Betreten der Seite
    const schluessel = "intro:" + location.pathname.replace(/fr\/$/, "");
    let gesehen = false; try { gesehen = !!localStorage.getItem(schluessel); localStorage.setItem(schluessel, "1"); } catch (x) {}
    if (ruhig || gesehen || !window.gsap || /ohneintro/.test(location.search)) { el.remove(); html.classList.add("intro-aus"); return; }
    const hinten = $$("header, main, footer, .muster");
    html.style.overflow = "hidden"; for (const x of hinten) x.inert = true;
    let zu = false;
    const ende = () => {
      if (zu) return; zu = true; tl.kill();
      setTimeout(() => el.remove(), 700);
      html.style.overflow = ""; html.classList.add("intro-aus"); for (const x of hinten) x.inert = false;
      removeEventListener("keydown", taste);
    };
    const taste = e => { if (["Escape", " ", "Enter"].includes(e.key)) { e.preventDefault(); ende(); } };
    el.addEventListener("click", ende); addEventListener("keydown", taste);
    const knopf = $(".weiter", el); if (knopf) knopf.focus({ preventScroll: true });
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
    const setze = auf => { k.setAttribute("aria-expanded", auf); b.hidden = !auf; em.textContent = auf ? hinweis.dataset.zu : offen; };
    k.addEventListener("click", () => setze(k.getAttribute("aria-expanded") !== "true"));
    addEventListener("keydown", e => { if (e.key === "Escape" && !b.hidden) { setze(false); k.focus(); } });
    // Verkleinern (Q-022): bleibt als kleines Schild «Muster» sichtbar, Wahl gilt für die Sitzung
    const zu = $(".muster-zu", hinweis), auf = $(".muster-auf", hinweis);
    let frei = false;   // Schild angeklickt: volle Leiste auch oben zeigen
    const klein = an => { hinweis.classList.toggle("klein", an); setze(false); try { sessionStorage.setItem("musterKlein", an ? "1" : ""); } catch (x) {} };
    if (zu && auf) {
      zu.addEventListener("click", () => { klein(true); auf.focus(); });
      auf.addEventListener("click", () => { frei = true; klein(false); lage(); k.focus(); });
    }
    if (zu && auf) try { if (sessionStorage.getItem("musterKlein")) klein(true); } catch (x) {}
    // Q-026: volle Leiste erst ab 200 px Scrollen; darunter nur das kleine Schild «Muster» (Hinweis ab dem Laden). Kein Zeitgeber.
    const lage = () => {
      const weg = scrollY <= 200 && !frei; if (weg === hinweis.classList.contains("wartet")) return;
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
