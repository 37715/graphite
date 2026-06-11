// Quick reachability tracer for MazeGen (run with: npx tsx or via vite-node).
// Uses the built TS via vitest's node loader is overkill — re-implement? No:
// import through vite-node.
import { createServer } from 'vite';

const server = await createServer({ server: { middlewareMode: true } });
const { MazeGen } = await server.ssrLoadModule('/src/sim/maze.ts');

for (const seed of [1, 7, 42, 1234]) {
  const gen = new MazeGen(seed, 0);
  gen.genUpTo(-60 * 110);
  const rows = gen.rows;
  let frontier = new Set(Array.from({ length: rows[0].ncols }, (_, c) => c));
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    // expand within row via joinRight (iterate to fixpoint)
    let changed = true;
    while (changed) {
      changed = false;
      for (let c = 0; c < row.ncols - 1; c++) {
        if (row.joinRight[c]) {
          if (frontier.has(c) && !frontier.has(c + 1)) { frontier.add(c + 1); changed = true; }
          if (frontier.has(c + 1) && !frontier.has(c)) { frontier.add(c); changed = true; }
        }
      }
    }
    if (r === rows.length - 1) break;
    const above = rows[r + 1];
    const next = new Set();
    for (const c of frontier) {
      if (!row.openUp[c]) continue;
      const lo = c * row.cellW, hi = (c + 1) * row.cellW;
      for (let c2 = 0; c2 < above.ncols; c2++) {
        const lo2 = c2 * above.cellW, hi2 = (c2 + 1) * above.cellW;
        if (Math.max(lo, lo2) < Math.min(hi, hi2) - 1e-6) next.add(c2);
      }
    }
    if (next.size === 0) {
      console.log(`seed ${seed}: DEAD at row ${r}`, {
        ncols: row.ncols,
        joinRight: row.joinRight.map(Number).join(''),
        openUp: row.openUp.map(Number).join(''),
        frontier: [...frontier].sort((a, b) => a - b).join(','),
      });
      break;
    }
    frontier = next;
    if (r === rows.length - 2) console.log(`seed ${seed}: reached top OK (forward-only)`);
  }
}
await server.close();
process.exit(0);
