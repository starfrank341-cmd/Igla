// Коровник с 5 коровами в игре: днём и ночью, сверху (как с вышки) и сбоку; коровы гуляют по очереди.
// node tools/tests/barn_view.js   (сервер игры на :8765)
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
  await page.addStyleTag({ content: '#toasts,#hint,#wp,#leftCol{display:none!important}' });
  await ev(async () => { const { state } = await import('/js/state.js'); state.upgrades.cows = 3;
    const g = __game; g.admin('money100k'); g.build = { type: 'barn', x: 28, z: 7, dir: 0 }; g.buildConfirm(); g.buildCancel(); g.admin('animals'); });
  // прогнать загон вперёд, чтобы одна корова вышла погулять
  await ev(async () => { const L = await import('/js/livestock.js'); const b = __game.buildings.list.find(x => x.type === 'barn');
    let t = 0; for (let k = 0; k < 900; k++) { t += 0.05; L.animateLivestock(b, 5, 0.05, t, true); if (b.cowOut != null && b.cowAI[b.cowOut].plan && b.cowAI[b.cowOut].plan[b.cowAI[b.cowOut].step]?.t === 'stay') break; } });
  // камера смотрит на центр коровника (29, 8): yaw = atan2(dz, dx), pitch — вниз на загон
  const shots = [['day_top', 0.42, [31.4, 0, 10.4], -0.62], ['day_side', 0.42, [32.8, 0, 9.0], -0.3], ['night_top', 0.95, [31.4, 0, 10.4], -0.62]];
  for (const [name, tod, pos, pitch] of shots) {
    await page.evaluate(([tod, pos, pitch]) => { __game.admin('time', String(tod)); __game.player.pos.set(pos[0], pos[1], pos[2]); __controls.yaw = Math.atan2(8 - pos[2], 29 - pos[0]); __controls.pitch = pitch; }, [tod, pos, pitch]);
    await page.waitForTimeout(5000);
    await page.screenshot({ path: path.join(OUT, 'barn_' + name + '.png'), timeout: 120000 });
  }
  console.log(logs.join('\n') || 'без ошибок');
  await browser.close();
})();
