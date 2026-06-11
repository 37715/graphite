import { CONFIG } from '../config';
import type { Sim } from '../sim/sim';
import type { Vec } from '../sim/types';
import { drawObstacle } from './obstacleDraw';
import { drawPencilStroke } from './stroke';

/** World units of extra coverage above the view top, so freshly spawned
 * obstacles scroll in smoothly between boil refreshes. */
const PAD_TOP_U = 90;

/** How often a new "traced frame" is drawn. ~8 fps = stop-frame boil. */
export const BOIL_INTERVAL_MS = 125;
const VARIANTS = 3;

export interface SettleSplit {
  /** Trail corners at or before the split, plus the split point itself. */
  settled: Vec[];
  /** Where the live (crisp) part of the trail begins. */
  splitPoint: Vec;
  /** Sim time of the split — corners after it belong to the live layer. */
  splitTime: number;
}

/**
 * Where the trail divides into "settled" (boiled, hand-traced) and "live"
 * (razor sharp, redrawn every frame). The split rides a fixed time behind
 * the pencil tip; on death everything settles into the artwork.
 */
export function computeSettleSplit(sim: Sim): SettleSplit {
  const corners = sim.corners;
  if (!sim.alive) {
    const settled = [...corners, { x: sim.tip.x, y: sim.tip.y }];
    return { settled, splitPoint: { x: sim.tip.x, y: sim.tip.y }, splitTime: Infinity };
  }

  const splitTime = sim.timeMs - CONFIG.trail.settleMs;
  const settled: Vec[] = [];
  let prev: { x: number; y: number; t: number } | null = null;

  for (const c of corners) {
    if (c.t <= splitTime) {
      settled.push({ x: c.x, y: c.y });
      prev = c;
    } else {
      break;
    }
  }

  if (!prev) {
    // The whole trail is younger than the settle window.
    const first = corners[0] ?? sim.tip;
    return { settled: [], splitPoint: { x: first.x, y: first.y }, splitTime };
  }

  // Interpolate the pencil's position at splitTime along the next leg
  // (constant speed makes time-lerp exact on straight segments).
  const nextIdx = settled.length;
  const next = corners[nextIdx] ?? { x: sim.tip.x, y: sim.tip.y, t: sim.timeMs };
  const denom = next.t - prev.t;
  const t = denom <= 0 ? 1 : Math.min(1, Math.max(0, (splitTime - prev.t) / denom));
  const splitPoint = {
    x: prev.x + (next.x - prev.x) * t,
    y: prev.y + (next.y - prev.y) * t,
  };
  settled.push(splitPoint);
  return { settled, splitPoint, splitTime };
}

/**
 * The slow layer: settled trail + obstacles pre-rendered into an offscreen
 * canvas at ~8 fps with a fresh wobble variant each tick. Between ticks it
 * is only blitted (translated to follow the camera), so the expensive
 * aesthetic never touches the per-frame budget.
 */
export class BoilLayer {
  private readonly canvas = document.createElement('canvas');
  private readonly ctx = this.canvas.getContext('2d')!;
  private snapCameraY = 0;
  private split: SettleSplit = { settled: [], splitPoint: { x: 0, y: 0 }, splitTime: -Infinity };
  private variant = 0;
  private lastRefreshAt = -Infinity;
  private scale = 1;
  private padTopPx = 0;

  resize(paperWpx: number, paperHpx: number, scale: number): void {
    this.scale = scale;
    this.padTopPx = Math.ceil(PAD_TOP_U * scale);
    this.canvas.width = Math.max(1, Math.ceil(paperWpx));
    this.canvas.height = Math.max(1, Math.ceil(paperHpx) + this.padTopPx);
    this.lastRefreshAt = -Infinity; // force re-render
  }

  /** The live layer must start its crisp trail where this snapshot ended. */
  get snapshotSplit(): SettleSplit {
    return this.split;
  }

  maybeRefresh(sim: Sim, nowMs: number, force = false): void {
    if (!force && nowMs - this.lastRefreshAt < BOIL_INTERVAL_MS) return;
    this.lastRefreshAt = nowMs;
    this.variant = (this.variant + 1) % VARIANTS;
    this.refresh(sim);
  }

  private refresh(sim: Sim): void {
    const { ctx, scale } = this;
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    this.snapCameraY = sim.cameraY;
    this.split = computeSettleSplit(sim);

    const view = {
      toX: (x: number) => x * scale,
      toY: (y: number) => (y - this.snapCameraY) * scale + this.padTopPx,
      scale,
    };

    // The labyrinth: lighter "printed" pencil, corners overshooting like
    // quick sketch lines, so the player's heavy black trail stays readable.
    const over = CONFIG.maze.overshoot;
    for (const w of sim.walls) {
      const dx = w.x2 - w.x1;
      const dy = w.y2 - w.y1;
      const len = Math.hypot(dx, dy);
      if (len === 0) continue;
      const ux = (dx / len) * over;
      const uy = (dy / len) * over;
      drawPencilStroke(
        ctx,
        [
          { x: view.toX(w.x1 - ux), y: view.toY(w.y1 - uy) },
          { x: view.toX(w.x2 + ux), y: view.toY(w.y2 + uy) },
        ],
        {
          amp: 1.3,
          variant: this.variant,
          width: Math.max(2.4, 3.0 * scale),
          ink: 0.5,
        },
      );
    }

    for (const o of sim.obstacles) drawObstacle(ctx, o, this.variant, view);

    if (this.split.settled.length >= 2) {
      drawPencilStroke(
        ctx,
        this.split.settled.map((p) => ({ x: view.toX(p.x), y: view.toY(p.y) })),
        {
          amp: 1.5,
          variant: this.variant,
          width: Math.max(3.2, 4.2 * scale),
          ink: 1,
          cornerDots: true,
        },
      );
    }
  }

  /** Blit the snapshot, translated to the camera's current position. */
  composite(ctx: CanvasRenderingContext2D, sim: Sim, paperX: number, paperY: number): void {
    const dy = (this.snapCameraY - sim.cameraY) * this.scale - this.padTopPx;
    ctx.drawImage(this.canvas, paperX, paperY + dy);
  }
}
