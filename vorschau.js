// Macht aus einem Foto eine bewegte Tiefen-Vorschau. Alles läuft im Browser, das Foto wird nicht übertragen.
(() => {
  const { wurzel, marke } = document.currentScript.dataset;
  const ORT = new URL(wurzel + "vorschau/", location.href).href;
  const $ = s => document.querySelector(s);
  const ruhig = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const sicht = $("#probe"), s2 = sicht.getContext("2d"), meldung = $("#meldung"), wahl = $("#wahl");
  const sage = (k, zusatz = "") => { meldung.textContent = k ? meldung.dataset[k] + zusatz : ""; };

  // ---------- WebGL: Parallaxe mit Verdeckung ----------
  const glc = document.createElement("canvas"), gl = glc.getContext("webgl", { preserveDrawingBuffer: true });
  let ort = {}, bereit = false, look = 0;
  if (gl) {
    const teil = (art, text) => { const s = gl.createShader(art); gl.shaderSource(s, text); gl.compileShader(s); return s; };
    const p = gl.createProgram();
    gl.attachShader(p, teil(gl.VERTEX_SHADER, "attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0.,1.);}"));
    gl.attachShader(p, teil(gl.FRAGMENT_SHADER, `precision highp float;varying vec2 v;uniform sampler2D bild,tiefe;uniform vec3 cam;uniform float look;
      void main(){vec2 u=(v-.5)*.93+.5;vec2 o=cam.xy-(u-.5)*cam.z;float n=1.,vor=1.;vec2 q=u;float d=0.;
        for(int i=0;i<48;i++){n=1.-float(i)/47.;q=u+(n-.45)*o;d=texture2D(tiefe,q).r;if(d>=n)break;vor=n;}
        vec3 c=texture2D(bild,clamp(q,.002,.998)).rgb;
        vec3 w=pow(c,vec3(1.08))*vec3(1.10,1.0,.86);w=mix(w,w*w*(3.-2.*w),.35);w*=1.-.42*pow(length((v-.5)*vec2(1.1,1.)),2.2)*1.6;
        gl_FragColor=vec4(mix(c,w,look),1.);}`));
    gl.linkProgram(p); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.bindAttribLocation(p, 0, "a");
    gl.vertexAttribPointer(gl.getAttribLocation(p, "a"), 2, gl.FLOAT, false, 0, 0);
    ort = { cam: gl.getUniformLocation(p, "cam"), look: gl.getUniformLocation(p, "look") };
    gl.uniform1i(gl.getUniformLocation(p, "bild"), 0); gl.uniform1i(gl.getUniformLocation(p, "tiefe"), 1);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  }
  function textur(i, quelle) {
    gl.activeTexture(gl.TEXTURE0 + i);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const [k, w] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, w);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, quelle);
  }
  const DAUER = 9000;
  let t0 = 0, lookIst = 0;
  function zeichne(t) {
    const a = ((t - t0) % DAUER) / DAUER * Math.PI * 2;
    lookIst += (look - lookIst) * .12;
    gl.viewport(0, 0, glc.width, glc.height);
    gl.uniform3f(ort.cam, Math.sin(a) * .035, Math.sin(a * 2) * .006, (1 - Math.cos(a)) * .045);
    gl.uniform1f(ort.look, lookIst);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    s2.drawImage(glc, 0, 0);
    const g = Math.max(16, sicht.width * .019);
    s2.font = `600 ${g}px Familjen, sans-serif`; s2.fillStyle = "#ffffffd9"; s2.shadowColor = "#000a"; s2.shadowBlur = g * .5;
    s2.textAlign = "right"; s2.fillText(marke, sicht.width - g, sicht.height - g); s2.shadowBlur = 0;
  }
  function lauf(t) { if (!bereit) return; zeichne(t); requestAnimationFrame(lauf); }

  // ---------- Tiefe schätzen ----------
  let sitzung = null;
  const skript = src => new Promise((ok, f) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = f; document.head.append(s); });
  async function laden(url, fortschritt) {
    const r = await fetch(url);
    if (!r.ok) throw new Error("Laden: " + r.status);
    const ganz = +r.headers.get("content-length") || 27e6, teile = [], l = r.body.getReader();
    let n = 0;
    for (;;) { const { done, value } = await l.read(); if (done) break; teile.push(value); n += value.length; fortschritt(Math.min(99, Math.round(n / ganz * 100))); }
    return new Uint8Array(await new Blob(teile).arrayBuffer());
  }
  async function modell() {
    if (!window.ort) await skript(ORT + "ort.wasm.min.js");
    window.ort.env.wasm.wasmPaths = ORT; window.ort.env.wasm.numThreads = 1; window.ort.env.wasm.proxy = true;
    return window.ort.InferenceSession.create(await laden(ORT + "tiefe.onnx", p => sage("laden", " " + p + " %")), { executionProviders: ["wasm"] });
  }
  async function tiefe(c) {
    const k = 434 / Math.max(c.width, c.height), b = Math.max(14, Math.round(c.width * k / 14) * 14), h = Math.max(14, Math.round(c.height * k / 14) * 14);
    const z = new OffscreenCanvasErsatz(b, h), x = z.getContext("2d", { willReadFrequently: true });
    x.drawImage(c, 0, 0, b, h);
    const p = x.getImageData(0, 0, b, h).data, n = b * h, f = new Float32Array(n * 3), m = [.485, .456, .406], s = [.229, .224, .225];
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) f[j * n + i] = (p[i * 4 + j] / 255 - m[j]) / s[j];
    const aus = await sitzung.run({ [sitzung.inputNames[0]]: new window.ort.Tensor("float32", f, [1, 3, h, b]) });
    const e = aus[sitzung.outputNames[0]], d = e.data, eh = e.dims.at(-2), eb = e.dims.at(-1);
    const sort = Float32Array.from(d).sort(), lo = sort[Math.floor(sort.length * .01)], hi = sort[Math.floor(sort.length * .99)];
    const t = new OffscreenCanvasErsatz(eb, eh), tx = t.getContext("2d"), bild = tx.createImageData(eb, eh);
    for (let i = 0; i < eb * eh; i++) { const g = Math.max(0, Math.min(1, (d[i] - lo) / (hi - lo || 1))) * 255; bild.data.set([g, g, g, 255], i * 4); }
    tx.putImageData(bild, 0, 0);
    return t;
  }
  function OffscreenCanvasErsatz(b, h) { const c = document.createElement("canvas"); c.width = b; c.height = h; return c; }

  let arbeitet = false;
  async function start(quelle) {
    if (arbeitet) return;
    arbeitet = true; bereit = false; wahl.hidden = true;
    let m;
    try {
      m = new Image(); m.src = quelle; await m.decode();
    } catch { sage("format"); arbeitet = false; return; }
    try {
      if (!gl) throw new Error("WebGL fehlt");
      const k = Math.min(1, 1600 / Math.max(m.naturalWidth, m.naturalHeight));
      const b = Math.round(m.naturalWidth * k / 2) * 2, h = Math.round(m.naturalHeight * k / 2) * 2;
      sicht.width = glc.width = b; sicht.height = glc.height = h;
      const c = OffscreenCanvasErsatz(b, h); c.getContext("2d").drawImage(m, 0, 0, b, h);
      s2.drawImage(c, 0, 0);
      $(".probebild").scrollIntoView({ block: "center", behavior: ruhig ? "auto" : "smooth" });
      sage("laden");
      sitzung ||= await modell();
      sage("rechnen");
      const t = await tiefe(c);
      textur(0, c); textur(1, t);
      t0 = performance.now(); bereit = true; sage("fertig"); wahl.hidden = false;
      $("#sichern").hidden = !(window.MediaRecorder && sicht.captureStream);
      if (ruhig) zeichne(t0 + DAUER * .2); else requestAnimationFrame(lauf);
    } catch (e) { console.error(e); sage("fehler"); }
    arbeitet = false;
  }
  $("#datei").addEventListener("change", e => {
    const d = e.target.files[0];
    if (!d) return;
    const u = URL.createObjectURL(d);
    start(u).finally(() => URL.revokeObjectURL(u));
    e.target.value = "";
  });
  $("#beispiel").addEventListener("click", () => start(wurzel + "bilder/flug/039.webp"));
  for (const k of document.querySelectorAll("[data-look]")) k.addEventListener("click", () => {
    look = +k.dataset.look;
    for (const j of document.querySelectorAll("[data-look]")) j.setAttribute("aria-pressed", j === k);
    if (ruhig && bereit) { lookIst = look; zeichne(t0 + DAUER * .2); }
  });

  // ---------- Vorschau als Video speichern (bleibt auf dem Gerät) ----------
  $("#sichern").addEventListener("click", e => {
    const k = e.currentTarget, alt = k.textContent, art = ["video/mp4", "video/webm"].find(a => MediaRecorder.isTypeSupported(a));
    if (!art || !bereit) return;
    const r = new MediaRecorder(sicht.captureStream(30), { mimeType: art, videoBitsPerSecond: 9e6 }), teile = [];
    k.disabled = true; k.textContent = k.dataset.laeuft; t0 = performance.now();
    r.ondataavailable = x => teile.push(x.data);
    r.onstop = () => {
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(teile, { type: art }));
      a.download = "vorschau-swisseroo." + (art.endsWith("mp4") ? "mp4" : "webm"); a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      k.disabled = false; k.textContent = alt;
    };
    r.start(); setTimeout(() => r.stop(), DAUER);
  });
})();
