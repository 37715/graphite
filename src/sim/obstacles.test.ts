import { describe, expect, test } from 'vitest';
import { distToArcBand } from './geometry';
import { surfaceDist } from './obstacles';
import type { Obstacle } from './types';

describe('distToArcBand', () => {
  const C = { x: 0, y: 0 };

  test('full circle: center of the hole is r - band away', () => {
    expect(distToArcBand({ x: 0, y: 0 }, C, 30, 0, Math.PI * 2, 6)).toBeCloseTo(24);
  });

  test('full circle: outside point measures to the outer band edge', () => {
    expect(distToArcBand({ x: 50, y: 0 }, C, 30, 0, Math.PI * 2, 6)).toBeCloseTo(14);
  });

  test('on the band the distance is negative (inside the stroke)', () => {
    expect(distToArcBand({ x: 30, y: 0 }, C, 30, 0, Math.PI * 2, 6)).toBeCloseTo(-6);
  });

  test('point across the gap measures to the nearest arc endpoint', () => {
    // Arc covers angles [0, pi]; the point sits at angle -pi/2, in the gap.
    const d = distToArcBand({ x: 0, y: -10 }, C, 10, 0, Math.PI, 2);
    expect(d).toBeCloseTo(Math.hypot(10, 10) - 2);
  });

  test('point at an angle inside the span uses the band distance', () => {
    const d = distToArcBand({ x: 0, y: 10 }, C, 10, 0, Math.PI, 2);
    expect(d).toBeCloseTo(-2);
  });
});

describe('surfaceDist', () => {
  test('blot is a solid disc', () => {
    const o: Obstacle = { kind: 'blot', x: 0, y: 0, r: 10, seed: 1 };
    expect(surfaceDist(o, { x: 25, y: 0 }).dist).toBeCloseTo(15);
    expect(surfaceDist(o, { x: 0, y: 0 }).dist).toBeLessThan(0);
  });

  test('scribble is a solid disc with a reduced effective radius', () => {
    const o: Obstacle = { kind: 'scribble', x: 0, y: 0, r: 20, seed: 1 };
    expect(surfaceDist(o, { x: 25, y: 0 }).dist).toBeCloseTo(25 - 20 * 0.75);
  });

  test('ring hole is open space, its band is solid', () => {
    const o: Obstacle = {
      kind: 'ring',
      x: 0,
      y: 0,
      r: 30,
      seed: 1,
      arcStart: 0,
      arcSpan: Math.PI * 2,
    };
    expect(surfaceDist(o, { x: 0, y: 0 }).dist).toBeCloseTo(24); // hole center
    expect(surfaceDist(o, { x: 30, y: 0 }).dist).toBeLessThan(0); // on the band
  });
});
