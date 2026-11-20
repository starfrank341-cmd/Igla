// Коровник с новыми коровами в игре, подсказки и уведомления в левой колонке, цена яиц/молока против соломы.
// node tools/tests/cow_ui.js   (сервер игры на :8765)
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
  await ev(() => { const g = __game; g.admin('money100k'); g.build = { type: 'barn', x: 28, z: 7, dir: 0 }; g.buildConfirm(); g.buildCancel(); g.admin('animals');
    g.player.pos.set(32.3, 0, 10.6); __controls.yaw = Math.atan2(-2.6, -3.3); __controls.pitch = -0.3; });
  // уведомления и подсказка на экране
  await ev(async () => { const { state } = await import('/js/state.js'); state.carried.push({ r: 0, q: 50 }); });
  await page.waitForTimeout(6000);
  await page.screenshot({ path: path.join(OUT, 'cow_game.png'), timeout: 120000 });
  const box = await ev(() => { const r = document.getElementById('leftCol').getBoundingClientRect(); const h = document.getElementById('hint').getBoundingClientRect(); return { col: [r.left, r.top, r.width].map(Math.round), hint: [h.left, h.top, h.width].map(Math.round), vw: innerWidth }; });
  console.log('левая колонка:', JSON.stringify(box));
  // выгода: 20 соломинок продать vs скормить корове → 1 бидон
  const cmp = await ev(async () => { const { strawValue } = await import('/js/state.js'); const { GOODS } = await import('/js/livestock.js'); return { straw20: +(20 * strawValue()).toFixed(2), milk: +(GOODS.milk.cost * GOODS.milk.mult * strawValue()).toFixed(2), egg: +(GOODS.egg.cost * GOODS.egg.mult * strawValue()).toFixed(2), straw5: +(5 * strawValue()).toFixed(2) }; });
  console.log('цены:', JSON.stringify(cmp));
  console.log(logs.join('\n') || 'без ошибок');
  await browser.close();
})();
