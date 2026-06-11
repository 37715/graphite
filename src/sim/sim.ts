import { CONFIG, TICK_MS } from '../config';
import { closestPointOnSeg, collidableSegments, distPointSeg } from './geometry';
import { surfaceDist } from './obstacles';
import { mulberry32 } from './rng';
import type { Dir, GrazeInfo, Obstacle, TrailPoint, TurnInput, Vec } from './types';
import { DIR_VEC } from './types';

const DT = TICK_MS / 1000;
const TAU = Math.PI * 2;

interface HazardHit {
  dist: number;
  kind: GrazeInfo['kind'];
  point: Vec | null;
  /** For trail hits: is the nearest segment vertical? (Segments are axis-aligned.) */
  trailVertical?: boolean;
}

export interface SimOptions {
  spawnObstacles?: boolean;
}

/**
 * The whole game, as pure deterministic logic. No canvas, no DOM, no clocks:
 * call `step()` once per fixed tick, feed turns via `enqueueTurn()`.
 * Same seed + same enqueue schedule = identical run, on any machine.
 */
export class Sim {
  tip: Vec;
  dir: Dir = 0;
  corners: TrailPoint[] = [];
  obstacles: Obstacle[] = [];
  cameraY = 0;
  health: number = CONFIG.health.max;
  multiplier = 1;
  score = 0;
  alive = true;
  timeMs = 0;
  graze: GrazeInfo = { dist: Infinity, kind: 'none', point: null };
  /** World units of net upward progress (new ground only). */
  heightClimbed = 0;

  private queue: TurnInput[] = [];
  private lastTurnAt = -Infinity;
  private minY: number;
  private readonly rng: () => number;
  private readonly spawnEnabled: boolean;
  private nextSpawnY: number;

  constructor(seed = 1, opts: SimOptions = {}) {
    this.rng = mulberry32(seed);
    this.spawnEnabled = opts.spawnObstacles ?? true;
    const startY = CONFIG.view.height * CONFIG.pencil.startYFrac;
    this.tip = { x: CONFIG.view.width / 2, y: startY };
    this.minY = startY;
    this.nextSpawnY = startY - CONFIG.spawn.graceHeight;
    this.corners.push({ x: this.tip.x, y: this.tip.y, t: 0 });
  }

  enqueueTurn(turn: TurnInput): void {
    if (!this.alive) return;
    if (this.queue.length >= CONFIG.turn.queueCap) return;
    this.queue.push(turn);
  }

  /** Mainly for tests and scripted layouts; the spawner uses it too. */
  addObstacle(o: Obstacle): void {
    this.obstacles.push(o);
  }

  step(): void {
    if (!this.alive) return;
    this.timeMs += TICK_MS;

    // Execute at most one queued turn per tick, spaced by the turn delay.
    if (this.queue.length > 0 && this.timeMs >= this.lastTurnAt + CONFIG.turn.delayMs) {
      const turn = this.queue.shift()!;
      this.corners.push({ x: this.tip.x, y: this.tip.y, t: this.timeMs });
      this.dir = ((this.dir + (turn === 'L' ? 3 : 1)) % 4) as Dir;
      this.lastTurnAt = this.timeMs;
    }

    // Move pencil; scroll camera.
    const v = DIR_VEC[this.dir]!;
    this.tip.x += v.x * CONFIG.pencil.speed * DT;
    this.tip.y += v.y * CONFIG.pencil.speed * DT;
    this.cameraY -= CONFIG.scroll.speed * DT;

    // Top of view clamps the pencil (you can't outrun the scroll).
    const minTipY = this.cameraY + CONFIG.pencil.topPad;
    if (this.tip.y < minTipY) this.tip.y = minTipY;

    // The scroll caught you: instant death.
    if (this.tip.y - this.cameraY >= CONFIG.view.height) {
      this.alive = false;
      return;
    }

    // Score only ever accrues on new ground, so old height can't be farmed.
    if (this.tip.y < this.minY) {
      const gained = this.minY - this.tip.y;
      this.minY = this.tip.y;
      this.heightClimbed += gained;
      this.score += gained * this.multiplier;
    }

    this.resolveHazards();
    if (this.health <= 0) {
      this.health = 0;
      this.alive = false;
      return;
    }

    if (this.spawnEnabled) this.spawn();
    this.cull();
  }

  private resolveHazards(): void {
    const contact = this.nearestHazard(CONFIG.trail.selfIgnoreLength);

    if (contact.dist < CONFIG.collide.hitRadius) {
      let rate =
        contact.kind === 'obstacle' ? CONFIG.health.drainObstacle : CONFIG.health.drainTrail;
      // Going back over your own line: contact with a segment parallel to
      // your heading is not a clip, it's a retrace — nearly instant death.
      const headingVertical = this.dir % 2 === 0;
      if (contact.kind === 'trail' && contact.trailVertical === headingVertical) {
        rate *= CONFIG.health.retraceMult;
      }
      this.health -= rate * DT;
    } else {
      this.health = Math.min(CONFIG.health.max, this.health + CONFIG.health.regen * DT);
    }

    // Graze uses a longer tip-exempt trail so your own fresh line can't feed it.
    this.graze = this.nearestHazard(CONFIG.graze.selfIgnoreLength);
    const { radius, gainMax, decay, maxMultiplier } = CONFIG.graze;
    const hitR = CONFIG.collide.hitRadius;
    if (this.graze.dist >= hitR && this.graze.dist < radius) {
      const closeness = 1 - (this.graze.dist - hitR) / (radius - hitR);
      this.multiplier = Math.min(maxMultiplier, this.multiplier + gainMax * closeness * DT);
    } else if (this.graze.dist >= radius) {
      this.multiplier = Math.max(1, this.multiplier - decay * DT);
    }
  }

  private nearestHazard(trailIgnoreLen: number): HazardHit {
    const best: HazardHit = { dist: Infinity, kind: 'none', point: null };

    for (const [a, b] of collidableSegments(this.corners, this.tip, trailIgnoreLen)) {
      const d = distPointSeg(this.tip, a, b);
      if (d < best.dist) {
        best.dist = d;
        best.kind = 'trail';
        best.point = closestPointOnSeg(this.tip, a, b);
        best.trailVertical = a.x === b.x;
      }
    }

    for (const o of this.obstacles) {
      const hit = surfaceDist(o, this.tip);
      if (hit.dist < best.dist) {
        best.dist = hit.dist;
        best.kind = 'obstacle';
        best.point = hit.point;
      }
    }

    const distLeft = this.tip.x;
    const distRight = CONFIG.view.width - this.tip.x;
    if (distLeft < best.dist) {
      best.dist = distLeft;
      best.kind = 'edge';
      best.point = { x: 0, y: this.tip.y };
    }
    if (distRight < best.dist) {
      best.dist = distRight;
      best.kind = 'edge';
      best.point = { x: CONFIG.view.width, y: this.tip.y };
    }

    return best;
  }

  /** Keep the page seeded with hazards a bit above the view top. */
  private spawn(): void {
    const s = CONFIG.spawn;
    while (this.nextSpawnY > this.cameraY - s.aheadMargin) {
      const roll = this.rng();
      const kind = roll < 0.4 ? 'blot' : roll < 0.7 ? 'ring' : 'scribble';
      const o: Obstacle = {
        kind,
        x: s.sideMargin + this.rng() * (CONFIG.view.width - 2 * s.sideMargin),
        y: this.nextSpawnY,
        r: s.minRadius + this.rng() * (s.maxRadius - s.minRadius),
        seed: Math.floor(this.rng() * 0x7fffffff),
      };
      if (kind === 'ring') {
        const gapHalf = 0.45 + this.rng() * 0.35;
        o.arcStart = this.rng() * TAU;
        o.arcSpan = TAU - 2 * gapHalf;
      }
      this.addObstacle(o);
      this.nextSpawnY -= s.minGapY + this.rng() * (s.maxGapY - s.minGapY);
    }
  }

  private cull(): void {
    const cullY = this.cameraY + CONFIG.view.height + CONFIG.trail.cullMargin;
    // Drop the oldest corner while the whole oldest segment is below the cull line.
    while (
      this.corners.length >= 2 &&
      this.corners[0]!.y > cullY &&
      this.corners[1]!.y > cullY
    ) {
      this.corners.shift();
    }
    this.obstacles = this.obstacles.filter((o) => o.y - o.r <= cullY);
  }
}
