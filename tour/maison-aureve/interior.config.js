/* ═══════════════════════════════════════════════════════════════
   THE RESIDENCE — INTERIOR EXPERIENCE
   ═══════════════════════════════════════════════════════════════

   HOW TO EDIT
   ───────────
   • One shared apartment, identical on every accessible floor.
     `rooms` holds the three architectural renders; `hotspots`
     holds the interactive areas, keyed by the room they live in.
   • Hotspot geometry is expressed in percentages of the render:
       x 0 → 100 (left → right), y 0 → 100 (top → bottom)
     The SVG overlay and the image share one aspect-locked frame,
     so a polygon can never drift at any viewport size.
   • The two polygons were traced from the supplied reference
     outlines (`sejour reference.jpg`, `cuisine reference.jpg`) at
     5504 × 3072 / 2752 × 1536 and verified against the renders.
     `living > kitchen` reproduces the full L-shaped kitchen bay
     including the stepped right-hand return; `kitchen > bathroom`
     is the door only — never the whole left wall.
   • `video` names the <video> element in index.html that carries
     the transition into that hotspot's destination; `films` maps that
     id to its 1080p / 720p web encodes. Playback is driven by the
     video's `ended` event; there is no timer that could reveal the
     destination image early.
   • `anchor` is the small interaction indicator inside the area;
     `label` is where the elegant room label appears on hover.
     Both are percentages of the render, like the polygons.
   • `image` is the full-resolution render: a quality-95 WebP at the
     original pixel size (SSIM ≈ 0.993 against the untouched PNG
     masters in `assets/image et transition projet/`, ~10× smaller).
     `preview` is a small WebP of the same render, painted under
     it so a slow decode can never show an empty frame. Neither is
     fetched at page load: app.js requests them when a floor is
     entered (or, on a fast connection, in the idle prefetch queue).
   ═══════════════════════════════════════════════════════════════ */

window.RESIDENCE_INTERIOR = {
  /* Native aspect of every render (5504 × 3072 and 2752 × 1536). */
  aspect: 5504 / 3072,

  rooms: {
    living: {
      label: "Séjour",
      image: "assets/optimized/sejour-5504.webp",
      preview: "assets/optimized/floor-3-sejour-4096.webp",
      alt: "Séjour traversant, cuisine ouverte et vue sur la ville"
    },
    kitchen: {
      label: "Cuisine",
      image: "assets/optimized/cuisine-2752.webp",
      preview: "assets/optimized/cuisine-2048.webp",
      alt: "Cuisine ouverte avec îlot central et porte du sanitaire"
    },
    bathroom: {
      label: "Sanitaire",
      image: "assets/optimized/sanitair-2752.webp",
      preview: "assets/optimized/sanitair-2048.webp",
      alt: "Sanitaire en pierre claire, douche à l'italienne et vasque"
    }
  },

  /* Web-encoded films. The untouched originals stay in
     `assets/image et transition projet/`; the controller selects the
     720p copy on small screens and refreshes the choice on a breakpoint
     change, without ever changing a source mid-playback. */
  films: {
    "video-living-kitchen": {
      desktop: "assets/optimized/room-sejour-cuisine-1080.mp4",
      mobile: "assets/optimized/room-sejour-cuisine-720.mp4"
    },
    "video-kitchen-bathroom": {
      desktop: "assets/optimized/room-kitchen-bathroom-1080.mp4",
      mobile: "assets/optimized/room-kitchen-bathroom-720.mp4"
    }
  },

  /* ── Interactive areas ─────────────────────────────────────── */
  hotspots: {
    living: [
      {
        id: "living-kitchen",
        from: "living",
        to: "kitchen",
        room: "Cuisine",
        cta: "Explorer",
        aria: "Explorer la cuisine",
        video: "video-living-kitchen",
        /* the kitchen bay, including the stepped right-hand return */
        polygon: [
          [0.000, 23.830], [21.512, 23.958], [31.613, 28.385],
          [31.686, 53.255], [31.977, 53.385], [31.977, 54.167],
          [33.430, 54.557], [33.576, 65.625], [32.485, 66.016],
          [32.413, 68.229], [30.887, 68.880], [30.959, 71.224],
          [30.669, 72.135], [28.561, 73.177], [23.837, 73.177],
          [21.584, 76.563], [0.000, 76.823]
        ],
        anchor: [29.5, 53.5],
        label: [34.2, 53.5]
      }
    ],

    kitchen: [
      {
        id: "kitchen-bathroom",
        from: "kitchen",
        to: "bathroom",
        room: "Sanitaire",
        cta: "Explorer",
        aria: "Explorer le sanitaire",
        video: "video-kitchen-bathroom",
        /* the door leaf only, with its slight perspective */
        polygon: [
          [4.140, 24.090], [14.390, 24.350], [14.390, 64.974],
          [14.172, 76.693], [4.000, 76.563]
        ],
        anchor: [9.3, 51.0],
        label: [15.2, 51.0]
      }
    ]
  }
};
