import { CONFIG } from '../config';
import { mulberry32 } from './rng';

export interface MazeRow {
  /** World y of the row's top edge (up = smaller y). */
  yTop: number;
  yBottom: number;
  ncols: number;
  cellW: number;
  /** [ncols-1] — true: no wall between cells c and c+1. */
  joinRight: boolean[];
  /** [ncols] — true: gap in the wall above cell c (a way up). */
  openUp: boolean[];
}

export interface Wall {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/**
 * Endless upward labyrinth via Eller's algorithm: each row is generated from
 * running region sets, every region is guaranteed at least one passage
 * upward, so the maze is connected forever without ever existing in full.
 * Difficulty ramps by adding columns (narrower corridors) and lowering the
 * loop/passage probabilities (denser walls, more forced 180s).
 */
export class MazeGen {
  readonly rows: MazeRow[] = [];
  readonly walls: Wall[] = [];
  private readonly rng: () => number;
  private nextRowBottom: number;
  private rowIndex = 0;
  /** Region set id per column of the most recent row (carried upward). */
  private sets: (number | null)[] = [];
  private nextSetId = 1;
  /** X-intervals of the upward passages a forward-only player can reach.
   * The scroll never lets you backtrack a row, so plain Eller connectivity
   * is not enough: every row must open upward FROM this frontier. */
  private passages: [number, number][] | null = null;

  constructor(seed: number, startY: number) {
    this.rng = mulberry32(seed ^ 0x6d617a65); // "maze"
    this.nextRowBottom = startY;
  }

  /** Generate rows until the maze covers up to `yTop`. Returns new walls. */
  genUpTo(yTop: number): Wall[] {
    const fresh: Wall[] = [];
    while (this.nextRowBottom > yTop) {
      const before = this.walls.length;
      this.genRow();
      fresh.push(...this.walls.slice(before));
    }
    return fresh;
  }

  private level(): number {
    // Columns grow by 2 per level (odd counts keep the spawn column clear).
    return Math.min(
      Math.floor(this.rowIndex / CONFIG.maze.rowsPerRamp),
      (CONFIG.maze.ncolsMax - CONFIG.maze.ncolsStart) / 2,
    );
  }

  private genRow(): void {
    const m = CONFIG.maze;
    const d = this.level();
    const ncols = m.ncolsStart + d * 2;
    const cellW = CONFIG.view.width / ncols;
    const cellH = cellW * m.cellAspect;
    const yBottom = this.nextRowBottom;
    const yTop = yBottom - cellH;
    const loopP = Math.max(m.loopP.min, m.loopP.start - d * m.loopP.perLevel);
    const upP = Math.max(m.upP.min, m.upP.start - d * m.upP.perLevel);

    // Column count changed: regions can't be carried across — start fresh.
    // (Every fresh region then gets a guaranteed passage up, so ramp rows
    // are open breathers by construction.)
    if (this.sets.length !== ncols) {
      this.sets = new Array(ncols).fill(null);
    }
    const sets = this.sets.map((s) => (s === null ? this.nextSetId++ : s));

    // Knock through walls between neighbouring regions (and a few loops).
    const joinRight: boolean[] = new Array(ncols - 1).fill(false);
    for (let c = 0; c < ncols - 1; c++) {
      const a = sets[c]!;
      const b = sets[c + 1]!;
      if (a !== b) {
        if (this.rng() < m.joinP) {
          joinRight[c] = true;
          for (let i = 0; i < ncols; i++) if (sets[i] === b) sets[i] = a;
        }
      } else if (this.rng() < loopP) {
        joinRight[c] = true; // same region: a loop, kinder geometry
      }
    }

    // Where can a forward-only player be in this row? Cells overlapping the
    // previous row's reachable passages, expanded sideways through joins.
    const frontier: boolean[] = new Array(ncols).fill(false);
    if (this.passages === null) {
      frontier.fill(true); // first row: entered from open paper
    } else {
      for (let c = 0; c < ncols; c++) {
        const lo = c * cellW;
        const hi = lo + cellW;
        if (this.passages.some(([a, b]) => Math.max(lo, a) < Math.min(hi, b) - 1e-6)) {
          frontier[c] = true;
        }
      }
    }
    let grew = true;
    while (grew) {
      grew = false;
      for (let c = 0; c < ncols - 1; c++) {
        if (joinRight[c] && frontier[c] !== frontier[c + 1]) {
          frontier[c] = frontier[c + 1] = true;
          grew = true;
        }
      }
    }

    // Each region must escape upward at least once.
    const openUp: boolean[] = new Array(ncols).fill(false);
    const byRegion = new Map<number, number[]>();
    sets.forEach((s, c) => {
      const list = byRegion.get(s!) ?? [];
      list.push(c);
      byRegion.set(s!, list);
    });
    for (const cols of byRegion.values()) {
      for (const c of cols) if (this.rng() < upP) openUp[c] = true;
      if (!cols.some((c) => openUp[c])) {
        openUp[cols[Math.floor(this.rng() * cols.length)]!] = true;
      }
    }

    // The forward-only guarantee: the reachable frontier always opens up.
    const reachableCols = frontier.flatMap((f, c) => (f ? [c] : []));
    if (!reachableCols.some((c) => openUp[c])) {
      openUp[reachableCols[Math.floor(this.rng() * reachableCols.length)]!] = true;
    }
    this.passages = reachableCols
      .filter((c) => openUp[c])
      .map((c) => [c * cellW, (c + 1) * cellW]);

    const row: MazeRow = { yTop, yBottom, ncols, cellW, joinRight, openUp };
    this.rows.push(row);
    this.emitWalls(row);

    // Only cells with a passage carry their region into the next row.
    this.sets = sets.map((s, c) => (openUp[c] ? s : null));
    this.nextRowBottom = yTop;
    this.rowIndex++;
  }

  private emitWalls(row: MazeRow): void {
    // Vertical walls between unjoined cells.
    for (let c = 1; c < row.ncols; c++) {
      if (!row.joinRight[c - 1]) {
        const x = c * row.cellW;
        this.walls.push({ x1: x, y1: row.yBottom, x2: x, y2: row.yTop });
      }
    }
    // Horizontal top walls over closed cells, merged into runs.
    let runStart = -1;
    for (let c = 0; c <= row.ncols; c++) {
      const closed = c < row.ncols && !row.openUp[c];
      if (closed && runStart === -1) runStart = c;
      if (!closed && runStart !== -1) {
        this.walls.push({
          x1: runStart * row.cellW,
          y1: row.yTop,
          x2: c * row.cellW,
          y2: row.yTop,
        });
        runStart = -1;
      }
    }
  }

  /** Drop walls and rows fully below the cull line. */
  cull(belowY: number): void {
    let i = 0;
    while (i < this.walls.length) {
      const w = this.walls[i]!;
      if (Math.min(w.y1, w.y2) > belowY) this.walls.splice(i, 1);
      else i++;
    }
    while (this.rows.length > 0 && this.rows[0]!.yTop > belowY) this.rows.shift();
  }
}
