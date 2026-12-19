// Tiefe: Parallax-Mapping mit vorberechneter Tiefenkarte (muster/tiefe.py, Depth Anything V2 small).
// Ein Behälter mit [data-tiefe] (Wert = Stärke in % der Breite, höchstens 1.5) bekommt über seinem Bild eine WebGL-Leinwand.
// Das Bild verschiebt sich je Pixel nach seiner Tiefe: Maus am Computer; am Handy sanfte Eigenbewegung,
// Neigung erst nach einem Tipp (iOS fragt dann nach der Berechtigung). Reduzierte Bewegung oder kein WebGL: normales Bild.
// Tiefenkarte: gleicher Name wie das Bild mit «-tiefe.webp». Nur sichtbar zeichnen; ein Bild pro Behälter (currentSrc, bei
// Varianten das Bild mit Klasse .an).
(() => {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const felder = [...document.querySelectorAll("[data-tiefe]")];
  if (!felder.length) return;
  const fein = matchMedia("(hover: hover) and (pointer: fine)").matches;
  // Gemeinsames Ziel für alle Felder: x, y in -1..1
  const ziel = { x: 0, y: 0 }, ist = { x: 0, y: 0 };
  let neigung = false, letzteEingabe = 0, eigenStart = -1e9;
  // Prüfung G2 Nr. 2: verschoben ist die Leinwand weicher als das Bild. Nach STILL ms ohne Eingabe gleitet sie zur Mitte zurück und
  // macht dem scharfen <img> Platz; die Eigenbewegung am Handy läuft je Sichtbarwerden EIGEN ms mit weichem Ein- und Ausklang.
  const STILL = 1200, EIGEN = 7000;
  if (fein) addEventListener("pointermove", e => { ziel.x = e.clientX / innerWidth * 2 - 1; ziel.y = e.clientY / innerHeight * 2 - 1; letzteEingabe = performance.now(); weck(); }, { passive: true });
  const neige = e => {
    if (e.gamma == null) return;
    neigung = true;
    const n = neige.n, x = Math.max(-1, Math.min(1, e.gamma / 20)), y = Math.max(-1, Math.min(1, (e.beta - 45) / 20));
    // Sensorrauschen zählt nicht als Eingabe, sonst kommt die Leinwand nie zur Ruhe
    if (!n || Math.abs(x - n.x) + Math.abs(y - n.y) > 0.04) { neige.n = { x, y }; letzteEingabe = performance.now(); ziel.x = x; ziel.y = y; weck(); }
  };
  // iOS: Neigung nur nach Berechtigung, die nur ein Tipp anfragen darf; andere Geräte liefern sie direkt
  if (!fein && window.DeviceOrientationEvent) {
    if (typeof DeviceOrientationEvent.requestPermission === "function") {
      const frage = () => DeviceOrientationEvent.requestPermission().then(a => { if (a === "granted") addEventListener("deviceorientation", neige); }).catch(() => {});
      for (const f of felder) f.addEventListener("click", function h(e) { if (e.target.closest("a,button,input,select,label")) return; f.removeEventListener("click", h); frage(); });
    } else addEventListener("deviceorientation", neige);
  }

  const VS = "attribute vec2 p;varying vec2 v;void main(){v=p*.5+.5;v.y=1.-v.y;gl_Position=vec4(p,0.,1.);}";
  // Bildkoordinate aus «cover»-Rechnung; drei Näherungsschritte gegen Verzerrungen an Tiefenkanten
  const FS = "#ifdef GL_FRAGMENT_PRECISION_HIGH\nprecision highp float;\n#else\nprecision mediump float;\n#endif\nvarying vec2 v;uniform sampler2D bild,tief;uniform vec2 sk,of,ver;" +
    "void main(){vec2 u=v*sk+of;vec2 q=u;for(int i=0;i<3;i++){float d=texture2D(tief,q).r;q=u+ver*(d-.45);}" +
    "gl_FragColor=texture2D(bild,clamp(q,vec2(.001),vec2(.999)));}";

  const aktiv = new Set();
  let laeuft = false, ruheZeit = 0, letzteZeichnung = 0, scrollPause = 0;
  // Befund 9: Eigenbewegung (Handy ohne Neigung) mit 30 Bildern pro Sekunde und Pause, solange gescrollt wird
  // (Scroll-Flug und Leinwand teilen sich sonst das Bild-Budget). Die Pause verschiebt nur die Zeichnung, nicht den Takt der Bewegung.
  addEventListener("scroll", () => { scrollPause = performance.now() + 150; }, { passive: true });
  function weck() { if (!laeuft && aktiv.size) { laeuft = true; requestAnimationFrame(schritt); } }
  function schritt(t) {
    // Ohne Eingabe (Handy ohne Neigung): langsame Eigenbewegung, sonst weich zum Ziel (ease-out)
    const ruhe = !neigung && !fein;
    if (ruhe && (t - letzteZeichnung < 28 || t < scrollPause)) { if (aktiv.size) requestAnimationFrame(schritt); else { laeuft = false; schritt.letzt = 0; } return; }
    letzteZeichnung = t;
    const dt = Math.min(64, t - (schritt.letzt || t)); schritt.letzt = t;
    const pe = (t - eigenStart) / EIGEN, eigen = ruhe && pe < 1;
    if (eigen) { ruheZeit += dt / 1000; const h = Math.sin(Math.PI * Math.max(0, pe)); ziel.x = h * Math.sin(ruheZeit * 0.45) * 0.55; ziel.y = h * Math.sin(ruheZeit * 0.31 + 1) * 0.35; }
    else if (ruhe || t - letzteEingabe > STILL) { ziel.x = 0; ziel.y = 0; }
    const k = 1 - Math.exp(-dt / 140);
    ist.x += (ziel.x - ist.x) * k; ist.y += (ziel.y - ist.y) * k;
    for (const f of aktiv) f.zeichne();
    const bewegt = Math.abs(ziel.x - ist.x) + Math.abs(ziel.y - ist.y) > 0.0005;
    const still = !ruhe && t - letzteEingabe <= STILL + 50;
    if (aktiv.size && (eigen || bewegt || still)) requestAnimationFrame(schritt); else { laeuft = false; schritt.letzt = 0; }
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) weck(); });

  for (const feld of felder) baue(feld);

  function baue(feld) {
    const staerke = Math.min(1.5, parseFloat(feld.dataset.tiefe) || 1) / 100;
    const lw = document.createElement("canvas");
    lw.className = "tiefe"; lw.setAttribute("aria-hidden", "true");
    let gl;
    try { gl = lw.getContext("webgl", { alpha: true, premultipliedAlpha: false, antialias: false }); } catch (x) { gl = null; }
    if (!gl) return;
    let prog, tBild, tTief, L, verloren = false;
    // Programm, Puffer und Texturen anlegen; nach Kontextverlust (webglcontextrestored) erneut aufrufen
    const aufbau = () => {
      const sh = (typ, src) => { const o = gl.createShader(typ); gl.shaderSource(o, src); gl.compileShader(o); return o; };
      prog = gl.createProgram();
      gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return false;
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      const tex = i => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
        for (const [k, w] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
        return t; };
      tBild = tex(0); tTief = tex(1);
      gl.uniform1i(gl.getUniformLocation(prog, "bild"), 0); gl.uniform1i(gl.getUniformLocation(prog, "tief"), 1);
      L = { sk: gl.getUniformLocation(prog, "sk"), of: gl.getUniformLocation(prog, "of"), ver: gl.getUniformLocation(prog, "ver") };   // einmal holen, nicht je Bild
      return true;
    };
    if (!aufbau()) return;
    let bw = 0, bh = 0, bereit = false, src = "", nr = 0;
    // Kontextverlust: Leinwand blendet aus, das normale Bild darunter bleibt; bei Rückkehr alles neu anlegen und Bild neu laden
    lw.addEventListener("webglcontextlost", e => { e.preventDefault(); verloren = true; bereit = false; lw.classList.remove("an"); });
    lw.addEventListener("webglcontextrestored", () => { if (!aufbau()) return; verloren = false; src = ""; lade(); weck(); });

    const bild = () => feld.querySelector("img.an") || feld.querySelector("img");
    function lade() {
      const img = bild(); if (!img) return;
      const s = img.currentSrc || img.src; if (!s || s === src) return;
      src = s; const meine = ++nr; bereit = false; lw.classList.remove("an");
      const b = new Image(), t = new Image(); b.crossOrigin = t.crossOrigin = "anonymous";
      let n = 0;
      const fertig = () => {
        if (++n < 2 || meine !== nr || verloren) return;
        // Bild in Leinwandgrösse vorskalieren (ohne Mipmaps wäre es verkleinert körniger als das <img> darunter)
        const q = Math.min(devicePixelRatio || 1, 3), cw = Math.max(1, lw.clientWidth * q), ch = Math.max(1, lw.clientHeight * q);
        const f = Math.min(1, Math.max(cw / b.naturalWidth, ch / b.naturalHeight));
        let quelle = b;
        if (f < 0.95) { quelle = document.createElement("canvas"); quelle.width = Math.round(b.naturalWidth * f); quelle.height = Math.round(b.naturalHeight * f);
          const x = quelle.getContext("2d"); x.imageSmoothingQuality = "high"; x.drawImage(b, 0, 0, quelle.width, quelle.height); }
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tBild); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, quelle);
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tTief); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, t);
        bw = b.naturalWidth; bh = b.naturalHeight; bereit = true; ding.zeichne(); lw.classList.add("an");
      };
      b.onload = t.onload = fertig; b.onerror = t.onerror = () => { if (meine === nr) lw.classList.remove("an"); };
      b.src = s; t.src = s.replace(/(-960)?\.webp(\?.*)?$/, "-tiefe.webp");
    }
    const ding = {
      zeichne() {
        if (!bereit || verloren) return;
        const q = Math.min(devicePixelRatio || 1, 3), w = Math.round(lw.clientWidth * q), h = Math.round(lw.clientHeight * q);
        if (!w || !h) return;
        if (lw.width !== w || lw.height !== h) { lw.width = w; lw.height = h; }
        gl.viewport(0, 0, w, h);
        // cover wie das Bild darunter (gleicher Ausschnitt, auch der senkrechte Anker des Scroll-Flugs), damit beim Einblenden nichts springt
        const s = Math.max(w / bw, h / bh), sx = w / (bw * s), sy = h / (bh * s);
        // gleicher senkrechter Ausschnitt wie das Bild darunter (object-position, z. B. Küche hochkant 42 %)
        const op = getComputedStyle(bild()).objectPosition.split(" ")[1] || "50%", ay = op.endsWith("%") ? parseFloat(op) / 100 : 0.5;
        gl.uniform2f(L.sk, sx, sy); gl.uniform2f(L.of, (1 - sx) / 2, (1 - sy) * ay);
        gl.uniform2f(L.ver, -ist.x * staerke * sx * (w / Math.max(w, 1)), -ist.y * staerke * 0.6 * sy * (w / h));
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        // Prüfung G1 Nr. 2: ohne Auslenkung ist die Leinwand gleich wie das Bild darunter, dann das scharfe <img> zeigen
        lw.classList.toggle("ruht", Math.abs(ist.x) + Math.abs(ist.y) < 0.004);
      },
    };
    // Leinwand direkt über dem Bild (unter Verlauf, Text und «Visualisierung»)
    const img = bild(); const anker = img && (img.closest("picture") || img);
    const nach = feld.querySelector(":scope > canvas") || anker;
    (nach || feld.firstChild).after(lw);
    // Scroll-Flug: nur am Anfang zeigen; sobald die Fahrt läuft, übernimmt deren Leinwand
    const flug = feld.closest("[data-fahrt]");
    const oben = () => !flug || flug.getBoundingClientRect().top > -8;
    new IntersectionObserver(e => { if (e[0].isIntersecting && oben()) { if (performance.now() - eigenStart > EIGEN) eigenStart = performance.now(); aktiv.add(ding); lade(); weck(); } else aktiv.delete(ding); }, { threshold: 0.05 }).observe(feld);
    if (flug) addEventListener("scroll", () => { const o = oben(); lw.classList.toggle("weg", !o); if (o) { aktiv.add(ding); weck(); } else aktiv.delete(ding); }, { passive: true });
    // Varianten (Küchenfronten): neues Bild -> neue Karten laden, Leinwand blendet währenddessen aus
    new MutationObserver(() => lade()).observe(feld, { subtree: true, attributes: true, attributeFilter: ["class"] });
    // Adressleiste am Handy löst resize aus: nur neu zeichnen; neu laden erst bei deutlich anderer Breite oder neuem Bild
    let breiteGeladen = innerWidth;
    addEventListener("resize", () => { if (Math.abs(innerWidth - breiteGeladen) > 80) { breiteGeladen = innerWidth; src = ""; } lade(); ding.zeichne(); });
  }
})();
