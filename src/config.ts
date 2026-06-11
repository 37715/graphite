/** All gameplay tuning lives here. Units are logical world units; the view is
 * a fixed-size portrait "sheet of paper" that the renderer letterboxes. */
export const CONFIG = {
  view: { width: 540, height: 880 },
  /** Simulation tick rate (Hz). Rendering is uncapped; logic is fixed-step. */
  tickRate: 240,
  pencil: {
    speed: 200, // units/s
    startYFrac: 0.72, // start this far down the view
    topPad: 40, // pencil clamps this far from the view top
  },
  scroll: { speed: 70 }, // units/s the camera climbs
  turn: { delayMs: 80, queueCap: 4 },
  trail: {
    /** Path distance behind the tip that is exempt from self-collision. */
    selfIgnoreLength: 18,
    /** Trail younger than this renders on the live layer, not the boil layer. */
    settleMs: 200,
    /** Cull trail this far below the view bottom. */
    cullMargin: 80,
  },
  collide: { hitRadius: 5 },
  graze: {
    radius: 26,
    /** Longer tip-exempt path than collision, so the line directly behind
     * the pencil can't feed the multiplier while driving straight. */
    selfIgnoreLength: 48,
    gainMax: 2.2, // multiplier gained per second at point-blank graze
    decay: 0.55, // multiplier lost per second in open space
    maxMultiplier: 16,
  },
  health: {
    max: 1,
    drainTrail: 3.0, // per second of contact with own line / side edges
    drainObstacle: 4.0,
    /** Extra drain when touching a trail line that runs parallel to your
     * heading — riding back over your own line kills near-instantly, while
     * a perpendicular split-second clip stays survivable. */
    retraceMult: 4,
    regen: 0.25, // per second while clean
  },
  spawn: {
    /** Vertical gap between consecutive obstacle spawns (world units). */
    minGapY: 170,
    maxGapY: 330,
    sideMargin: 70,
    minRadius: 16,
    maxRadius: 36,
    /** No obstacles in the first stretch of a run. */
    graceHeight: 400,
    /** Spawn this far above the view top. */
    aheadMargin: 60,
    /** Half-thickness of a coffee-ring band (its hole is safe to thread). */
    ringBand: 6,
  },
} as const;

export const TICK_MS = 1000 / CONFIG.tickRate;
