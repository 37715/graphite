import type { TrailPoint, Vec } from './types';

export type Segment = [Vec, Vec];

export function closestPointOnSeg(p: Vec, a: Vec, b: Vec): Vec {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) return { x: a.x, y: a.y };
  let t = ((p.x - a.x) * abx + (p.y - a.y) * aby) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return { x: a.x + abx * t, y: a.y + aby * t };
}

export function distPointSeg(p: Vec, a: Vec, b: Vec): number {
  const c = closestPointOnSeg(p, a, b);
  return Math.hypot(p.x - c.x, p.y - c.y);
}

const TAU = Math.PI * 2;

/**
 * Distance from `p` to a stroked arc (a circular band of half-thickness
 * `band` along radius `r`, sweeping `arcSpan` radians from `arcStart`).
 * Negative inside the stroke. Outside the angular span, measures to the
 * nearest arc endpoint — so the gap in a coffee ring is genuinely open.
 */
export function distToArcBand(
  p: Vec,
  c: Vec,
  r: number,
  arcStart: number,
  arcSpan: number,
  band: number,
): number {
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  const rel = (((Math.atan2(dy, dx) - arcStart) % TAU) + TAU) % TAU;
  if (rel <= arcSpan) {
    return Math.abs(Math.hypot(dx, dy) - r) - band;
  }
  const endA = arcStart + arcSpan;
  const d0 = Math.hypot(p.x - (c.x + r * Math.cos(arcStart)), p.y - (c.y + r * Math.sin(arcStart)));
  const d1 = Math.hypot(p.x - (c.x + r * Math.cos(endA)), p.y - (c.y + r * Math.sin(endA)));
  return Math.min(d0, d1) - band;
}

/**
 * The trail as collidable segments, excluding the path within `ignoreLen`
 * of the tip (measured along the polyline) so the pencil never collides
 * with the line it is currently drawing.
 *
 * `corners` are oldest-first; the head segment runs from the last corner
 * to `tip`.
 */
export function collidableSegments(
  corners: readonly TrailPoint[],
  tip: Vec,
  ignoreLen: number,
): Segment[] {
  if (corners.length === 0) return [];

  // Build the full point list oldest -> tip, then trim from the tip end.
  const pts: Vec[] = [...corners, tip];
  let remaining = ignoreLen;
  let end = pts.length - 1; // index of the last usable point

  while (end > 0 && remaining > 0) {
    const a = pts[end - 1]!;
    const b = pts[end]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len <= remaining) {
      remaining -= len;
      end--;
    } else {
      // Trim partway along this segment, from the b (tip) side.
      const t = remaining / len;
      pts[end] = { x: b.x + (a.x - b.x) * t, y: b.y + (a.y - b.y) * t };
      remaining = 0;
    }
  }
  if (end === 0) return [];

  const segs: Segment[] = [];
  for (let i = 0; i < end; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    if (a.x === b.x && a.y === b.y) continue;
    segs.push([{ x: a.x, y: a.y }, { x: b.x, y: b.y }]);
  }
  return segs;
}
