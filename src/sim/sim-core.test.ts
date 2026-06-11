import { describe, expect, test } from 'vitest';
import { CONFIG, TICK_MS } from '../config';
import { Sim } from './sim';

const W = CONFIG.view.width;
const H = CONFIG.view.height;
const START_X = W / 2;
const START_Y = H * CONFIG.pencil.startYFrac;

function stepMs(sim: Sim, ms: number): void {
  const n = Math.round(ms / TICK_MS);
  for (let i = 0; i < n; i++) sim.step();
}

/** No labyrinth — controlled geometry only. */
const quiet = () => new Sim(1, { spawn: false });

describe('spawn state', () => {
  test('starts centered, low on the page, facing up, alive and healthy', () => {
    const sim = new Sim(1);
    expect(sim.tip.x).toBeCloseTo(START_X);
    expect(sim.tip.y).toBeCloseTo(START_Y);
    expect(sim.dir).toBe(0);
    expect(sim.alive).toBe(true);
    expect(sim.health).toBeCloseTo(CONFIG.health.max);
    expect(sim.multiplier).toBe(1);
    expect(sim.score).toBe(0);
    expect(sim.cameraY).toBe(0);
    expect(sim.corners.length).toBe(1); // the start point
  });
});

describe('movement & scroll', () => {
  test('drives up at pencil speed', () => {
    const sim = quiet();
    stepMs(sim, 1000);
    expect(sim.tip.y).toBeCloseTo(START_Y - CONFIG.pencil.speed, 3);
    expect(sim.tip.x).toBeCloseTo(START_X, 3);
  });

  test('camera climbs at scroll speed', () => {
    const sim = quiet();
    stepMs(sim, 1000);
    expect(sim.cameraY).toBeCloseTo(-CONFIG.scroll.speed, 3);
  });

  test('pencil clamps at the top of the view and rides the scroll', () => {
    const sim = quiet();
    stepMs(sim, 8000); // plenty of time to reach the top
    const screenY = sim.tip.y - sim.cameraY;
    expect(screenY).toBeCloseTo(CONFIG.pencil.topPad, 1);
    expect(sim.alive).toBe(true);
  });
});

describe('turn queue', () => {
  test('a single queued turn executes on the next step and adds a corner', () => {
    const sim = quiet();
    sim.enqueueTurn('L');
    sim.step();
    expect(sim.dir).toBe(3); // up -> left
    expect(sim.corners.length).toBe(2);
  });

  test('stacked turns execute with the configured delay between them', () => {
    const sim = quiet();
    sim.enqueueTurn('L');
    sim.enqueueTurn('L');
    sim.step(); // first turn fires
    expect(sim.dir).toBe(3);
    stepMs(sim, CONFIG.turn.delayMs - 20);
    expect(sim.dir).toBe(3); // second still waiting
    stepMs(sim, 40);
    expect(sim.dir).toBe(2); // left -> down
    expect(sim.corners.length).toBe(3);
  });

  test('queue depth is capped', () => {
    const sim = quiet();
    for (let i = 0; i < 7; i++) sim.enqueueTurn('L');
    stepMs(sim, 1000);
    // Only queueCap turns ever executed.
    expect(sim.corners.length).toBe(1 + CONFIG.turn.queueCap);
  });

  test('left then right is a jog: heading returns to up', () => {
    const sim = quiet();
    sim.enqueueTurn('L');
    sim.enqueueTurn('R');
    stepMs(sim, 500);
    expect(sim.dir).toBe(0);
    expect(sim.corners.length).toBe(3);
  });

  test('double-left is a 180', () => {
    const sim = quiet();
    sim.enqueueTurn('L');
    sim.enqueueTurn('L');
    stepMs(sim, 500);
    expect(sim.dir).toBe(2);
  });
});

describe('edges & health', () => {
  test('falling off the bottom of the view is instant death', () => {
    const sim = quiet();
    sim.enqueueTurn('L');
    sim.enqueueTurn('L'); // 180, now heading down
    stepMs(sim, 2500);
    expect(sim.alive).toBe(false);
  });

  test('side edge contact drains health, sustained contact kills', () => {
    const sim = quiet();
    sim.enqueueTurn('L'); // head for the left edge
    stepMs(sim, 1100); // contact recently began (~0.97s)
    expect(sim.alive).toBe(true);
    expect(sim.health).toBeLessThan(CONFIG.health.max);
    stepMs(sim, 400); // keep grinding the edge
    expect(sim.alive).toBe(false);
  });

  test('briefly clipping your own line is survivable and health regens after', () => {
    const sim = quiet();
    stepMs(sim, 500); // draw a long up-leg
    sim.enqueueTurn('L');
    sim.enqueueTurn('L');
    sim.enqueueTurn('L'); // left, down, then right — crossing the up-leg
    stepMs(sim, 320); // just past the crossing
    expect(sim.alive).toBe(true);
    const afterClip = sim.health;
    expect(afterClip).toBeLessThan(CONFIG.health.max);
    stepMs(sim, 400); // open space: regen
    expect(sim.health).toBeGreaterThan(afterClip);
    expect(sim.alive).toBe(true);
  });

  test('riding along/over your own line is free — parallel contact never drains', () => {
    const sim = quiet();
    stepMs(sim, 1000); // draw a long up-leg
    sim.enqueueTurn('L');
    sim.enqueueTurn('L'); // 180: descend beside it
    stepMs(sim, 400);
    expect(sim.alive).toBe(true);
    sim.enqueueTurn('L');
    sim.enqueueTurn('L'); // 180 again: now climbing exactly over the old line
    stepMs(sim, 300); // settled onto the line (entry corner may clip head-on)
    expect(sim.alive).toBe(true);
    const ridingHealth = sim.health;
    stepMs(sim, 400); // keep riding the line — costs nothing
    expect(sim.alive).toBe(true);
    expect(sim.health).toBeGreaterThanOrEqual(ridingHealth);
  });

  test('a head-on crossing of your own line nearly kills', () => {
    const sim = quiet();
    stepMs(sim, 500); // draw a long up-leg
    sim.enqueueTurn('L');
    sim.enqueueTurn('L');
    sim.enqueueTurn('L'); // left, down, right — crossing the up-leg head-on
    stepMs(sim, 320); // just past the crossing
    expect(sim.alive).toBe(true);
    expect(sim.health).toBeLessThan(0.5); // nearly dead from one crossing
    expect(sim.health).toBeGreaterThan(0);
  });

  test('driving straight never self-collides (fresh tail is exempt)', () => {
    const sim = quiet();
    stepMs(sim, 3000);
    expect(sim.alive).toBe(true);
    expect(sim.health).toBeCloseTo(CONFIG.health.max);
  });

  test('after death the sim freezes', () => {
    const sim = quiet();
    sim.enqueueTurn('L');
    sim.enqueueTurn('L');
    stepMs(sim, 3000);
    expect(sim.alive).toBe(false);
    const snap = JSON.stringify([sim.tip, sim.cameraY, sim.score, sim.timeMs]);
    stepMs(sim, 500);
    expect(JSON.stringify([sim.tip, sim.cameraY, sim.score, sim.timeMs])).toBe(snap);
  });
});
