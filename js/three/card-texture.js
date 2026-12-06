/**
 * card-texture.js — paints one evidence card's face onto a canvas (Phase 03).
 *
 * The card is a real object in the scene; the Persian text on it is still DOM (see evidence-cards.js).
 * What the texture carries is everything the DOM must not have to fake:
 *   - the card stock: a dark glass face with a warm top-left falloff and a gold hairline frame
 *   - the little printed furniture: the 01/02/03 index disc, the "EVIDENCE · 19:12" line, a rule
 *   - the ghost of the quote itself, in the real Persian font, so the card reads as printed while the
 *     crisp DOM copy sits on top of it (at 4x the size the ghost is only a texture, the DOM is the text)
 *
 * Drawn once per card (no per-frame canvas work). Returns null when there is no 2D context, in which
 * case the card falls back to its plain material colour and the DOM copy is still complete.
 */
import * as THREE from "./three-import.js";

const FONT_FA = '"Vazirmatn", "Segoe UI", Tahoma, sans-serif';
const FONT_MONO = '"JetBrains Mono", ui-monospace, "Cascadia Mono", monospace';

/** CSS-pixel width of the face canvas for a card of world width `w` at ~`pxPerUnit`. */
function faceSize(cfg, pxPerUnit) {
  const w = Math.round(cfg.w * pxPerUnit);
  const h = Math.round(cfg.h * pxPerUnit);
  return { w: Math.min(2048, Math.max(256, w)), h: Math.min(1536, Math.max(160, h)) };
}

/**
 * @param {object} o
 * @param {object} o.cfg     CONFIG.objects.evidence.card
 * @param {object} o.colors  CONFIG.colors
 * @param {object} o.data    { index, meta, quote, alert }
 * @param {number} o.pxPerUnit
 * @returns {THREE.CanvasTexture|null}
 */
export function makeCardTexture(o) {
  const cfg = o.cfg;
  const colors = o.colors;
  const data = o.data || {};
  const size = faceSize(cfg, o.pxPerUnit || 420);
  const c = document.createElement("canvas");
  c.width = size.w;
  c.height = size.h;
  const ctx = c.getContext("2d");
  if (!ctx) return null;

  const W = size.w;
  const H = size.h;
  const pad = Math.round(W * 0.062);
  const gold = "#e7cca0";
  const goldDim = "rgba(231,204,160,0.34)";
  const ember = "rgba(185,106,85,0.9)";
  const accent = data.alert ? ember : gold;

  // --- card stock: dark glass, lit from the top-left ---------------------------------
  ctx.clearRect(0, 0, W, H);
  const base = ctx.createLinearGradient(0, 0, W * 0.85, H);
  base.addColorStop(0, "#2b2d36");
  base.addColorStop(0.45, "#1b1e25");
  base.addColorStop(1, "#12141a");
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);

  const sheen = ctx.createRadialGradient(W * 0.16, -H * 0.15, 0, W * 0.16, -H * 0.15, W * 0.95);
  sheen.addColorStop(0, data.alert ? "rgba(185,106,85,0.22)" : "rgba(231,204,160,0.20)");
  sheen.addColorStop(1, "rgba(231,204,160,0)");
  ctx.fillStyle = sheen;
  ctx.fillRect(0, 0, W, H);

  // --- accent bar down the leading edge ---------------------------------------------
  const bar = ctx.createLinearGradient(0, 0, 0, H);
  bar.addColorStop(0, accent);
  bar.addColorStop(0.55, data.alert ? "rgba(185,106,85,0.35)" : "rgba(231,204,160,0.35)");
  bar.addColorStop(1, "rgba(231,204,160,0)");
  ctx.fillStyle = bar;
  ctx.fillRect(W - Math.round(W * 0.011), 0, Math.round(W * 0.011), H);

  // --- hairline frame ---------------------------------------------------------------
  ctx.strokeStyle = "rgba(231,204,160,0.55)";
  ctx.lineWidth = Math.max(1.5, W * 0.0035);
  const r = Math.round(W * 0.03);
  roundRect(ctx, ctx.lineWidth / 2, ctx.lineWidth / 2, W - ctx.lineWidth, H - ctx.lineWidth, r);
  ctx.stroke();

  // --- index disc (top-right in LTR reading order of the print) ----------------------
  const disc = Math.round(H * 0.105);
  const dx = W - pad - disc * 0.5;
  const dy = pad + disc * 0.5;
  ctx.beginPath();
  ctx.arc(dx, dy, disc, 0, Math.PI * 2);
  ctx.fillStyle = "rgba(231,204,160,0.07)";
  ctx.fill();
  ctx.strokeStyle = data.alert ? "rgba(185,106,85,0.6)" : "rgba(231,204,160,0.45)";
  ctx.lineWidth = Math.max(1, W * 0.0022);
  ctx.stroke();
  ctx.fillStyle = data.alert ? "rgba(214,140,118,0.95)" : gold;
  ctx.font = "600 " + Math.round(disc * 0.82) + "px " + FONT_MONO;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(data.index || ""), dx, dy + disc * 0.04);

  // --- meta line (small, LTR, mono) --------------------------------------------------
  ctx.textAlign = "right";
  ctx.textBaseline = "middle";
  ctx.font = "500 " + Math.round(H * 0.052) + "px " + FONT_MONO;
  ctx.fillStyle = "rgba(244,239,230,0.46)";
  ctx.fillText(String(data.meta || "").toUpperCase(), W - pad - disc * 1.5, dy);

  // --- rule under the meta line ------------------------------------------------------
  const ruleY = dy + disc * 0.95;
  const rule = ctx.createLinearGradient(pad, 0, W - pad, 0);
  rule.addColorStop(0, "rgba(231,204,160,0)");
  rule.addColorStop(0.5, goldDim);
  rule.addColorStop(1, "rgba(231,204,160,0)");
  ctx.strokeStyle = rule;
  ctx.lineWidth = Math.max(1, H * 0.004);
  ctx.beginPath();
  ctx.moveTo(pad, ruleY);
  ctx.lineTo(W - pad, ruleY);
  ctx.stroke();

  // --- the quote, printed as a faint ghost (the DOM copy on top is the real text) ----
  const quote = String(data.quote || "");
  if (quote) {
    const size = Math.round(H * 0.24);
    ctx.font = "700 " + size + "px " + FONT_FA;
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.direction = "rtl";
    ctx.fillStyle = data.alert ? "rgba(244,239,230,0.34)" : "rgba(244,239,230,0.28)";
    const maxW = W - pad * 2;
    const lines = wrapRtl(ctx, quote, maxW);
    const lh = size * 1.32;
    let y = H * 0.62 - ((lines.length - 1) * lh) / 2;
    lines.forEach(function (line) {
      ctx.fillText(line, W - pad, y);
      y += lh;
    });
    ctx.direction = "ltr";
  }

  // --- a faint grain so the face is not a flat gradient -----------------------------
  const grain = 220;
  ctx.globalAlpha = 0.05;
  for (let i = 0; i < grain; i++) {
    const gx = Math.random() * W;
    const gy = Math.random() * H;
    ctx.fillStyle = i % 3 === 0 ? "#f4efe6" : "#000000";
    ctx.fillRect(gx, gy, 1.4, 1.4);
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.lineTo(x + w - rr, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rr);
  ctx.lineTo(x + w, y + h - rr);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rr, y + h);
  ctx.lineTo(x + rr, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rr);
  ctx.lineTo(x, y + rr);
  ctx.quadraticCurveTo(x, y, x + rr, y);
  ctx.closePath();
}

/** Word-wrap for an RTL string: measures from the right edge, breaks on spaces. */
function wrapRtl(ctx, text, maxWidth) {
  const words = text.split(/\s+/);
  const lines = [];
  let line = "";
  words.forEach(function (word) {
    const next = line ? line + " " + word : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  return lines.slice(0, 3);
}
