// Сравнение «до/после» FPS двух копий игры: node tools/tests/fps_compare.js <порт> (по умолчанию 8765)
const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
(async () => {
  const port = process.argv[2] || 8765;
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  await page.goto(`http://localhost:${port}/index.html`);
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  const res = [];
  for (const v of [[21.5, 0, 0, Math.PI, 0.1], [45, 0, 10, Math.PI + 0.2, 0.05]]) {
    await page.evaluate(v => { __game.player.pos.set(v[0], v[1], v[2]); __controls.yaw = v[3]; __controls.pitch = v[4]; }, v);
    await page.waitForTimeout(4000);
    const f = await page.evaluate(() => new Promise(r => { let n = 0; const t0 = performance.now(); const step = () => { n++; if (performance.now() - t0 < 15000) requestAnimationFrame(step); else r(n / ((performance.now() - t0) / 1000)); }; requestAnimationFrame(step); }));
    res.push(f.toFixed(2));
  }
  console.log(port, 'fps', res.join(' / '));
  await browser.close();
})();
