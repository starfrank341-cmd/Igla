// Нагрузка от 20 грядок (вызовы/треугольники до и после) и панель посадки: node tools/tests/farm_load.js
const { chromium, devices } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + (e.stack || '').slice(0, 300)));
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  const info = () => page.evaluate(async () => { const R = __game.world.renderer, i = R.info; i.autoReset = false; await new Promise(r => requestAnimationFrame(r)); i.reset(); await new Promise(r => requestAnimationFrame(r)); i.autoReset = true; return JSON.stringify({ calls: i.render.calls, tris: i.render.triangles }); });
  await page.evaluate(() => { __game.player.pos.set(34, 0, 12); __controls.yaw = Math.atan2(-4, -5); __controls.pitch = -0.35; });
  await page.waitForTimeout(4000);
  console.log('без фермы', await info());
  await page.evaluate(() => { const g = __game; g.admin('money100k'); g.admin('unlockCrops');
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) { g.build = { type: 'bed', x: 26 + i, z: 6 + j, dir: 0 }; g.buildConfirm(); } g.buildCancel();
    const B = g.buildings.farm.beds; B.forEach((b, k) => g.buildings.farm.plant(b, ['wheat', 'carrot', 'sunflower'][k % 3])); g.admin('ripe'); });
  await page.waitForTimeout(4000);
  console.log('20 грядок, всё спелое', await info());
  await page.addStyleTag({ content: '#toasts,#hint,#wp{display:none!important}' });
  await page.screenshot({ path: 'tools/tests/out/farm20.png', timeout: 120000 });
  // пустая грядка → панель посадки
  await page.evaluate(() => { const g = __game; g.build = { type: 'bed', x: 31, z: 8, dir: 0 }; g.buildConfirm(); g.buildCancel(); g.player.pos.set(33.2, 0, 8); __controls.yaw = Math.PI; __controls.pitch = -0.75; });
  await page.waitForTimeout(3000);
  await page.evaluate(() => __controls.onTap());
  await page.waitForTimeout(2000);
  await page.screenshot({ path: 'tools/tests/out/seeds.png', timeout: 120000 });
  console.log(logs.join('\n') || 'без ошибок');
  await browser.close();
})();
