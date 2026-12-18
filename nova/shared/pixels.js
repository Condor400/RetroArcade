"use strict";
/* =====================================================================
   Retro Arcade: pixel drawing helpers shared by every game.
   Plain functions that draw onto any 2D canvas context (g).
   ===================================================================== */
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

// blend two "#rrggbb" colors (k 0 = a, 1 = b); anything else comes back unchanged
const mixCache = new Map();
function mixHex(a, b, k) {
  if (!/^#[0-9a-f]{6}$/i.test(a) || !/^#[0-9a-f]{6}$/i.test(b)) return a;
  const key = a + b + k;
  let c = mixCache.get(key);
  if (c) return c;
  const x = parseInt(a.slice(1), 16), y = parseInt(b.slice(1), 16);
  const ch = sh => Math.round(((x >> sh) & 255) * (1 - k) + ((y >> sh) & 255) * k);
  c = "#" + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
  mixCache.set(key, c);
  return c;
}
// 4x4 ordered dither: true on about k of the pixels, in a fixed pattern (16-bit style blends)
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const dither = (x, y, k) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16 < k;

// ---------- 3x5 pixel font ----------
const FONT = {
  "0":"111101101101111","1":"010110010010111","2":"111001111100111","3":"111001111001111",
  "4":"101101111001001","5":"111100111001111","6":"111100111101111","7":"111001010010010",
  "8":"111101111101111","9":"111101111001111",
  "A":"010101111101101","B":"110101110101110","C":"011100100100011","D":"110101101101110",
  "E":"111100110100111","F":"111100110100100","G":"011100101101011","H":"101101111101101",
  "I":"111010010010111","J":"001001001101010","K":"101101110101101","L":"100100100100111",
  "M":"101111111101101","N":"110101101101101","O":"010101101101010","P":"110101110100100",
  "Q":"010101101110011","R":"110101110101101","S":"011100010001110","T":"111010010010010",
  "U":"101101101101111","V":"101101101101010","W":"101101111111101","X":"101101010101101",
  "Y":"101101010010010","Z":"111001010100111",
  "-":"000000111000000",".":"000000000000010",":":"000010000010000","!":"010010010000010",
  "+":"000010111010000","/":"001001010100100","'":"010010000000000",",":"000000000010100",
  "(":"001010010010001",")":"100010010010100","?":"111001010000010","<":"001010100010001",
  ">":"100010001010100","%":"101001010100101",
};
const textWidth = (str, sc = 1) => String(str).length * 4 * sc - sc;
// draw text in the 3x5 font; align "left", "center" or "right" around x
function drawText(g, str, x, y, color, sc = 1, align = "left") {
  str = String(str).toUpperCase();
  const w = textWidth(str, sc);
  if (align === "center") x = Math.round(x - w / 2);
  else if (align === "right") x = x - w;
  g.fillStyle = color;
  for (let i = 0; i < str.length; i++) {
    const f = FONT[str[i]];
    if (!f) continue;
    for (let p = 0; p < 15; p++)
      if (f[p] === "1") g.fillRect(x + i * 4 * sc + (p % 3) * sc, y + Math.floor(p / 3) * sc, sc, sc);
  }
}
// break lines on spaces so none is longer than maxChars
function wrapText(lines, maxChars) {
  const out = [];
  for (const line of lines) {
    let cur = "";
    for (const w of line.split(" ")) {
      if (cur && (cur + " " + w).length > maxChars) { out.push(cur); cur = w; }
      else cur = cur ? cur + " " + w : w;
    }
    if (cur) out.push(cur);
  }
  return out;
}
// a ring of single pixels (radius r) around (cx, cy)
function pixelCircle(g, cx, cy, r, color) {
  g.fillStyle = color;
  const n = Math.max(8, Math.round(r * 6.3));
  let lx = null, ly = null;
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, x = Math.round(cx + Math.cos(a) * r), y = Math.round(cy + Math.sin(a) * r);
    if (x === lx && y === ly) continue;
    g.fillRect(x, y, 1, 1); lx = x; ly = y;
  }
}
// a straight pixel line from (x0, y0) to (x1, y1)
function pixelLine(g, x0, y0, x1, y1, color) {
  g.fillStyle = color;
  const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
  for (let i = 0; i <= n; i++) g.fillRect(Math.round(x0 + (x1 - x0) * i / n), Math.round(y0 + (y1 - y0) * i / n), 1, 1);
}
// a 1px outline with clipped corners
function pixelFrame(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x + 2, y, w - 4, 1); g.fillRect(x + 2, y + h - 1, w - 4, 1); g.fillRect(x, y + 2, 1, h - 4); g.fillRect(x + w - 1, y + 2, 1, h - 4);
  g.fillRect(x + 1, y + 1, 1, 1); g.fillRect(x + w - 2, y + 1, 1, 1); g.fillRect(x + 1, y + h - 2, 1, 1); g.fillRect(x + w - 2, y + h - 2, 1, 1);
}
// a filled box with clipped corners
function pixelSlab(g, x, y, w, h, color) {
  g.fillStyle = color;
  g.fillRect(x + 2, y, w - 4, h); g.fillRect(x, y + 2, w, h - 4); g.fillRect(x + 1, y + 1, w - 2, h - 2);
}
