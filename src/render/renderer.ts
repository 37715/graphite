import { CONFIG } from '../config';
import type { Sim } from '../sim/sim';
import { BoilLayer } from './boil';
import { jitterN } from './hash';
import { buildBackground } from './paper';
import { Particles } from './particles';
import { drawPencilStroke } from './stroke';

export interface ViewMetrics {
  /** Paper rect in device px. */
  paperX: number;
  paperY: number;
  paperW: number;
  paperH: number;
  /** Device px per world unit. */
  scale: number;
  dpr: number;
}

const DEATH_SHAKE_MS = 320;
const DEATH_FLASH_MS = 200;

/**
 * The compositor. Per frame it blits the static background, blits the slow
 * boil layer with a camera offset, then draws only the cheap, crisp parts:
 * the live trail tail, the pencil, the graze tell and the dust. The esports
 * path stays razor sharp at native refresh.
 */
export class Renderer {
  readonly view: ViewMetrics = {
    paperX: 0,
    paperY: 0,
    paperW: 1,
    paperH: 1,
    scale: 1,
    dpr: 1,
  };
  private readonly ctx: CanvasRenderingContext2D;
  private bg: HTMLCanvasElement | null = null;
  private readonly boil = new BoilLayer();
  private readonly particles = new Particles();
  private lastCornerCount = 0;
  private deathAt: number | null = null;

  constructor(private readonly canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext('2d')!;
  }

  resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const w = Math.floor(window.innerWidth * dpr);
    const h = Math.floor(window.innerHeight * dpr);
    this.canvas.width = w;
    this.canvas.height = h;
    this.canvas.style.width = `${window.innerWidth}px`;
    this.canvas.style.height = `${window.innerHeight}px`;

    const margin = 0.955;
    const scale = Math.min(
      (w * margin) / CONFIG.view.width,
      (h * margin) / CONFIG.view.height,
    );
    const v = this.view;
    v.dpr = dpr;
    v.scale = scale;
    v.paperW = CONFIG.view.width * scale;
    v.paperH = CONFIG.view.height * scale;
    v.paperX = (w - v.paperW) / 2;
    v.paperY = (h - v.paperH) / 2;

    this.bg = buildBackground(w, h, { x: v.paperX, y: v.paperY, w: v.paperW, h: v.paperH }, scale);
    this.boil.resize(v.paperW, v.paperH, scale);
  }

  newRun(): void {
    this.particles.clear();
    this.lastCornerCount = 1;
    this.deathAt = null;
  }

  notifyDeath(nowMs: number, sim: Sim): void {
    this.deathAt = nowMs;
    const v = this.view;
    this.particles.burst(
      v.paperX + sim.tip.x * v.scale,
      v.paperY + (sim.tip.y - sim.cameraY) * v.scale,
      26,
      150,
    );
    // Settle the whole run into the boiling artwork.
    this.boil.maybeRefresh(sim, nowMs, true);
  }

  render(sim: Sim, nowMs: number, frameDtMs: number): void {
    const { ctx, view: v } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.bg) ctx.drawImage(this.bg, 0, 0);

    this.boil.maybeRefresh(sim, nowMs);

    const toX = (x: number) => v.paperX + x * v.scale;
    const toY = (y: number) => v.paperY + (y - sim.cameraY) * v.scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(v.paperX, v.paperY, v.paperW, v.paperH);
    ctx.clip();

    // Death shake: brief stop-frame judder of the whole sheet.
    if (this.deathAt !== null) {
      const t = nowMs - this.deathAt;
      if (t < DEATH_SHAKE_MS) {
        const amp = 7 * (1 - t / DEATH_SHAKE_MS) * v.scale * 0.6;
        const q = Math.floor(t / 33); // quantized: shakes at ~30fps, not smooth
        ctx.translate(amp * jitterN(q, 1), amp * jitterN(q, 2));
      }
    }

    this.boil.composite(ctx, sim, v.paperX, v.paperY);

    // Live trail: from the boil snapshot's split to the tip, razor sharp.
    if (sim.alive) {
      const split = this.boil.snapshotSplit;
      const livePts = [
        split.splitPoint,
        ...sim.corners.filter((c) => c.t > split.splitTime),
        sim.tip,
      ].map((p) => ({ x: toX(p.x), y: toY(p.y) }));
      drawPencilStroke(this.ctx, livePts, {
        amp: 0,
        variant: 0,
        width: Math.max(2.2, 2.6 * v.scale),
        ink: 0.95,
      });
    }

    this.drawGrazeTell(sim, toX, toY, nowMs);

    // Turn dust: a puff whenever a new corner appeared.
    if (sim.corners.length > this.lastCornerCount) {
      const c = sim.corners[sim.corners.length - 1]!;
      this.particles.burst(toX(c.x), toY(c.y), 7);
    }
    this.lastCornerCount = sim.corners.length;

    if (sim.alive) this.drawPencil(sim, toX, toY);
    this.particles.updateAndDraw(ctx, frameDtMs);

    // Death flash: one bright frame, like a photographed sheet of paper.
    if (this.deathAt !== null) {
      const t = nowMs - this.deathAt;
      if (t < DEATH_FLASH_MS) {
        ctx.fillStyle = `rgba(250, 250, 248, ${0.75 * (1 - t / DEATH_FLASH_MS)})`;
        ctx.fillRect(v.paperX, v.paperY, v.paperW, v.paperH);
      }
    }

    ctx.restore();
  }

  private drawGrazeTell(
    sim: Sim,
    toX: (x: number) => number,
    toY: (y: number) => number,
    nowMs: number,
  ): void {
    const g = sim.graze;
    if (!sim.alive || !g.point || g.dist >= CONFIG.graze.radius) return;
    const closeness =
      1 -
      Math.max(0, g.dist - CONFIG.collide.hitRadius) /
        (CONFIG.graze.radius - CONFIG.collide.hitRadius);
    const px = toX(g.point.x);
    const py = toY(g.point.y);
    const { ctx, view: v } = this;

    // Soft graphite glow at the closest point.
    const r = (10 + closeness * 10) * v.scale;
    const grad = ctx.createRadialGradient(px, py, 0, px, py, r);
    grad.addColorStop(0, `rgba(20, 20, 20, ${0.22 * closeness})`);
    grad.addColorStop(1, 'rgba(20, 20, 20, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.fill();

    // Sparkle ticks when shaving it really close, flickering stop-frame.
    if (closeness > 0.55) {
      const q = Math.floor(nowMs / 66);
      ctx.strokeStyle = `rgba(15, 15, 15, ${0.5 * closeness})`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 3; i++) {
        const a = jitterN(q, i) * Math.PI;
        const r0 = 4 * v.scale;
        const r1 = r0 + (3 + 3 * closeness) * v.scale;
        ctx.beginPath();
        ctx.moveTo(px + Math.cos(a) * r0, py + Math.sin(a) * r0);
        ctx.lineTo(px + Math.cos(a) * r1, py + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
  }

  private drawPencil(
    sim: Sim,
    toX: (x: number) => number,
    toY: (y: number) => number,
  ): void {
    const { ctx, view: v } = this;
    const s = v.scale;
    ctx.save();
    ctx.translate(toX(sim.tip.x), toY(sim.tip.y));
    ctx.rotate((sim.dir * Math.PI) / 2);

    // Hard offset shadow — same language as the paper's shadow.
    ctx.save();
    ctx.translate(2.4 * s, 2.8 * s);
    ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
    pencilBody(ctx, s);
    ctx.fill();
    ctx.restore();

    // White-bodied pencil seen from above, graphite nib forward.
    pencilBody(ctx, s);
    ctx.fillStyle = '#fafaf7';
    ctx.fill();
    ctx.lineWidth = Math.max(1.2, 1.1 * s);
    ctx.strokeStyle = '#1d1d1d';
    ctx.stroke();

    // The nib.
    ctx.beginPath();
    ctx.moveTo(0, -7.5 * s);
    ctx.lineTo(-2.2 * s, -3.4 * s);
    ctx.lineTo(2.2 * s, -3.4 * s);
    ctx.closePath();
    ctx.fillStyle = '#161616';
    ctx.fill();

    ctx.restore();
  }
}

function pencilBody(ctx: CanvasRenderingContext2D, s: number): void {
  ctx.beginPath();
  // Slim hexagonal-ish barrel pointing up (local -y).
  ctx.moveTo(0, -7.5 * s);
  ctx.lineTo(-4 * s, -1.5 * s);
  ctx.lineTo(-4 * s, 9 * s);
  ctx.lineTo(4 * s, 9 * s);
  ctx.lineTo(4 * s, -1.5 * s);
  ctx.closePath();
}
