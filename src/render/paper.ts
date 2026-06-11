import { mulberry32 } from '../sim/rng';
import { drawPencilStroke } from './stroke';

/**
 * Pre-renders the static background: dark desk, the paper sheet with its
 * shadow, grain specks, fibers, an edge vignette, and the hand-drawn deadly
 * border line. Rebuilt only on resize.
 */
export function buildBackground(
  wPx: number,
  hPx: number,
  paper: { x: number; y: number; w: number; h: number },
  scale: number,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, wPx);
  canvas.height = Math.max(1, hPx);
  const ctx = canvas.getContext('2d')!;
  const rng = mulberry32(0xdeadbeef);

  // The desk.
  ctx.fillStyle = '#222221';
  ctx.fillRect(0, 0, wPx, hPx);
  // Faint desk texture: broad soft strokes.
  for (let i = 0; i < 40; i++) {
    ctx.fillStyle = `rgba(255, 255, 255, ${0.006 + rng() * 0.012})`;
    const x = rng() * wPx;
    const y = rng() * hPx;
    ctx.fillRect(x, y, 40 + rng() * 220, 1 + rng() * 2);
  }

  // Paper with a hard offset shadow (stop-frame paper-on-desk look).
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(paper.x + 7 * scale, paper.y + 9 * scale, paper.w, paper.h);
  ctx.fillStyle = '#f2f1ec';
  ctx.fillRect(paper.x, paper.y, paper.w, paper.h);

  // Grain: specks and fibers, clipped to the paper.
  ctx.save();
  ctx.beginPath();
  ctx.rect(paper.x, paper.y, paper.w, paper.h);
  ctx.clip();

  const specks = Math.floor((paper.w * paper.h) / 380);
  for (let i = 0; i < specks; i++) {
    const g = 120 + Math.floor(rng() * 100);
    ctx.fillStyle = `rgba(${g}, ${g}, ${g - 4}, ${0.04 + rng() * 0.07})`;
    ctx.fillRect(paper.x + rng() * paper.w, paper.y + rng() * paper.h, 1, 1);
  }
  for (let i = 0; i < 70; i++) {
    ctx.strokeStyle = `rgba(105, 105, 102, ${0.025 + rng() * 0.035})`;
    ctx.lineWidth = 0.7;
    const x = paper.x + rng() * paper.w;
    const y = paper.y + rng() * paper.h;
    const a = rng() * Math.PI;
    const l = 4 + rng() * 12;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
    ctx.stroke();
  }

  // Edge vignette — graphite smudge gathering at the borders.
  const vg = ctx.createRadialGradient(
    paper.x + paper.w / 2,
    paper.y + paper.h / 2,
    Math.min(paper.w, paper.h) * 0.42,
    paper.x + paper.w / 2,
    paper.y + paper.h / 2,
    Math.max(paper.w, paper.h) * 0.72,
  );
  vg.addColorStop(0, 'rgba(60, 60, 58, 0)');
  vg.addColorStop(1, 'rgba(60, 60, 58, 0.13)');
  ctx.fillStyle = vg;
  ctx.fillRect(paper.x, paper.y, paper.w, paper.h);

  // The deadly page border, drawn as a heavy hand-sketched frame.
  const inset = 2.5 * scale;
  const frame = [
    { x: paper.x + inset, y: paper.y + inset },
    { x: paper.x + paper.w - inset, y: paper.y + inset },
    { x: paper.x + paper.w - inset, y: paper.y + paper.h - inset },
    { x: paper.x + inset, y: paper.y + paper.h - inset },
    { x: paper.x + inset, y: paper.y + inset },
  ];
  drawPencilStroke(ctx, frame, {
    amp: 1.4,
    variant: 0,
    width: Math.max(2, 1.6 * scale),
    ink: 0.85,
  });

  ctx.restore();
  return canvas;
}
