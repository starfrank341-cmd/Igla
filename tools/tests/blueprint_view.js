// «Чертежи» стройки: конвейер, скупка (можно / нельзя), коровник, участок грядок, подсветка сноса.
// node tools/tests/blueprint_view.js   (сервер игры на :8765)
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, 'out');
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + (e.stack || '').slice(0, 400)));
  page.on('console', m => { if (m.type() === 'error') logs.push('CONSOLE: ' + m.text()); });
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.addStyleTag({ content: '#toasts,#hint,#wp,#leftCol{display:none!important}' });
  await page.evaluate(() => __game.admin('money100k'));
  // камера: игрок в (px, pz), смотрит на точку (tx, tz) под углом pitch
  const cam = (px, pz, tx, tz, pitch) => page.evaluate(([px, pz, tx, tz, pitch]) => { __game.player.pos.set(px, 0, pz); __controls.yaw = Math.atan2(tz - pz, tx - px); __controls.pitch = pitch; }, [px, pz, tx, tz, pitch]);
  const shot = async (name, wait = 4500) => { await page.waitForTimeout(wait); await page.screenshot({ path: path.join(OUT, 'bp_' + name + '.png'), timeout: 120000 }); };
  // 1. конвейер — продолжение линии у скупки
  await page.evaluate(() => __game.buildStart('conveyor'));
  await cam(29.5, 4.5, 26, 0.5, -0.55);
  await shot('conveyor');
  // 2. коровник на свободном месте
  await page.evaluate(() => { __game.buildCancel(); __game.buildStart('barn'); });
  await cam(33.5, 12.5, 30, 8.5, -0.42);
  await shot('barn_ok');
  // 3. скупка вплотную к стогу — нельзя (красный)
  await page.evaluate(() => { __game.buildCancel(); __game.buildStart('seller'); });
  await cam(26.2, -2.6, 20.6, -4.2, -0.27);   // клетка ближе 21.2 м к центру стога — строить нельзя
  await shot('seller_bad');
  // 4. участок грядок 4×3
  await page.evaluate(() => { __game.buildCancel(); __game.buildStart('bed'); });
  await cam(33, 13, 29.5, 9.5, -0.62);
  await page.waitForTimeout(3000);
  await page.evaluate(() => { const b = __game.build; b.start = { x: b.x - 2, z: b.z - 1 }; });
  await shot('beds');
  // 5. снос: подсветка скупки
  await page.evaluate(() => { __game.buildCancel(); __game.buildStart('demolish'); });
  const s = await page.evaluate(() => { const b = __game.buildings.list.find(x => x.type === 'seller'); return [b.cx, b.cz]; });
  await cam(s[0] + 4.5, s[1] + 2.5, s[0], s[1], -0.25);
  await shot('demolish');
  const r = await page.evaluate(() => { const R = __game.world.renderer.info; return { calls: R.render.calls, tris: R.render.triangles }; });
  console.log('отрисовка в режиме сноса:', JSON.stringify(r));
  console.log(logs.join('\n') || 'без ошибок');
  await browser.close();
})();
