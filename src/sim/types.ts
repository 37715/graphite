export interface Vec {
  x: number;
  y: number;
}

/** 0 = up, 1 = right, 2 = down, 3 = left. y grows downward (canvas-style). */
export type Dir = 0 | 1 | 2 | 3;

export const DIR_VEC: readonly Vec[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export type TurnInput = 'L' | 'R';

export type ObstacleKind = 'blot' | 'ring' | 'scribble';

export interface Obstacle {
  kind: ObstacleKind;
  x: number;
  y: number;
  r: number;
  /** Stable seed for deterministic per-obstacle rendering wobble/shape. */
  seed: number;
  /** Rings only: where the arc begins (radians) ... */
  arcStart?: number;
  /** ... and how far it sweeps. Less than 2*PI leaves a safe gap. */
  arcSpan?: number;
}

/** A trail corner point. The pencil tip is the implicit final point. */
export interface TrailPoint extends Vec {
  /** Sim time (ms) the corner was created — used for live/settled split. */
  t: number;
}

export type HazardKind = 'trail' | 'obstacle' | 'edge' | 'wall' | 'none';

export interface GrazeInfo {
  /** Distance from tip to nearest hazard surface (Infinity in open space). */
  dist: number;
  kind: HazardKind;
  /** Closest point on the hazard, for the renderer's graze tell. */
  point: Vec | null;
}
