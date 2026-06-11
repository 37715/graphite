import { CONFIG } from '../config';
import { distToArcBand } from './geometry';
import type { Obstacle, Vec } from './types';

/** Scribbles read as smaller than their sprite: forgiving hitbox. */
const SCRIBBLE_HITBOX = 0.75;

export interface SurfaceHit {
  /** Distance to the hazard surface; negative means inside it. */
  dist: number;
  /** A point on (or toward) the surface, for the renderer's graze tell. */
  point: Vec;
}

export function surfaceDist(o: Obstacle, p: Vec): SurfaceHit {
  const dx = p.x - o.x;
  const dy = p.y - o.y;
  const d = Math.hypot(dx, dy);

  if (o.kind === 'ring') {
    const dist = distToArcBand(p, o, o.r, o.arcStart ?? 0, o.arcSpan ?? Math.PI * 2, CONFIG.collide.ringBand);
    return { dist, point: pointOnCircle(o, dx, dy, d) };
  }

  const effR = o.kind === 'scribble' ? o.r * SCRIBBLE_HITBOX : o.r;
  return { dist: d - effR, point: pointOnCircle(o, dx, dy, d, effR) };
}

function pointOnCircle(o: Obstacle, dx: number, dy: number, d: number, r = o.r): Vec {
  if (d === 0) return { x: o.x, y: o.y };
  return { x: o.x + (dx / d) * r, y: o.y + (dy / d) * r };
}
