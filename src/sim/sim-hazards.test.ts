import { describe, expect, test } from 'vitest';
import { CONFIG, TICK_MS } from '../config';
import { Sim } from './sim';
import type { Obstacle } from './types';

const W = CONFIG.view.width;
const START_X = W / 2;
const START_Y = CONFIG.view.height * CONFIG.pencil.startYFrac;

function stepMs(sim: Sim, ms: number): void {
  const n = Math.round(ms / TICK_MS);
  for (let i = 0; i < n; i++) sim.step();
}

const quiet = () => new Sim(1, { spawn: false });

describe('graze multiplier', () => {
  test('stays exactly 1 in open space', () => {
    const sim = quiet();
    stepMs(sim, 1000);
    expect(sim.multiplier).toBe(1);
  });

  test('rises when passing close to a hazard, then decays back toward 1', () => {
    const sim = quiet();
    // A blot just to the right of the pencil's path, 200 units ahead.
    sim.addObstacle({ kind: 'blot', x: START_X + 18, y: START_Y - 200, r: 10, seed: 1 });
    let peak = 1;
    for (let i = 0; i < 1700 / TICK_MS; i++) {
      sim.step();
      peak = Math.max(peak, sim.multiplier);
    }
    expect(peak).toBeGreaterThan(1.1);
    const afterPass = sim.multiplier;
    stepMs(sim, 2000); // open space: decay
    expect(sim.multiplier).toBeLessThan(afterPass);
    expect(sim.multiplier).toBeGreaterThanOrEqual(1);
  });

  test('grazing own line after a 180 comb builds multiplier', () => {
    const sim = quiet();
    stepMs(sim, 500); // long up-leg
    sim.enqueueTurn('L');
    sim.enqueueTurn('L'); // 180: descend alongside the up-leg
    stepMs(sim, 450);
    expect(sim.alive).toBe(true);
    expect(sim.multiplier).toBeGreaterThan(1.1);
  });
});

describe('score', () => {
  test('accrues as height climbed times multiplier', () => {
    const sim = quiet();
    stepMs(sim, 1000);
    expect(sim.score).toBeCloseTo(CONFIG.pencil.speed, 3);
  });

  test('does not accrue while descending or re-climbing old ground', () => {
    const sim = quiet();
    stepMs(sim, 1000);
    const before = sim.score;
    sim.enqueueTurn('L');
    sim.enqueueTurn('L'); // head back down
    stepMs(sim, 400);
    expect(sim.score).toBe(before);
    sim.enqueueTurn('L');
    sim.enqueueTurn('L'); // back up over old ground
    stepMs(sim, 350);
    expect(sim.score).toBe(before);
  });
});

describe('obstacles', () => {
  test('driving into a large blot kills via fast drain', () => {
    const sim = quiet();
    sim.addObstacle({ kind: 'blot', x: START_X, y: START_Y - 150, r: 40, seed: 1 });
    stepMs(sim, 1200);
    expect(sim.alive).toBe(false);
  });

  test('threading a coffee ring through its gap: hole is safe, band hurts', () => {
    const sim = quiet();
    const g = 0.6; // half-width of the gap, centered at angle pi/2 (page-down)
    const ring: Obstacle = {
      kind: 'ring',
      x: START_X,
      y: START_Y - 250,
      r: 30,
      seed: 1,
      arcStart: Math.PI / 2 + g,
      arcSpan: Math.PI * 2 - 2 * g,
    };
    sim.addObstacle(ring);
    stepMs(sim, 2100); // enter via the gap, exit through the top band
    expect(sim.alive).toBe(true);
    expect(sim.health).toBeLessThan(CONFIG.health.max); // paid for the band exit
    expect(sim.multiplier).toBeGreaterThan(1); // threading grazes
  });
});

describe('maze walls', () => {
  test('the labyrinth appears above the grace zone, inside the page', () => {
    const sim = new Sim(7);
    stepMs(sim, 4000);
    expect(sim.walls.length).toBeGreaterThan(0);
    for (const w of sim.walls) {
      for (const x of [w.x1, w.x2]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(W);
      }
      // Nothing below the grace zone.
      expect(Math.max(w.y1, w.y2)).toBeLessThanOrEqual(
        START_Y - CONFIG.maze.graceHeight + 1e-6,
      );
    }
  });

  test('same seed builds the same labyrinth', () => {
    const a = new Sim(7);
    const b = new Sim(7);
    const c = new Sim(8);
    stepMs(a, 3000);
    stepMs(b, 3000);
    stepMs(c, 3000);
    expect(JSON.stringify(a.walls)).toBe(JSON.stringify(b.walls));
    expect(JSON.stringify(a.walls)).not.toBe(JSON.stringify(c.walls));
  });

  test('quiet sims have no labyrinth', () => {
    const sim = quiet();
    stepMs(sim, 4000);
    expect(sim.walls.length).toBe(0);
  });

  test('wall contact drains health; sustained contact kills', () => {
    const sim = quiet();
    // A horizontal wall dead ahead, spanning the pencil's column.
    sim.addWall({ x1: START_X - 40, y1: START_Y - 150, x2: START_X + 40, y2: START_Y - 150 });
    stepMs(sim, 1000); // reaches it at ~0.97s of climb... contact begins earlier
    stepMs(sim, 600); // grind into it
    expect(sim.alive).toBe(false);
  });

  test('squeezing alongside a wall feeds the multiplier', () => {
    const sim = quiet();
    // A vertical wall parallel to the climb, 12u to the right.
    sim.addWall({
      x1: START_X + 12,
      y1: START_Y - 100,
      x2: START_X + 12,
      y2: START_Y - 300,
    });
    stepMs(sim, 1800);
    expect(sim.alive).toBe(true);
    expect(sim.health).toBeCloseTo(CONFIG.health.max); // never touched it
    expect(sim.multiplier).toBeGreaterThan(1.3);
  });

  test('walls scrolled far below the view are culled', () => {
    const sim = quiet();
    const lowWall = { x1: 10, y1: START_Y + 2000, x2: 60, y2: START_Y + 2000 };
    sim.addWall(lowWall);
    stepMs(sim, 200);
    expect(sim.walls.some((w) => w.y1 === lowWall.y1)).toBe(false);
  });
});

describe('determinism', () => {
  test('same seed and input schedule produce identical runs', () => {
    const schedule = new Map<number, 'L' | 'R'>([
      [50, 'L'],
      [70, 'R'],
      [300, 'L'],
      [320, 'L'],
      [700, 'R'],
      [1500, 'L'],
      [1520, 'R'],
    ]);
    const run = () => {
      const sim = new Sim(42);
      for (let tick = 0; tick < 2400; tick++) {
        const turn = schedule.get(tick);
        if (turn) sim.enqueueTurn(turn);
        sim.step();
      }
      return JSON.stringify({
        tip: sim.tip,
        dir: sim.dir,
        corners: sim.corners,
        obstacles: sim.obstacles,
        walls: sim.walls,
        cameraY: sim.cameraY,
        health: sim.health,
        multiplier: sim.multiplier,
        score: sim.score,
        alive: sim.alive,
        timeMs: sim.timeMs,
      });
    };
    expect(run()).toBe(run());
  });
});
