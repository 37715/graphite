/** All gameplay tuning lives here. Units are logical world units; the view is
 * a fixed-size portrait "sheet of paper" that the renderer letterboxes.
 * The view window is small (zoomed well in): corridors read big on screen. */
export const CONFIG = {
  view: { width: 300, height: 490 },
  /** Simulation tick rate (Hz). Rendering is uncapped; logic is fixed-step. */
  tickRate: 240,
  pencil: {
    speed: 150, // units/s
    startYFrac: 0.72, // start this far down the view
    topPad: 26, // pencil clamps this far from the view top
  },
  scroll: { speed: 50 }, // units/s the camera climbs
  turn: { delayMs: 80, queueCap: 4 }, // stacked turns sit 12u apart
  trail: {
    /** Path distance behind the tip that is exempt from self-collision. */
    selfIgnoreLength: 16,
    /** Trail younger than this renders on the live layer, not the boil layer. */
    settleMs: 200,
    /** Cull trail this far below the view bottom. */
    cullMargin: 60,
  },
  collide: {
    hitRadius: 5,
    /** Half-thickness of a coffee-ring band (its hole is safe to thread). */
    ringBand: 6,
  },
  graze: {
    radius: 18,
    /** Longer tip-exempt path than collision, so the line directly behind
     * the pencil can't feed the multiplier while driving straight. */
    selfIgnoreLength: 36,
    gainMax: 2.2, // multiplier gained per second at point-blank graze
    decay: 0.55, // multiplier lost per second in open space
    maxMultiplier: 16,
  },
  health: {
    max: 1,
    drainTrail: 3.0, // per second of contact with own line / side edges
    drainObstacle: 4.0,
    /** Maze walls are real walls: crossing one (~70ms of contact) is fatal,
     * but a split-second corner clip still isn't. */
    drainWall: 20.0,
    /** Extra drain when touching a trail line that runs parallel to your
     * heading (riding back over your own line). 1 = same forgiving drain
     * as any other own-line contact (~1/3s of riding before death). */
    retraceMult: 1,
    regen: 0.25, // per second while clean
  },
  /** The labyrinth: an endless Eller maze that tightens as you climb. */
  maze: {
    /** Open paper before the labyrinth begins. */
    graceHeight: 280,
    /** Generate rows this far above the view top. */
    aheadMargin: 90,
    /** Corridor count ramps from start to max — cells go 60u down to ~33u.
     * Always odd, so the spawn column never sits on a wall line. */
    ncolsStart: 5,
    ncolsMax: 9,
    /** Rows per difficulty level (one level = two extra columns). */
    rowsPerRamp: 8,
    /** Row height = cell width * this. */
    cellAspect: 1.15,
    /** Chance to knock through the wall between two corridors of one row. */
    joinP: 0.5,
    /** Chance of extra same-region joins (loops) — shrinks with difficulty. */
    loopP: { start: 0.22, perLevel: 0.03, min: 0.05 },
    /** Chance each cell opens upward — shrinks with difficulty. */
    upP: { start: 0.55, perLevel: 0.04, min: 0.32 },
    /** Visual-only: walls overshoot their corners like quick sketch lines. */
    overshoot: 3,
  },
} as const;

export const TICK_MS = 1000 / CONFIG.tickRate;
