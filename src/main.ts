import { TICK_MS } from './config';
import { attachKeyboard } from './input/keyboard';
import { Sim } from './sim/sim';
import { Hud } from './render/hud';
import { Renderer } from './render/renderer';

type Mode = 'title' | 'playing' | 'paused' | 'dead';

const DEATH_LOCKOUT_MS = 650;

const canvas = document.getElementById('game') as HTMLCanvasElement | null;
const ctxProbe = canvas?.getContext('2d');
if (!canvas || !ctxProbe) {
  document.body.innerHTML =
    '<p style="color:#eee;font-family:sans-serif;padding:2em">This game needs a canvas-capable browser.</p>';
  throw new Error('no canvas 2d context');
}

const renderer = new Renderer(canvas);
const hud = new Hud();

let mode: Mode = 'title';
let sim = new Sim(newSeed());
let diedAt = 0;
let best = 0;

function newSeed(): number {
  return (Date.now() ^ (Math.random() * 0x7fffffff)) >>> 0;
}

function startRun(): void {
  sim = new Sim(newSeed());
  renderer.newRun();
  mode = 'playing';
  hud.showPlaying();
  if (import.meta.env.DEV) {
    (window as unknown as { __sim: Sim }).__sim = sim; // smoke-test handle
  }
}

attachKeyboard({
  getScheme: () => hud.scheme,
  onTurn: (turn) => {
    if (mode === 'playing') sim.enqueueTurn(turn);
  },
  onPause: () => {
    if (mode === 'playing') {
      mode = 'paused';
      hud.showPaused();
    } else if (mode === 'paused') {
      mode = 'playing';
      hud.showPlaying();
    }
  },
  onAnyKey: () => {
    if (mode === 'title') {
      startRun();
    } else if (mode === 'dead' && performance.now() - diedAt > DEATH_LOCKOUT_MS) {
      startRun();
    }
  },
});

function layout(): void {
  renderer.resize();
  hud.layout(renderer.view);
}
window.addEventListener('resize', layout);
layout();
hud.showTitle();

// Fixed-step simulation (deterministic), uncapped rendering.
let last = performance.now();
let acc = 0;

function frame(now: number): void {
  const dtMs = Math.min(now - last, 100); // clamp tab-switch hitches
  last = now;

  if (mode === 'playing') {
    acc += dtMs;
    while (acc >= TICK_MS) {
      sim.step();
      acc -= TICK_MS;
    }
    if (!sim.alive) {
      mode = 'dead';
      diedAt = now;
      best = Math.max(best, sim.score);
      renderer.notifyDeath(now, sim);
      hud.showDeath(sim.score, best);
    }
    hud.update(sim);
  }

  renderer.render(sim, now, dtMs);
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
