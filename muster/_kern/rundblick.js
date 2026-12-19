// Rundblick v2: «Hineinschauen» ins Gebäude. Baustein für alle Seiten, Daten aus <script type="application/json" id="haus-daten">.
// Schema: gebaeude, maske {ordner, n}, reiter [{id, name, einheiten:[id]}], einheiten [{id, name, info, farbe [r,g,b], flug?, schnitt {quer, hoch, a_quer, a_hoch}, raeume [...]}].
// Ebene 1: Drehansicht [data-dreh][data-rundblick]. Maske (Farb-ID je Drehbild) unter Finger/Maus: Einheit leuchtet auf, Schild mit Name.
//          Antippen bzw. Klick fliegt hinein (Bildserie einheit.flug oder weicher Zoom als Ersatz).
// Ebene 2: Schnitt von oben mit Raumpunkten; Reiter, Auswahl «Bereich wählen», Knopf «Besichtigung anfragen».
// Ebene 3: 360°-Panorama (WebGL, eigene Umsetzung ohne Bibliothek): Ziehen mit Trägheit, Pinch, Mausrad, Tasten, Kompass.
// Ohne WebGL: Panorama als waagrecht scrollbares Bild. prefers-reduced-motion: keine Flüge, keine Trägheit.
(() => {
  const quelle = document.getElementById("haus-daten");
  if (!quelle) return;
  const D = JSON.parse(quelle.textContent), T = D.t, P = D.bilder;
  const ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hochkant = matchMedia("(max-aspect-ratio: 4/5)");
  const EIN = D.einheiten, nachId = id => EIN.findIndex(x => x.id === id);
  const alleRaeume = [];
  EIN.forEach((x, ei) => x.raeume.forEach(r => alleRaeume.push({ ...r, ei })));
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const svg = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}" stroke="currentColor" stroke-width="2.2" fill="none"/></svg>`;

  // ---------- Gerüst der Ebenen 2 und 3 ----------
  const ebene = document.createElement("div");
  ebene.className = "rb"; ebene.hidden = true;
  ebene.setAttribute("role", "dialog"); ebene.setAttribute("aria-modal", "true"); ebene.setAttribute("aria-label", `${T.titel}: ${D.gebaeude}`);
  const optionen = (D.reiter.length ? D.reiter : [{ name: D.gebaeude, einheiten: EIN.map(x => x.id) }])
    .map(r => `<optgroup label="${esc(r.name)}">` + r.einheiten.map(id => { const x = EIN[nachId(id)]; return x ? `<option value="${esc(id)}">${esc(x.name)}</option>` : ""; }).join("") + "</optgroup>").join("");
  ebene.innerHTML =
    `<div class="rb-kopf">` +
    (D.reiter.length > 1 ? `<div class="rb-reiter" role="group" aria-label="${esc(D.gebaeude)}">` + D.reiter.map(r => `<button type="button" data-reiter="${esc(r.id)}" aria-pressed="false">${esc(r.name)}</button>`).join("") + "</div>" : `<p class="rb-titel">${esc(D.gebaeude)}</p>`) +
    `<label class="rb-wahl"><span class="rb-weg">${esc(T.waehlen)}</span><select>${optionen}</select></label>` +
    `<a class="rb-anfrage" href="${esc(D.kontakt || "#kontakt")}">${esc(T.besichtigung)}</a>` +
    `<button type="button" class="rb-zu" aria-label="${esc(T.hinaus)}">${svg("M5 5l14 14M19 5L5 19")}</button></div>` +
    `<div class="rb-schnitt"><div class="rb-plan"><img alt=""><div class="rb-punkte"></div><p class="vis">${esc(T.vis)}</p></div><p class="rb-tipp">${esc(T.tipp)}</p></div>` +
    `<div class="rb-pano" hidden><canvas tabindex="0" role="application"></canvas><div class="rb-ersatz" hidden tabindex="0" role="region"><img alt=""></div>` +
    `<p class="rb-laedt" aria-live="polite"></p><p class="vis">${esc(T.vis)}</p>` +
    `<div class="rb-kompass" role="img"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="none" stroke="currentColor" stroke-opacity=".5" stroke-width="1.5"/><path class="rb-kegel" d="M20 20 L12 4 A18 18 0 0 1 28 4 Z" fill="currentColor" fill-opacity=".35"/></svg><span></span></div>` +
    `<p class="rb-hinweis">${esc(T.ziehen)}</p>` +
    `<div class="rb-unten"><button type="button" class="rb-vor" aria-label="${esc(T.vorher)}">${svg("M15 5l-7 7 7 7")}</button>` +
    `<div class="rb-karte" aria-live="polite"><p class="rb-wo"></p><h2></h2><p class="rb-fakten"></p></div>` +
    `<button type="button" class="rb-nach" aria-label="${esc(T.weiter)}">${svg("M9 5l7 7-7 7")}</button></div>` +
    `<button type="button" class="rb-zurueck">${esc(T.grundriss)}</button></div>` +
    `<canvas class="rb-flug" aria-hidden="true" hidden></canvas>`;
  document.body.appendChild(ebene);
  const $ = s => ebene.querySelector(s);
  const plan = $(".rb-plan"), planBild = $(".rb-plan img"), punkte = $(".rb-punkte"), schnitt = $(".rb-schnitt"), wahl = $(".rb-wahl select");
  const pano = $(".rb-pano"), lw = $(".rb-pano canvas"), ersatz = $(".rb-ersatz"), laedt = $(".rb-laedt"), flugLw = $(".rb-flug");
  // Rolle: Die Leinwand wird mit Ziehen, Pfeil- und Zoomtasten bedient (Beschriftung nennt die Tasten)
  const rolle = T.rolle || T.panorama;
  lw.setAttribute("aria-roledescription", rolle);
  const kompass = $(".rb-kompass"), kegel = $(".rb-kegel"), grad = $(".rb-kompass span"), zu = $(".rb-zu");
  let einheit = 0, raum = -1, ausloeser = null, herkunft = null, fliegt = false, abbruch = false, schliesst = false, geoeffnet = 0, springen = false;

  // ---------- Ebene 2: Schnitt mit Punkten ----------
  function zeigeEinheit(i) {
    einheit = i; const x = EIN[i], hoch = hochkant.matches, src = P + x.schnitt[hoch ? "hoch" : "quer"];
    wahl.value = x.id;
    for (const b of ebene.querySelectorAll("[data-reiter]")) b.setAttribute("aria-pressed", D.reiter.find(r => r.id === b.dataset.reiter).einheiten.includes(x.id));
    if (planBild.getAttribute("src") !== src) planBild.src = src;
    plan.style.setProperty("--a", hoch ? x.schnitt.a_hoch : x.schnitt.a_quer);
    punkte.innerHTML = "";
    x.raeume.forEach(r => {
      const [px, py] = r[hoch ? "ph" : "p"], k = document.createElement("button");
      k.type = "button"; k.className = "rb-punkt" + (r.seite ? " " + r.seite : ""); k.style.left = px + "%"; k.style.top = py + "%";
      k.innerHTML = `<i aria-hidden="true"></i><span>${esc(r.name)}</span>`;
      k.setAttribute("aria-label", `${r.name}: ${T.oeffnen}`);
      k.addEventListener("click", () => oeffneRaum(alleRaeume.findIndex(a => a.id === r.id && a.ei === i)));
      punkte.appendChild(k);
    });
    // Beschriftung, die seitlich über den Plan hinausragt, kommt unter den Punkt
    // Beschriftung: gewünschte Seite, sonst unten, sonst oben; muss im Plan liegen und darf keinen anderen Punkt berühren
    requestAnimationFrame(() => {
      const pl = plan.getBoundingClientRect(), alle = [...punkte.children];
      const deckt = (A, B) => A.left < B.right - 1 && B.left < A.right - 1 && A.top < B.bottom - 1 && B.top < A.bottom - 1;
      for (const k of alle) {
        const wunsch = ["links", "rechts"].find(c => k.classList.contains(c));
        // Bewertung: ausserhalb des Plans oder über fremdem Text wiegt schwer, über fremder (unsichtbarer) Tippfläche leicht
        let beste = null, min = 1e9;
        for (const lage of [wunsch, "", "oben", "ur", "ul", "or", "ol"].filter(x => x !== undefined)) {
          k.classList.remove("links", "rechts", "oben", "ur", "ul", "or", "ol"); if (lage) k.classList.add(lage);
          const r = k.querySelector("span").getBoundingClientRect();
          let w = (r.left >= pl.left && r.right <= pl.right && r.top >= pl.top && r.bottom <= pl.bottom) ? 0 : 100;
          for (const o of alle) if (o !== k) { if (deckt(r, o.querySelector("span").getBoundingClientRect())) w += 100; if (deckt(r, o.getBoundingClientRect())) w += 1; }
          if (w < min) { min = w; beste = lage; }
          if (!w) break;
        }
        k.classList.remove("links", "rechts", "oben", "ur", "ul", "or", "ol"); if (beste) k.classList.add(beste);
        // Ragt die Beschriftung in eine fremde Tippfläche, liegt ihr Punkt oben: ein Tipp auf den Text trifft den richtigen Raum
        k.style.zIndex = min > 0 ? "1" : "";
      }
    });
  }
  wahl.addEventListener("change", () => { zumPlan(false); zeigeEinheit(nachId(wahl.value)); });
  for (const b of ebene.querySelectorAll("[data-reiter]")) b.addEventListener("click", () => {
    const r = D.reiter.find(z => z.id === b.dataset.reiter); zumPlan(false); zeigeEinheit(nachId(r.einheiten[0]));
  });
  hochkant.addEventListener("change", () => { if (!ebene.hidden) zeigeEinheit(einheit); });
  $(".rb-anfrage").addEventListener("click", () => schliesse(true));

  // ---------- Ebene 3: Panorama (WebGL) ----------
  const blick = { yaw: 0, pitch: 0, fov: 1.2, vy: 0, vp: 0, nord: 0 };
  const standardFov = () => (innerWidth < innerHeight ? 95 : 72) * Math.PI / 180;
  let gl = null, prog = null, tex = null, uni = null, texGross = 2048, zeichneAn = false;
  let panoBild = null, kontextWeg = false, panoLaedt = false, panoZeigt = false, letzterGrad = null;
  function glStart() {
    if (gl !== null) return gl;
    try { gl = lw.getContext("webgl", { antialias: false, alpha: false }) || false; } catch (x) { gl = false; }
    if (!gl) return gl;
    try {
      const s = (typ, src) => { const o = gl.createShader(typ); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
      prog = gl.createProgram();
      gl.attachShader(prog, s(gl.VERTEX_SHADER, "attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}"));
      // Blickstrahl je Pixel: erst neigen (pitch), dann drehen (yaw), dann Länge/Breite -> Equirect-Koordinate
      gl.attachShader(prog, s(gl.FRAGMENT_SHADER,
        "precision highp float;varying vec2 v;uniform sampler2D t;uniform float yaw,pitch,f,asp;" +
        "void main(){vec3 d=normalize(vec3(v.x*asp*f,v.y*f,-1.));float c=cos(pitch),s=sin(pitch);d=vec3(d.x,d.y*c-d.z*s,d.y*s+d.z*c);" +
        "c=cos(yaw);s=sin(yaw);d=vec3(d.x*c-d.z*s,d.y,d.x*s+d.z*c);" +
        "gl_FragColor=texture2D(t,vec2(atan(d.x,-d.z)/6.2831853+.5,acos(clamp(d.y,-1.,1.))/3.1415927));}"));
      gl.linkProgram(prog);
      if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error("link");
      gl.useProgram(prog);
      uni = {}; for (const n of ["yaw", "pitch", "f", "asp"]) uni[n] = gl.getUniformLocation(prog, n);
      const puf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, puf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
      // Ohne Mipmaps: sonst entsteht an der Naht (u = 0/1) eine Linie
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      texGross = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 && matchMedia("(min-width: 52rem)").matches ? 4096 : 2048;
    } catch (x) { console.error(x); gl = false; }
    return gl;
  }
  function zeichne() {
    zeichneAn = false;
    const deg = ((Math.round((blick.yaw * 180 / Math.PI + blick.nord) % 360) + 360) % 360);
    if (deg !== letzterGrad) {   // Befund 9: nur schreiben, wenn sich der Wert ändert
      letzterGrad = deg;
      kegel.setAttribute("transform", `rotate(${deg} 20 20)`); grad.textContent = deg + "°";
      kompass.setAttribute("aria-label", `${T.kompass} ${deg}°`);
    }
    if (!gl || pano.hidden || panoLaedt || kontextWeg) return;
    const q = Math.min(devicePixelRatio || 1, 2), w = Math.round(lw.clientWidth * q), h = Math.round(lw.clientHeight * q);
    if (lw.width !== w || lw.height !== h) { lw.width = w; lw.height = h; }
    gl.viewport(0, 0, w, h);
    gl.uniform1f(uni.yaw, blick.yaw); gl.uniform1f(uni.pitch, blick.pitch);
    gl.uniform1f(uni.f, Math.tan(blick.fov / 2)); gl.uniform1f(uni.asp, w / Math.max(1, h));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const bald = () => { if (!zeichneAn) { zeichneAn = true; requestAnimationFrame(zeichne); } };
  // Neigungsgrenze: der Bildrand erreicht höchstens den Pol (kein Polwirbel)
  const grenze = () => Math.max(0, Math.PI / 2 - blick.fov / 2);
  const setze = (yaw, pitch, fov = blick.fov, weich = 0) => {
    blick.fov = Math.max(0.5, Math.min(1.9, fov));
    const g = grenze() + weich;
    blick.yaw = yaw; blick.pitch = Math.max(-g, Math.min(g, pitch)); bald();
  };
  // Gummiband über die Grenze hinaus: nur 0.2-fache Bewegung
  const band = p => { const g = grenze(); return Math.abs(p) <= g ? p : Math.sign(p) * (g + (Math.abs(p) - g) * 0.2); };
  // Blickwinkel eines Bildschirmpunkts relativ zur Mitte (für Zoom um die Finger)
  const winkel = (px, py) => { const r = lw.getBoundingClientRect(), h2 = Math.max(1, r.height / 2), t = Math.tan(blick.fov / 2);
    return [Math.atan((px - r.left - r.width / 2) / h2 * t), Math.atan((py - r.top - h2) / h2 * t)]; };
  const zoomUm = (px, py, fov) => {
    const [a1, b1] = winkel(px, py), alt = blick.fov; blick.fov = Math.max(0.5, Math.min(1.9, fov));
    const [a2, b2] = winkel(px, py); blick.fov = alt;
    setze(blick.yaw + (a1 - a2) / Math.max(0.35, Math.cos(blick.pitch)), blick.pitch - b1 + b2, fov);
  };

  // Befunde 3 und 14: Mausrad und Tasten setzen nur ein Ziel; der Blick läuft zeitbasiert (90 ms Zeitkonstante) dorthin.
  // Ziehen, Raumwechsel und Verlassen brechen das Nachlaufen ab (nzAus). Bei reduzierter Bewegung gilt das Ziel sofort.
  const nz = { yaw: null, pitch: null, fov: null, px: 0, py: 0, laeuft: false, t: 0 };
  const nzAus = () => { nz.yaw = nz.pitch = nz.fov = null; };
  function nzSchritt(t) {
    if (nz.yaw === null && nz.pitch === null && nz.fov === null) { nz.laeuft = false; return; }
    const dt = Math.min(64, Math.max(1, t - nz.t)); nz.t = t;
    const k = 1 - Math.exp(-dt / 90);
    if (nz.yaw !== null || nz.pitch !== null) {
      let yaw = blick.yaw, pitch = blick.pitch;
      if (nz.yaw !== null) { const d = nz.yaw - yaw; if (Math.abs(d) < 5e-4) { yaw = nz.yaw; nz.yaw = null; } else yaw += d * k; }
      if (nz.pitch !== null) { nz.pitch = Math.max(-grenze(), Math.min(grenze(), nz.pitch)); const d = nz.pitch - pitch; if (Math.abs(d) < 5e-4) { pitch = nz.pitch; nz.pitch = null; } else pitch += d * k; }
      setze(yaw, pitch);
    }
    if (nz.fov !== null) { const d = nz.fov - blick.fov; zoomUm(nz.px, nz.py, Math.abs(d) < 8e-4 ? nz.fov : blick.fov + d * k); if (Math.abs(nz.fov - blick.fov) < 8e-4) nz.fov = null; }
    requestAnimationFrame(nzSchritt);
  }
  function nzStart() { if (!nz.laeuft) { nz.laeuft = true; nz.t = performance.now(); requestAnimationFrame(nzSchritt); } }
  // Schritt auf das Ziel: dy/dp in rad, faktor für den Blickwinkel (1 = unverändert), Bezugspunkt für den Zoom
  function nzSchieb(dy, dp, faktor, px, py) {
    if (ruhig) {
      if (dy || dp) setze(blick.yaw + dy, blick.pitch + dp);
      if (faktor !== 1) { const r = lw.getBoundingClientRect(); zoomUm(px ?? r.left + r.width / 2, py ?? r.top + r.height / 2, blick.fov * faktor); }
      return;
    }
    if (dy) nz.yaw = (nz.yaw ?? blick.yaw) + dy;
    if (dp) nz.pitch = Math.max(-grenze(), Math.min(grenze(), (nz.pitch ?? blick.pitch) + dp));
    if (faktor !== 1) { const r = lw.getBoundingClientRect(); nz.px = px ?? r.left + r.width / 2; nz.py = py ?? r.top + r.height / 2; nz.fov = Math.max(0.5, Math.min(1.9, (nz.fov ?? blick.fov) * faktor)); }
    nzStart();
  }

  // Befund C2: Verlust des WebGL-Kontexts (iPhone: App-Wechsel, Speicherdruck). Bis zur Rückkehr steht das Bild als scrollbare Ersatzansicht.
  const ersatzBild = $(".rb-ersatz img");
  function zeigeErsatz() {
    if (!panoBild) return;
    const fokus = document.activeElement === lw;
    lw.hidden = true; ersatz.hidden = false; ersatzBild.src = panoBild.src;
    requestAnimationFrame(() => { ersatz.scrollLeft = (ersatz.scrollWidth - ersatz.clientWidth) / 2; });
    if (fokus) ersatz.focus({ preventScroll: true });
  }
  function hochladen(bild) { gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bild); }
  lw.addEventListener("webglcontextlost", e => { e.preventDefault(); kontextWeg = true; panoZeigt = false; if (!pano.hidden && !panoLaedt) zeigeErsatz(); });
  lw.addEventListener("webglcontextrestored", () => {
    kontextWeg = false; gl = null; prog = tex = uni = null;   // alle Ressourcen sind ungültig: Programm und Textur neu anlegen
    if (!glStart() || !panoBild) return;
    hochladen(panoBild);
    if (!pano.hidden && !panoLaedt) { lw.hidden = false; ersatz.hidden = true; lw.style.transition = "none"; lw.style.opacity = 1; panoZeigt = true; zeichne(); }
  });

  let ladeNr = 0;
  function oeffneRaum(i) {
    raum = (i + alleRaeume.length) % alleRaeume.length;
    const r = alleRaeume[raum], nr = ++ladeNr;
    if (r.ei !== einheit) zeigeEinheit(r.ei);
    schnitt.hidden = true; pano.hidden = false; pano.classList.remove("rb-bewegt");
    $(".rb-wo").textContent = `${EIN[r.ei].name} · ${raum + 1} / ${alleRaeume.length}`;
    $(".rb-karte h2").textContent = r.name;
    $(".rb-fakten").textContent = r.fakten.join(" · ");
    lw.setAttribute("aria-label", `${r.name}, ${T.panorama}. ${T.tasten}`);
    ersatz.setAttribute("aria-label", `${r.name}, ${T.panorama}`);
    zu.setAttribute("aria-label", T.grundriss);
    nzAus(); panoLaedt = true;
    // Steht schon ein Panorama, bleibt es stehen, bis das neue entschlüsselt ist (kein Blinken über Schwarz)
    const ersetzen = panoZeigt && !lw.hidden && !kontextWeg;
    blick.nord = r.nord || 0; blick.fov = standardFov(); blick.vy = blick.vp = 0; setze(r.blick || 0, 0);
    const ok = !kontextWeg && glStart();
    const fade = ruhig ? "none" : "opacity 150ms cubic-bezier(.23,1,.32,1)";
    if (ersetzen && ok) {
      laedt.textContent = "";
      setTimeout(() => { if (nr === ladeNr && panoLaedt) { laedt.textContent = T.laedt; lw.style.transition = fade; lw.style.opacity = 0.35; } }, 120);
    } else { panoZeigt = false; laedt.textContent = T.laedt; lw.style.transition = "none"; lw.style.opacity = 0; }
    const bild = new Image(); bild.decoding = "async";
    bild.onload = async () => {
      try { if (bild.decode) await bild.decode(); } catch (x) {}   // Entschlüsseln vor dem Hochladen: kürzerer Ruckler
      if (nr !== ladeNr) return;
      laedt.textContent = ""; panoLaedt = false; panoBild = bild;
      if (ok && !kontextWeg) {
        hochladen(bild);
        lw.hidden = false; ersatz.hidden = true; panoZeigt = true; zeichne();
        requestAnimationFrame(() => { lw.style.transition = fade; lw.style.opacity = 1; });
      } else {
        lw.hidden = true; ersatz.hidden = false; ersatzBild.src = bild.src; ersatz.focus({ preventScroll: true });
        requestAnimationFrame(() => { ersatz.scrollLeft = (ersatz.scrollWidth - ersatz.clientWidth) / 2; });
      }
    };
    bild.onerror = () => { if (nr === ladeNr) { panoLaedt = false; panoZeigt = false; lw.style.transition = fade; lw.style.opacity = 0; laedt.textContent = T.fehler; } };
    bild.src = `${P}haus/pano/${r.id}-${ok ? texGross : 2048}.webp`;
    if (ok) lw.focus({ preventScroll: true });
  }
  function zumPlan(fokus = true) {
    ladeNr++; nzAus(); panoLaedt = false; panoZeigt = false; pano.hidden = true; schnitt.hidden = false; zu.setAttribute("aria-label", T.hinaus);
    if (!fokus) return;
    const k = punkte.children[EIN[einheit].raeume.findIndex(r => r.id === (alleRaeume[raum] || {}).id)];
    (k || zu).focus();
  }
  $(".rb-vor").addEventListener("click", () => oeffneRaum(raum - 1));
  $(".rb-nach").addEventListener("click", () => oeffneRaum(raum + 1));
  $(".rb-zurueck").addEventListener("click", () => zumPlan());
  zu.addEventListener("click", () => (pano.hidden ? schliesse() : zumPlan()));

  // Ziehen mit Trägheit, zwei Finger zum Zoomen, Mausrad, Tasten
  const zeiger = new Map();
  let letzt = null, abstand = 0, rohP = 0, proben = [];
  // 1:1 zum Finger: Winkel pro Pixel in der Bildmitte
  const proPx = () => 2 * Math.tan(blick.fov / 2) / Math.max(1, lw.clientHeight);
  lw.addEventListener("pointerdown", e => {
    try { lw.setPointerCapture(e.pointerId); } catch (x) {}
    zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    nzAus(); blick.vy = blick.vp = 0; letzt = { x: e.clientX, y: e.clientY, t: performance.now() }; rohP = blick.pitch; proben = [];
    if (zeiger.size === 2) { const [a, b] = [...zeiger.values()]; abstand = Math.hypot(a.x - b.x, a.y - b.y); }
    pano.classList.add("rb-bewegt");
  });
  lw.addEventListener("pointermove", e => {
    if (!zeiger.has(e.pointerId)) return;
    zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (zeiger.size === 2) {
      const [a, b] = [...zeiger.values()], n = Math.hypot(a.x - b.x, a.y - b.y);
      if (abstand) zoomUm((a.x + b.x) / 2, (a.y + b.y) / 2, blick.fov * abstand / Math.max(1, n));
      abstand = n; rohP = blick.pitch; return;
    }
    const k = proPx(), dx = e.clientX - letzt.x, dy = e.clientY - letzt.y, t = performance.now();
    const dyaw = -dx * k / Math.max(0.35, Math.cos(blick.pitch));
    rohP += dy * k;
    setze(blick.yaw + dyaw, band(rohP), blick.fov, 0.6);
    proben.push({ t, y: dyaw, p: dy * k }); while (proben.length && t - proben[0].t > 60) proben.shift();
    letzt = { x: e.clientX, y: e.clientY, t };
  });
  const los = e => {
    if (!zeiger.has(e.pointerId) || !letzt) return;
    zeiger.delete(e.pointerId); abstand = 0;
    if (zeiger.size) { const [a] = [...zeiger.values()]; letzt = { x: a.x, y: a.y, t: performance.now() }; return; }
    const g = grenze();
    if (Math.abs(blick.pitch) > g) {   // zurückfedern, 250 ms ease-out
      const von = blick.pitch, ziel = Math.sign(von) * g, t0 = performance.now();
      blick.vy = blick.vp = 0;
      if (ruhig) { setze(blick.yaw, ziel, blick.fov, 0.6); return; }   // Befund 15: ohne Feder
      (function feder(t) { if (zeiger.size) return; const u = Math.min(1, (t - t0) / 250), e = 1 - (1 - u) ** 3; setze(blick.yaw, von + (ziel - von) * e, blick.fov, 0.6); if (u < 1) requestAnimationFrame(feder); })(t0);
      return;
    }
    // Geschwindigkeit in rad/ms über die letzten 60 ms gemittelt
    const jetztT = performance.now(), dauer = proben.length ? Math.max(16, jetztT - proben[0].t) : 1;
    if (ruhig || jetztT - letzt.t > 80 || !proben.length) { blick.vy = blick.vp = 0; return; }
    blick.vy = proben.reduce((s, x) => s + x.y, 0) / dauer; blick.vp = proben.reduce((s, x) => s + x.p, 0) / dauer;
    let tz = jetztT;
    (function aus(t) {
      if (zeiger.size || Math.abs(blick.vy) + Math.abs(blick.vp) < 2e-5) return;
      const dt = Math.min(64, (t || tz + 16.7) - tz); tz = t || tz + 16.7;
      const vorher = blick.pitch;
      setze(blick.yaw + blick.vy * dt, blick.pitch + blick.vp * dt);
      if (blick.pitch === vorher) blick.vp = 0;   // Anschlag: keine weitere Neigung
      const f = Math.pow(0.95, dt / 16.67); blick.vy *= f; blick.vp *= f; requestAnimationFrame(aus);
    })();
  };
  lw.addEventListener("pointerup", los); lw.addEventListener("pointercancel", los);
  lw.addEventListener("wheel", e => {
    e.preventDefault();
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
    nzSchieb(0, 0, Math.exp(dy * 0.0012), e.clientX, e.clientY);
  }, { passive: false });
  lw.addEventListener("keydown", e => {
    const s = 0.12, z = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
    if (z) { e.preventDefault(); nzSchieb(z[0], z[1], 1); }
    else if (e.key === "+" || e.key === "=") nzSchieb(0, 0, 0.88);
    else if (e.key === "-") nzSchieb(0, 0, 1 / 0.88);
  });
  addEventListener("resize", bald);

  // ---------- Flug hinein und hinaus ----------
  // Mit Bildserie (einheit.flug): Bilder abspielen. Sonst: Standbild der Drehansicht zoomt auf die Einheit, Schnitt blendet ein.
  const serien = {};
  function holeSerie(f) {
    const k = f.ordner + (hochkant.matches ? "-hoch" : "-quer");
    return serien[k] || (serien[k] = Promise.all(Array.from({ length: f.n }, (_, i) => new Promise(ok => {
      const b = new Image(); b.onload = () => ok(b); b.onerror = () => ok(null); b.src = `${P}${f.ordner}-${hochkant.matches ? "hoch" : "quer"}/${String(i).padStart(3, "0")}.webp`;
    }))));
  }
  function deckend(c, b) {
    const x = c.getContext("2d"), s = Math.max(c.width / b.width, c.height / b.height);
    x.drawImage(b, (c.width - b.width * s) / 2, (c.height - b.height * s) / 2, b.width * s, b.height * s);
  }
  async function flug(rein, x) {
    if (ruhig || !herkunft) return;
    // Befund 1: nur der Rest der Ebene ist gesperrt, das Flugfeld bleibt treffbar (Tippen überspringt den Flug)
    const sperre = [...ebene.children].filter(k => k !== flugLw);
    fliegt = true; springen = false; for (const k of sperre) k.inert = true;
    try { await flugIntern(rein, x); } finally {
      fliegt = false; springen = false; flugLw.hidden = true; for (const k of sperre) k.inert = false;
      flugLw.style.transition = flugLw.style.opacity = "";
    }
  }
  async function flugIntern(rein, x) {
    flugLw.width = innerWidth; flugLw.height = innerHeight;
    // Befund 2: Flugfeld blendet weich ein (120 ms), statt in einem Bild alles abzudecken
    flugLw.style.transition = "none"; flugLw.style.opacity = 0; flugLw.hidden = false; void flugLw.offsetWidth;
    flugLw.style.transition = "opacity 120ms cubic-bezier(.23,1,.32,1)"; flugLw.style.opacity = 1;
    const ctx = flugLw.getContext("2d"), dauer = rein ? 500 : 400;
    if (x.flug) {
      const bilder = (await holeSerie(x.flug)).filter(Boolean);
      if (bilder.length) {
        // Die Serie beginnt bei Drehbild 0: die ersten 8 Bilder blenden vom gezeigten Drehbild über (kein Schnitt)
        const n = bilder.length, t0 = performance.now(), dauerS = n * 1000 / 30;
        await new Promise(fertig => requestAnimationFrame(function f(t) {
          const u = Math.min(1, (t - t0) / dauerS), k = Math.min(n - 1, Math.floor(u * (n - 1) + 1e-6)), i = rein ? k : n - 1 - k;
          ctx.globalAlpha = 1; deckend(flugLw, bilder[i]);
          if (herkunft.bild && i < 8) { ctx.globalAlpha = 1 - i / 8; deckend(flugLw, herkunft.bild); ctx.globalAlpha = 1; }
          if (u < 1 && !abbruch && !springen) requestAnimationFrame(f); else fertig();
        }));
        flugLw.hidden = true; return;
      }
    }
    // Ersatz: aus der Lage der Drehansicht auf den Mittelpunkt der Einheit zoomen und abdunkeln
    const q = herkunft.rect, [mx, my] = herkunft.mitte, bild = herkunft.bild, t0 = performance.now();
    await new Promise(fertig => requestAnimationFrame(function f(t) {
      // hinein und hinaus: schnell an, weich aus (Ease-out), auf dem Rückweg ohne Aufprall am Ende
      const z0 = Math.min(1, (t - t0) / dauer), u = rein ? 1 - (1 - z0) ** 4 : (1 - z0) ** 3;
      const z = 1 + u * 2.2, cx = q.left + mx * q.width, cy = q.top + my * q.height;
      const zx = cx + (innerWidth / 2 - cx) * u, zy = cy + (innerHeight / 2 - cy) * u;
      ctx.fillStyle = "#0d0e10"; ctx.fillRect(0, 0, flugLw.width, flugLw.height);
      ctx.globalAlpha = 1 - u * 0.85; ctx.drawImage(bild, zx - (cx - q.left) * z, zy - (cy - q.top) * z, q.width * z, q.height * z); ctx.globalAlpha = 1;
      if (t - t0 < dauer && !abbruch && !springen) requestAnimationFrame(f); else fertig();
    }));
    flugLw.hidden = true;
  }

  // ---------- Öffnen, Schliessen, Fokus ----------
  async function oeffne(ei = 0, von = null) {
    ausloeser = von || document.activeElement;
    ebene.hidden = false; document.documentElement.classList.add("rb-offen"); geoeffnet = performance.now();
    pano.hidden = true; schnitt.hidden = false; zu.setAttribute("aria-label", T.hinaus); zeigeEinheit(ei);
    zu.focus({ preventScroll: true });
    if (herkunft) { schnitt.style.opacity = 0; await flug(true, EIN[ei]); }
    schnitt.style.opacity = "";
    if (abbruch) { abbruch = false; herkunft = null; return schliesse(); }
    zu.focus({ preventScroll: true });
  }
  async function schliesse(sofort) {
    if (schliesst || ebene.hidden) return;
    schliesst = true; ladeNr++;
    if (!sofort && herkunft) { zumPlan(false); schnitt.style.opacity = 0; await flug(false, EIN[einheit]); schnitt.style.opacity = ""; }
    abbruch = false;
    ebene.hidden = true; document.documentElement.classList.remove("rb-offen"); herkunft = null; schliesst = false;
    // Befund 3: nie ein verstecktes Element fokussieren
    if (!sofort && ausloeser && ausloeser.focus && ausloeser.isConnected && ausloeser.offsetParent !== null && !ausloeser.closest("[hidden]")) ausloeser.focus({ preventScroll: true });
  }
  // Der Klick nach dem Antippen der Drehansicht trifft sonst die frisch geöffnete Ebene (z. B. einen Raumpunkt)
  ebene.addEventListener("click", e => { if (fliegt || performance.now() - geoeffnet < 450) { e.stopPropagation(); e.preventDefault(); } }, true);
  let klickSperre = 0;
  flugLw.addEventListener("pointerdown", () => { if (fliegt) { springen = true; klickSperre = performance.now() + 450; } });
  // Der Klick, der zum überspringenden Tippen gehört, darf nichts auslösen, was danach unter dem Finger erscheint
  document.addEventListener("click", e => { if (performance.now() < klickSperre) { e.stopPropagation(); e.preventDefault(); } }, true);
  document.addEventListener("keydown", e => { if (e.key === "Escape" && fliegt && !ebene.hidden) { e.preventDefault(); abbruch = true; } }, true);
  ebene.addEventListener("keydown", e => {
    if (e.key === "Escape" && fliegt) return;
    if (e.key === "Escape") { e.preventDefault(); pano.hidden ? schliesse() : zumPlan(); return; }
    if (e.key !== "Tab") return;
    const f = [...ebene.querySelectorAll("button,select,a[href],canvas,[tabindex='0']")].filter(x => !x.closest("[hidden]") && x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement), j = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
    e.preventDefault(); f[j].focus();
  });
  for (const k of document.querySelectorAll("[data-hineinschauen]")) k.addEventListener("click", e => { e.preventDefault(); herkunft = null; oeffne(0, k); });

  // ---------- Ebene 1: Masken auf der Drehansicht ----------
  const feld = document.querySelector("[data-dreh][data-rundblick]");
  if (feld && D.maske) {
    const regler = feld.querySelector("[role=slider]"), bildLw = feld.querySelector("canvas");
    const hl = document.createElement("canvas"); hl.className = "rb-hl"; hl.setAttribute("aria-hidden", "true");
    const schild = document.createElement("button"); schild.type = "button"; schild.className = "rb-schild"; schild.hidden = true;
    const tipp = document.createElement("p"); tipp.className = "rb-antippen"; tipp.textContent = matchMedia("(hover: hover)").matches ? T.antippen : T.antippen_touch;
    feld.append(hl, schild, tipp);
    // Maske je Drehbild als 1 Byte pro Pixel (Index der Einheit + 1, 0 = nichts), höchstens 12 im Speicher (230 KB je Maske)
    const masken = new Map(), mb = 640, mh = 360, leser = document.createElement("canvas"); leser.width = mb; leser.height = mh;
    const lx = leser.getContext("2d", { willReadFrequently: true });
    const passt = (d, o, f) => Math.abs(d[o] - f[0]) < 24 && Math.abs(d[o + 1] - f[1]) < 24 && Math.abs(d[o + 2] - f[2]) < 24;
    const maske = i => {
      if (masken.has(i)) { const v = masken.get(i); masken.delete(i); masken.set(i, v); return v; }
      const v = new Promise(ok => {
        const b = new Image();
        b.onload = () => {
          lx.clearRect(0, 0, mb, mh); lx.drawImage(b, 0, 0, mb, mh); const d = lx.getImageData(0, 0, mb, mh).data, idx = new Uint8Array(mb * mh);
          for (let p = 0, o = 0; p < idx.length; p++, o += 4) { if (d[o] + d[o + 1] + d[o + 2] < 60) continue; const k = EIN.findIndex(e => e.farbe && passt(d, o, e.farbe)); if (k >= 0) idx[p] = k + 1; }
          ok(idx);
        };
        b.onerror = () => ok(null); b.src = `${P}${D.maske.ordner}/${String(i).padStart(3, "0")}.png`;
      });
      masken.set(i, v); if (masken.size > 12) masken.delete(masken.keys().next().value);
      return v;
    };
    const bildNr = () => +(regler && regler.getAttribute("aria-valuenow")) || 0;
    // Bildschirmpunkt -> Maskenpixel (gleiche «cover»-Rechnung wie die Drehansicht)
    const lage = () => { const r = feld.getBoundingClientRect(), s = Math.max(r.width / mb, r.height / mh); return { r, s, ox: (r.width - mb * s) / 2, oy: (r.height - mh * s) / 2 }; };
    const einheitBei = async (cx, cy) => {
      const d = await maske(bildNr()); if (!d) return -1;
      const { r, s, ox, oy } = lage(), x = Math.floor((cx - r.left - ox) / s), y = Math.floor((cy - r.top - oy) / s);
      if (x < 0 || y < 0 || x >= mb || y >= mh) return -1;
      return d[y * mb + x] - 1;
    };
    let aktiv = -1, mitte = [0.5, 0.5];
    const hlBild = new ImageData(mb, mh), hlLw = document.createElement("canvas"); hlLw.width = mb; hlLw.height = mh;
    // Befund 12: Leuchten (.rb-hl) und Schild blenden gemeinsam ein und aus (140 ms Ease-out, nur Deckkraft).
    // Beim Ausblenden bleibt der Inhalt stehen; erst das nächste Aufleuchten tauscht ihn. Das Schild wird erst nach dem Ausblenden versteckt.
    // Die Übergänge stehen hier und nicht in der CSS-Datei, damit Leuchten und Schild nie getrennt laufen.
    const fadeKurve = ruhig ? "none" : "opacity 140ms cubic-bezier(.23,1,.32,1)";
    hl.style.opacity = 0; hl.style.transition = fadeKurve;
    schild.style.opacity = 0; schild.style.pointerEvents = "none"; schild.style.transition = ruhig ? "none" : "opacity 140ms cubic-bezier(.23,1,.32,1), scale .16s cubic-bezier(.23,1,.32,1)";
    const leuchtAn = an => { hl.style.opacity = schild.style.opacity = an ? 1 : 0; schild.style.pointerEvents = an ? "" : "none"; feld.classList.toggle("rb-ueber", an); };
    let schildZeit = 0;
    const leuchte = async (ei, cx, cy) => {
      aktiv = ei; const { r, s, ox, oy } = lage();
      if (ei < 0) {
        leuchtAn(false);
        clearTimeout(schildZeit); schildZeit = setTimeout(() => { if (aktiv < 0) schild.hidden = true; }, 180);
        return;
      }
      if (EIN[ei].flug && !ruhig) holeSerie(EIN[ei].flug);   // Flug vorladen, sobald die Einheit aufleuchtet
      const d = await maske(bildNr()); if (!d || aktiv !== ei) return;
      const q = Math.min(devicePixelRatio || 1, 2), bw = Math.round(r.width * q), bh = Math.round(r.height * q);
      if (hl.width !== bw || hl.height !== bh) { hl.width = bw; hl.height = bh; }
      const x = hl.getContext("2d"); x.clearRect(0, 0, hl.width, hl.height);
      const o = hlBild.data; let sx = 0, sy = 0, n = 0;
      for (let p = 0; p < d.length; p++) {
        const j = p * 4;
        if (d[p] === ei + 1) { o[j] = 255; o[j + 1] = 236; o[j + 2] = 200; o[j + 3] = 105; sx += p % mb; sy += (p / mb) | 0; n++; } else o[j + 3] = 0;
      }
      hlLw.getContext("2d").putImageData(hlBild, 0, 0);
      x.drawImage(hlLw, ox * q, oy * q, mb * s * q, mh * s * q);
      if (n) mitte = [(ox + sx / n * s) / r.width, (oy + sy / n * s) / r.height];
      schild.innerHTML = `<b>${esc(EIN[ei].name)}</b> · ${esc(EIN[ei].info)} <span aria-hidden="true">›</span>`;
      schild.setAttribute("aria-label", `${EIN[ei].name}, ${EIN[ei].info}: ${T.hinein}`);
      const px = cx == null ? mitte[0] * r.width : cx - r.left, py = cy == null ? mitte[1] * r.height : cy - r.top;
      schild.style.left = Math.min(Math.max(px, 110), r.width - 110) + "px"; schild.style.top = Math.max(py - 56, 8) + "px";
      clearTimeout(schildZeit); schild.hidden = false; void schild.offsetWidth; leuchtAn(true);
    };
    const hinein = ei => {
      const r = feld.getBoundingClientRect(), b = document.createElement("canvas"); b.width = bildLw.width; b.height = bildLw.height;
      b.getContext("2d").drawImage(bildLw, 0, 0);
      herkunft = { rect: r, mitte, bild: b };
      oeffne(ei, regler || feld);
    };
    let druck = null, zuletzt = 0;
    feld.addEventListener("pointermove", async e => {
      if (e.pointerType !== "mouse" || e.buttons) {
        if (druck && aktiv >= 0 && Math.hypot(e.clientX - druck.x, e.clientY - druck.y) > 8) leuchte(-1);
        return;
      }
      const t = performance.now(); if (t - zuletzt < 40) return; zuletzt = t;
      const ei = await einheitBei(e.clientX, e.clientY); if (ei !== aktiv) leuchte(ei, e.clientX, e.clientY);
      feld.style.cursor = ei >= 0 ? "pointer" : "";
    });
    feld.addEventListener("pointerleave", e => { if (e.pointerType !== "mouse") return; if (aktiv >= 0) leuchte(-1); feld.style.cursor = ""; });
    feld.addEventListener("pointerdown", e => { druck = { x: e.clientX, y: e.clientY, t: performance.now() }; });
    feld.addEventListener("pointerup", async e => {
      if (!druck || schild.contains(e.target)) return;
      const kurz = Math.hypot(e.clientX - druck.x, e.clientY - druck.y) < 8 && performance.now() - druck.t < 400; druck = null;
      if (!kurz) return;
      const ei = await einheitBei(e.clientX, e.clientY);
      // Maus: Klick fliegt hinein. Finger: erst aufleuchten, zweites Antippen derselben Einheit fliegt hinein.
      if (ei >= 0 && (e.pointerType === "mouse" || ei === aktiv)) hinein(ei);
      else leuchte(ei, e.clientX, e.clientY);
    });
    schild.addEventListener("click", () => { if (aktiv >= 0) hinein(aktiv); });
    let letzteNr = bildNr();
    if (regler) new MutationObserver(() => { const n = bildNr(); if (n === letzteNr) return; letzteNr = n; if (aktiv >= 0) leuchte(-1); }).observe(regler, { attributes: true, attributeFilter: ["aria-valuenow"] });
    addEventListener("resize", () => { if (aktiv >= 0) leuchte(-1); });
    new IntersectionObserver((e, o) => { if (e[0].isIntersecting) { o.disconnect(); maske(bildNr()); } }, { rootMargin: "400px" }).observe(feld);
  }
  window.Rundblick = { oeffne, schliesse, oeffneRaum, zeigeEinheit, blick };
})();
