/** Fast deterministic integer hash → [0, 1). The whole hand-drawn wobble
 * aesthetic keys off this: same inputs always give the same jitter, so each
 * boil variant is a stable "traced frame" rather than per-frame noise. */
export function hash1(n: number): number {
  let h = n | 0;
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h = Math.imul(h ^ (h >>> 16), 0x45d9f3b);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

export function hashN(...ns: number[]): number {
  let h = 0x811c9dc5;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x01000193);
  }
  return hash1(h);
}

/** Signed variant in [-1, 1). */
export function jitterN(...ns: number[]): number {
  return hashN(...ns) * 2 - 1;
}
