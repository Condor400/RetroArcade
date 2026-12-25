"use strict";
/* =====================================================================
   NOVA — COLORS AND PALETTES
   ---------------------------------------------------------------------
   A sprite or config color can be:
     "#rrggbb"            a fixed color
     "player", "violet"   PALETTE.colors.player / .violet
     "pal.<key>"          a key of the current sector palette (changes by wave)
     "enemy.<id>"         that hostile's main color; add .hi, .dark or .deep
                          for its light, shadow and deepest shade
   ===================================================================== */
const PALETTE = {
  colors: {
    player: "#62eaff",                                 // NOVA cyan: ship accents, shots, sparks, orbiters
    violet: "#a58cff",
    // b63 (Connor: gems should be one color everywhere and stand out): hot magenta, the one color nothing
    // else on the field uses (aliens are green/amber/white, shots cyan, meteors grey)
    gem: "#ff4fd8",
    // [main, dark, hi, deep] for each hostile (16-bit sprites shade with all four)
    enemy: {
      // b62 the Vetch: these are each caste's CORE color (the shell is shared, VETCH_KEYS in sprites.js).
      // Shooters green, the rammer amber, the commander white. Red is kept for the deadly tell ring only.
      manta:   ["#5dff8a", "#1f9a48", "#c8ffd8", "#0c4420"],
      needle:  ["#eaff5a", "#8a9a1e", "#faffc8", "#3a420a"],
      skimmer: ["#a8ff4a", "#5a9a1e", "#e4ffc0", "#244408"],
      lancer:  ["#ffb03a", "#a8601a", "#ffe0a8", "#4a2808"],
      layer:   ["#f4f0ff", "#a89ad8", "#ffffff", "#3a2e6a"],
      flitter: ["#9dffb0", "#3aa858", "#e0ffe8", "#14441e"],
      boss:    ["#f4f0ff", "#a89ad8", "#ffffff", "#3a2e6a"],   // b76: the Harrow's commander core (white = command, like the Overseer)
      maw:     ["#ff7a3a", "#a8401a", "#ffc8a0", "#561a08"],
      spindle: ["#ffb03a", "#a8601a", "#ffe0a8", "#4a2808"],   // b76: the bonded Spindle's amber pilot core (amber = hunter)
      gyre:    ["#ff9a3a", "#a8541a", "#ffd8b0", "#4a2208"],   // b65: the Gyre alpha (its rim cores and shots)
      matron:  ["#9dffb0", "#3aa858", "#e0ffe8", "#14441e"],   // b70: the Brood Matron alpha (its core and spit)
      beetle:  ["#ffb03a", "#a8601a", "#ffe8c0", "#4a2808"],   // b70: the Siege Beetle alpha (its vent and heavy rounds)
      stalker: ["#ff6a2a", "#a83a12", "#ffc8a0", "#4a1808"],   // b82: the Stalker alpha (amber-red hunter core, its lunge trail)
      mender:  ["#5ff0e0", "#228a84", "#d8fffa", "#0c3a38"],   // b71: the Mender caste (cyan core, its tendrils)
      relay:   ["#62eaff", "#2a8aa8", "#d8faff", "#0e3c4c"],
      pylon:   ["#ffe066", "#a8902a", "#fff4c0", "#4a3a08"],   // b23: the Spindle's dash pylons (its colors)
    },
    flame: ["player", "#ffffff", "violet"],            // engine flame, hot to cool
  },

  // sector palettes: each area in data/areas.js uses one (by index, or by name). Meteors shade between rockHi, rock,
  // rockLo and crater (the in-between tones are mixed from these).
  // b63 (Connor: aliens blended into the meteors): every meteor is dark grey now, each area only a faint tint.
  // gem: one hot magenta in every area (PALETTE.colors.gem names it for code that has no palette)
  palettes: [
    { rock:"#4a4d53", rockHi:"#8d9198", rockLo:"#26282d", crater:"#121316", pl:"#e8faff", plHi:"#55eaff", star:"#648cff", gem:"#ff4fd8", hud:"#62eaff", flit:"#b58aff", manta:"#9a8cff" },
    { rock:"#4b4a52", rockHi:"#8f8d97", rockLo:"#27262c", crater:"#121216", pl:"#f0eaff", plHi:"#a58cff", gem:"#ff4fd8", hud:"#b69aff", flit:"#ff79d8", manta:"#c28aff" },
    { rock:"#484e50", rockHi:"#8a9294", rockLo:"#25292b", crater:"#111415", pl:"#eaffff", plHi:"#6fffe0", gem:"#ff4fd8", hud:"#72f4e8", flit:"#72cfff", manta:"#68dfff" },
    // area palettes (data/areas.js picks them by name)
    { name: "ore", rock:"#524d47", rockHi:"#958d82", rockLo:"#2b2824", crater:"#151311", pl:"#fff6e8", plHi:"#ffcf5a", star:"#c89a5a", gem:"#ff4fd8", hud:"#ffcf5a", flit:"#ff9a6a", manta:"#ffb05a" },
    { name: "rift", rock:"#4a4850", rockHi:"#8e8b96", rockLo:"#26252b", crater:"#121115", pl:"#f6eaff", plHi:"#c86cff", star:"#8a5ad8", gem:"#ff4fd8", hud:"#d28cff", flit:"#ff79d8", manta:"#e08aff" },
  ],

  // the letters in every ship sprite (SPRITES, ship_*), light to dark
  shipColors: {
    W: "#ffffff",        // white: the brightest edge
    A: "#e8faff",        // hull, lit side
    M: "#a9c0d6",        // hull, middle tone
    D: "#62798f",        // hull, shadow side
    K: "#2c3a52",        // hull, deepest shade and seams
    C: "player",         // NOVA cyan accent
    c: "#2a8fb8",        // cyan accent in shadow
    G: "#1f5a96",        // canopy glass
    B: "violet",         // violet trim
    b: "#5c45b4",        // violet trim in shadow
    E: "#ffb04a",        // engine glow
    N: "#ffe08a",        // gun muzzle (b80: shots leave from these pixels)
  },
};
