import { CONFIG } from '../config';
import type { ControlScheme } from '../input/keyboard';
import type { Sim } from '../sim/sim';
import type { ViewMetrics } from './renderer';

const SCHEME_KEY = 'graphite-scheme';

/**
 * DOM HUD: handwritten score and multiplier, a sketched health bar, and the
 * title/death overlays. Crisper than canvas text and free to style with the
 * handwriting fonts.
 */
export class Hud {
  private readonly score = el('hud-score');
  private readonly mult = el('hud-mult');
  private readonly health = el('hud-health');
  private readonly healthFill = el('hud-health-fill');
  private readonly hud = el('hud');
  private readonly overlay = el('overlay');
  private readonly finalScore = el('final-score');
  private readonly bestScore = el('best-score');
  private lastScoreText = '';
  private lastMultText = '';
  private currentScheme: ControlScheme;

  constructor() {
    const saved = localStorage.getItem(SCHEME_KEY);
    this.currentScheme = saved === 'homerow' ? 'homerow' : 'piano';
    // Both menus carry a scheme picker; keep every copy in sync.
    for (const btn of document.querySelectorAll<HTMLButtonElement>('button.scheme')) {
      btn.addEventListener('click', () => {
        const s = btn.dataset.scheme;
        if (s === 'piano' || s === 'homerow') this.setScheme(s);
      });
    }
    this.reflectScheme();
  }

  get scheme(): ControlScheme {
    return this.currentScheme;
  }

  private setScheme(s: ControlScheme): void {
    this.currentScheme = s;
    localStorage.setItem(SCHEME_KEY, s);
    this.reflectScheme();
  }

  private reflectScheme(): void {
    for (const btn of document.querySelectorAll<HTMLButtonElement>('button.scheme')) {
      btn.classList.toggle('selected', btn.dataset.scheme === this.currentScheme);
    }
  }

  layout(view: ViewMetrics): void {
    const left = view.paperX / view.dpr;
    const top = view.paperY / view.dpr;
    const width = view.paperW / view.dpr;
    this.hud.style.left = `${left + 18}px`;
    this.hud.style.top = `${top + 12}px`;
    this.hud.style.width = `${width - 36}px`;
    // Overlay cards scale with the paper, not the window.
    this.overlay.style.setProperty('--paper-w', `${width}px`);
  }

  update(sim: Sim): void {
    const scoreText = String(Math.floor(sim.score));
    if (scoreText !== this.lastScoreText) {
      this.score.textContent = scoreText;
      this.lastScoreText = scoreText;
    }
    const multText = `×${sim.multiplier.toFixed(1)}`;
    if (multText !== this.lastMultText) {
      this.mult.textContent = multText;
      this.lastMultText = multText;
    }
    this.mult.classList.toggle('hot', sim.graze.dist < CONFIG.graze.radius);
    this.healthFill.style.width = `${Math.max(0, sim.health) * 100}%`;
    this.health.classList.toggle('low', sim.health < 0.45);
  }

  showTitle(): void {
    this.hud.classList.add('hidden');
    this.overlay.dataset.mode = 'title';
    this.overlay.classList.remove('hidden');
  }

  showPlaying(): void {
    this.hud.classList.remove('hidden');
    this.overlay.classList.add('hidden');
  }

  showPaused(): void {
    this.overlay.dataset.mode = 'paused';
    this.overlay.classList.remove('hidden');
  }

  showDeath(score: number, best: number): void {
    this.hud.classList.add('hidden');
    this.finalScore.textContent = String(Math.floor(score));
    this.bestScore.textContent = `best ${Math.floor(best)}`;
    this.overlay.dataset.mode = 'dead';
    this.overlay.classList.remove('hidden');
  }
}

function el(id: string): HTMLElement {
  const e = document.getElementById(id);
  if (!e) throw new Error(`missing #${id}`);
  return e;
}
