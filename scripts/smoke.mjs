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
await page.waitForTimeout(900);

// Weave a comb: alternating 180s, drifting left.
const dbl = async (key) => {
  await page.keyboard.press(key);
  await page.keyboard.press(key);
};
for (let i = 0; i < 2; i++) {
  await dbl('z');
  await page.waitForTimeout(420);
  await dbl('x');
  await page.waitForTimeout(950);
}
await page.screenshot({ path: `${OUT}/2-comb.png` });

// Keep climbing into obstacle territory, with a few jogs.
for (let i = 0; i < 3; i++) {
  await page.waitForTimeout(1400);
  await page.keyboard.press(i % 2 ? 'x' : 'z');
  await page.waitForTimeout(300);
  await page.keyboard.press(i % 2 ? 'z' : 'x');
}
await page.waitForTimeout(1200);
await page.screenshot({ path: `${OUT}/3-obstacles.png` });

// Read the HUD.
const hud = await page.evaluate(() => ({
  score: document.getElementById('hud-score')?.textContent,
  mult: document.getElementById('hud-mult')?.textContent,
}));
console.log('HUD:', JSON.stringify(hud));

// Dive to the bottom: death (may take ~3.5s from the top clamp).
await dbl('z');
await page.waitForFunction(
  () => document.getElementById('overlay')?.dataset.mode === 'dead' &&
    !document.getElementById('overlay')?.classList.contains('hidden'),
  undefined,
  { timeout: 8000 },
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
