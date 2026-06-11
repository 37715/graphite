interface Speck {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
}

/** Graphite dust. Pure cosmetics — lives entirely on the render side. */
export class Particles {
  private specks: Speck[] = [];

  burst(x: number, y: number, count: number, speed = 70): void {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      const maxLife = 220 + Math.random() * 260;
      this.specks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: maxLife,
        maxLife,
        size: 0.8 + Math.random() * 1.6,
      });
    }
  }

  clear(): void {
    this.specks.length = 0;
  }

  updateAndDraw(ctx: CanvasRenderingContext2D, dtMs: number): void {
    const dt = dtMs / 1000;
    for (let i = this.specks.length - 1; i >= 0; i--) {
      const s = this.specks[i]!;
      s.life -= dtMs;
      if (s.life <= 0) {
        this.specks.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vx *= 0.92;
      s.vy *= 0.92;
      const a = (s.life / s.maxLife) * 0.55;
      ctx.fillStyle = `rgba(40, 40, 40, ${a})`;
      ctx.fillRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size);
    }
  }
}
