/* ═══════════════════════════════════════════════════════════════
   THE RESIDENCE — FLOOR GEOMETRY + FLOOR DATA
   ═══════════════════════════════════════════════════════════════

   HOW TO EDIT
   ───────────
   1. Coordinates are in the facade image's pixel space:
      x 0 → 2576 (left → right), y 0 → 1438 (top → bottom).
      The SVG overlay and the <img> share one aspect-locked
      container, so they always stay registered at every size.
   2. `slabs` holds the six horizontal slab lines, top → bottom.
      Each line is a dense polyline following the real slab edge
      (verified against the traced reference to ±1 px at 2576 px
      wide). The rounded corner is already represented by the
      point density — edit points, not arc commands.
   3. `floors` are built by joining two adjacent slab lines:
      `top` = the slab above the floor, `bottom` = the slab below.
      Indices refer to `slabs` (0 = L1 roofline, 5 = L6 base).
      Floor polygons close automatically; never edit polygons by
      hand — edit the slab lines instead so neighbours stay shared.
   4. Each floor also carries its panel copy. Every floor is marked
      `placeholder: true`, which renders an "Indicative information"
      footnote. Replace the values with real data and set
      `placeholder: false` when the facts are confirmed.
   5. There is no per-floor scene set any more: every accessible floor
      opens the same shared apartment (interior.config.js). Keep the
      floor data for the information panel only.
   6. `entryVideo` is the floor's OWN camera move into that apartment.
      R+1 … R+5 are mapped one-to-one to `transition facade etage 1…5`.
      `entryVideoMobile` is the same film at 720p. Both point at the
      web-encoded copies in assets/optimized/ — the unmodified sources
      stay in `assets/image et transition projet/`. No shared film
      exists any more; a level without its own clip hands over directly
      until its film is supplied.
   7. There is no facade zoom on entry any more: the clip is placed
      exactly over the facade frame and becomes the camera move itself
      (see app.js §6). Floor focus points are still used for the SVG
      tag anchor.
   ═══════════════════════════════════════════════════════════════ */

window.RESIDENCE_FLOORS = {
  /* Natural pixel size of the facade artwork. The responsive
     variants in assets/facade/ all share this aspect ratio. */
  image: {
    w: 2576,
    h: 1438,
    widths: [1280, 1920, 2576],
    dir: "assets/facade/",
    name: "facade",
    lqip: "assets/facade/facade-lqip.webp"
  },

  /* Building envelope used to frame the stage without ever
     cropping the roofline, the curved corner or the V-columns. */
  building: { x0: 620, x1: 1990, y0: 22, y1: 1370 },

  /* ── Slab lines, verified from the traced reference ─────────
     Detection: pixels within ~#1EB4F0, per-column run centres,
     then a 9-sample smoothing pass. Max deviation from the drawn
     line: 1 px. L6 is the base of the glazed floors; the lobby
     ground line is derived separately below. */
  slabs: [
    /* L1 — roofline */
    [[638,536],[642,535],[647,531],[781,419],[1212,56],[1221,49],[1229,45],[1240,40],[1255,35],[1276,33],[1291,33],[1307,34],[1315,36],[1353,49],[1566,127],[1711,182],[1964,286],[1976,295],[1977,296]],
    /* L2 */
    [[638,684],[642,683],[866,534],[1104,381],[1210,311],[1222,305],[1234,299],[1244,296],[1261,293],[1276,291],[1291,291],[1317,294],[1483,339],[1761,420],[1861,451],[1963,483],[1968,485],[1973,490],[1977,492]],
    /* L3 */
    [[638,797],[644,795],[742,741],[927,641],[1177,511],[1220,490],[1234,483],[1244,481],[1264,478],[1279,476],[1291,476],[1309,478],[1522,522],[1715,565],[1873,602],[1961,625],[1968,628],[1977,634]],
    /* L4 */
    [[638,911],[643,910],[653,906],[976,769],[1218,670],[1237,665],[1263,660],[1300,660],[1317,661],[1661,717],[1766,736],[1952,771],[1966,775],[1978,781]],
    /* L5 */
    [[636,1026],[642,1025],[894,947],[1214,852],[1239,846],[1265,842],[1282,842],[1315,842],[1550,869],[1688,886],[1935,919],[1963,923],[1978,928]],
    /* L6 — base slab, above the pilotis */
    [[639,1157],[641,1157],[972,1105],[984,1104],[1003,1100],[1022,1099],[1216,1065],[1252,1060],[1281,1058],[1318,1058],[1533,1074],[1758,1088],[1957,1103],[1978,1107]]
  ],

  /* ── Non-interactive ground floor ────────────────────────────
     Shown only as a tooltip. `top` is the slab it hangs from;
     `xMin`/`xMax` clip it to the glazed lobby. Its lower edge is
     the drawn ground line at the foot of the V-columns. */
  lobby: {
    id: "lobby",
    level: 0,
    label: "Lobby",
    interactive: false,
    top: 5,
    xMin: 700,
    xMax: 1935,
    baseY: 1352
  },

  /* ── Floors, ordered bottom → top ───────────────────────────
     DOM order (and therefore Tab order) follows this array:
     Level 01 first, Level 05 last. The last path is also the
     topmost hit target on shared edges. */
  floors: [
    {
      level: 1,
      id: "level-01",
      top: 4,            /* L5 */
      bottom: 5,         /* L6 */
      numeral: "01",
      label: "Garden residences",
      description: "A quieter level set just above the lobby, opening toward the planted edge of the site.",
      availability: "3 apartments · 2 available",
      typologies: ["F2", "F3"],
      sizeRange: "96 – 138 m²",
      totalArea: "396 m²",
      features: [
        { icon: "leaf", text: "Private garden access" },
        { icon: "lift", text: "Direct lift access" },
        { icon: "parking", text: "Two parking spaces" }
      ],
      plan: null,
      placeholder: true,
      entryVideo: "assets/optimized/entry-1-1080.mp4",
      entryVideoMobile: "assets/optimized/entry-1-720.mp4"
    },
    {
      level: 2,
      id: "level-02",
      top: 3,            /* L4 */
      bottom: 4,         /* L5 */
      numeral: "02",
      label: "Residences",
      description: "Three-bedroom plans held between the street façade and the quiet inner courtyard.",
      availability: "4 apartments · 1 available",
      typologies: ["F3"],
      sizeRange: "78 – 142 m²",
      totalArea: "412 m²",
      features: [
        { icon: "sun", text: "South-facing living rooms" },
        { icon: "corner", text: "Curved corner glazing" },
        { icon: "storage", text: "Storage on every landing" }
      ],
      plan: null,
      placeholder: true,
      entryVideo: "assets/optimized/entry-2-1080.mp4",
      entryVideoMobile: "assets/optimized/entry-2-720.mp4"
    },
    {
      level: 3,
      id: "level-03",
      top: 2,            /* L3 */
      bottom: 3,         /* L4 */
      numeral: "03",
      label: "Residences",
      description: "The widest mix of plans, from compact two-bedrooms to four-bedroom corner apartments.",
      availability: "4 apartments · 2 available",
      typologies: ["F3", "F4"],
      sizeRange: "78 – 142 m²",
      totalArea: "412 m²",
      features: [
        { icon: "view", text: "Double-aspect corner plans" },
        { icon: "light", text: "Full-height glazing" },
        { icon: "terrace", text: "Balcony to the courtyard" }
      ],
      plan: null,
      placeholder: true,
      entryVideo: "assets/optimized/entry-3-1080.mp4",
      entryVideoMobile: "assets/optimized/entry-3-720.mp4"
    },
    {
      level: 4,
      id: "level-04",
      top: 1,            /* L2 */
      bottom: 2,         /* L3 */
      numeral: "04",
      label: "Residences",
      description: "Full-floor possibilities with a double aspect over the avenue and the courtyard.",
      availability: "3 apartments · 1 available",
      typologies: ["F4"],
      sizeRange: "118 – 164 m²",
      totalArea: "402 m²",
      features: [
        { icon: "plan", text: "Full-floor configurations" },
        { icon: "terrace", text: "Two planted terraces" },
        { icon: "lift", text: "Private lift lobby" }
      ],
      plan: null,
      placeholder: true,
      entryVideo: "assets/optimized/entry-4-1080.mp4",
      entryVideoMobile: "assets/optimized/entry-4-720.mp4"
    },
    {
      level: 5,
      id: "level-05",
      top: 0,            /* L1 */
      bottom: 1,         /* L2 */
      numeral: "05",
      label: "The penthouse",
      description: "The upper level, held under the roof line with a continuous terrace along the west façade.",
      availability: "2 apartments · 1 available",
      typologies: ["F5", "F6"],
      sizeRange: "148 – 212 m²",
      totalArea: "348 m²",
      features: [
        { icon: "terrace", text: "Wrap-around terrace" },
        { icon: "corner", text: "Double-height glazed corner" },
        { icon: "view", text: "City and sea outlook" }
      ],
      plan: null,
      placeholder: true,
      entryVideo: "assets/optimized/entry-5-1080.mp4",
      entryVideoMobile: "assets/optimized/entry-5-720.mp4"
    }
  ]
};
