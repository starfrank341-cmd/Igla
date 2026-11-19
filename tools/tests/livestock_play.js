// Животные в игре: стройка курятника и коровника, кормёжка из корзины, конвейер в курятник, производство,
// сбор, продажа, сохранение/загрузка, нагрузка. node tools/tests/livestock_play.js   (сервер игры на :8765)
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
  const S = async () => ev(async () => { const { state } = await import('/js/state.js'); return state; });
  const info = () => ev(async () => { const R = __game.world.renderer, i = R.info; i.autoReset = false; await new Promise(r => requestAnimationFrame(r)); i.reset(); await new Promise(r => requestAnimationFrame(r)); i.autoReset = true; return JSON.stringify({ calls: i.render.calls, tris: i.render.triangles }); });
  await ev(() => { __game.player.pos.set(34, 0, 12); __controls.yaw = Math.atan2(-2, -4); __controls.pitch = -0.3; });
  await page.waitForTimeout(3000);
  console.log('до построек', await info());
  const built = await ev(() => {
    const g = __game; g.admin('money100k');
    for (const [t, x, z] of [['coop', 26, 8], ['barn', 29, 9]]) { g.build = { type: t, x, z, dir: 0 }; g.buildConfirm(); }
    g.buildCancel();
    // конвейер в курятник с запада: (25,8) → (26,8)
    g.build = { type: 'conveyor', x: 24, z: 8, dir: 0 }; g.buildConfirm(); g.build = { type: 'conveyor', x: 25, z: 8, dir: 0, manual: true }; g.buildConfirm(); g.buildCancel();
    return g.buildings.list.filter(b => b.type === 'coop' || b.type === 'barn').map(b => b.type + '@' + b.x + ',' + b.z).join(' ');
  });
  console.log('построено:', built);
  await page.waitForTimeout(3000);
  console.log('после построек', await info());
  // кормёжка из корзины: подойти к курятнику и нажать
  await ev(async () => { const { state } = await import('/js/state.js'); state.basket = 200; const c = __game.buildings.list.find(b => b.type === 'coop'); __game.player.pos.set(c.cx, 0, c.cz + 2.7); __controls.yaw = -Math.PI / 2; __controls.pitch = -0.45; });
  await page.waitForTimeout(3000);
  await ev(() => __controls.onTap());
  await page.waitForTimeout(1500);
  const fed = await ev(async () => { const { state } = await import('/js/state.js'); const c = __game.buildings.list.find(b => b.type === 'coop'); return { basket: state.basket, feed: c.feed }; });
  console.log('покормили:', JSON.stringify(fed));
  // конвейер везёт солому в курятник
  const feed0 = await ev(() => __game.buildings.list.find(b => b.type === 'coop').feed);
  await ev(async () => { const { state } = await import('/js/state.js'); state.admin.timeScale = 6; const c = __game.buildings.list.find(b => b.type === 'conveyor' && b.x === 24); __game.buildings.dropOn(c, 30); });
  await page.waitForTimeout(30000);
  await ev(async () => { const { state } = await import('/js/state.js'); state.admin.timeScale = 1; });
  console.log('корм до конвейера:', feed0);
  console.log('после конвейера корм:', await ev(() => __game.buildings.list.find(b => b.type === 'coop').feed));
  // производство: сдвигаем время назад на 10 минут
  await ev(() => { for (const b of __game.buildings.list) if (b.type === 'coop' || b.type === 'barn') { b.ts -= 600000; if (b.type === 'barn') b.feed = 400; } });
  await page.waitForTimeout(2500);
  console.log('накопилось:', await ev(() => __game.buildings.list.filter(b => b.feed !== undefined).map(b => `${b.type}: ${b.prod} шт, корм ${b.feed}`).join(' | ')));
  await page.addStyleTag({ content: '#toasts,#hint,#wp{display:none!important}' });
  await ev(() => { const c = __game.buildings.list.find(b => b.type === 'barn'); __game.player.pos.set(c.cx + 3.6, 0, c.cz + 2.4); __controls.yaw = Math.atan2(-2.4, -3.6); __controls.pitch = -0.32; });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(OUT, 'livestock_game.png'), timeout: 120000 });
  // сбор
  await ev(() => __controls.onTap());
  await page.waitForTimeout(1500);
  await ev(() => { const c = __game.buildings.list.find(b => b.type === 'coop'); __game.player.pos.set(c.cx, 0, c.cz + 2.7); __controls.yaw = -Math.PI / 2; __controls.pitch = -0.45; });
  await page.waitForTimeout(3000);
  await ev(() => __controls.onTap());
  await page.waitForTimeout(1500);
  let st = await S();
  console.log('при себе:', JSON.stringify(st.goods), 'яиц всего:', st.stats.eggs, 'молока:', st.stats.milk);
  // продажа
  const before = st.money;
  await ev(() => { const s = __game.buildings.list.find(b => b.type === 'seller'); __game.player.pos.set(s.cx + 2.2, 0, s.cz); __controls.yaw = Math.PI; __controls.pitch = -0.1; });
  await page.waitForTimeout(3000);
  await ev(() => __controls.onTap());
  await page.waitForTimeout(1000);
  st = await S();
  console.log('продажа: +$' + Math.round(st.money - before), JSON.stringify(st.goods));
  // сохранение/загрузка
  await ev(() => { const c = __game.buildings.list.find(b => b.type === 'coop'); c.feed = 123; __game.save(); });
  await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  console.log('после перезагрузки корм курятника:', await ev(() => __game.buildings.list.find(b => b.type === 'coop').feed));
  console.log(logs.join('\n') || 'без ошибок');
  await browser.close();
})();
