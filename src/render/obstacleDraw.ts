import { CONFIG } from '../config';
import type { Obstacle } from '../sim/types';
import { hashN, jitterN } from './hash';

interface View {
  toX(x: number): number;
  toY(y: number): number;
  scale: number;
}

/** Draws one obstacle in screen space, wobbled by the boil variant. */
export function drawObstacle(
  ctx: CanvasRenderingContext2D,
  o: Obstacle,
  variant: number,
  view: View,
): void {
  const cx = view.toX(o.x);
  const cy = view.toY(o.y);
  const r = o.r * view.scale;
  switch (o.kind) {
    case 'blot':
      drawBlot(ctx, o, variant, cx, cy, r);
      break;
    case 'ring':
      drawRing(ctx, o, variant, cx, cy, r, view.scale);
      break;
    case 'scribble':
      drawScribble(ctx, o, variant, cx, cy, r);
      break;
  }
}

function drawBlot(
  ctx: CanvasRenderingContext2D,
  o: Obstacle,
  variant: number,
  cx: number,
  cy: number,
  r: number,
): void {
  const n = 12;
  ctx.fillStyle = 'rgba(22, 22, 22, 0.94)';
  ctx.beginPath();
  const pts: { x: number; y: number }[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + jitterN(o.seed, i, 11) * 0.18;
    const rr = r * (0.74 + 0.42 * hashN(o.seed, i, 3) + 0.05 * jitterN(o.seed, i, variant));
    pts.push({ x: cx + Math.cos(a) * rr, y: cy + Math.sin(a) * rr });
  }
  // Smooth closed blob through segment midpoints.
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });
  let m = mid(pts[n - 1]!, pts[0]!);
  ctx.moveTo(m.x, m.y);
  for (let i = 0; i < n; i++) {
    const p = pts[i]!;
    m = mid(p, pts[(i + 1) % n]!);
    ctx.quadraticCurveTo(p.x, p.y, m.x, m.y);
  }
  ctx.fill();

  // Satellite droplets.
  for (let i = 0; i < 3; i++) {
    const a = hashN(o.seed, i, 21) * Math.PI * 2;
    const d = r * (1.15 + hashN(o.seed, i, 22) * 0.5);
    const dr = r * (0.07 + hashN(o.seed, i, 23) * 0.1);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(a) * d, cy + Math.sin(a) * d, dr, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRing(
  ctx: CanvasRenderingContext2D,
  o: Obstacle,
  variant: number,
  cx: number,
  cy: number,
  r: number,
  scale: number,
): void {
  const start = o.arcStart ?? 0;
  const span = o.arcSpan ?? Math.PI * 2;
  const band = CONFIG.collide.ringBand * scale;
  const steps = 44;

  const arcPath = (radius: number, salt: number, amp: number): Path2D => {
    const p = new Path2D();
    for (let i = 0; i <= steps; i++) {
      const a = start + (i / steps) * span;
      const rr = radius + amp * jitterN(o.seed, i, variant, salt);
      const x = cx + Math.cos(a) * rr;
      const y = cy + Math.sin(a) * rr;
      if (i === 0) p.moveTo(x, y);
      else p.lineTo(x, y);
    }
    return p;
  };

  ctx.lineCap = 'round';
  // The stain wash.
  ctx.strokeStyle = 'rgba(70, 70, 68, 0.16)';
  ctx.lineWidth = band * 1.8;
  ctx.stroke(arcPath(r, 1, 1.5));
  // Darker rim edges — how a real coffee ring dries.
  ctx.strokeStyle = 'rgba(48, 48, 46, 0.45)';
  ctx.lineWidth = Math.max(1.2, band * 0.35);
  ctx.stroke(arcPath(r + band * 0.7, 2, 1.8));
  ctx.strokeStyle = 'rgba(48, 48, 46, 0.32)';
  ctx.stroke(arcPath(r - band * 0.7, 3, 1.8));
}

function drawScribble(
  ctx: CanvasRenderingContext2D,
  o: Obstacle,
  variant: number,
  cx: number,
  cy: number,
  r: number,
): void {
  const steps = 30;
  let x = cx + jitterN(o.seed, 0, 41) * r * 0.4;
  let y = cy + jitterN(o.seed, 0, 42) * r * 0.4;
  let a = hashN(o.seed, 43) * Math.PI * 2;
  ctx.strokeStyle = 'rgba(30, 30, 30, 0.6)';
  ctx.lineWidth = Math.max(1.2, r * 0.06);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  for (let i = 1; i <= steps; i++) {
    a += jitterN(o.seed, i, 44) * 2.4 + 0.35;
    const step = r * (0.28 + hashN(o.seed, i, 45) * 0.22);
    x += Math.cos(a) * step + jitterN(o.seed, i, variant) * 1.5;
    y += Math.sin(a) * step + jitterN(o.seed, i, variant, 5) * 1.5;
    // Pull the walk back toward the center so it stays a knot.
    x += (cx - x) * 0.16;
    y += (cy - y) * 0.16;
    ctx.lineTo(x, y);
  }
  ctx.stroke();
}
