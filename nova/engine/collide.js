"use strict";
/* =====================================================================
   NOVA ENGINE — WRAP AND COLLISION
   The field wraps at every edge. These give positions on the field and
   the shortest distance between two points across the wrap.
   ===================================================================== */
const wrapX = x => ((x % FW) + FW) % FW;
const wrapY = y => ((y % PH) + PH) % PH;
// shortest wrapped difference
const wdx = d => d - FW * Math.round(d / FW);
const wdy = d => d - PH * Math.round(d / PH);
const wdist = (ax, ay, bx, by) => Math.hypot(wdx(bx - ax), wdy(by - ay));
// two circles touch (wrapped)
const touching = (ax, ay, ar, bx, by, br) => wdist(ax, ay, bx, by) < ar + br;
