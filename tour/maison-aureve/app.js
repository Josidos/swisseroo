/* ═══════════════════════════════════════════════════════════════
   THE RESIDENCE · experience controller
   ─────────────────────────────────────────────────────────────
   1  exterior stage   aspect-locked photo + SVG floor overlay
   2  floor selection  hover / focus / touch + information panel
   3  cinematic entry  floor film → séjour render
   4  interior         one aspect-locked frame, image-relative hotspots
   5  transitions       room films → cuisine → sanitaire
   6  debug            ?debug=floors · ?debug=hotspots
   ═══════════════════════════════════════════════════════════════ */

(() => {
  "use strict";

  /* Shipped value is `true`: the ?debug=floors / ?debug=hotspots overlays
     are disabled. Set PROD to false locally to bring them back. */
  const PROD = true;

  /* ── shorthands ─────────────────────────────────────────────── */
  const $ = (sel, root = document) => root.querySelector(sel);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isMobile = () => matchMedia("(max-width: 767px)").matches;
  const isPhonePortrait = () => matchMedia("(max-width: 767px) and (orientation: portrait)").matches;
  const finePointer = () => matchMedia("(hover: hover) and (pointer: fine)").matches;
  const CLICK_PULSE_MS = 320;

  /* ── network profile ───────────────────────────────────────────
     "lite" = Save-Data, a 2g/3g estimate or < 5 Mbit/s downlink (Network
     Information API, Chromium/Android). It selects the 720p films, turns
     off background prefetch, and buffers a film before playing it so it
     runs smoothly instead of stuttering. Once lite, a session stays lite
     (no flapping between encodes). QA: `?lite=1` forces it; `?lite=0`
     ignores the API (behaves like Safari: measured throughput only). Browsers
     without the API (Safari, Firefox) are treated as normal; phones use
     720p regardless through isMobile(). */
  const query = new URLSearchParams(location.search);
  const conn = navigator.connection || navigator.mozConnection || navigator.webkitConnection || null;
  const liteNetwork = () => {
    if (query.get("lite") === "1") return true;
    if (query.get("lite") === "0") return false;
    if (!conn) return false;
    if (conn.saveData) return true;
    if (/(^|-)(2g|3g)$/.test(conn.effectiveType || "")) return true;
    return typeof conn.downlink === "number" && conn.downlink > 0 && conn.downlink < 5;
  };
  /* a film that shows no progress for this long is treated as failed and
     the visit continues without it (the hairline shows after 600 ms) */
  const STALL_MS = 6000;
  /* longest wait for a film to become playable before continuing without
     it: the opening, and a buffered start on a lite connection */
  const READY_MS = 9000;
  const LITE_BUFFER_MS = 14000;

  /* responsive source selection; a pair always keeps a desktop fallback */
  let liteSession = liteNetwork();
  const lightMedia = () => isMobile() || liteSession;
  /* background prefetch only where it is cheap: never on a lite link, and
     on phones only when the browser can tell us the link is good */
  const canPrefetch = () => !liteSession && (!isMobile() || !!conn);
  const sourceFor = (pair) => pair
    ? (lightMedia() ? (pair.mobile || pair.desktop) : (pair.desktop || pair.mobile))
    : "";

  /* Progress watchdog for a playing film. `onWaiting(true/false)` drives
     the loading hairline; `onStall` fires once if the playhead has not
     moved for `stallMs` while the page is visible. Returns stop(). */
  function watchPlayback(video, { stallMs = STALL_MS, onWaiting, onStall }) {
    let lastT = video.currentTime;
    let lastProgress = performance.now();
    let waiting = false;
    let stopped = false;
    const setWaiting = (on) => {
      if (waiting === on) return;
      waiting = on;
      if (onWaiting) onWaiting(on);
    };
    const id = setInterval(() => {
      const now = performance.now();
      /* a hidden tab may legitimately freeze playback: never count it */
      if (document.hidden || video.paused || video.ended) {
        lastProgress = now;
        lastT = video.currentTime;
        return;
      }
      if (video.currentTime !== lastT) {
        lastT = video.currentTime;
        lastProgress = now;
        setWaiting(false);
        return;
      }
      const idle = now - lastProgress;
      if (idle > 600) setWaiting(true);
      if (idle > stallMs) {
        stop();
        onStall();
      }
    }, 200);
    function stop() {
      if (stopped) return;
      stopped = true;
      clearInterval(id);
      setWaiting(false);
    }
    return stop;
  }

  /* Resolves true once the film can play through (or is fully buffered),
     false on error, on an aborted load, or after `maxMs`. */
  function whenBuffered(v, maxMs) {
    return new Promise((resolve) => {
      const full = () => v.readyState >= 4 ||
        (isFinite(v.duration) && v.duration > 0 && v.buffered.length > 0 &&
         v.buffered.end(v.buffered.length - 1) >= v.duration - 0.1);
      if (full()) { resolve(true); return; }
      const events = ["canplaythrough", "progress", "loadeddata", "error", "emptied"];
      let timer = 0;
      const done = (ok) => {
        clearTimeout(timer);
        events.forEach((e) => v.removeEventListener(e, check));
        resolve(ok);
      };
      const check = (e) => {
        if (e && (e.type === "error" || e.type === "emptied")) { done(false); return; }
        if (full()) done(true);
      };
      events.forEach((e) => v.addEventListener(e, check));
      timer = setTimeout(() => done(full()), maxMs);
    });
  }

  /* Start fetching a film that was parked with preload="none". */
  function startLoading(v) {
    if (!v || !v.getAttribute("src")) return;
    if (v.preload !== "auto") v.preload = "auto";
    /* an element parked at preload="none" sits idle with nothing loaded;
       load() restarts it. Never restart one already downloading. */
    if (v.readyState === 0 && v.networkState !== 2) v.load();
  }

  /* One background download at a time, so a prefetch never competes with
     the film the visitor is actually waiting for. */
  const prefetch = { list: [], running: false };
  function queuePrefetch(task) {
    prefetch.list.push(task);
    pumpPrefetch();
  }
  function pumpPrefetch() {
    if (prefetch.running) return;
    const next = prefetch.list.shift();
    if (!next) return;
    prefetch.running = true;
    Promise.resolve()
      .then(next)
      .catch(() => {})
      .then(() => { prefetch.running = false; pumpPrefetch(); });
  }
  const forcedNetwork = query.get("lite") === "0" || query.get("lite") === "1";

  /* Measured throughput, for browsers without the Network Information API
     (Safari, Firefox) and as a second opinion everywhere: the opening
     artwork and the facade (~1 MB together) have already arrived, so
     their Resource Timing gives a real figure. Under 5 Mbit/s the session
     becomes lite. Cached responses (transferSize 0) are ignored. */
  function measuredLinkIsSlow() {
    if (!window.performance || !performance.getEntriesByType) return false;
    let bits = 0, ms = 0;
    performance.getEntriesByType("resource").forEach((e) => {
      if (!/first\.jpg|facade-\d+\.(avif|webp|jpg)/.test(e.name)) return;
      if (e.transferSize === 0) return;                   // served from cache
      const bytes = e.encodedBodySize || e.transferSize || 0;
      const dur = e.responseEnd - e.responseStart;
      if (bytes < 60000 || !(dur > 0)) return;
      bits += bytes * 8;
      ms += dur;
    });
    if (!ms) return false;
    return bits / ms / 1000 < 5;                         // Mbit/s
  }
  const afterFrame = (cb) => {
    let done = false;
    const once = () => { if (!done) { done = true; cb(); } };
    requestAnimationFrame(() => requestAnimationFrame(once));
    setTimeout(once, 160);
  };

  const C = window.RESIDENCE_CONTENT;
  const F = window.RESIDENCE_FLOORS;
  const I = window.RESIDENCE_INTERIOR;

  /* ── elements ───────────────────────────────────────────────── */
  const el = {
    exterior: $("#scene-exterior"),
    stage: $("#stage"),
    frame: $("#stage-frame"),
    kb: $("#stage-kb"),
    img: $("#facade-img"),
    svg: $("#floor-svg"),
    floorPaths: $("#floor-paths"),
    debugFloors: $("#floor-debug"),
    dim: $("#floor-dim"),
    hole: $("#floor-dim-hole"),
    tint: $("#floor-tint"),
    glow: $("#floor-glow-path"),
    tag: $("#floor-tag"),
    copy: $("#exterior-copy"),
    eyebrow: $("#copy-eyebrow"),
    project: $("#copy-project"),
    intro: $("#copy-intro"),
    hint: $("#exterior-hint"),
    rail: $("#floor-rail"),
    panel: $("#floor-panel"),
    panelBody: $("#panel-body"),
    panelClose: $("#panel-close"),
    panelGrip: $("#panel-grip"),
    sceneVideo: $("#scene-video"),
    entryVideos: [...document.querySelectorAll(".entry-video")],
    media: $("#entry-media"),
    introScene: $("#scene-intro"),
    introFrame: $("#intro-frame"),
    introContent: $("#intro-frame .intro-content"),
    introImage: $("#intro-image"),
    introVideo: $("#intro-video"),
    introCta: $("#intro-cta"),
    sceneInterior: $("#scene-interior"),
    interiorBackdrop: $("#interior-backdrop"),
    interiorFrame: $("#interior-frame"),
    roomLayers: [...document.querySelectorAll(".room-layer")],
    roomImgs: [...document.querySelectorAll(".room-img")],
    roomVideos: [...document.querySelectorAll(".room-video")],
    hotspotSvg: $("#hotspot-svg"),
    hotspotLabels: $("#hotspot-labels"),
    videoLayer: $("#room-video-layer"),
    roomLevel: $("#room-level"),
    roomName: $("#room-name"),
    roomRail: $("#room-rail"),
    hudHint: $("#interior-hint"),
    fullscreen: $("#btn-fullscreen"),
    exit: $("#btn-exit"),
    back: $("#pano-back"),
    backLabel: $("#pano-back-label"),
    hairline: $("#transition-hairline"),
    netHairline: $("#net-hairline"),
    debugPanel: $("#debug-panel"),
    debugCross: $("#debug-crosshair")
  };

  const state = {
    stage: "intro",             // intro | exterior | video | interior
    introStarted: false,
    currentScene: el.exterior,  // visible first scene beneath the prologue
    activeFloor: null,
    floor: null,
    entering: false,
    touchArmed: 0,
    room: "living",             // living | kitchen | bathroom
    transitioning: false,
    leaveTimer: 0,
    panelHover: false,
    prewarmed: false,
    entryStopWatch: null,        // progress watchdog of the playing entry film
    entryNetTimer: 0,
    started: false,
    labelId: null,
    entryWatchdog: 0,
    entryVideo: null,            // the single film playing the current entry
    facadePulseTimer: 0,
    facadePulseUntil: 0,
    facadeRevealTimer: 0,
    primedVideos: new Set(),
    travelToken: 0,
    lightSource: lightMedia()
  };

  const netHairline = (on) => {
    if (el.netHairline) el.netHairline.classList.toggle("is-on", !!on);
  };

  const image = { w: F.image.w, h: F.image.h };
  const floorByLevel = (level) => F.floors.find((f) => f.level === level);
  const svgNS = "http://www.w3.org/2000/svg";
  const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  /* ═══════════════════════════════════════════════════════════════
     1 · FLOOR GEOMETRY (built once from the verified slab lines)
     ═══════════════════════════════════════════════════════════════ */

  const pathFromPoints = (pts) => pts.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join("");

  function polygonPath(top, bottom) {
    const lower = bottom.slice().reverse();
    return `${pathFromPoints(top)}${pathFromPoints(lower).replace(/^M/, "L")}Z`;
  }

  function polygonCentroid(pts) {
    let a = 0, cx = 0, cy = 0;
    for (let i = 0; i < pts.length; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[(i + 1) % pts.length];
      const cross = x0 * y1 - x1 * y0;
      a += cross;
      cx += (x0 + x1) * cross;
      cy += (y0 + y1) * cross;
    }
    a *= 0.5;
    if (Math.abs(a) < 1) {
      const avg = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]);
      return avg;
    }
    return [cx / (6 * a), cy / (6 * a)];
  }

  /* y of a slab polyline at a given x (linear interpolation) */
  function slabYAt(pts, x) {
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i];
      if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) {
        const t = (x - a[0]) / (b[0] - a[0]);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return null;
  }

  /* The floor bands are crescents: the area centroid of such a shape
     can fall outside the polygon itself (verified: level 04's centroid
     lands in level 03). The camera must aim at a point ON the floor,
     so we use the middle of the band at its horizontal centre. */
  function focusPoint(top, bottom) {
    const x = (top[0][0] + top[top.length - 1][0]) / 2;
    const yt = slabYAt(top, x);
    const yb = slabYAt(bottom, x);
    return [x, yt != null && yb != null ? (yt + yb) / 2 : (yt != null ? yt : yb)];
  }

  /* clip a slab polyline to an x range, interpolating the ends */
  function clipLine(pts, xMin, xMax) {
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      if (p[0] >= xMin && p[0] <= xMax) out.push(p);
    }
    const at = (x) => {
      for (let i = 1; i < pts.length; i++) {
        const a = pts[i - 1], b = pts[i];
        if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) {
          const t = (x - a[0]) / (b[0] - a[0]);
          return [x, a[1] + (b[1] - a[1]) * t];
        }
      }
      return null;
    };
    const l = at(xMin), r = at(xMax);
    if (l) out.unshift(l);
    if (r) out.push(r);
    return out.slice().sort((a, b) => a[0] - b[0]);
  }

  const L = {};   // built floor records

  function buildGeometry() {
    F.floors.forEach((floor) => {
      const top = F.slabs[floor.top];
      const bottom = F.slabs[floor.bottom];
      floor.d = polygonPath(top, bottom);
      floor.centroid = polygonCentroid([...top, ...bottom.slice().reverse()]);
      /* where the camera aims when this floor is entered */
      floor.focus = focusPoint(top, bottom);
      /* anchor for the floor-number tag: midpoint of the left edge */
      floor.tagAnchor = [
        (top[0][0] + bottom[0][0]) / 2,
        (top[0][1] + bottom[0][1]) / 2
      ];
    });
    const lob = F.lobby;
    lob.d = (() => {
      const top = clipLine(F.slabs[lob.top], lob.xMin, lob.xMax);
      const pts = [...top, [lob.xMax, lob.baseY], [lob.xMin, lob.baseY]];
      return pathFromPoints(pts) + "Z";
    })();
  }

  /* ═══════════════════════════════════════════════════════════════
     2 · STAGE LAYOUT (image + SVG share one aspect-locked box)
     ═══════════════════════════════════════════════════════════════ */

  function layoutStage() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    /* ONE stage for facade, entry films, renders and room films: the
       largest box with the artwork's own aspect that is fully on screen.
       Nothing is cropped, so the traced hotspots — including the door at
       4 % of the render — stay reachable at every viewport size. The
       blurred backdrop fills the letterbox on tall / very wide screens.

       The frame box is kept free of CSS transforms: the floor polygons and
       the entry-media / interior-frame copies all share this one inline
       geometry, so hit-testing and hand-overs stay deterministic. */
    const base = Math.min(vw / image.w, vh / image.h);
    const w = image.w * base;
    const h = image.h * base;
    const left = (vw - w) / 2;
    const top = (vh - h) / 2;

    el.frame.style.width = `${w}px`;
    el.frame.style.height = `${h}px`;
    el.frame.style.left = `${left}px`;
    el.frame.style.top = `${top}px`;

    syncPresentationFrames();
  }

  /* ═══════════════════════════════════════════════════════════════
     3 · FLOOR HIT AREAS + HOVER / FOCUS / TOUCH
     ═══════════════════════════════════════════════════════════════ */

  function buildFloorPaths() {
    const frag = document.createDocumentFragment();

    /* lobby first, so the floor paths sit above it */
    const lobby = document.createElementNS("http://www.w3.org/2000/svg", "path");
    lobby.setAttribute("d", F.lobby.d);
    lobby.setAttribute("class", "floor floor--lobby");
    lobby.setAttribute("role", "img");
    lobby.setAttribute("aria-label", `${F.lobby.label} — ${C.panel.lobbyNote}`);
    lobby.addEventListener("pointerenter", () => showLobbyTag(true));
    lobby.addEventListener("pointerleave", () => showLobbyTag(false));
    frag.appendChild(lobby);

    F.floors.forEach((floor) => {
      const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
      p.setAttribute("d", floor.d);
      p.setAttribute("class", "floor");
      p.dataset.floor = String(floor.level);
      p.setAttribute("role", "button");
      p.setAttribute("tabindex", "0");
      p.setAttribute("aria-label", `Floor ${floor.level} — ${floor.label}`);
      p.addEventListener("pointerenter", () => {
        if (!finePointer() || state.entering) return;
        clearTimeout(state.leaveTimer);
        setActiveFloor(floor.level);
      });
      p.addEventListener("pointerleave", () => {
        if (!finePointer() || state.entering) return;
        scheduleClear();
      });
      p.addEventListener("focus", () => {
        if (state.entering) return;
        setActiveFloor(floor.level);
      });
      /* only clear the hover selection on pointer devices; on touch the
         focus moves between floors as the visitor taps, so clearing on blur
         would null a just-selected floor and close its panel */
      p.addEventListener("blur", () => { if (finePointer()) scheduleClear(); });
      p.addEventListener("pointerup", (e) => { state.lastPointer = e.pointerType; });
      p.addEventListener("click", (e) => {
        if (state.entering) return;
        const touch = state.lastPointer && state.lastPointer !== "mouse";
        if (touch && state.touchArmed !== floor.level) {
          state.touchArmed = floor.level;
          setActiveFloor(floor.level);
          acknowledgeFloor(floor.level);
          return;
        }
        if (state.activeFloor !== floor.level) setActiveFloor(floor.level);
        acknowledgeFloor(floor.level);
        enterFloor(floor.level);
      });
      p.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (state.entering) return;
          if (state.activeFloor !== floor.level) setActiveFloor(floor.level);
          acknowledgeFloor(floor.level);
          enterFloor(floor.level);
        }
      });
      frag.appendChild(p);
    });

    el.floorPaths.appendChild(frag);
  }

  /* Portrait-phone companion to the traced facade hotspots. The photograph
     is a 1.79 landscape plate, so on a tall screen the slab bands are only
     ~30 px high. This quiet index gives every level a 44 px+ touch target
     while the facade polygons stay fully interactive above it. It reuses
     the exact same level numbers and the same selection / entry logic. */
  function buildFloorRail() {
    if (!el.rail) return;
    const frag = document.createDocumentFragment();
    F.floors.forEach((floor) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "floor-rail-btn";
      b.dataset.level = String(floor.level);
      b.setAttribute("aria-label", `Niveau ${floor.numeral} — ${floor.label}`);
      b.innerHTML =
        `<span class="floor-rail-num">${floor.numeral}</span>` +
        `<span class="floor-rail-label">${floor.label}</span>`;
      b.addEventListener("click", () => {
        if (state.stage !== "exterior" || state.entering) return;
        setActiveFloor(floor.level);
        acknowledgeFloor(floor.level);
      });
      frag.appendChild(b);
    });
    el.rail.replaceChildren(frag);
  }

  /* The same one-shot acknowledgement used inside the apartment, applied
     to the already-curated floor silhouette. Only the existing tint/glow
     paths are animated: no new outline, no geometry change, no card. */
  function acknowledgeFloor(level) {
    if (!floorByLevel(level)) return;
    clearTimeout(state.facadePulseTimer);
    el.tint.classList.remove("is-acknowledging");
    el.glow.classList.remove("is-acknowledging");
    /* restart cleanly if a second tap arrives before the first finishes */
    void el.tint.getBoundingClientRect();
    state.facadePulseUntil = performance.now() + CLICK_PULSE_MS;
    el.tint.classList.add("is-acknowledging");
    el.glow.classList.add("is-acknowledging");
    state.facadePulseTimer = setTimeout(releaseFloorAcknowledgement, CLICK_PULSE_MS);
  }

  function releaseFloorAcknowledgement() {
    clearTimeout(state.facadePulseTimer);
    state.facadePulseTimer = 0;
    state.facadePulseUntil = 0;
    el.tint.classList.remove("is-acknowledging");
    el.glow.classList.remove("is-acknowledging");
  }

  function scheduleClear() {
    clearTimeout(state.leaveTimer);
    state.leaveTimer = setTimeout(() => {
      if (state.panelHover || state.entering || state.stage !== "exterior") return;
      setActiveFloor(null);
    }, 120);
  }

  function setActiveFloor(level) {
    const changed = state.activeFloor !== level;
    state.activeFloor = level;
    if (el.rail) {
      el.rail.querySelectorAll(".floor-rail-btn").forEach((b) => {
        b.classList.toggle("is-on", Number(b.dataset.level) === level);
      });
    }
    /* moving the selection would otherwise slide a running pulse onto a
       different floor silhouette */
    if (changed && !state.entering) releaseFloorAcknowledgement();
    /* hover, focus, first touch and the panel CTA all land here: start
       fetching that floor's own film before the visitor commits */
    if (level) primeEntryVideo(level);
    const floor = level ? floorByLevel(level) : null;
    const d = floor ? floor.d : "";
    el.tint.setAttribute("d", d);
    el.glow.setAttribute("d", d);
    el.hole.setAttribute("d", d);
    el.tint.classList.toggle("is-on", !!floor);
    el.glow.classList.toggle("is-on", !!floor);
    el.dim.classList.toggle("is-on", !!floor);

    if (floor) {
      positionTag(floor.tagAnchor);
      el.tag.querySelector("span").textContent = floor.numeral;
      el.tag.classList.add("is-on");
      renderPanel(floor);
      openPanel();
    } else {
      el.tag.classList.remove("is-on");
      closePanel();
    }
  }

  function positionTag([x, y]) {
    el.tag.style.left = `${((x + 14) / image.w) * 100}%`;
    el.tag.style.top = `${(y / image.h) * 100}%`;
  }

  function showLobbyTag(on) {
    if (on && !state.activeFloor) {
      positionTag([F.lobby.xMin, (F.slabs[F.lobby.top].find((p) => p[0] >= F.lobby.xMin) || [0, 1150])[1] + 80]);
      el.tag.querySelector("span").textContent = C.panel.lobby;
      el.tag.classList.add("is-on");
    } else {
      el.tag.classList.remove("is-on");
    }
  }

  function openPanel() {
    el.panel.classList.add("is-open");
    el.exterior.classList.add("panel-open");
  }
  function closePanel() {
    el.panel.classList.remove("is-open");
    el.exterior.classList.remove("panel-open");
  }

  /* ═══════════════════════════════════════════════════════════════
     4 · PANEL CONTENT
     ═══════════════════════════════════════════════════════════════ */

  const ICONS = {
    view: '<path d="M2.5 12s3.6-5.8 9.5-5.8S21.5 12 21.5 12s-3.6 5.8-9.5 5.8S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.5"/>',
    light: '<path d="M12 3v2.4M12 18.6V21M3 12h2.4M18.6 12H21M5.9 5.9l1.7 1.7M16.4 16.4l1.7 1.7M18.1 5.9l-1.7 1.7M7.6 16.4l-1.7 1.7"/><circle cx="12" cy="12" r="3.1"/>',
    terrace: '<path d="M3 21h18M6.5 21V8.5h11V21M6.5 12.5h11M9.5 8.5V4.5h5v4"/>',
    leaf: '<path d="M20 4C10.5 4 4.5 9 4.5 16.8c0 1.5.3 2.8.8 3.7C11.8 20.5 17.4 16 20 4Z"/><path d="M5.3 20.5c1-5.8 4-9 9.2-11.2"/>',
    lift: '<path d="M6 21V3.5h12V21M10 21v-9h4v9M10 15h4M9 7.5h6"/>',
    parking: '<rect x="3.5" y="3.5" width="17" height="17"/><path d="M10 16.5V8h3.1a2.6 2.6 0 0 1 0 5.2H10"/>',
    sun: '<circle cx="12" cy="12" r="3.6"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4L17 7M7 17l-1.6 1.6"/>',
    corner: '<path d="M4 20V9a5 5 0 0 1 5-5h11"/><path d="M4 14h6.5V4"/>',
    storage: '<path d="M3.5 7.5h17V21h-17zM3.5 7.5 6.5 3.5h11l3 4M9.5 12.5h5"/>',
    plan: '<rect x="3.5" y="3.5" width="17" height="17"/><path d="M3.5 10.5h7v-7M10.5 10.5V20.5M15.5 3.5v7h5"/>'
  };

  function icon(name) {
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name] || ICONS.plan}</svg>`;
  }

  function renderPanel(floor) {
    const swapping = el.panel.classList.contains("is-open");
    const paint = () => {
      const f = floor;
      el.panelBody.innerHTML = `
        <p class="panel-eyebrow" data-stagger style="--i:0">${C.exterior.project} · ${C.panel.levelWord} ${f.numeral}</p>
        <p class="panel-num" data-stagger style="--i:1">${f.numeral}</p>
        <h3 class="panel-title" data-stagger style="--i:2">${f.label}</h3>
        <p class="panel-desc" data-stagger style="--i:3">${f.description}</p>
        <p class="panel-availability" data-stagger style="--i:4">${f.availability}</p>
        <div class="panel-chips" data-stagger style="--i:5">
          ${f.typologies.map((t) => `<span class="chip">${t}</span>`).join("")}
        </div>
        <div class="panel-specs" data-stagger style="--i:6">
          <div><p class="spec-label">Sizes</p><p class="spec-value">${f.sizeRange}</p></div>
          <div><p class="spec-label">Floor area</p><p class="spec-value">${f.totalArea}</p></div>
        </div>
        <div class="panel-features" data-stagger style="--i:7">
          ${f.features.map((ft) => `<div class="feature">${icon(ft.icon)}<span>${ft.text}</span></div>`).join("")}
        </div>
        <div class="panel-plan" data-stagger style="--i:8">
          ${f.plan
            ? `<img src="${f.plan}" alt="${C.panel.planAlt} — ${C.panel.levelWord} ${f.numeral}" loading="lazy" decoding="async">`
            : `<span>${C.panel.planSoon}</span>`}
        </div>
        <button class="panel-cta" type="button" data-enter>
          <span>${C.panel.cta}</span>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h15M13 6l6 6-6 6"/></svg>
        </button>
        <p class="panel-secondary">${C.panel.secondary}</p>
        ${f.placeholder ? `<p class="panel-footnote">${C.panel.indicative}</p>` : ""}
      `;
      el.panelBody.classList.remove("is-swapping");
    };

    if (swapping && el.panelBody.childElementCount) {
      /* cross-fade the contents; never re-animate the shell */
      el.panelBody.classList.add("is-swapping");
      setTimeout(paint, 130);
    } else {
      paint();
    }
  }

  el.panelBody.addEventListener("click", (e) => {
    const cta = e.target.closest("[data-enter]");
    if (cta && state.activeFloor) {
      acknowledgeFloor(state.activeFloor);
      enterFloor(state.activeFloor);
    }
  });
  el.panelBody.addEventListener("pointerenter", () => { state.panelHover = true; clearTimeout(state.leaveTimer); });
  el.panelBody.addEventListener("pointerleave", () => { state.panelHover = false; scheduleClear(); });

  el.panelClose.addEventListener("click", () => {
    state.touchArmed = 0;
    setActiveFloor(null);
  });

  /* mobile drag-to-dismiss on the sheet grip */
  (() => {
    let startY = 0, dy = 0, dragging = false;
    el.panelGrip.addEventListener("pointerdown", (e) => {
      if (!isMobile()) return;
      dragging = true; startY = e.clientY; dy = 0;
      el.panel.classList.add("is-dragging");
      el.panelGrip.setPointerCapture(e.pointerId);
    });
    el.panelGrip.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      dy = Math.max(0, e.clientY - startY);
      el.panel.style.transform = `translateY(${dy}px)`;
    });
    el.panelGrip.addEventListener("pointerup", () => {
      if (!dragging) return;
      dragging = false;
      el.panel.classList.remove("is-dragging");
      el.panel.style.transform = "";
      if (dy > 70) { state.touchArmed = 0; setActiveFloor(null); }
    });
    el.panelGrip.addEventListener("pointercancel", () => {
      dragging = false;
      el.panel.classList.remove("is-dragging");
      el.panel.style.transform = "";
    });
  })();

  /* ═══════════════════════════════════════════════════════════════
     5 · SCENE CROSSFADES (incoming fades over the outgoing frame)
     ═══════════════════════════════════════════════════════════════ */

  function crossfadeTo(scene, ms = 700) {
    const prev = state.currentScene;
    if (prev === scene) return;
    state.currentScene = scene;
    scene.style.transitionDuration = `${ms}ms`;
    scene.classList.add("is-active");
    window.setTimeout(() => {
      if (prev) prev.classList.remove("is-active");
    }, ms);
  }

  /* ═══════════════════════════════════════════════════════════════
     6 · ENTRY SEQUENCE  ·  facade → floor film → séjour

     One film per accessible floor, mapped in floors.config.js. All five
     occupy the same frame, so there is only ever one active clip and no
     second video underneath. The facade stays visible beneath the frame
     until the film presents its first real frame; the dissolve therefore
     reads as the camera continuing its move, not as a player opening.
     ═══════════════════════════════════════════════════════════════ */

  /* ONE presentation frame for the whole journey.
     `layoutStage()` computes the facade frame from the photograph's own
     aspect; the five films and the interior render copy those exact
     inline values. No scene can be re-sized, re-centred or re-fitted at
     a hand-over, so the camera never appears to zoom out or jump. The
     render frames and the film frames share the same aspect within
     0.03 %, so `object-fit: cover` crops less than a pixel. */
  function syncPresentationFrames() {
    const s = el.frame.style;
    [el.media, el.interiorFrame].forEach((node) => {
      if (!node) return;
      node.style.left = s.left;
      node.style.top = s.top;
      node.style.width = s.width;
      node.style.height = s.height;
    });
  }

  /* ── one film per accessible floor ──────────────────────────────
     The sources live in floors.config.js; each <video> is created once
     in the markup and only ever receives its own floor's source. There
     is no shared clip and no second layer underneath. */
  const entryVideoFor = (level) =>
    el.entryVideos.find((v) => v.dataset.level === String(level)) || null;

  function initEntryVideos() {
    el.entryVideos.forEach((v) => {
      const floor = floorByLevel(Number(v.dataset.level));
      if (!floor || !floor.entryVideo) { v.hidden = true; return; }
      const src = entrySourceFor(floor);
      if (src) v.src = src;
      v.addEventListener("ended", onEntryEnded);
      v.addEventListener("error", onEntryError);
    });
  }

  /* The two interior films use the same responsive rule. Sources are
     assigned once at boot and only refreshed when the breakpoint actually
     changes, never while a clip is playing. */
  /* The opening is the only entry into the existing site. The facade is
     already laid out underneath, so arrival is just removing the prologue
     once the real video has ended — no timer, no second image, no jump. */
  const INTRO_IMAGE_ASPECT = 1376 / 768;

  function layoutIntro() {
    if (!el.introFrame) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const fs = el.introFrame.style;
    const cs = el.introContent ? el.introContent.style : null;

    if (isPhonePortrait()) {
      /* The opening lives inside the frame so the desktop markup is
         untouched. On a portrait phone the frame becomes the viewport;
         the sharp artwork keeps its own uncropped 1.79 band so the
         slogan printed in the artwork stays complete, and the overlaid
         copy is measured then seated *under* that band. Nothing can
         cover the baked-in line at any phone width. */
      fs.left = "0px";
      fs.top = "0px";
      fs.transform = "none";
      fs.background = "transparent";
      fs.width = `${w}px`;
      fs.height = `${h}px`;
      const bandH = w / INTRO_IMAGE_ASPECT;
      if (cs) {
        cs.top = "0px";
        cs.bottom = "auto";
        cs.height = "auto";
      }
      const gap = clamp(h * 0.03, 14, 34);
      /* Center the band itself, not the band+copy group: the facade image
         is centred vertically in the viewport, so the band must share that
         exact vertical position for the intro→video→facade hand-off to be
         jump-free. The copy is seated below the band. */
      const bandTop = Math.max(8, (h - bandH) / 2);
      fs.setProperty("--intro-band-left", "0px");
      fs.setProperty("--intro-band-w", `${w}px`);
      fs.setProperty("--intro-band-top", `${bandTop.toFixed(1)}px`);
      fs.setProperty("--intro-band-h", `${bandH.toFixed(1)}px`);
      if (cs) {
        cs.top = `${(bandTop + bandH + gap).toFixed(1)}px`;
        cs.bottom = "auto";
        cs.height = "auto";
      }
      return;
    }

    if (cs) {
      cs.top = "";
      cs.bottom = "";
      cs.height = "";
    }
    fs.left = "";
    fs.top = "";
    fs.transform = "";
    fs.background = "";
    fs.removeProperty("--intro-band-left");
    fs.removeProperty("--intro-band-w");
    fs.removeProperty("--intro-band-top");
    fs.removeProperty("--intro-band-h");
    const dw = Math.min(w, h * INTRO_IMAGE_ASPECT);
    const dh = dw / INTRO_IMAGE_ASPECT;
    fs.width = `${dw}px`;
    fs.height = `${dh}px`;
  }

  function preloadFacade() {
    const img = el.img;
    if (!img) return;
    if (img.complete && img.naturalWidth) {
      img.decode().catch(() => {});
      return;
    }
    img.decode().catch(() => {});
  }

  /* Every exit from the opening converges on finish(): the film's natural
     `ended`, a media error, a rejected play(), a film that cannot become
     playable within READY_MS, or one that stops progressing for STALL_MS.
     The visitor is therefore never left on the opening after the CTA. */
  let introRun = null;

  function startIntro() {
    if (state.introStarted || !el.introVideo) return;
    state.introStarted = true;
    const video = el.introVideo;
    applyIntroSource();
    const run = introRun = { done: false, revealed: false, timers: [], stopWatch: null };
    const alive = () => introRun === run && !run.done && state.stage === "intro";

    const cleanup = () => {
      run.done = true;
      run.timers.forEach(clearTimeout);
      if (run.stopWatch) run.stopWatch();
      video.removeEventListener("canplaythrough", reveal);
      video.removeEventListener("ended", finish);
      video.removeEventListener("error", finish);
      netHairline(false);
    };

    function finish() {
      if (!alive()) return;
      cleanup();
      /* hold the final frame; decode the destination first so there is
         never a blank facade underneath the crossfade */
      video.pause();
      const handoff = () => {
        if (state.stage !== "intro") return;
        el.introScene.classList.add("is-hidden");
        document.body.classList.add("has-arrived");
        state.stage = "exterior";
        window.setTimeout(scheduleBackgroundPrefetch, 900);
        /* keep the final frame visible through the whole dissolve, then
           release the video element once the facade is stable */
        window.setTimeout(() => {
          video.classList.remove("is-visible");
          try { video.currentTime = 0; } catch (_) { /* ignore */ }
          /* on phones / weak links, free the decoder and its buffer; the
             source is re-assigned if the visitor returns to the opening */
          if (lightMedia() && state.stage !== "intro") {
            video.removeAttribute("src");
            try { video.load(); } catch (_) { /* ignore */ }
          }
        }, 720);
      };
      if (el.img && typeof el.img.decode === "function") {
        el.img.decode().then(handoff, handoff);
      } else {
        handoff();
      }
    }

    function reveal() {
      if (!alive() || run.revealed) return;
      run.revealed = true;
      netHairline(false);
      video.classList.add("is-visible");
      el.introScene.classList.add("is-descending");
      const play = video.play();
      if (play && typeof play.catch === "function") play.catch(finish);
      run.stopWatch = watchPlayback(video, { onWaiting: netHairline, onStall: finish });
      /* absolute backstop for a decoder that never reports `ended` */
      const dur = isFinite(video.duration) && video.duration > 0 ? video.duration : 2;
      run.timers.push(setTimeout(finish, dur * 3000 + 8000));
    }

    video.addEventListener("ended", finish);
    video.addEventListener("error", finish);
    /* readyState 4: enough data to play the short descent without a stall;
       it is preloaded from page load, so this is normally immediate */
    if (video.readyState >= 4) {
      reveal();
    } else {
      video.addEventListener("canplaythrough", reveal);
      /* never reload an already buffering clip (that aborts play()) */
      if (video.networkState === 0 || video.networkState === 3) video.load();
      run.timers.push(setTimeout(() => { if (alive() && !run.revealed) netHairline(true); }, 500));
      run.timers.push(setTimeout(() => {
        if (!alive() || run.revealed) return;
        /* playable but not fully buffered: start anyway, the stall
           watchdog still protects it; nothing playable: skip the film */
        if (video.readyState >= 3) reveal();
        else finish();
      }, READY_MS));
    }
  }

  function returnToIntro() {
    if (!el.introScene || state.stage === "intro") return;
    /* reuse the existing exit path so every film, render and control is
       reset exactly as before; then place the prologue back on top */
    exitToExterior();
    const video = el.introVideo;
    video.pause();
    try { video.currentTime = 0; } catch (_) { /* not seekable yet */ }
    video.classList.remove("is-visible");
    el.introScene.classList.remove("is-descending", "is-hidden");
    state.introStarted = false;
    state.stage = "intro";
    /* the opening gets the connection back */
    prefetch.list.length = 0;
    applyIntroSource();
  }

  function applyIntroSource() {
    const v = el.introVideo;
    if (!v) return;
    /* never swap the source under a running opening (resize / rotation) */
    if (state.stage === "intro" && state.introStarted && introRun && !introRun.done) return;
    const pair = { desktop: v.dataset.desktop, mobile: v.dataset.mobile };
    const src = sourceFor(pair);
    if (!src) return;
    if (v.getAttribute("src") !== src) {
      v.src = src;
      try { v.load(); } catch (_) { /* ignore */ }
    }
  }

  function applyRoomSources() {
    el.roomVideos.forEach((v) => {
      const pair = I.films && I.films[v.id];
      if (!pair) return;
      const src = sourceFor(pair);
      if (!src || !v.paused || v.getAttribute("src") === src) return;
      v.src = src;
    });
  }

  function refreshVideoSources() {
    const light = lightMedia();
    if (light === state.lightSource) return;
    state.lightSource = light;
    state.primedVideos.clear();
    prefetch.list.length = 0;
    el.entryVideos.forEach((v) => {
      if (!v.paused) return;
      const floor = floorByLevel(Number(v.dataset.level));
      if (!floor || !floor.entryVideo) return;
      const src = entrySourceFor(floor);
      if (src && v.getAttribute("src") !== src) {
        /* park it again: the new encode is fetched on intent / prefetch */
        v.preload = "none";
        v.src = src;
      }
    });
    applyRoomSources();
    if (state.stage === "exterior" && !state.entering) scheduleBackgroundPrefetch();
  }

  const entrySourceFor = (floor) =>
    sourceFor({ desktop: floor.entryVideo, mobile: floor.entryVideoMobile });

  /* a film whose download was cancelled has no src until it is needed */
  function ensureEntrySource(v) {
    if (v.getAttribute("src")) return;
    const floor = floorByLevel(Number(v.dataset.level));
    const src = floor && floor.entryVideo ? entrySourceFor(floor) : "";
    if (src) v.src = src;
  }

  /* On a lite link only one floor film may download at a time: cancel any
     other unfinished entry download so the chosen one gets the bandwidth. */
  function abortEntryLoads(except) {
    el.entryVideos.forEach((o) => {
      if (o === except || !o.getAttribute("src")) return;
      if (o.readyState >= 4) return;            // already playable: keep it
      if (!state.primedVideos.has(o) && o.networkState !== 2) return;
      o.pause();
      o.removeAttribute("src");
      o.preload = "none";
      try { o.load(); } catch (_) { /* ignore */ }
      state.primedVideos.delete(o);
    });
  }

  /* Hover / focus / first touch already resolves to setActiveFloor, so
     the exact film a visitor is considering starts downloading early.
     Resolves once that film can play through (or gives up). */
  function primeEntryVideo(level) {
    const v = entryVideoFor(Number(level));
    const floor = floorByLevel(Number(level));
    if (!v || !floor || !floor.entryVideo) return Promise.resolve(false);
    if (liteSession) abortEntryLoads(v);
    ensureEntrySource(v);
    if (!state.primedVideos.has(v)) {
      state.primedVideos.add(v);
      startLoading(v);
    }
    return whenBuffered(v, 20000);
  }

  /* Fast connections only: once the facade is interactive, bring the five
     floor films and then the interior to a playable state ONE AT A TIME,
     so the facade and any film the visitor picks are never starved. Lite
     connections fetch strictly on intent. */
  function scheduleBackgroundPrefetch() {
    if (!canPrefetch() || state.stage !== "exterior") return;
    prefetch.list.length = 0;
    el.entryVideos.forEach((v) => {
      queuePrefetch(() => {
        if (state.stage !== "exterior" || state.entering) return null;
        return primeEntryVideo(v.dataset.level);
      });
    });
    queuePrefetch(() => {
      if (state.stage === "exterior" && !state.entering) preloadInterior();
    });
  }

  const currentEntryVideo = () => state.entryVideo;

  function enterFloor(level) {
    if (state.stage !== "exterior" || state.entering) return;
    const floor = floorByLevel(level);
    if (!floor) return;

    state.entering = true;
    state.floor = floor;
    state.touchArmed = 0;
    /* the chosen film outranks any queued background download */
    prefetch.list.length = 0;

    /* Choose this floor's clip before the frame is laid out. Every other
       film is parked at frame 0, so two camera moves can never overlap. */
    const v = entryVideoFor(level);
    state.entryVideo = floor.entryVideo && v ? v : null;
    el.entryVideos.forEach((other) => {
      other.classList.toggle("is-selected", other === state.entryVideo);
      if (other === state.entryVideo) return;
      other.pause();
      try { other.currentTime = 0; } catch (_) { /* not seekable yet */ }
    });

    /* pointer hover / the first touch has already selected this floor */
    if (state.activeFloor !== level) setActiveFloor(level);
    closePanel();
    el.dim.classList.add("is-entry");
    el.exterior.classList.add("is-entering");
    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();

    syncPresentationFrames();
    /* A level without a supplied film keeps the existing hand-over until
       its own clip arrives — no shared video is ever substituted. */
    if (state.entryVideo) startEntryVideo(state.entryVideo);
    else finishIntoInterior();
  }

  function startEntryVideo(v) {
    if (state.stage !== "exterior") return;
    if (reduced()) {
      /* Reduced motion skips the film and dissolves straight into the
         séjour render; the facade photograph stays underneath. */
      finishIntoInterior();
      return;
    }

    if (liteSession) abortEntryLoads(v);
    ensureEntrySource(v);
    /* the séjour preview (small) is what the film hands over to */
    warmRoom("living");
    v.playbackRate = 1;                 // never speed up the camera move
    if (v.readyState >= 1) {
      try { v.currentTime = 0; } catch (_) { /* not seekable yet */ }
    }
    const stillEntering = () => state.stage === "exterior" && state.entryVideo === v && state.entering;

    let shown = false;
    const show = () => {
      if (shown) return;
      shown = true;
      if (state.stage !== "exterior" || state.entryVideo !== v) return;
      /* Playback is already running; only the crossfade waits for the floor
         acknowledgement pulse, so no first frame is delayed or skipped. */
      const until = state.facadePulseUntil || 0;
      const wait = Math.max(0, until - performance.now());
      if (wait > 0) {
        state.facadeRevealTimer = setTimeout(() => {
          if (state.stage !== "exterior" || state.entryVideo !== v) return;
          revealVideo();
        }, wait);
      } else {
        revealVideo();
      }
    };

    /* play() is requested inside the click task (autoplay policy), but
       the scene stays hidden until a real frame has been presented. */
    const begin = () => {
      if (shown || !stillEntering()) return;
      const started = v.play();
      if (started && started.catch) started.catch(() => { if (state.entryVideo === v) fallbackToInterior(); });
      preloadInterior();
      watchFirstFrame();
      /* replaces a fixed cold-network timer: the film may take as long as
         it needs while it progresses; no progress for STALL_MS (before or
         after the reveal) continues the visit without it */
      stopEntryWatch();
      state.entryStopWatch = watchPlayback(v, {
        onWaiting: netHairline,
        onStall: () => { if (state.entryVideo === v) fallbackToInterior(); }
      });
    };

    const watchFirstFrame = () => {
      let fired = false;
      const go = () => {
        if (fired) return;
        fired = true;
        afterFrame(show);
      };
      if (v.requestVideoFrameCallback) {
        v.requestVideoFrameCallback(go);
        /* occluded tabs present no frames at all; only use the timer once
           pixels actually exist, never to reveal an empty video */
        const backstop = () => {
          if (fired || shown || state.entryVideo !== v || state.stage !== "exterior") return;
          if (v.readyState >= 2) go();
          else setTimeout(backstop, 100);
        };
        setTimeout(backstop, 300);
      } else if (v.readyState >= 2) {
        go();
      } else {
        v.addEventListener("loadeddata", go, { once: true });
        v.addEventListener("canplay", go, { once: true });
      }
    };

    /* Normal link: play inside the click task (autoplay policy, iOS Low
       Power Mode). Lite link: buffer first, so the camera move runs
       smoothly instead of stuttering; the facade stays on screen with the
       loading hairline meanwhile. Muted inline films may start outside a
       gesture; if a browser refuses, play() rejects and the visit
       continues into the séjour. */
    if (liteSession && v.readyState < 4) {
      startLoading(v);
      clearTimeout(state.entryNetTimer);
      state.entryNetTimer = setTimeout(() => { if (stillEntering()) netHairline(true); }, 400);
      whenBuffered(v, LITE_BUFFER_MS).then((ok) => {
        clearTimeout(state.entryNetTimer);
        if (!stillEntering()) return;
        netHairline(false);
        if (ok || v.readyState >= 3) begin();
        else fallbackToInterior();
      });
    } else {
      begin();
    }
  }

  function stopEntryWatch() {
    if (state.entryStopWatch) state.entryStopWatch();
    state.entryStopWatch = null;
    clearTimeout(state.entryNetTimer);
    netHairline(false);
  }

  function revealVideo() {
    if (state.stage !== "exterior") return;
    clearTimeout(state.facadeRevealTimer);
    state.facadeRevealTimer = 0;
    releaseFloorAcknowledgement();
    el.exterior.classList.add("is-video-playing");
    state.stage = "video";
    crossfadeTo(el.sceneVideo, reduced() ? 250 : 650);

    /* absolute safety net for a decoder that never reports `ended`; a
       stalled network is handled sooner by the progress watchdog, so a
       slow-but-progressing film is allowed to finish */
    const v = currentEntryVideo();
    const dur = v && isFinite(v.duration) && v.duration > 0 ? v.duration : 5;
    clearTimeout(state.entryWatchdog);
    state.entryWatchdog = setTimeout(() => {
      if (state.stage === "video") fallbackToInterior();
    }, dur * 3000 + 4000);
  }

  const onEntryEnded = (e) => {
    if (state.entryVideo !== e.target) return;
    if (state.stage === "video") {
      finishIntoInterior();
      return;
    }
    /* A throttled/occluded tab can present no frame callback at all. If
       the film nevertheless reached its real end, do not leave the
       visitor stranded on the facade: reveal in the same tick, then
       hand over. The interior is still never shown before `ended`. */
    if (state.entering && state.stage === "exterior") {
      revealVideo();
      finishIntoInterior();
    }
  };
  const onEntryError = (e) => {
    if ((state.stage === "video" || state.entering) && state.entryVideo === e.target) {
      fallbackToInterior();
    }
  };

  function fallbackToInterior() {
    if (state.stage === "interior") return;
    if (state.stage === "exterior" && !state.entering) return;
    if (state.entryVideo) state.entryVideo.pause();
    finishIntoInterior();
  }

  /* ═══════════════════════════════════════════════════════════════
     7 · INTERIOR RENDERS · one shared apartment for every floor
     ═══════════════════════════════════════════════════════════════ */

  const rooms = I.rooms;
  const roomIds = Object.keys(rooms);
  const roomImg = (id) => el.roomImgs.find((i) => i.dataset.room === id);
  const roomVideo = (id) => document.getElementById(id);
  const hotspotItems = [];
  const roomReady = new Map();

  function showHairline(on) {
    el.hairline.classList.toggle("is-on", on);
  }

  /* ── image readiness ───────────────────────────────────────────
     Resolves once the full-resolution render is decoded, or after a
     failure. A failure is deliberately not fatal: the small WebP
     preview is already painted underneath, so the visit can go on. */
  function prepareRoomImage(id) {
    if (roomReady.has(id)) return roomReady.get(id);
    const img = roomImg(id);
    const src = rooms[id] && rooms[id].image;
    const promise = new Promise((resolve) => {
      if (!img || !src) { resolve(false); return; }
      let settled = false;
      const settle = (ok) => {
        if (settled) return;
        settled = true;
        resolve(ok);
      };
      /* the render fades in whenever it arrives — even after the wait
         below has given up and the visit has moved on over the preview */
      const show = () => {
        const mark = () => { img.classList.add("is-loaded"); settle(true); };
        if (img.decode) img.decode().then(mark, mark);
        else mark();
      };
      img.addEventListener("load", show, { once: true });
      img.addEventListener("error", () => {
        /* forget the failure so the next request retries the file */
        img.dataset.failed = "1";
        roomReady.delete(id);
        settle(false);
      }, { once: true });
      /* a stalled request must not hold a film's last frame forever */
      setTimeout(() => settle(false), 12000);
      if (!img.getAttribute("src") || img.dataset.failed) {
        delete img.dataset.failed;
        img.src = src;
      } else if (img.complete && img.naturalWidth) {
        show();
      }
    });
    roomReady.set(id, promise);
    return promise;
  }

  /* Paint a room's small WebP preview (the layer background); with
     `full`, also request its full-resolution render. */
  const previewReady = new Map();
  function warmRoom(id, full = false) {
    const layer = el.roomLayers.find((l) => l.dataset.room === id);
    const room = rooms[id];
    if (room && room.preview && !previewReady.has(id)) {
      /* fetch explicitly: Chromium defers CSS backgrounds inside a hidden
         scene until it is shown, which would be too late for a hand-over */
      previewReady.set(id, new Promise((resolve) => {
        const pre = new Image();
        pre.decoding = "async";
        pre.onload = () => resolve(true);
        pre.onerror = () => { previewReady.delete(id); resolve(false); };
        pre.src = room.preview;
      }));
      if (layer) layer.style.setProperty("--preview", `url("${room.preview}")`);
    }
    if (full) prepareRoomImage(id);
    return previewReady.get(id) || Promise.resolve(false);
  }

  /* resolves when the room shows something real: its full render or, at
     least, its preview — capped so a frozen frame never lingers */
  const onlySuccess = (p) => p.then((ok) => (ok ? true : new Promise(() => {})));
  const roomShowable = (id, capMs) =>
    Promise.race([onlySuccess(prepareRoomImage(id)), onlySuccess(warmRoom(id)), delay(capMs)]);

  /* Called when a floor film starts (or from the fast-link idle queue):
     the séjour first, then each room and film in visiting order, one
     download at a time. */
  function preloadInterior() {
    if (state.prewarmed) return;
    state.prewarmed = true;
    warmRoom("living", true);
    const film = (id) => () => {
      const v = roomVideo(id);
      if (!v) return null;
      startLoading(v);
      return whenBuffered(v, 20000);
    };
    queuePrefetch(film("video-living-kitchen"));
    queuePrefetch(() => { warmRoom("kitchen", true); return prepareRoomImage("kitchen"); });
    queuePrefetch(film("video-kitchen-bathroom"));
    queuePrefetch(() => { warmRoom("bathroom", true); return prepareRoomImage("bathroom"); });
  }

  /* ── hotspots ──────────────────────────────────────────────────
     One SVG group per area, built from the config's image-relative
     polygon. The hit path is transparent; hover reveals the wash,
     the outline and the shimmer. */
  function polygonD(points) {
    return points.map((p, i) => `${i ? "L" : "M"}${p[0]} ${p[1]}`).join("") + "Z";
  }

  function buildHotspots() {
    const frag = document.createDocumentFragment();
    Object.entries(I.hotspots).forEach(([roomId, list]) => {
      list.forEach((hs) => {
        const g = document.createElementNS(svgNS, "g");
        g.setAttribute("class", "hotspot");
        g.dataset.room = roomId;
        g.dataset.hotspot = hs.id;
        g.setAttribute("role", "button");
        g.setAttribute("tabindex", "0");
        g.setAttribute("aria-label", hs.aria || `Explorer ${hs.room}`);

        const d = polygonD(hs.polygon);
        ["hotspot-halo", "hotspot-fill", "hotspot-line", "hotspot-shimmer"].forEach((cls) => {
          const p = document.createElementNS(svgNS, "path");
          p.setAttribute("class", cls);
          p.setAttribute("d", d);
          p.setAttribute("aria-hidden", "true");
          g.appendChild(p);
        });

        const label = document.createElement("div");
        label.className = "hotspot-label";
        label.dataset.room = roomId;
        label.dataset.hotspot = hs.id;
        label.style.left = `${hs.label[0]}%`;
        label.style.top = `${hs.label[1]}%`;
        label.innerHTML =
          `<span class="hotspot-label-room">${hs.room}</span>` +
          `<span class="hotspot-label-cta">${hs.cta}</span>`;

        const pulse = document.createElement("span");
        pulse.className = "hotspot-pulse";
        pulse.dataset.room = roomId;
        pulse.dataset.hotspot = hs.id;
        pulse.style.left = `${hs.anchor[0]}%`;
        pulse.style.top = `${hs.anchor[1]}%`;

        /* Click feedback is a one-shot acknowledgement on the traced
           polygon. It never becomes a selected state: it starts in the
           click task, restarts cleanly on repeat input, and is released
           by the film's first presented frame (or a short backstop). */
        const item = {
          hs, roomId, g, label, pulse,
          clickTimer: 0,
          acknowledging: false,
          pulseUntil: 0,
          hover(on) {
            if (on) {
              g.classList.add("is-hovered");
              label.classList.add("is-visible");
              pulse.classList.add("is-hovered");
              el.hudHint.classList.add("is-hidden");
            } else {
              g.classList.remove("is-hovered");
              label.classList.remove("is-visible");
              pulse.classList.remove("is-hovered");
            }
          },
          acknowledge() {
            clearTimeout(this.clickTimer);
            g.classList.remove("is-acknowledging");
            /* force a style flush so a rapid second click restarts the
               same animation instead of stacking a second one */
            void g.getBoundingClientRect();
            this.acknowledging = true;
            this.pulseUntil = performance.now() + CLICK_PULSE_MS;
            g.classList.add("is-acknowledging");
            this.clickTimer = setTimeout(() => this.releaseAcknowledge(), CLICK_PULSE_MS);
          },
          releaseAcknowledge() {
            clearTimeout(this.clickTimer);
            this.clickTimer = 0;
            this.pulseUntil = 0;
            if (!this.acknowledging) return;
            this.acknowledging = false;
            g.classList.remove("is-acknowledging");
          }
        };

        let touchTimer = 0;
        let lastPointer = "mouse";

        g.addEventListener("pointerenter", (e) => {
          if (e.pointerType !== "touch" && finePointer()) item.hover(true);
        });
        g.addEventListener("pointerleave", () => item.hover(false));
        g.addEventListener("focus", () => item.hover(true));
        g.addEventListener("blur", () => item.hover(false));
        g.addEventListener("pointerdown", (e) => {
          lastPointer = e.pointerType;
          if (e.pointerType === "touch") item.hover(true);
        });
        g.addEventListener("keydown", (e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (state.transitioning) return;
            item.acknowledge();
            travelToRoom(hs.to, item);
          }
        });
        g.addEventListener("click", (e) => {
          e.preventDefault();
          e.stopPropagation();
          if (state.transitioning) return;
          item.acknowledge();
          travelToRoom(hs.to, item);
        });

        hotspotItems.push(item);
        frag.appendChild(g);
        el.hotspotLabels.append(label, pulse);
      });
    });
    el.hotspotSvg.appendChild(frag);
  }

  function clearHover() {
    hotspotItems.forEach((item) => item.hover(false));
  }

  function lockHotspots(on) {
    el.sceneInterior.classList.toggle("is-transitioning", on);
    if (on) clearHover();
  }

  /* ── room state ──────────────────────────────────────────────── */
  function updateRoomRail(id) {
    if (!el.roomRail) return;
    [...el.roomRail.children].forEach((s) => {
      s.classList.toggle("is-on", s.dataset.room === id);
    });
  }

  function syncBackButton() {
    if (!el.back) return;
    const deck = C.interior.back || {};
    const cfg = deck[state.room] || { label: "Retour", aria: "Revenir en arrière" };
    el.backLabel.textContent = cfg.label;
    el.back.setAttribute("aria-label", cfg.aria);
    el.back.title = cfg.aria;
    el.back.disabled = state.stage !== "interior" || state.transitioning;
  }

  function updateRoomLabel(id) {
    const label = rooms[id] ? rooms[id].label : "";
    updateRoomRail(id);
    syncBackButton();
    if (state.labelId === id && el.roomName.textContent === label) return;
    state.labelId = id;
    el.roomName.classList.add("is-swapping");
    setTimeout(() => {
      el.roomName.textContent = label;
      el.roomName.classList.remove("is-swapping");
    }, 140);
  }

  function updateHint() {
    const hints = (C.interior.hints || {})[state.room];
    if (!hints) return;
    el.hudHint.textContent = finePointer() ? hints.pointer : hints.touch;
    el.hudHint.classList.remove("is-hidden");
  }

  function setRoom(id, opts = {}) {
    const room = rooms[id];
    if (!room) return;
    state.room = id;
    if (opts.instant) {
      /* commit the swap with no cross-fade: used when the room film's
         last frame is already covering the frame, so the destination
         must be fully in place before the film fades away */
      el.roomLayers.forEach((layer) => { layer.style.transition = "none"; });
      void el.interiorFrame.offsetWidth;
    }
    el.roomLayers.forEach((layer) => {
      layer.classList.toggle("is-current", layer.dataset.room === id);
    });
    if (opts.instant) {
      requestAnimationFrame(() => {
        el.roomLayers.forEach((layer) => { layer.style.transition = ""; });
      });
    }
    /* the letterbox fill is blurred by 48 px: the small preview is
       indistinguishable from the full render there and costs nothing.
       Nothing is fetched while the opening still owns the connection. */
    if (state.stage !== "intro") {
      warmRoom(id);
      el.interiorBackdrop.style.backgroundImage = `url("${room.preview || room.image}")`;
    }
    hotspotItems.forEach((item) => {
      const current = item.roomId === id;
      item.g.classList.toggle("is-current", current);
      item.label.classList.toggle("is-current", current);
      item.pulse.classList.toggle("is-current", current);
      if (!current) item.hover(false);
    });
    updateRoomLabel(id);
    if (!opts.silent) updateHint();
  }

  function applyInteriorCopy() {
    const level = state.floor ? state.floor.numeral : "03";
    el.roomLevel.textContent = `${C.interior.levelWord} ${level} · ${C.interior.levelSuffix}`;
    el.exit.querySelector("span").textContent = C.interior.exit;
    el.fullscreen.setAttribute("aria-label", C.interior.fullscreen);
    updateRoomRail(state.room);
    updateHint();
    syncBackButton();
  }

  /* ═══════════════════════════════════════════════════════════════
     8 · ENTRY HAND-OVER · film's last frame → séjour render
     ═══════════════════════════════════════════════════════════════ */

  let arrivalToken = 0;

  function finishIntoInterior() {
    clearTimeout(state.entryWatchdog);
    stopEntryWatch();
    clearTimeout(state.facadeRevealTimer);
    state.facadeRevealTimer = 0;
    releaseFloorAcknowledgement();
    el.exterior.classList.remove("is-video-playing");
    const token = ++arrivalToken;
    state.stage = "interior";
    state.entering = false;
    state.started = true;
    state.transitioning = true;
    state.room = "living";
    lockHotspots(true);
    setRoom("living", { silent: true });
    applyInteriorCopy();

    const reveal = () => {
      if (state.stage !== "interior" || token !== arrivalToken) return;
      /* the interior fades in over the frozen film; its séjour layer is
         already visible, so this is a dissolve, never a cut to black */
      crossfadeTo(el.sceneInterior, reduced() ? 300 : 750);
      const unlock = reduced() ? 340 : 840;
      setTimeout(() => {
        if (state.stage !== "interior" || token !== arrivalToken) return;
        state.transitioning = false;
        lockHotspots(false);
        syncBackButton();
        updateHint();
      }, unlock);
    };

    /* the 636 KB preview was requested when the film started; hand over as
       soon as the full render or that preview is decoded, holding the
       film's last frame at most 4 s on a very slow link */
    roomShowable("living", 4000).then(reveal, reveal);

    setTimeout(() => {
      el.exterior.classList.remove("is-entering");
      el.dim.classList.remove("is-entry");
    }, 900);
  }

  /* ═══════════════════════════════════════════════════════════════
     9 · ROOM TRANSITIONS · image → film → image

        click        lock every hotspot
        first frame  fade the film in over the current render
        ended        set the destination render underneath, fade the
                     film out, then unlock once the render is shown
        error        the same ending without the film: never a blank
     ═══════════════════════════════════════════════════════════════ */

  function travelToRoom(to, source = null) {
    if (state.stage !== "interior" || state.transitioning || to === state.room) return;
    const edge = (I.hotspots[state.room] || []).find((h) => h.to === to);
    if (!edge) return;

    const token = ++state.travelToken;
    const acknowledging = source || null;
    state.transitioning = true;
    lockHotspots(true);
    syncBackButton();

    const v = edge.video ? roomVideo(edge.video) : null;
    let settled = false;
    let watchdog = 0;
    let frameTimer = 0;
    let revealTimer = 0;
    let firstFrameTimer = 0;
    let stopWatch = null;
    let presented = false;
    let filmShown = false;

    const onEnded = () => finish(true);
    const onError = () => finish(false);

    const cleanup = () => {
      clearTimeout(watchdog);
      clearTimeout(frameTimer);
      clearTimeout(revealTimer);
      clearTimeout(firstFrameTimer);
      if (stopWatch) stopWatch();
      if (v) {
        v.onended = null;
        v.onerror = null;
      }
      if (acknowledging) acknowledging.releaseAcknowledge();
    };

    const finish = (ok) => {
      if (settled || token !== state.travelToken) return;
      settled = true;
      cleanup();
      showHairline(false);
      /* freeze the last frame in place while the destination render
         is decoded; the layer stays opaque until that is done */
      if (v) v.pause();

      const reveal = () => {
        if (token !== state.travelToken) return;
        /* film on screen: the destination becomes current UNDER it, with
           no cross-fade, so the film fades to an identical frame. Film
           never shown (failed / too slow): a normal dissolve, never a
           hard cut between two renders. */
        setRoom(to, { silent: true, instant: filmShown });
        el.videoLayer.classList.remove("is-visible");
        setTimeout(() => {
          if (token !== state.travelToken) return;
          el.videoLayer.classList.remove("is-active");
          if (v) {
            v.pause();
            v.classList.remove("is-playing");
            try { v.currentTime = 0; } catch (_) { /* not seekable */ }
          }
          state.transitioning = false;
          lockHotspots(false);
          el.sceneInterior.classList.remove("is-video-playing");
          syncBackButton();
          updateHint();
        }, reduced() ? 80 : 650);
      };

      /* normally cached; the preview covers a cold decode, and a failed
         file still resolves so the visit never stops on a blank frame.
         Waiting is capped: a frozen last frame must not linger. */
      roomShowable(to, 4000).then(reveal, reveal);
    };

    if (!v || !v.getAttribute("src")) { finish(false); return; }

    el.roomVideos.forEach((other) => {
      if (other === v) return;
      other.pause();
      other.classList.remove("is-playing");
    });

    v.pause();
    try { v.currentTime = 0; } catch (_) { /* not seekable yet */ }
    v.muted = true;
    v.playbackRate = 1;
    v.classList.add("is-playing");
    el.videoLayer.classList.add("is-active");
    showHairline(false);

    /* a fresh pair of handlers per journey, so no stale `ended` can
       ever fire into a later transition */
    v.onended = onEnded;
    v.onerror = onError;

    /* The film is already playing here; only its visual reveal waits for
       the short click acknowledgement. This keeps the pulse visible even
       when a cached first frame is ready instantly, without delaying
       playback, decode or the film's own timeline. */
    const revealFilm = () => {
      if (token !== state.travelToken || settled) return;
      filmShown = true;
      /* the film is now the only visible layer: remove every trace of
         the click acknowledgement before it appears */
      if (acknowledging) acknowledging.releaseAcknowledge();
      el.sceneInterior.classList.add("is-video-playing");
      el.videoLayer.classList.add("is-visible");
    };
    const present = () => {
      if (presented || settled || token !== state.travelToken) return;
      presented = true;
      clearTimeout(frameTimer);
      clearTimeout(firstFrameTimer);
      showHairline(false);
      afterFrame(() => {
        if (token !== state.travelToken) return;
        const wait = acknowledging ? acknowledging.pulseUntil - performance.now() : 0;
        if (wait > 0) revealTimer = setTimeout(revealFilm, wait);
        else revealFilm();
      });
    };
    const waitForFrame = () => {
      if (v.requestVideoFrameCallback) {
        v.requestVideoFrameCallback(present);
        const backstop = () => {
          if (presented || token !== state.travelToken) return;
          if (v.readyState >= 2) present();
          else setTimeout(backstop, 100);
        };
        setTimeout(backstop, 260);
      } else if (v.readyState >= 2) {
        present();
      } else {
        v.addEventListener("loadeddata", present, { once: true });
        v.addEventListener("canplay", present, { once: true });
      }
    };

    /* a cold network shows the progress hairline instead of a frozen
       click; it disappears the moment a frame arrives */
    frameTimer = setTimeout(() => {
      if (!presented && token === state.travelToken) showHairline(true);
    }, 700);

    const startFilm = () => {
      if (settled || token !== state.travelToken) return;
      const played = v.play();
      if (played && played.catch) played.catch(() => finish(false));

      /* absolute backstop for a decoder that never reports `ended` */
      const dur = isFinite(v.duration) && v.duration > 0 ? v.duration : 8;
      watchdog = setTimeout(() => finish(false), dur * 3000 + 6000);
      /* a film that never presents a frame continues without it */
      firstFrameTimer = setTimeout(() => { if (!presented) finish(false); }, READY_MS);
      /* a film that stops progressing mid-way continues without it */
      stopWatch = watchPlayback(v, {
        onWaiting: (on) => { if (presented) showHairline(on); },
        onStall: () => finish(false)
      });

      waitForFrame();
    };

    /* lite link: buffer before playing so the walk-through is smooth; the
       current render and the hairline stay on screen meanwhile */
    if (liteSession && v.readyState < 4) {
      startLoading(v);
      whenBuffered(v, LITE_BUFFER_MS).then((ok) => {
        if (settled || token !== state.travelToken) return;
        if (ok || v.readyState >= 3) startFilm();
        else finish(false);
      });
    } else {
      startLoading(v);
      startFilm();
    }
  }

  /* ── back through the same rooms, with a quiet dissolve ──────── */
  function goBack() {
    if (state.stage !== "interior" || state.transitioning) return;
    if (state.room === "living") { exitToExterior(); return; }
    const prev = state.room === "bathroom" ? "kitchen" : "living";
    const token = ++state.travelToken;
    state.transitioning = true;
    lockHotspots(true);
    syncBackButton();
    /* normally cached (the visitor came through it); capped so a failed
       render can never hold the back step */
    roomShowable(prev, 4000).then(() => {
      if (token !== state.travelToken) return;
      setRoom(prev, { silent: true });
      setTimeout(() => {
        if (token !== state.travelToken) return;
        state.transitioning = false;
        lockHotspots(false);
        syncBackButton();
        updateHint();
      }, reduced() ? 120 : 720);
    });
  }

  /* ═══════════════════════════════════════════════════════════════
     10 · INTERIOR CONTROLS
     ═══════════════════════════════════════════════════════════════ */

  el.fullscreen.addEventListener("click", toggleFullscreen);
  el.exit.addEventListener("click", returnToIntro);

  if (el.back) {
    el.back.addEventListener("click", goBack);
    syncBackButton();
  }

  const fsElement = () => document.fullscreenElement || document.webkitFullscreenElement;

  function toggleFullscreen() {
    if (fsElement()) {
      (document.exitFullscreen || document.webkitExitFullscreen).call(document);
      return;
    }
    const request = el.sceneInterior.requestFullscreen || el.sceneInterior.webkitRequestFullscreen;
    if (request) request.call(el.sceneInterior);
    else el.sceneInterior.classList.add("is-css-fullscreen");
  }
  ["fullscreenchange", "webkitfullscreenchange"].forEach((evt) => {
    document.addEventListener(evt, () => {
      el.fullscreen.setAttribute("aria-label", fsElement() ? "Quitter le plein écran" : C.interior.fullscreen);
    });
  });

  function exitToExterior() {
    if (state.stage === "exterior") return;
    state.travelToken++;
    if (fsElement()) (document.exitFullscreen || document.webkitExitFullscreen).call(document);

    state.stage = "exterior";
    state.entering = false;
    state.transitioning = false;
    clearTimeout(state.entryWatchdog);
    stopEntryWatch();
    clearTimeout(state.facadeRevealTimer);
    state.facadeRevealTimer = 0;
    releaseFloorAcknowledgement();
    el.exterior.classList.remove("is-video-playing");
    /* invalidate the pending hand-over input release */
    arrivalToken++;

    el.roomVideos.forEach((v) => {
      v.onended = null;
      v.onerror = null;
      v.pause();
      v.classList.remove("is-playing");
      try { v.currentTime = 0; } catch (_) { /* not seekable yet */ }
    });
    el.videoLayer.classList.remove("is-active", "is-visible");
    state.room = "living";
    setRoom("living", { silent: true });
    syncBackButton();

    el.entryVideos.forEach((v) => {
      v.classList.remove("is-selected");
      v.pause();
      v.playbackRate = 1;
      try { v.currentTime = 0; } catch (_) { /* not seekable yet */ }
    });
    state.entryVideo = null;
    syncPresentationFrames();
    el.hudHint.classList.remove("is-hidden");
    showHairline(false);

    /* reverse the facade zoom while the interior fades away */
    el.exterior.classList.remove("is-entering");
    el.frame.classList.add("is-zoomed");
    el.frame.style.setProperty("--entry-dur", "700ms");
    el.frame.style.transform = "";
    setTimeout(() => {
      el.frame.classList.remove("is-zoomed");
      el.frame.style.transformOrigin = "";
    }, 760);

    crossfadeTo(el.exterior, reduced() ? 300 : 700);
    el.dim.classList.remove("is-entry");

    /* keep the chosen floor briefly, then release it */
    const keep = state.activeFloor;
    setTimeout(() => {
      if (state.stage === "exterior" && state.activeFloor === keep) setActiveFloor(null);
    }, 1600);
  }

  /* ═══════════════════════════════════════════════════════════════
     11 · KEYBOARD
     ═══════════════════════════════════════════════════════════════ */

  document.addEventListener("keydown", (e) => {
    if (e.key !== "Escape") return;
    if (state.stage === "interior" && !fsElement()) { exitToExterior(); return; }
    if (state.stage === "exterior" && el.panel.classList.contains("is-open")) {
      setActiveFloor(null);
    }
  });

  /* ═══════════════════════════════════════════════════════════════
     12 · DEBUG MODES  (stripped when PROD is true)
     ═══════════════════════════════════════════════════════════════ */

  function initDebug() {
    const params = new URLSearchParams(location.search);
    const mode = params.get("debug");

    if (mode === "floors") {
      el.exterior.classList.add("is-debug-floors");
      const ns = "http://www.w3.org/2000/svg";
      F.floors.forEach((f) => {
        const p = document.createElementNS(ns, "path");
        p.setAttribute("d", f.d);
        el.debugFloors.appendChild(p);
        const t = document.createElementNS(ns, "text");
        t.setAttribute("x", (f.focus ? f.focus[0] : f.centroid[0]) - 14);
        t.setAttribute("y", (f.focus ? f.focus[1] : f.centroid[1]) + 5);
        t.textContent = `${f.level}`;
        el.debugFloors.appendChild(t);
      });
      const porch = document.createElementNS(ns, "path");
      porch.setAttribute("d", F.lobby.d);
      el.debugFloors.appendChild(porch);
      const info = document.createElementNS(ns, "text");
      info.setAttribute("x", 660);
      info.setAttribute("y", 1330);
      info.textContent = "slabs L1–L6 · 2576×1438";
      el.debugFloors.appendChild(info);
    }

    if (mode === "hotspots") {
      el.sceneInterior.classList.add("is-debug");
      el.debugPanel.hidden = false;
      el.debugPanel.textContent =
        "debug=hotspots\npolygons and labels are shown at rest";
    }
  }

  /* ═══════════════════════════════════════════════════════════════
     13 · BOOT
     ═══════════════════════════════════════════════════════════════ */

  function paintCopy() {
    el.eyebrow.textContent = C.exterior.eyebrow;
    el.project.textContent = C.exterior.project;
    el.intro.textContent = C.exterior.intro;
    el.hint.textContent = finePointer() ? C.exterior.hint : C.exterior.hintTouch;
    el.panelClose.setAttribute("aria-label", C.panel.close);
  }

  function watchImage() {
    const show = () => el.img.classList.add("is-loaded");
    if (el.img.complete && el.img.naturalWidth) show();
    else el.img.addEventListener("load", show, { once: true });
    el.img.addEventListener("error", show, { once: true });
  }

  let resizeRaf = 0;
  function onResize() {
    cancelAnimationFrame(resizeRaf);
    resizeRaf = requestAnimationFrame(() => {
      layoutStage();
      layoutIntro();
      refreshVideoSources();
      applyIntroSource();
    });
  }

  function boot() {
    paintCopy();
    buildGeometry();
    buildFloorPaths();
    buildFloorRail();
    layoutStage();
    layoutIntro();
    watchImage();
    buildHotspots();
    setRoom("living", { silent: true });
    /* bind each floor's own film to its configured source before any
       hover can try to prime it */
    initEntryVideos();
    applyRoomSources();
    applyIntroSource();
    if (!PROD) initDebug();

    /* one-time entrance for the exterior typography (CSS only, purely
       additive: no JS means the copy is simply visible) */
    document.body.classList.add("is-ready");

    /* the mobile compositions depend on the real copy metrics; once the
       two font files are in, re-run the measurement pass quietly */
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => { layoutStage(); layoutIntro(); }).catch(() => {});
    }

    el.hint.addEventListener("transitionend", () => {
      if (el.hint.classList.contains("is-hidden")) el.hint.style.display = "none";
    });

    if (el.introCta) el.introCta.addEventListener("click", startIntro);
    preloadFacade();

    window.addEventListener("resize", onResize, { passive: true });
    window.addEventListener("orientationchange", onResize);
    if (window.visualViewport) window.visualViewport.addEventListener("resize", onResize);

    /* first intent: fade the hint away. Downloads are driven by intent
       (setActiveFloor primes that floor's film; entering a floor warms the
       interior) and, on fast links only, by the sequential idle queue
       started on arrival — nothing large is fetched during the opening. */
    const intent = () => el.hint.classList.add("is-hidden");
    el.svg.addEventListener("pointerenter", intent, { once: true });
    el.svg.addEventListener("focusin", intent, { once: true });

    /* a link that degrades mid-visit switches to the light encodes for
       the rest of the session (never back up, to avoid re-downloads) */
    const becomeLite = () => {
      if (liteSession) return;
      liteSession = true;
      refreshVideoSources();
      applyIntroSource();
    };
    if (conn && conn.addEventListener && !forcedNetwork) {
      conn.addEventListener("change", () => { if (liteNetwork()) becomeLite(); });
    }
    /* once the opening artwork and facade have arrived, check the real
       throughput (before the visitor normally reaches the CTA) */
    const checkMeasured = () => { if (measuredLinkIsSlow()) becomeLite(); };
    if (document.readyState === "complete") checkMeasured();
    else window.addEventListener("load", checkMeasured, { once: true });
    if (el.introCta) el.introCta.addEventListener("pointerdown", checkMeasured);

    window.__experience = {
      state,
      floors: F,
      interior: I,
      enterFloor,
      travelToRoom,
      goBack,
      exitToExterior,
      entryVideos: el.entryVideos,
      getEntryVideo: () => state.entryVideo,
      getRoom: () => state.room,
      setRoom: (id) => setRoom(id),
      startIntro,
      returnToIntro,
      isLite: () => liteSession
    };
  }

  boot();
})();
