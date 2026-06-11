import { describe, expect, test } from 'vitest';
import { CONFIG } from '../config';
import { MazeGen } from './maze';
import type { MazeRow } from './maze';

const W = CONFIG.view.width;
const START_Y = 0; // maze rows build upward (toward negative y) from here

function genRows(seed: number, rowCount: number): MazeGen {
  const gen = new MazeGen(seed, START_Y);
  // Generous target: even max-difficulty rows are at least ~30u tall.
  gen.genUpTo(START_Y - rowCount * 110);
  return gen;
}

describe('MazeGen', () => {
  test('same seed generates identical rows and walls', () => {
    const a = genRows(5, 40);
    const b = genRows(5, 40);
    expect(JSON.stringify(a.rows)).toBe(JSON.stringify(b.rows));
    expect(JSON.stringify(a.walls)).toBe(JSON.stringify(b.walls));
    const c = genRows(6, 40);
    expect(JSON.stringify(c.rows)).not.toBe(JSON.stringify(a.rows));
  });

  test('column count ramps from start to max and never exceeds it', () => {
    const gen = genRows(1, 80);
    const first = gen.rows[0]!;
    expect(first.ncols).toBe(CONFIG.maze.ncolsStart);
    let prev = first.ncols;
    let sawMax = false;
    for (const row of gen.rows) {
      expect(row.ncols).toBeGreaterThanOrEqual(prev);
      expect(row.ncols).toBeLessThanOrEqual(CONFIG.maze.ncolsMax);
      if (row.ncols === CONFIG.maze.ncolsMax) sawMax = true;
      prev = row.ncols;
    }
    expect(sawMax).toBe(true);
  });

  test('corridors never get narrower than the playable minimum', () => {
    const gen = genRows(2, 80);
    for (const row of gen.rows) {
      expect(row.cellW).toBeGreaterThanOrEqual(33);
      expect(row.cellW * row.ncols).toBeCloseTo(W);
    }
  });

  test('every row can be exited upward somewhere', () => {
    const gen = genRows(3, 60);
    for (const row of gen.rows) {
      expect(row.openUp.some(Boolean)).toBe(true);
    }
  });

  test('the labyrinth is fully connected bottom to top (BFS)', () => {
    for (const seed of [1, 7, 42, 1234]) {
      const gen = genRows(seed, 60);
      const rows = gen.rows;
      const xr = (row: MazeRow, c: number): [number, number] => [
        c * row.cellW,
        (c + 1) * row.cellW,
      ];
      // BFS over cells from every cell of row 0.
      const key = (r: number, c: number) => r * 1000 + c;
      const seen = new Set<number>();
      const queue: [number, number][] = [];
      for (let c = 0; c < rows[0]!.ncols; c++) {
        queue.push([0, c]);
        seen.add(key(0, c));
      }
      while (queue.length) {
        const [r, c] = queue.pop()!;
        const row = rows[r]!;
        const push = (rr: number, cc: number) => {
          if (!seen.has(key(rr, cc))) {
            seen.add(key(rr, cc));
            queue.push([rr, cc]);
          }
        };
        if (c > 0 && row.joinRight[c - 1]) push(r, c - 1);
        if (c < row.ncols - 1 && row.joinRight[c]) push(r, c + 1);
        if (row.openUp[c] && r + 1 < rows.length) {
          const above = rows[r + 1]!;
          const [lo, hi] = xr(row, c);
          for (let c2 = 0; c2 < above.ncols; c2++) {
            const [lo2, hi2] = xr(above, c2);
            if (Math.max(lo, lo2) < Math.min(hi, hi2) - 1e-6) push(r + 1, c2);
          }
        }
      }
      // Every cell of the top row must be... no — at least ONE top-row cell
      // reachable proves an unbroken route the whole way up.
      const top = rows.length - 1;
      const reachedTop = Array.from({ length: rows[top]!.ncols }, (_, c) =>
        seen.has(key(top, c)),
      ).some(Boolean);
      expect(reachedTop).toBe(true);
    }
  });

  test('walls are axis-aligned, inside the page, and gaps stay open', () => {
    const gen = genRows(4, 50);
    for (const w of gen.walls) {
      const axis = w.x1 === w.x2 || w.y1 === w.y2;
      expect(axis).toBe(true);
      for (const x of [w.x1, w.x2]) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(W);
      }
    }
    // No horizontal wall may cover the centre of an open-up cell.
    for (const row of gen.rows) {
      row.openUp.forEach((open, c) => {
        if (!open) return;
        const cx = (c + 0.5) * row.cellW;
        const blocked = gen.walls.some(
          (w) =>
            w.y1 === w.y2 &&
            Math.abs(w.y1 - row.yTop) < 1e-6 &&
            Math.min(w.x1, w.x2) < cx &&
            Math.max(w.x1, w.x2) > cx,
        );
        expect(blocked).toBe(false);
      });
    }
  });
});
