import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const OUT = 'scripts/shots';
mkdirSync(OUT, { recursive: true });

const errors = [];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 880, height: 1100 } });
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto('http://localhost:5173');
await page.waitForSelector('#game-title');
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(600); // a few boil ticks
await page.screenshot({ path: `${OUT}/1-title.png` });

// Start the run.
await page.keyboard.press('Space');
await page.waitForTimeout(600);

// Pause menu: Esc opens it, scheme picker works, Esc resumes.
await page.keyboard.press('Escape');
await page.waitForTimeout(200);
const pausedMode = await page.evaluate(
  () => document.getElementById('overlay')?.dataset.mode,
);
console.log('pause overlay mode:', pausedMode);
await page.screenshot({ path: `${OUT}/0-pause.png` });
await page.click('.pause-card button.scheme[data-scheme="homerow"]');
const stored = await page.evaluate(() => localStorage.getItem('graphite-scheme'));
console.log('scheme stored:', stored);
await page.keyboard.press('Escape'); // resume
await page.waitForTimeout(150);
// Homerow turns: D = left, twice = 180 (dir 2). Z must now do nothing first.
await page.keyboard.press('d');
await page.keyboard.press('d');
await page.waitForTimeout(300);
const dirAfter = await page.evaluate(() => window.__sim?.dir);
console.log('dir after homerow double-left (expect 2):', dirAfter);
// Recover: 180 back upward with J J, switch back to piano for the rest.
await page.keyboard.press('j');
await page.keyboard.press('j');
await page.waitForTimeout(200);
await page.keyboard.press('Escape');
await page.click('.pause-card button.scheme[data-scheme="piano"]');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);

// One quick comb so the trail shows, then climb into the labyrinth.
const dbl = async (key) => {
  await page.keyboard.press(key);
  await page.keyboard.press(key);
};
await dbl('z');
await page.waitForTimeout(380);
await dbl('x');
await page.waitForTimeout(1400);
await page.screenshot({ path: `${OUT}/2-maze.png` });

const hud = await page.evaluate(() => ({
  score: document.getElementById('hud-score')?.textContent,
  mult: document.getElementById('hud-mult')?.textContent,
}));
console.log('HUD:', JSON.stringify(hud));

// A few jogs deeper in, then let the labyrinth take it.
await page.keyboard.press('z');
await page.waitForTimeout(250);
await page.keyboard.press('x');
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/3-deeper.png` });

await page.waitForFunction(
  () => document.getElementById('overlay')?.dataset.mode === 'dead' &&
    !document.getElementById('overlay')?.classList.contains('hidden'),
  undefined,
  { timeout: 40000 },
);
await page.screenshot({ path: `${OUT}/4-death.png` });
console.log('death overlay shown');

// Restart works after the lockout.
await page.waitForTimeout(900);
await page.keyboard.press('Space');
await page.waitForFunction(
  () => document.getElementById('overlay')?.classList.contains('hidden'),
  undefined,
  { timeout: 3000 },
);
console.log('restarted: overlay hidden, new run started');

console.log('console errors:', errors.length ? errors : 'none');
await browser.close();
