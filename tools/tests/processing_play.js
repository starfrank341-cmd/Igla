// Переработка в игре: мельница, пекарня, сыроварня; цепочки по лентам (курятник → пекарня, мельница → пекарня,
// пекарня → лента), загрузка из инвентаря, производство (в т.ч. «офлайн»), заказ торговца, сохранение.
// node tools/tests/processing_play.js   (сервер игры на :8765)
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
  const ev = (f, a) => page.evaluate(f, a);
  const S = () => ev(async () => { const { state } = await import('/js/state.js'); return JSON.parse(JSON.stringify({ money: state.money, goods: state.goods, crops: state.crops, stats: state.stats })); });
  // постройки: курятник → лента → пекарня ← лента ← мельница; пекарня → лента на восток
  const built = await ev(() => {
    const g = __game; g.admin('money100k'); g.admin('money100k');
    const B = (t, x, z, d = 0) => { g.build = { type: t, x, z, dir: d, manual: true }; g.buildConfirm(); };
    B('coop', 26, 8); B('bakery', 30, 8); B('mill', 30, 5); B('dairy', 34, 8);
    B('conveyor', 28, 8, 0); B('conveyor', 29, 8, 0);      // яйца из курятника в пекарню
    B('conveyor', 30, 7, 1);                                // мука из мельницы в пекарню
    B('conveyor', 32, 9, 0); B('conveyor', 33, 9, 0);       // хлеб — к сыроварне (не примет: проверка «затора»)
    g.buildCancel();
    return g.buildings.list.filter(b => ['coop', 'bakery', 'mill', 'dairy'].includes(b.type)).map(b => b.type + '@' + b.x + ',' + b.z).join(' ');
  });
  console.log('построено:', built);
  // мельница из инвентаря: +30 всех товаров, нажать на мельницу
  await ev(() => __game.admin('goods'));
  const mill = await ev(() => { const b = __game.buildings.list.find(x => x.type === 'mill'); return [b.cx, b.cz]; });
  await ev(([x, z]) => { __game.player.pos.set(x + 2.4, 0, z - 1.2); __controls.yaw = Math.atan2(1.2, -2.4); __controls.pitch = -0.2; }, mill);
  await page.waitForTimeout(3000);
  await ev(() => __controls.onTap());
  await page.waitForTimeout(1200);
  console.log('мельница после загрузки:', JSON.stringify(await ev(() => { const b = __game.buildings.list.find(x => x.type === 'mill'); return { inp: b.inp, out: b.out }; })));
  // «прошло 3 минуты»: производство по времени
  await ev(() => { for (const b of __game.buildings.list) if (b.inp) b.ts -= 180000; const c = __game.buildings.list.find(x => x.type === 'coop'); c.feed = 400; c.ts -= 600000; });
  await page.waitForTimeout(2500);
  console.log('через 3 мин:', JSON.stringify(await ev(() => __game.buildings.list.filter(b => b.inp || b.type === 'coop').map(b => ({ t: b.type, inp: b.inp, out: b.out ?? b.prod })))));
  // ленты везут: ускорим время
  await ev(async () => { const { state } = await import('/js/state.js'); state.admin.timeScale = 8; });
  await page.waitForTimeout(30000);
  await ev(async () => { const { state } = await import('/js/state.js'); state.admin.timeScale = 1; });
  const flow = await ev(() => ({
    bakery: (({ inp, out }) => ({ inp, out }))(__game.buildings.list.find(x => x.type === 'bakery')),
    belts: __game.buildings.conveyors.map(c => `${c.x},${c.z}:` + c.items.map(i => i.k ? i.k + '×' + i.n : 'сено').join('/')).join(' | '),
  }));
  console.log('после лент:', JSON.stringify(flow));
  await page.addStyleTag({ content: '#toasts,#hint,#wp,#leftCol{display:none!important}' });
  await ev(() => { __game.player.pos.set(34.5, 0, 12.5); __controls.yaw = Math.atan2(-4.5, -4.5); __controls.pitch = -0.38; });
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(OUT, 'proc_game.png'), timeout: 120000 });
  // забрать хлеб из пекарни нажатием и продать всё в скупке
  const before = await S();
  await ev(() => { const b = __game.buildings.list.find(x => x.type === 'bakery'); __game.player.pos.set(b.cx + 2.4, 0, b.cz); __controls.yaw = Math.PI; __controls.pitch = -0.25; });
  await page.waitForTimeout(3000);
  await ev(() => __controls.onTap());
  await page.waitForTimeout(800);
  const mid = await S();
  console.log('хлеб при себе:', mid.goods.bread, '(было', before.goods.bread + ')', 'испечено всего:', mid.stats.bread, 'муки:', mid.stats.flour, 'яиц:', mid.stats.eggs);
  // заказ торговца
  await ev(() => __game.admin('merchant'));
  await page.waitForTimeout(2500);
  const order = await ev(() => __game.events.order);
  console.log('заказ:', JSON.stringify(order));
  await ev(() => __game.fulfillOrder());
  const after = await S();
  console.log('после заказа: деньги +' + Math.round(after.money - mid.money), 'заказов:', after.stats.orders);
  // продажа всего в скупке
  await ev(() => { const s = __game.buildings.list.find(b => b.type === 'seller'); __game.player.pos.set(s.cx + 2.2, 0, s.cz); __controls.yaw = Math.PI; __controls.pitch = -0.1; });
  await page.waitForTimeout(3000);
  await ev(() => __controls.onTap());
  await page.waitForTimeout(800);
  const sold = await S();
  console.log('продажа: +$' + Math.round(sold.money - after.money), 'осталось:', JSON.stringify(sold.goods), JSON.stringify(sold.crops));
  // сохранение / загрузка
  await ev(() => __game.save());
  await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  console.log('после перезагрузки:', JSON.stringify(await ev(() => __game.buildings.list.filter(b => b.inp).map(b => ({ t: b.type, inp: b.inp, out: b.out })))), 'на лентах:', await ev(() => __game.buildings.conveyors.reduce((a, c) => a + c.items.length + c.pendingGoods.length, 0)));
  console.log(logs.join('\n') || 'без ошибок');
  await browser.close();
})();
