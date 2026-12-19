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
    let gestartet = false, pausiert = false, ruhend = 0, wieder = () => {};
    return {
      n,
      pause() { pausiert = true; },
      start(fertig) {
        if (gestartet) { if (pausiert) { pausiert = false; const r = ruhend; ruhend = 0; for (let j = 0; j < r; j++) wieder(); } return; }
        gestartet = true;
        const folge = [0, n - 1];
        for (const s of [16, 8, 4, 2, 1]) for (let i = 0; i < n; i += s) if (!folge.includes(i)) folge.push(i);
        // lange Serien auf dem Handy und bei Datensparen nur jedes zweite Bild, das Überblenden füllt die Lücke
        const sparen = (n > 60 && innerWidth < 700) || !!(navigator.connection && navigator.connection.saveData);
        const da = ((window.OBJ || {}).da || {})[ordner.split("/").pop()];
        let liste = sparen ? folge.filter(i => i % 2 === 0 || i === n - 1) : folge;
        if (da) liste = liste.filter(i => da.includes(i));
        let k = 0, erst = true;
        const hol = () => {
          if (k >= liste.length) return;
          if (pausiert) { ruhend++; return; }   // anderes Haus geöffnet: dieses wartet
          const i = liste[k++], m = new Image();
          // Bild 0 lädt allein, erst danach sechs Bilder gleichzeitig
          const weiter = () => { if (erst) { erst = false; for (let j = 0; j < 6; j++) hol(); } else hol(); };
          const ok = b => { b.nr = i; bild[i] = b; fertig(); weiter(); };
          m.onload = () => vorbereiten(m, ziel, ok);
          let nochmal = true;
          m.onerror = () => { if (nochmal) { nochmal = false; const q = m.src; setTimeout(() => { m.src = q + (q.includes("?") ? "&" : "?") + "w=1"; }, 1000); } else weiter(); };   // 503 von GitHub: einmal wiederholen
          const p = ordner + "/" + String(i).padStart(3, "0");
          if (window.BILD && !window.BILD[p]) return weiter();  // Vorschau in einer Datei: nur jedes zweite Bild
          m.src = window.BILD ? window.BILD[p] : BILDER + p + ".webp";
        };
        wieder = hol;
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

  // ---------- Bildfahrt beim Scrollen ----------
  function fahrt(ort, sofort) {
    const leinwand = ort.querySelector("canvas"), balken = ort.querySelector(".fortschritt");
    const sprueche = [...ort.querySelectorAll(".spruch")];
    const D0 = window.OBJ || {}, quer = serie(...(D0.fq || ["flug", 120]), leinwand), hoch = serie(...(D0.fh || ["flug-hoch", 120]), leinwand);
    const satz = () => (innerWidth / innerHeight < 0.8 && (window.OBJ || {}).flughoch ? hoch : quer);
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

  const kopf = $("#kopf"), welt = $("#welt"), fahrten = [$("#flug")];
  function kopffarbe() {
    const unter = e => { const r = e.getBoundingClientRect(); return r.top < 60 && r.bottom >= 60; };
    const nacht = unter(welt);
    kopf.classList.toggle("nacht", nacht);
    kopf.classList.toggle("fest", !nacht && !fahrten.some(unter));
  }
  addEventListener("scroll", kopffarbe, { passive: true });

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
      k.hidden = !(v && px > rand && px < w - rand && py > rand && py < h - rand);
      k.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px)`;
      if (k.dataset.seite) k.classList.toggle("kipp", k.dataset.seite === "l" ? px < 230 : px > w - 230);
    }
  }

  // Beschriftungen, die sich überdecken: zuerst auf die andere Seite, sonst nur der Punkt
  function ausweichen(liste) {
    const feld = liste[0] && liste[0].closest(".karte"), fr = feld ? feld.getBoundingClientRect() : null, zk = feld && feld.querySelector(".zoom");
    const fest = zk ? [zk.getBoundingClientRect()] : [], deckt = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
    const raus = r => fr && (r.left < fr.left + 4 || r.right > fr.right - 4);
    const kasten = k => { const r = k.querySelector("b").getBoundingClientRect(), s = k.querySelector("span"); const t = s && getComputedStyle(s).display !== "none" ? s.getBoundingClientRect() : r; return { left: Math.min(r.left, t.left), right: Math.max(r.right, t.right), top: r.top, bottom: Math.max(r.bottom, t.bottom) }; };
    for (const k of liste) {
      k.classList.remove("still");
      if (k.hidden) continue;
      let r = kasten(k);
      if (raus(r) || fest.some(f => deckt(f, r))) { k.classList.toggle("kipp"); r = kasten(k); }
      if (raus(r) || fest.some(f => deckt(f, r))) { k.classList.add("still"); continue; }
      fest.push(r);
    }
  }

  // Ziehen zum Drehen, mit Schwung. Klicks auf Knöpfe bleiben Klicks.
  function dreher(feld, n, start, zeichne) {
    let pos = start, zug = null, tempo = 0;
    const regler = feld.querySelector("[role=slider]");
    const dreh = p => { pos = Math.max(0, Math.min(n - 1, p)); zeichne(Math.round(pos), pos); regler.setAttribute("aria-valuenow", Math.round(pos)); };
    feld.addEventListener("pointerdown", e => {
      if (e.target.closest("button,a") || !e.isPrimary) return;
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
    return { dreh, get pos() { return pos; } };
  }

  const D = window.OBJ, objekte = D.objekte, nach = Object.fromEntries(objekte.map(o => [o.id, o]));

  // ---------- Karte: das Seeland als Modell ----------
  const kfeld = $("#karte"), kc = kfeld.querySelector("canvas"), orte = [...kfeld.querySelectorAll(".ort")];
  const karte = serie("karte", 60, kc), weit = serie("karteweit", 60, kc);
  for (const k of orte) k.hidden = true;
  // v: 0 = nah (Biel bis Grenchen), 1 = weit (ganzes Seeland und Lausanne). Dazwischen nur während des Zooms.
  let kletzt = null, v = 0, vziel = 0;
  function lagen(c, m, deckung, s) {
    const w = c.width, h = c.height;
    const x = c.getContext("2d"), f = Math.max(w / breite(m), h / hoehe(m)) * s, bw = breite(m) * f, bh = hoehe(m) * f;
    x.globalAlpha = deckung; x.drawImage(m, (w - bw) / 2, (h - bh) / 2, bw, bh); x.globalAlpha = 1;
  }
  const kzeichne = (i, p = i) => {
    const a = karte.bei(Math.round(p)), b = weit.bei(Math.round(p));
    if (!a && !b) return;
    const sig = `${p.toFixed(2)}|${a && a.nr}|${b && b.nr}|${v.toFixed(3)}|${kc.clientWidth}x${kc.clientHeight}`;
    if (sig !== kletzt) {
      kletzt = sig;
      const q = Math.min(devicePixelRatio || 1, 1.5), w = Math.round(kc.clientWidth * q), h = Math.round(kc.clientHeight * q);
      if (kc.width !== w || kc.height !== h) { kc.width = w; kc.height = h; } else kc.getContext("2d").clearRect(0, 0, w, h);
      const e = v * v * (3 - 2 * v), j = Math.floor(p), f = p - j;
      // eine Ebene mit Überblendung zum nächsten Bild
      const ebene = (s, m, d, z) => lagen(kc, m, d, z);
      if (b && e > 0) ebene(weit, b, a ? Math.min(1, e * 1.6) : 1, 1 + 0.75 * (1 - e));
      if (a && e < 1) ebene(karte, a, b ? 1 - e : 1, 1 - 0.45 * e);
      kfeld.classList.add("bereit");
    }
    const ruhe = v === 0 || v === 1, m = v === 1 && b ? b : a || b;
    kfeld.classList.toggle("zoomt", !ruhe);
    if (ruhe) { punkte(orte, m === b ? D.kartew : D.karte, m.nr ?? i, kc, m, 4); ausweichen(orte); }
  };
  function zoome(ziel) {
    if (ziel === vziel || (ziel === 1 && !weit.bei(0, 60))) return;
    vziel = ziel;
    const fokus = document.activeElement && document.activeElement.dataset.zoom !== undefined;
    for (const k of kfeld.querySelectorAll("[data-zoom]")) { k.disabled = (+k.dataset.zoom > 0) === (ziel === 0); if (fokus && !k.disabled) k.focus(); }
    const v0 = v, t0 = performance.now(), dauer = ruhig ? 0 : 900;
    requestAnimationFrame(function f(t) {
      const u = dauer ? Math.min(1, (t - t0) / dauer) : 1;
      v = v0 + (ziel - v0) * u;
      kzeichne(Math.round(kd.pos), kd.pos);
      if (u < 1) requestAnimationFrame(f);
    });
  }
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
  const kd = dreher(kfeld, 60, 30, kzeichne);
  new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); karte.start(() => kzeichne(Math.round(kd.pos), kd.pos)); setTimeout(() => weit.start(() => kzeichne(Math.round(kd.pos), kd.pos)), 1500); } }, { rootMargin: "1200px" }).observe(kfeld);
  addEventListener("resize", () => { kletzt = null; kzeichne(Math.round(kd.pos), kd.pos); });
  // ein sanftes Einschwenken, sobald die Karte ins Bild kommt
  if (!ruhig) new IntersectionObserver((e, o) => {
    if (!e[0].isIntersecting) return;
    o.disconnect();
    const t0 = performance.now();
    requestAnimationFrame(function f(t) { const u = Math.min(1, (t - t0) / 2200); kd.dreh(14 + 16 * (1 - (1 - u) ** 3)); if (u < 1 && !kfeld.classList.contains("gezogen")) requestAnimationFrame(f); });
  }, { threshold: 0.45 }).observe(kfeld);

  const waehle = id => { if (nach[id]) oeffne(id); };
  for (const k of document.querySelectorAll("[data-id]")) k.addEventListener("click", () => waehle(k.dataset.id));

  // ---------- Raum: eine Liegenschaft zum Drehen ----------
  const raum = $("#raum"), rbild = raum.querySelector(".raumbild"), rc = rbild.querySelector("canvas"), infos = raum.querySelector(".infos");
  const knoepfe = [...raum.querySelectorAll("[data-licht]")], cache = {};
  let jetzt = null, licht = "abend", rletzt = null, hinweise = [];
  const satzvon = (o, z) => (cache[o.serie + z] ||= serie(o.serie + "-" + z, 60, rc));
  function rzeichne(i, p = i) {
    if (!jetzt) return;
    const s = satzvon(jetzt, licht), m = s.bei(i);
    if (!m) return;
    const sig = jetzt.id + licht + p.toFixed(2) + rc.clientWidth + "|" + (m.nr ?? i);   // Bildnummer gehört dazu: feineres Bild ersetzt das grobe
    if (sig !== rletzt) { mischen(rc, s, p, 60); rletzt = sig; rbild.classList.add("bereit"); }
    punkte(hinweise, D.punkte[jetzt.id] || {}, m.nr ?? i, rc, m, 24);
    rbild.querySelector(".drehleiste i").style.left = (i / 59) * 100 + "%";
  }
  const rd = dreher(rbild, 60, 22, rzeichne);
  function laden() {
    rletzt = null; rbild.classList.remove("bereit");
    rc.getContext("2d").clearRect(0, 0, rc.width, rc.height);
    if (!jetzt.hat.tag && !jetzt.hat.abend) return;
    const neu = satzvon(jetzt, licht);
    for (const s of Object.values(cache)) if (s !== neu) s.pause();
    neu.start(() => rzeichne(Math.round(rd.pos), rd.pos));
    rzeichne(Math.round(rd.pos), rd.pos);   // schon geladene Serie sofort zeigen (zweites Öffnen, Tag/Abend zurück)
  }
  function oeffne(id) {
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

  // ---------- Anfrage: öffnet das Mailprogramm, sendet selbst nichts ----------
  $("#anfrage").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, d = new FormData(f);
    const text = f.dataset.text.replaceAll("\\n", "\r\n").replace("{was}", d.get("was")).replace("{ort}", d.get("ort")).replace("{name}", d.get("name"));
    location.href = `mailto:info@bbc-immo.ch?subject=${encodeURIComponent(f.dataset.betreff)}&body=${encodeURIComponent(text)}`;
  });

  kopffarbe();

  // ---------- Menü am Handy: Knopf öffnet alle Abschnitte, ein Link oder Esc schliesst ----------
  (() => {
    const mk = document.querySelector(".menue"), hn = document.querySelector("#hauptnav"), h = document.documentElement;
    if (!mk || !hn) return;
    const zu = () => { h.classList.remove("menue-offen"); mk.setAttribute("aria-expanded", "false"); };
    mk.addEventListener("click", () => mk.setAttribute("aria-expanded", h.classList.toggle("menue-offen")));
    hn.addEventListener("click", e => { if (e.target.closest("a")) zu(); });
    addEventListener("keydown", e => { if (e.key === "Escape" && h.classList.contains("menue-offen")) { zu(); mk.focus(); } });
  })();
})();
