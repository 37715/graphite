import { describe, expect, test } from 'vitest';
import { CONFIG, TICK_MS } from '../config';
import { Sim } from './sim';
import type { Obstacle } from './types';

const START_Y = CONFIG.view.height * CONFIG.pencil.startYFrac;

function stepMs(sim: Sim, ms: number): void {
  const n = Math.round(ms / TICK_MS);
  for (let i = 0; i < n; i++) sim.step();
}

const quiet = () => new Sim(1, { spawnObstacles: false });

describe('graze multiplier', () => {
  test('stays exactly 1 in open space', () => {
    const sim = quiet();
    stepMs(sim, 1000);
    expect(sim.multiplier).toBe(1);
  });

  test('rises when passing close to a hazard, then decays back toward 1', () => {
    const sim = quiet();
    // A blot just to the right of the pencil's path, 200 units ahead.
    sim.addObstacle({ kind: 'blot', x: 290, y: START_Y - 200, r: 10, seed: 1 });
    let peak = 1;
    for (let i = 0; i < 1200 / TICK_MS; i++) {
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
    expect(sim.score).toBeCloseTo(CONFIG.pencil.speed, 3); // 200u at x1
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
    sim.addObstacle({ kind: 'blot', x: 270, y: START_Y - 150, r: 40, seed: 1 });
    stepMs(sim, 1000);
    expect(sim.alive).toBe(false);
  });

  test('threading a coffee ring through its gap: hole is safe, band hurts', () => {
    const sim = quiet();
    const g = 0.6; // half-width of the gap, centered at angle pi/2 (page-down)
    const ring: Obstacle = {
      kind: 'ring',
      x: 270,
      y: START_Y - 250,
      r: 30,
      seed: 1,
      arcStart: Math.PI / 2 + g,
      arcSpan: Math.PI * 2 - 2 * g,
    };
    sim.addObstacle(ring);
    stepMs(sim, 1600); // enter via the gap, exit through the top band
    expect(sim.alive).toBe(true);
    expect(sim.health).toBeLessThan(CONFIG.health.max); // paid for the band exit
    expect(sim.multiplier).toBeGreaterThan(1); // threading the hole grazes
  });
});

describe('spawner', () => {
  test('spawns obstacles within side margins after the grace height', () => {
    const sim = new Sim(7);
    stepMs(sim, 12000);
    expect(sim.obstacles.length).toBeGreaterThan(0);
    for (const o of sim.obstacles) {
      expect(o.x).toBeGreaterThanOrEqual(CONFIG.spawn.sideMargin);
      expect(o.x).toBeLessThanOrEqual(CONFIG.view.width - CONFIG.spawn.sideMargin);
      expect(o.r).toBeGreaterThanOrEqual(CONFIG.spawn.minRadius);
      expect(o.r).toBeLessThanOrEqual(CONFIG.spawn.maxRadius);
    }
  });

  test('same seed spawns identical layouts, different seeds differ', () => {
    const a = new Sim(7);
    const b = new Sim(7);
    const c = new Sim(8);
    stepMs(a, 12000);
    stepMs(b, 12000);
    stepMs(c, 12000);
    expect(JSON.stringify(a.obstacles)).toBe(JSON.stringify(b.obstacles));
    expect(JSON.stringify(a.obstacles)).not.toBe(JSON.stringify(c.obstacles));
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
