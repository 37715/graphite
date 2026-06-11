import { describe, expect, test } from 'vitest';
import { distPointSeg, closestPointOnSeg, collidableSegments } from './geometry';
import type { TrailPoint, Vec } from './types';

const P = (x: number, y: number): Vec => ({ x, y });
const TP = (x: number, y: number, t = 0): TrailPoint => ({ x, y, t });

describe('distPointSeg', () => {
  test('perpendicular distance to segment interior', () => {
    expect(distPointSeg(P(5, 3), P(0, 0), P(10, 0))).toBeCloseTo(3);
  });

  test('distance to nearest endpoint when beyond segment end', () => {
    expect(distPointSeg(P(13, 4), P(0, 0), P(10, 0))).toBeCloseTo(5);
  });

  test('zero when on the segment', () => {
    expect(distPointSeg(P(4, 0), P(0, 0), P(10, 0))).toBeCloseTo(0);
  });

  test('degenerate zero-length segment acts as a point', () => {
    expect(distPointSeg(P(3, 4), P(0, 0), P(0, 0))).toBeCloseTo(5);
  });
});

describe('closestPointOnSeg', () => {
  test('projects onto segment interior', () => {
    expect(closestPointOnSeg(P(5, 3), P(0, 0), P(10, 0))).toEqual(P(5, 0));
  });

  test('clamps to endpoint', () => {
    expect(closestPointOnSeg(P(-2, 3), P(0, 0), P(10, 0))).toEqual(P(0, 0));
  });
});

describe('collidableSegments', () => {
  // Trail: corners (0,100) -> (0,50) -> (30,50), tip at (30,40).
  // Path from tip backwards: 10 up-leg... wait, tip-to-last-corner is the head.
  const corners = [TP(0, 100), TP(0, 50), TP(30, 50)];
  const tip = P(30, 40);

  test('with zero ignore length, every segment is collidable', () => {
    const segs = collidableSegments(corners, tip, 0);
    expect(segs).toEqual([
      [P(0, 100), P(0, 50)],
      [P(0, 50), P(30, 50)],
      [P(30, 50), P(30, 40)],
    ]);
  });

  test('ignore length trims the path nearest the tip', () => {
    // Tip-side path: head segment is 10 long, then the (0,50)->(30,50) leg is 30.
    // Ignoring 25 should drop the head entirely and trim 15 off the middle leg.
    const segs = collidableSegments(corners, tip, 25);
    expect(segs).toEqual([
      [P(0, 100), P(0, 50)],
      [P(0, 50), P(15, 50)],
    ]);
  });

  test('ignore length swallowing the whole trail yields nothing', () => {
    const segs = collidableSegments(corners, tip, 1000);
    expect(segs).toEqual([]);
  });

  test('empty trail (no corners yet) yields nothing', () => {
    expect(collidableSegments([], tip, 0)).toEqual([]);
  });
});
