"use strict";
/* =====================================================================
   Retro Arcade: a full-screen pixel canvas, shared by every game.
   fitScreen() makes the game canvas fill the screen inside the iPad's
   safe areas, with every game pixel `pixel` css px big, and tells the
   game how many game pixels fit (setSize(w, h)). Bigger screens get a
   bigger field, not bigger pixels. screenGeo keeps the result.
   ===================================================================== */
const screenSafe = document.createElement("div");
screenSafe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;" +
  "padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
document.body.appendChild(screenSafe);
let screenGeo = null;     // { vw, vh, sT, sR, sB, sL, s, x, y, gw, gh, land }

// minW, minH (game px, optional): the smallest field the game can show whole (NOVA's 240 x 256
// menu screens). On a small screen (a phone) the pixel shrinks until that fits, so nothing is cut off.
// opts.landFillBottom: in landscape the field also fills the home-bar inset at the bottom.
function fitScreen(canvas, pixel, setSize, minW, minH, opts) {
  const vw = window.innerWidth, vh = window.innerHeight;
  const cs = getComputedStyle(screenSafe);
  const sT = parseFloat(cs.paddingTop) || 0, sR = parseFloat(cs.paddingRight) || 0;
  const sB = parseFloat(cs.paddingBottom) || 0, sL = parseFloat(cs.paddingLeft) || 0;
  const fillB = !!(opts && opts.landFillBottom) && vw > vh * 1.05;
  const aw = vw - sL - sR, ah = vh - sT - (fillB ? 0 : sB);
  let s = pixel > 0 ? pixel : 1.5;
  if (minW > 0 && minH > 0) s = Math.max(1, Math.min(s, Math.floor(Math.min(aw / minW, ah / minH) * 100) / 100));
  const fw = Math.max(160, Math.floor(aw / s)), fh = Math.max(160, Math.floor(ah / s));
  if (fw !== canvas.width || fh !== canvas.height) setSize(fw, fh);
  const gw = Math.round(canvas.width * s), gh = Math.round(canvas.height * s);
  const x = Math.round(sL + (aw - gw) / 2), y = Math.round(sT + (ah - gh) / 2);
  Object.assign(canvas.style, { position: "fixed", zIndex: "1", left: x + "px", top: y + "px", width: gw + "px", height: gh + "px" });
  screenGeo = { vw, vh, sT, sR, sB, sL, s, x, y, gw, gh, land: vw > vh * 1.05 };
  return screenGeo;
}
// a pointer's position in game pixels
function screenToGame(canvas, cx, cy) {
  const r = canvas.getBoundingClientRect();
  return { x: (cx - r.left) * canvas.width / r.width, y: (cy - r.top) * canvas.height / r.height };
}
