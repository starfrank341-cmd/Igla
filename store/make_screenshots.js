// Скриншоты для RuStore: сервер игры на :8765 (cd www && python3 -m http.server 8765), затем node store/make_screenshots.js
const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message));
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.addStyleTag({ content: '#btnAdmin,#toasts,#hint,#fps,#scanAlert,#wp{display:none!important}' });
  const ev = f => page.evaluate(f);
  const OUT = require('path').join(__dirname, 'screenshots') + '/';
  const shot = async (n, wait = 2500) => { await page.waitForTimeout(wait); await page.screenshot({ path: OUT + n + '.png', timeout: 150000 }); };
  // ферма: 2 сеноеда, конвейеры к скупке, сканер, деньги, особый стог
  await ev(() => { const g = __game, R = 20; g.admin('money100k'); g.admin('unlock');
    const B = (t, x, z, d) => { g.build = { type: t, x, z, dir: d }; g.buildConfirm(); };
    B('harvester', R + 2, -4, 0);
    for (const [x, z, d] of [[R + 3, -4, 0], [R + 4, -4, 0], [R + 5, -4, 0], [R + 6, -4, 1], [R + 6, -3, 1], [R + 6, -2, 1]]) B('conveyor', x, z, d);
    B('harvester', R + 2, -7, 0);
    for (const [x, z, d] of [[R + 3, -7, 0], [R + 4, -7, 0], [R + 5, -7, 0], [R + 6, -7, 1], [R + 6, -6, 1], [R + 6, -5, 1]]) B('conveyor', x, z, d);
    g.buildCancel();
    for (const d of g.buildings.docks) d.vehicle.hay = 50;
    const c = g.buildings.conveyors; for (const k of [0, 2, 4, 7, 9]) g.buildings.dropOn(c[k], 10);
  });
  // 1. общий вид фермы и стога на закате
  await ev(() => { __game.admin('time', '0.742'); __game.admin('basket'); __game.player.pos.set(36, 0, -16); __controls.yaw = Math.atan2(-0 - -16, 2 - 36) ; __controls.yaw = Math.atan2(16 - 4, -36 + 4) ; __controls.pitch = 0.04; });
  await ev(() => { const p = __game.player.pos; __controls.yaw = Math.atan2(-2 - p.z, 4 - p.x); });
  await shot('01_farm_sunset', 4000);
  // 2. сеноеды и конвейеры днём
  await ev(() => { __game.admin('time', '0.42'); __game.player.pos.set(30.5, 0, -10.5); __controls.yaw = Math.atan2(-5 + 10.5, 23 - 30.5); __controls.pitch = -0.32; });
  await shot('02_harvesters');
  // 3. у стога: сбор сена, найдена золотая игла
  await ev(() => { __game.player.pos.set(23.0, 0, 2.2); __controls.yaw = Math.PI + 0.1; __controls.pitch = -0.3; __game.admin('basket');
    const s = __game.stack, n = __game.needles; const id = s.raycast ? null : null; });
  await ev(() => { const g = __game; const s = g.stack; // выбросить золотую иглу на сено перед игроком
    const n = g.needles.add(3, 92, -1); n.state = 'ground'; n.to.set(20.7, 0, 2.0); g.needles.applyVisibility(n); n.mesh.rotation.set(Math.PI / 2, 0, 0.6); g.toolPressed('shovel'); });
  await shot('03_needle');
  await ev(() => { const g = __game; g.build = { type: 'scanner', x: 29, z: 4, dir: 0 }; g.buildConfirm(); g.buildCancel(); g.toolPressed('hand'); });
  // 4. торговец с осликом
  await ev(() => { __game.admin('merchant'); });
  await page.waitForTimeout(1500);
  await ev(() => { const g = __game.events.cart; const p = g.position; const a = g.rotation.y; const fx = Math.cos(-a), fz = Math.sin(-a);
    __game.player.pos.set(p.x + fx * 0.4 + fz * 4.6, 0, p.z + fz * 0.4 - fx * 4.6); __controls.yaw = Math.atan2(p.z - __game.player.pos.z, p.x + 0.4 - __game.player.pos.x); __controls.pitch = 0.02; });
  await shot('04_merchant', 3500);
  // 5. котёл с расплавом
  await ev(() => { for (const r of [0, 1, 2, 3, 1, 2]) __game.admin('give', String(r)); __game.admin('meltall'); });
  await page.waitForTimeout(800);
  await ev(() => { const c = __game.buildings.list.find(b => b.type === 'cauldron'); c.fill = 0.6; });
  await ev(() => { const c = __game.buildings.list.find(b => b.type === 'cauldron'); __game.player.pos.set(c.cx + 2.9, 0, c.cz + 0.8); __controls.yaw = Math.atan2(-0.8, -2.9); __controls.pitch = -0.3; const c2 = __game.buildings.list.find(b => b.type === 'cauldron'); c2.fill = 0.6; });
  await shot('05_cauldron', 5000);
  // 6. ночь: звёзды, фонари, фары, светлячки
  await ev(() => { __game.admin('time', '0.96'); __game.player.pos.set(28, 0, 7); __controls.yaw = Math.atan2(-2 - 7, 25.5 - 28); __controls.pitch = 0.04; });
  await shot('06_night', 4000);
  // 7. радуга после дождя
  await ev(() => { __game.admin('time', '0.6'); const w = __game.weather; w.state = 'rainbow'; w.rainbow = 1; w.k = 0; w.timer = 999; __game.player.pos.set(45, 0, 22); __controls.yaw = Math.atan2(-22, -45) + 0.2; __controls.pitch = 0.12; });
  await page.waitForTimeout(1500);
  await ev(() => { const l = __game.world.lightDir; __controls.yaw = Math.atan2(-l.z, -l.x); });
  await shot('07_rainbow', 3500);
  console.log(logs.join('\n'));
  await browser.close();
})();
