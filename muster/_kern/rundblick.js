// Rundblick: «Hineinschauen» ins Haus. Ebene 2: Schnitt von oben mit Raumpunkten und Geschosswahl.
// Ebene 3: 360°-Panorama (WebGL, eigene Umsetzung ohne Bibliothek) mit Ziehen, Trägheit, Pinch/Mausrad-Zoom und Tastatur.
// Daten: <script type="application/json" id="haus-daten"> mit t (Texte), bilder (Pfad) und geschosse[].raeume[].
// Auslöser: jedes Element mit [data-hineinschauen]. Ohne WebGL: Panorama als waagrecht scrollbares Bild.
(() => {
  const quelle = document.getElementById("haus-daten");
  if (!quelle) return;
  const D = JSON.parse(quelle.textContent), T = D.t, P = D.bilder;
  const ruhig = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hochkant = matchMedia("(max-aspect-ratio: 4/5)");
  const alle = [];
  D.geschosse.forEach((g, gi) => g.raeume.forEach(r => alle.push({ ...r, gi })));

  const neu = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  // ---------- Gerüst ----------
  const ebene = neu("div", "rb");
  ebene.hidden = true;
  ebene.setAttribute("role", "dialog"); ebene.setAttribute("aria-modal", "true"); ebene.setAttribute("aria-label", T.titel);
  ebene.innerHTML =
    `<div class="rb-kopf"><p class="rb-titel">${esc(T.titel)}</p>` +
    (D.geschosse.length > 1 ? `<div class="rb-geschosse" role="group" aria-label="${esc(T.geschoss)}">` +
      D.geschosse.map((g, i) => `<button type="button" data-g="${i}" aria-pressed="${i === 0}">${esc(g.name)}</button>`).join("") + "</div>" : "") +
    `<button type="button" class="rb-zu" aria-label="${esc(T.schliessen)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" stroke="currentColor" stroke-width="2.2" fill="none"/></svg></button></div>` +
    `<div class="rb-schnitt"><div class="rb-plan"><img alt=""><div class="rb-punkte"></div><p class="vis">${esc(T.vis)}</p></div><p class="rb-tipp">${esc(T.tipp)}</p></div>` +
    `<div class="rb-pano" hidden><canvas tabindex="0" role="img"></canvas><div class="rb-ersatz" hidden tabindex="0"><img alt=""></div>` +
    `<p class="rb-laedt" aria-live="polite"></p><p class="vis">${esc(T.vis)}</p><p class="rb-hinweis">${esc(T.ziehen)}</p>` +
    `<div class="rb-unten"><button type="button" class="rb-vor" aria-label="${esc(T.vorher)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" stroke="currentColor" stroke-width="2.2" fill="none"/></svg></button>` +
    `<div class="rb-karte" aria-live="polite"><p class="rb-wo"></p><h2></h2><p class="rb-fakten"></p></div>` +
    `<button type="button" class="rb-nach" aria-label="${esc(T.weiter)}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" stroke="currentColor" stroke-width="2.2" fill="none"/></svg></button></div>` +
    `<button type="button" class="rb-zurueck">${esc(T.zurueck)}</button></div>`;
  document.body.appendChild(ebene);
  const $ = s => ebene.querySelector(s);
  const plan = $(".rb-plan"), planBild = $(".rb-plan img"), punkte = $(".rb-punkte"), schnitt = $(".rb-schnitt");
  const pano = $(".rb-pano"), lw = $(".rb-pano canvas"), ersatz = $(".rb-ersatz"), laedt = $(".rb-laedt");
  let geschoss = 0, raum = -1, ausloeser = null;

  // ---------- Ebene 2: Schnitt mit Punkten ----------
  function zeigeGeschoss(i) {
    geschoss = i;
    const g = D.geschosse[i], hoch = hochkant.matches;
    for (const b of ebene.querySelectorAll("[data-g]")) b.setAttribute("aria-pressed", +b.dataset.g === i);
    planBild.src = P + g[hoch ? "hoch" : "quer"];
    plan.style.setProperty("--a", hoch ? g.a_hoch : g.a_quer);
    punkte.innerHTML = "";
    g.raeume.forEach(r => {
      const [x, y] = r[hoch ? "ph" : "p"], k = neu("button", "rb-punkt");
      k.type = "button"; k.style.left = x + "%"; k.style.top = y + "%";
      k.innerHTML = `<i aria-hidden="true"></i><span>${esc(r.name)}</span>`;
      k.setAttribute("aria-label", `${r.name}: ${T.oeffnen}`);
      k.addEventListener("click", () => oeffneRaum(alle.findIndex(a => a.id === r.id)));
      punkte.appendChild(k);
    });
  }
  for (const b of ebene.querySelectorAll("[data-g]")) b.addEventListener("click", () => zeigeGeschoss(+b.dataset.g));
  hochkant.addEventListener("change", () => { if (!ebene.hidden) zeigeGeschoss(geschoss); });

  // ---------- Ebene 3: Panorama ----------
  const blick = { yaw: 0, pitch: 0, fov: 0, vy: 0, vp: 0 };
  const standardFov = () => (innerWidth < innerHeight ? 95 : 72) * Math.PI / 180;
  let gl = null, prog = null, tex = null, texGross = 2048, zeichneAn = false;
  function glStart() {
    if (gl !== null) return gl;
    try { gl = lw.getContext("webgl", { antialias: false, alpha: false }) || false; } catch (x) { gl = false; }
    if (!gl) return gl;
    const s = (typ, src) => { const o = gl.createShader(typ); gl.shaderSource(o, src); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    prog = gl.createProgram();
    gl.attachShader(prog, s(gl.VERTEX_SHADER, "attribute vec2 p;varying vec2 v;void main(){v=p;gl_Position=vec4(p,0.,1.);}"));
    gl.attachShader(prog, s(gl.FRAGMENT_SHADER,
      "precision highp float;varying vec2 v;uniform sampler2D t;uniform float yaw,pitch,f,asp;" +
      "void main(){vec3 d=normalize(vec3(v.x*asp*f,v.y*f,-1.));float c=cos(pitch),s=sin(pitch);d=vec3(d.x,d.y*c-d.z*s,d.y*s+d.z*c);" +
      "c=cos(yaw);s=sin(yaw);d=vec3(d.x*c-d.z*s,d.y,d.x*s+d.z*c);" +
      "gl_FragColor=texture2D(t,vec2(atan(d.x,-d.z)/6.2831853+.5,acos(clamp(d.y,-1.,1.))/3.1415927));}"));
    gl.linkProgram(prog); gl.useProgram(prog);
    const puf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, puf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, "p"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    // Ohne Mipmaps: sonst entsteht an der Naht (u = 0/1) eine Linie
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    texGross = gl.getParameter(gl.MAX_TEXTURE_SIZE) >= 4096 && matchMedia("(min-width: 52rem)").matches ? 4096 : 2048;
    return gl;
  }
  function zeichne() {
    zeichneAn = false;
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
    raum = (i + alle.length) % alle.length;
    const r = alle[raum], nr = ++ladeNr;
    if (r.gi !== geschoss) zeigeGeschoss(r.gi);
    schnitt.hidden = true; pano.hidden = false;
    $(".rb-wo").textContent = `${D.geschosse[r.gi].name} · ${raum + 1} / ${alle.length}`;
    $(".rb-karte h2").textContent = r.name;
    $(".rb-fakten").textContent = r.fakten.join(" · ");
    lw.setAttribute("aria-label", `${r.name}, ${T.panorama}. ${T.tasten}`);
    blick.fov = standardFov(); blick.vy = blick.vp = 0; setze(r.blick || 0, 0);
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
        lw.hidden = true; ersatz.hidden = false; $(".rb-ersatz img").src = bild.src; ersatz.scrollLeft = (ersatz.scrollWidth - ersatz.clientWidth) / 2;
      }
    };
    bild.onerror = () => { if (nr === ladeNr) laedt.textContent = T.fehler; };
    bild.src = `${P}haus/pano/${r.id}-${ok ? texGross : 2048}.webp`;
    (ok ? lw : ersatz).focus({ preventScroll: true });
  }
  function zumPlan() {
    ladeNr++; pano.hidden = true; schnitt.hidden = false;
    const k = punkte.children[D.geschosse[geschoss].raeume.findIndex(r => r.id === (alle[raum] || {}).id)];
    (k || $(".rb-zu")).focus();
  }
  $(".rb-vor").addEventListener("click", () => oeffneRaum(raum - 1));
  $(".rb-nach").addEventListener("click", () => oeffneRaum(raum + 1));
  $(".rb-zurueck").addEventListener("click", zumPlan);

  // Ziehen mit Trägheit, zwei Finger zum Zoomen, Mausrad
  const zeiger = new Map();
  let letzt = null, abstand = 0;
  const proPx = () => 2 * Math.atan(Math.tan(blick.fov / 2)) / Math.max(1, lw.clientHeight);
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

  // ---------- Öffnen, Schliessen, Fokus ----------
  function oeffne(e) {
    ausloeser = e && e.currentTarget || document.activeElement;
    ebene.hidden = false; document.documentElement.classList.add("rb-offen");
    pano.hidden = true; schnitt.hidden = false; zeigeGeschoss(0);
    $(".rb-zu").focus();
  }
  function schliesse() {
    ladeNr++; ebene.hidden = true; document.documentElement.classList.remove("rb-offen");
    if (ausloeser && ausloeser.focus) ausloeser.focus();
  }
  $(".rb-zu").addEventListener("click", schliesse);
  ebene.addEventListener("keydown", e => {
    if (e.key === "Escape") { e.preventDefault(); pano.hidden ? schliesse() : zumPlan(); return; }
    if (e.key !== "Tab") return;
    const f = [...ebene.querySelectorAll("button,canvas,[tabindex='0']")].filter(x => !x.closest("[hidden]") && !x.hidden && x.offsetParent !== null);
    if (!f.length) return;
    const i = f.indexOf(document.activeElement), j = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i === f.length - 1 ? 0 : i + 1);
    e.preventDefault(); f[j].focus();
  });
  for (const k of document.querySelectorAll("[data-hineinschauen]")) k.addEventListener("click", e => { e.preventDefault(); oeffne(e); });
  window.Rundblick = { oeffne, schliesse, oeffneRaum, zeigeGeschoss, blick };
})();
