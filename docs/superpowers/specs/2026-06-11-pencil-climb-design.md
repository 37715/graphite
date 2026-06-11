# Pencil Climb — Design Spec

**Date**: 2026-06-11
**Status**: Approved by user

## Overview

A 2D browser game with a hand-drawn graphite-pencil-on-paper aesthetic. The player is a small rectangle (the pencil tip) driving at constant speed up an endlessly scrolling page, drawing an unbroken line behind it. Movement is restricted to 90° turns. The core skill is drawing tight, beautiful, high-precision patterns: a graze multiplier directly rewards weaving close to your own lines without touching them. Esports-grade input precision and frame-rate-independent simulation are hard requirements; the stop-frame aesthetic must never compromise responsiveness.

## Core Gameplay

### The pencil
- A small rectangle moving at constant speed, always facing one of 4 cardinal directions.
- Draws a continuous graphite line (the trail/wall) behind it.

### Scroll & progress
- The page scrolls down past the player at a **constant speed** (no acceleration ramp).
- Net upward progress happens only while heading up; horizontal travel is neutral; heading down loses ground quickly.
- Top of screen clamps the pencil (cannot outrun the scroll). Bottom of screen = the scroll caught you = **instant death**.

### Turning
- **Z** or **←** = 90° left. **X** or **→** = 90° right.
- Inputs enter a **turn queue**. Each queued turn executes a fixed delay (~70–90 ms, tunable) after the previous turn.
- Pressing left+right together queues two turns (a 180° over two quick steps).
- Spamming inputs faster than the delay stacks turns, enabling pre-programmed staircases, U-turns, and comb patterns.
- Queue depth capped at ~4 to prevent softlocks.
- Input is sampled per-keydown-event with timestamps, not per-render-frame, so turn precision is identical across display refresh rates.

### Movement model
- **Free movement** (not grid-locked): turns fire exactly when the buffered input executes, so line spacing is fully analog and player-controlled. Graze reward scales continuously with closeness.

### Health & death
- A small **health bar**. Contact with your **own trail** drains health rapidly (a split-second clip is survivable; sustained contact kills). Contact with **obstacles** drains health slightly faster. **Side screen edges** drain like own-trail contact; **bottom edge** is instant death.
- Health regenerates slowly while not in contact with anything.
- Health reaching zero = death.

### Graze multiplier & score
- A tight graze radius surrounds the pencil tip. Passing close to existing trail lines or obstacles without touching feeds a score multiplier; closer = faster gain.
- The multiplier **decays in open space**, forcing continuous weaving to hold it.
- Score = height climbed × current multiplier, accumulated continuously during the run.

### Obstacles
- Sparse, paper-themed: ink blots, coffee-ring stains, scribbles. They scroll down with the page.
- Deadly to touch (health drain), grazeable for multiplier.
- Spawned procedurally (seeded random) ahead of the player at the top of the page.

### Run structure
- Endless single run at constant speed. Difficulty comes from accumulating self-made walls and obstacle density only.
- Die → death screen showing score and the run's drawing → instant restart.

### Trail lifetime
- The page is infinite downward; trail segments that scroll off-screen are culled and gone. Only visible walls matter.

## Look & Rendering

### Aesthetic (fully black & white)
- **Paper**: off-white with subtle grain texture and a faint edge vignette.
- **Trail**: rendered as a pencil stroke — slightly uneven width, darker at turn corners (pencil pressure), faint graphite smudge/shadow offset beneath.
- **The boil**: all settled lines and obstacles are redrawn with tiny random wobble at ~8 fps, evoking hand-traced stop-frame animation.
- **Pencil**: crisp rectangle with sharp drop shadow; graphite-dust particle puff on turns.
- **Graze tell**: near-graze moments get a readable visual cue (line darkens / faint sparkle).
- **HUD**: handwritten-style pencil numerals for score/multiplier; health bar as a sketched box that scribbles itself out as it drains.
- **Death**: pencil snaps/crumbles, quick paper-crumple flash, the run's full drawing lingers on the death screen.

### Performance architecture (esports constraint)
Three composited layers per displayed frame:

1. **Boil layer (slow, offscreen)**: settled trail + obstacles pre-rendered into 3 wobble-variant offscreen canvases cycled at ~8 fps. Re-rendered only when a segment settles or a wobble frame ticks. All expensive aesthetic work lives here.
2. **Live layer (every frame)**: pencil, in-progress segment (last ~200 ms of line, drawn clean and sharp; joins the boil layer once settled), graze indicator, particles.
3. **Simulation**: fixed-timestep logic (e.g. 240 Hz ticks) decoupled from rendering via an accumulator. Deterministic given an input log. Rendering runs uncapped at native display refresh via requestAnimationFrame.

- Canvas is device-pixel-ratio-scaled for pixel-sharp lines on high-DPI displays.

## Architecture

**Stack**: TypeScript (strict mode), Vite, vanilla Canvas 2D API, zero runtime dependencies. Vitest for tests. Builds to a single static page.

**Modules**:

- `sim/` — pure logic, no canvas/DOM. Pencil state, turn queue, trail segments, scroll, collision (segment-vs-segment and obstacle shapes), graze distance computation, health, score. Deterministic given an input log.
- `input/` — keyboard listener; timestamps keydowns (Z/X/arrows, simultaneous-press detection) and feeds the sim's turn queue.
- `render/` — three-layer compositor: boil layer manager, live layer, paper background, HUD. Reads sim state; never mutates it.
- `game/` — main loop (rAF render + fixed-step sim accumulator), run lifecycle (title → playing → death → restart), seeded obstacle spawner.

## Testing

Unit tests target the sim exclusively:
- Turn-queue semantics: delay timing, stacking, depth cap, double-turn (left+right).
- Collision correctness: corner clips, head-on hits, graze-vs-hit boundary.
- Health drain/regen rates and death threshold.
- Score accumulation and multiplier gain/decay.
- Determinism: identical input log ⇒ identical run outcome.

Rendering is verified visually and kept fully out of the sim so it cannot affect gameplay.

## Error Handling

- Canvas 2D context unavailable → plain fallback message.
- Window resize / DPR change → rebuild layer canvases without losing the current run.

## Revisions (2026-06-11, post-playtest)

- **Labyrinth replaces random obstacles**: the page is now an endless Eller-maze
  of pencil walls (`sim/maze.ts`) that tightens as you climb (5 → 7 → 9 columns,
  fewer loops and passages per level). The generator tracks the forward-only
  reachable frontier and guarantees an upward passage from it in every row —
  plain Eller connectivity is insufficient under scroll pressure. Maze walls are
  effectively lethal to cross (`drainWall`), grazeable, and render as lighter
  "printed" pencil. The blot/ring/scribble code remains as a scripted-layout API.
- **Zoomed view**: world view shrunk to 300×490 (speeds retuned: pencil 150,
  scroll 50) so corridors read large on screen.
- **Health bar** (user request): own-line contact semantics — *parallel*
  contact (riding along/over your own line) is free and gets an amplified
  contact marker + graphite dust; *head-on* (perpendicular) crossings drain
  at `drainHeadOn` and nearly kill in one pass. Edges/obstacles/maze walls
  keep their own drain rates.
- **Difficulty now ramps** (supersedes "no difficulty ramp" non-goal) via maze
  density, not speed.
- **Typography**: handwritten Caveat replaced by IBM Plex Mono for all counters
  and overlay text; Amatic SC remains for display.

## Non-Goals (YAGNI)

- No monsters/creatures, no trapping mechanic, no territory claiming.
- No difficulty ramp, no stages/levels.
- No sound design in v1 (can be added later).
- No mobile/touch controls in v1.
- No online leaderboards; score is per-session.
