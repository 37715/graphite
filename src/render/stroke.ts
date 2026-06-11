import { jitterN } from './hash';

export interface StrokeOptions {
  /** Wobble amplitude in px. 0 = razor sharp (the live pencil line). */
  amp: number;
  /** Which traced frame this is — changes the wobble field entirely. */
  variant: number;
  /** Base line width in px. */
  width: number;
  /** 0..1 — how hard the pencil pressed. */
  ink: number;
  /** Draw pressure dots at the original corner points. */
  cornerDots?: boolean;
}

const SUBDIV_PX = 4;
const WOBBLE_CELL = 9; // px — spatial frequency of the wobble field

interface Pt {
  x: number;
  y: number;
}

/**
 * Draws a polyline as a graphite pencil stroke: subdivided, perpendicular
 * wobble keyed off position+variant, layered double pass for tooth.
 * Points are screen-space pixels.
 */
export function drawPencilStroke(
  ctx: CanvasRenderingContext2D,
  pts: readonly Pt[],
  o: StrokeOptions,
): void {
  if (pts.length < 2) return;

  const path = buildJitteredPath(pts, o.amp, o.variant, 0);
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Main graphite body: heavy, near-black.
  ctx.strokeStyle = `rgba(10, 10, 10, ${0.95 * o.ink})`;
  ctx.lineWidth = o.width;
  ctx.stroke(path);

  // Darker ghost pass, independently wobbled: the "tooth" of the paper.
  const ghost = buildJitteredPath(pts, Math.max(o.amp, 0.6), o.variant, 7);
  ctx.strokeStyle = `rgba(18, 18, 18, ${0.45 * o.ink})`;
  ctx.lineWidth = Math.max(1, o.width * 0.5);
  ctx.stroke(ghost);

  if (o.cornerDots) {
    ctx.fillStyle = `rgba(20, 20, 20, ${0.4 * o.ink})`;
    for (let i = 1; i < pts.length - 1; i++) {
      const p = pts[i]!;
      ctx.beginPath();
      ctx.arc(p.x, p.y, o.width * 0.85, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function buildJitteredPath(
  pts: readonly Pt[],
  amp: number,
  variant: number,
  salt: number,
): Path2D {
  const path = new Path2D();
  let started = false;

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.round(len / SUBDIV_PX));
    // Perpendicular unit vector for the wobble offset.
    const px = len === 0 ? 0 : -dy / len;
    const py = len === 0 ? 0 : dx / len;

    for (let s = i === 0 ? 0 : 1; s <= steps; s++) {
      const t = s / steps;
      const x = a.x + dx * t;
      const y = a.y + dy * t;
      const j =
        amp === 0
          ? 0
          : amp *
            jitterN(Math.round(x / WOBBLE_CELL), Math.round(y / WOBBLE_CELL), variant, salt);
      const wx = x + px * j;
      const wy = y + py * j;
      if (!started) {
        path.moveTo(wx, wy);
        started = true;
      } else {
        path.lineTo(wx, wy);
      }
    }
  }
  return path;
}
