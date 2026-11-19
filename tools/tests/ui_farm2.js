// Участок грядок (два нажатия), расчистка травы под постройками, панели в тёмной «деревенской» теме,
// подсказки «один раз». node tools/tests/ui_farm2.js   (сервер игры на :8765)
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, 'out');
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + (e.stack || '').slice(0, 300)));
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  const ev = f => page.evaluate(f);
  await ev(() => __game.admin('money100k'));
  // режим стройки грядок: первый угол, второй угол
  await ev(() => { __game.player.pos.set(33, 0, 12); __controls.yaw = Math.atan2(-3, -3.5); __controls.pitch = -0.5; __game.buildStart('bed'); });
  await page.waitForTimeout(2500);
  const c1 = await ev(() => { const b = __game.build; const p = [b.x, b.z]; __game.buildConfirm(); return p; });
  await ev(() => { __controls.yaw = Math.atan2(-6, -6.5); __controls.pitch = -0.38; });
  await page.waitForTimeout(3500);
  const area = await ev(() => { const a = __game.bedArea(); return a && { w: a.w, d: a.d, n: a.cells.length, price: a.price, bar: document.getElementById('bName').textContent }; });
  console.log('угол 1:', c1, 'участок:', JSON.stringify(area));
  await page.screenshot({ path: path.join(OUT, 'bed_area_ghost.png'), timeout: 120000 });
  await ev(() => __game.buildConfirm());
  await page.waitForTimeout(1000);
  await ev(() => __game.buildCancel());
  console.log('грядок построено:', await ev(() => __game.buildings.farm.beds.length));
  await ev(() => { __game.player.pos.set(33, 0, 13); __controls.yaw = Math.atan2(-4, -3.5); __controls.pitch = -0.55; });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(OUT, 'bed_area_built.png'), timeout: 120000 });
  // подсказки: сколько видно и что одноразовая не повторяется
  const t1 = await ev(() => { const ui = document.getElementById('toasts'); return ui.children.length; });
  const again = await ev(() => { __game.buildStart('bed'); const n1 = document.getElementById('toasts').children.length; __game.buildCancel(); return n1; });
  console.log('уведомлений на экране:', t1, '/ после повторного входа в стройку:', again);
  // панели
  await page.addStyleTag({ content: '#toasts{display:none!important}' });
  for (const [btn, name, tab] of [['#btnShop', 'menu_shop', 'tab:upgrades'], ['#btnBuild', 'menu_build'], ['#btnQuests', 'menu_quests'], ['#btnSettings', 'menu_settings']]) {
    await page.click(btn, { force: true });
    await page.waitForTimeout(1200);
    if (tab) { await page.click(`[data-act="${tab}"]`, { force: true }); await page.waitForTimeout(1200); }
    await page.screenshot({ path: path.join(OUT, name + '.png'), timeout: 120000 });
    await page.click('#panelClose', { force: true });
    await page.waitForTimeout(500);
  }
  // посадка
  await ev(() => { const g = __game; const b = g.buildings.farm.beds[0]; const ui = g.__ui; });
  await page.screenshot({ path: path.join(OUT, 'menu_hud.png'), timeout: 120000 });
  console.log(logs.join('\n') || 'без ошибок');
  await browser.close();
})();
