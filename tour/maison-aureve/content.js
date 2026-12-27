/* ═══════════════════════════════════════════════════════════════
   THE RESIDENCE — COPY DECK
   Every visitor-facing string lives here. Edit text only; no code.
   Strings marked (placeholder) are demonstrative and must be
   replaced with the project's real facts before launch.
   ═══════════════════════════════════════════════════════════════ */

window.RESIDENCE_CONTENT = {
  /* ── Exterior hero ─────────────────────────────── */
  exterior: {
    eyebrow: "Swisseroo",              // (placeholder) city
    project: "Maison Aurève",                 // (placeholder) project name
    intro: "Six levels of glass and stone, set around a single curved corner.",
    hint: "Hover a floor to explore · Click to step inside",
    hintTouch: "Tap a floor to explore"
  },

  /* ── Interior HUD ──────────────────────────────── */
  interior: {
    levelWord: "Niveau",                      // "Niveau 03 · Appartement témoin"
    levelSuffix: "Appartement témoin",
    exit: "Quitter",
    fullscreen: "Plein écran",
    /* one hint per room, mouse first, touch second */
    hints: {
      living: {
        pointer: "Survolez une zone pour explorer",
        touch: "Touchez une zone pour explorer"
      },
      kitchen: {
        pointer: "Survolez la porte pour découvrir le sanitaire",
        touch: "Touchez la porte pour découvrir le sanitaire"
      },
      bathroom: {
        pointer: "Fin de la visite · Revenez au séjour",
        touch: "Fin de la visite · Revenez au séjour"
      }
    },
    /* the room-aware back control, top-left of the interior */
    back: {
      living:   { label: "Façade",  aria: "Revenir à la façade" },
      kitchen:  { label: "Séjour",  aria: "Revenir au séjour" },
      bathroom: { label: "Cuisine", aria: "Revenir à la cuisine" }
    }
  },

  /* ── Floor panel chrome ────────────────────────── */
  panel: {
    levelWord: "Level",                       // "Level 03 / Residences"
    cta: "Explore this floor",
    secondary: "Click the floor to enter",
    indicative: "Indicative information",
    planSoon: "Plan coming soon",
    planAlt: "Floor plan",
    close: "Close floor details",
    lobby: "Lobby — not part of the visit",
    lobbyNote: "Ground-floor glazed lobby and pilotis"
  }
};
