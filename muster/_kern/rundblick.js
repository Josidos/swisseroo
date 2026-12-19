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
    .map(r => `<optgroup label="${esc(r.name)}">` + r.einheiten.map(id => { const x = EIN[nachId(id)]; return x ? `<option value="${esc(id)}">${esc(x.name)} · ${esc(x.info)}</option>` : ""; }).join("") + "</optgroup>").join("");
  ebene.innerHTML =
    `<div class="rb-kopf">` +
    (D.reiter.length > 1 ? `<div class="rb-reiter" role="group" aria-label="${esc(D.gebaeude)}">` + D.reiter.map(r => `<button type="button" data-reiter="${esc(r.id)}" aria-pressed="false">${esc(r.name)}</button>`).join("") + "</div>" : `<p class="rb-titel">${esc(D.gebaeude)}</p>`) +
    `<label class="rb-wahl"><span class="rb-weg">${esc(T.waehlen)}</span><select>${optionen}</select></label>` +
    `<a class="rb-anfrage" href="${esc(D.kontakt || "#kontakt")}">${esc(T.besichtigung)}</a>` +
    `<button type="button" class="rb-zu" aria-label="${esc(T.hinaus)}">${svg("M5 5l14 14M19 5L5 19")}</button></div>` +
    `<div class="rb-schnitt"><div class="rb-plan"><img alt=""><div class="rb-punkte"></div><p class="vis">${esc(T.vis)}</p></div><p class="rb-tipp">${esc(T.tipp)}</p></div>` +
    `<div class="rb-pano" hidden><canvas tabindex="0" role="img"></canvas><div class="rb-ersatz" hidden tabindex="0"><img alt=""></div>` +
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
  const kompass = $(".rb-kompass"), kegel = $(".rb-kegel"), grad = $(".rb-kompass span"), zu = $(".rb-zu");
  let einheit = 0, raum = -1, ausloeser = null, herkunft = null, fliegt = false, abbruch = false, schliesst = false, geoeffnet = 0;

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
      k.type = "button"; k.className = "rb-punkt"; k.style.left = px + "%"; k.style.top = py + "%";
      k.innerHTML = `<i aria-hidden="true"></i><span>${esc(r.name)}</span>`;
      k.setAttribute("aria-label", `${r.name}: ${T.oeffnen}`);
      k.addEventListener("click", () => oeffneRaum(alleRaeume.findIndex(a => a.id === r.id && a.ei === i)));
      punkte.appendChild(k);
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
  let gl = null, prog = null, tex = null, texGross = 2048, zeichneAn = false;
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
    kegel.setAttribute("transform", `rotate(${deg} 20 20)`); grad.textContent = deg + "°";
    kompass.setAttribute("aria-label", `${T.kompass} ${deg}°`);
    if (!gl || pano.hidden) return;
    const q = Math.min(devicePixelRatio || 1, 2), w = Math.round(lw.clientWidth * q), h = Math.round(lw.clientHeight * q);
    if (lw.width !== w || lw.height !== h) { lw.width = w; lw.height = h; }
    gl.viewport(0, 0, w, h);
    const u = n => gl.getUniformLocation(prog, n);
    gl.uniform1f(u("yaw"), blick.yaw); gl.uniform1f(u("pitch"), blick.pitch);
    gl.uniform1f(u("f"), Math.tan(blick.fov / 2)); gl.uniform1f(u("asp"), w / Math.max(1, h));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  const bald = () => { if (!zeichneAn) { zeichneAn = true; requestAnimationFrame(zeichne); } };
  const setze = (yaw, pitch, fov = blick.fov) => {
    blick.yaw = yaw; blick.pitch = Math.max(-1.45, Math.min(1.45, pitch));
    blick.fov = Math.max(0.5, Math.min(1.9, fov)); bald();
  };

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
    zu.setAttribute("aria-label", T.grundriss);
    blick.nord = r.nord || 0; blick.fov = standardFov(); blick.vy = blick.vp = 0; setze(r.blick || 0, 0);
    laedt.textContent = T.laedt;
    const ok = glStart();
    const bild = new Image(); bild.decoding = "async";
    bild.onload = () => {
      if (nr !== ladeNr) return;
      laedt.textContent = "";
      if (ok) {
        gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bild);
        lw.hidden = false; ersatz.hidden = true; bald();
      } else {
        lw.hidden = true; ersatz.hidden = false; $(".rb-ersatz img").src = bild.src;
        requestAnimationFrame(() => { ersatz.scrollLeft = (ersatz.scrollWidth - ersatz.clientWidth) / 2; });
      }
    };
    bild.onerror = () => { if (nr === ladeNr) laedt.textContent = T.fehler; };
    bild.src = `${P}haus/pano/${r.id}-${ok ? texGross : 2048}.webp`;
    (ok ? lw : ersatz).focus({ preventScroll: true });
  }
  function zumPlan(fokus = true) {
    ladeNr++; pano.hidden = true; schnitt.hidden = false; zu.setAttribute("aria-label", T.hinaus);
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
  let letzt = null, abstand = 0;
  const proPx = () => blick.fov / Math.max(1, lw.clientHeight);
  lw.addEventListener("pointerdown", e => {
    try { lw.setPointerCapture(e.pointerId); } catch (x) {}
    zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    blick.vy = blick.vp = 0; letzt = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (zeiger.size === 2) { const [a, b] = [...zeiger.values()]; abstand = Math.hypot(a.x - b.x, a.y - b.y); }
    pano.classList.add("rb-bewegt");
  });
  lw.addEventListener("pointermove", e => {
    if (!zeiger.has(e.pointerId)) return;
    zeiger.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (zeiger.size === 2) {
      const [a, b] = [...zeiger.values()], n = Math.hypot(a.x - b.x, a.y - b.y);
      if (abstand) setze(blick.yaw, blick.pitch, blick.fov * abstand / Math.max(1, n));
      abstand = n; return;
    }
    const k = proPx(), dx = e.clientX - letzt.x, dy = e.clientY - letzt.y, t = performance.now(), dt = Math.max(8, t - letzt.t);
    setze(blick.yaw - dx * k, blick.pitch + dy * k);
    blick.vy = -dx * k / dt * 16; blick.vp = dy * k / dt * 16;
    letzt = { x: e.clientX, y: e.clientY, t };
  });
  const los = e => {
    if (!zeiger.has(e.pointerId) || !letzt) return;
    zeiger.delete(e.pointerId); abstand = 0;
    if (zeiger.size) { const [a] = [...zeiger.values()]; letzt = { x: a.x, y: a.y, t: performance.now() }; return; }
    if (ruhig || performance.now() - letzt.t > 80) { blick.vy = blick.vp = 0; return; }
    (function aus() {
      if (zeiger.size || Math.abs(blick.vy) + Math.abs(blick.vp) < 0.0004) return;
      setze(blick.yaw + blick.vy, blick.pitch + blick.vp); blick.vy *= 0.92; blick.vp *= 0.92; requestAnimationFrame(aus);
    })();
  };
  lw.addEventListener("pointerup", los); lw.addEventListener("pointercancel", los);
  lw.addEventListener("wheel", e => { e.preventDefault(); setze(blick.yaw, blick.pitch, blick.fov * Math.exp(e.deltaY * 0.0012)); }, { passive: false });
  lw.addEventListener("keydown", e => {
    const s = 0.12, z = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, s], ArrowDown: [0, -s] }[e.key];
    if (z) { e.preventDefault(); setze(blick.yaw + z[0], blick.pitch + z[1]); }
    else if (e.key === "+" || e.key === "=") setze(blick.yaw, blick.pitch, blick.fov * 0.88);
    else if (e.key === "-") setze(blick.yaw, blick.pitch, blick.fov / 0.88);
  });
  addEventListener("resize", bald);

  // ---------- Flug hinein und hinaus ----------
  // Mit Bildserie (einheit.flug): Bilder abspielen. Sonst: Standbild der Drehansicht zoomt auf die Einheit, Schnitt blendet ein.
  function holeSerie(f) {
    return Promise.all(Array.from({ length: f.n }, (_, i) => new Promise(ok => {
      const b = new Image(); b.onload = () => ok(b); b.onerror = () => ok(null); b.src = `${P}${f.ordner}/${String(i).padStart(3, "0")}.webp`;
    })));
  }
  function deckend(c, b) {
    const x = c.getContext("2d"), s = Math.max(c.width / b.width, c.height / b.height);
    x.drawImage(b, (c.width - b.width * s) / 2, (c.height - b.height * s) / 2, b.width * s, b.height * s);
  }
  async function flug(rein, x) {
    if (ruhig || !herkunft) return;
    fliegt = true; try { await flugIntern(rein, x); } finally { fliegt = false; flugLw.hidden = true; }
  }
  async function flugIntern(rein, x) {
    flugLw.width = innerWidth; flugLw.height = innerHeight; flugLw.hidden = false;
    const ctx = flugLw.getContext("2d"), dauer = 650;
    if (x.flug) {
      const bilder = (await holeSerie(x.flug)).filter(Boolean);
      if (bilder.length) {
        for (let i = 0; i < bilder.length && !abbruch; i++) { deckend(flugLw, bilder[rein ? i : bilder.length - 1 - i]); await new Promise(r => setTimeout(r, 1000 / 30)); }
        flugLw.hidden = true; return;
      }
    }
    // Ersatz: aus der Lage der Drehansicht auf den Mittelpunkt der Einheit zoomen und abdunkeln
    const q = herkunft.rect, [mx, my] = herkunft.mitte, bild = herkunft.bild, t0 = performance.now();
    await new Promise(fertig => requestAnimationFrame(function f(t) {
      let u = Math.min(1, (t - t0) / dauer); u = u * u * (3 - 2 * u); if (!rein) u = 1 - u;
      const z = 1 + u * 2.2, cx = q.left + mx * q.width, cy = q.top + my * q.height;
      const zx = cx + (innerWidth / 2 - cx) * u, zy = cy + (innerHeight / 2 - cy) * u;
      ctx.fillStyle = "#0d0e10"; ctx.fillRect(0, 0, flugLw.width, flugLw.height);
      ctx.globalAlpha = 1 - u * 0.85; ctx.drawImage(bild, zx - (cx - q.left) * z, zy - (cy - q.top) * z, q.width * z, q.height * z); ctx.globalAlpha = 1;
      if (t - t0 < dauer && !abbruch) requestAnimationFrame(f); else fertig();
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
  ebene.addEventListener("click", e => { if (performance.now() - geoeffnet < 450) { e.stopPropagation(); e.preventDefault(); } }, true);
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
    const tipp = document.createElement("p"); tipp.className = "rb-antippen"; tipp.textContent = T.antippen;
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
    const leuchte = async (ei, cx, cy) => {
      aktiv = ei; const { r, s, ox, oy } = lage();
      const q = Math.min(devicePixelRatio || 1, 2); hl.width = Math.round(r.width * q); hl.height = Math.round(r.height * q);
      const x = hl.getContext("2d"); x.clearRect(0, 0, hl.width, hl.height);
      if (ei < 0) { schild.hidden = true; feld.classList.remove("rb-ueber"); return; }
      const d = await maske(bildNr()); if (!d || aktiv !== ei) return;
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
      schild.hidden = false; feld.classList.add("rb-ueber");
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
