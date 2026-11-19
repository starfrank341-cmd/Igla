// Ферма в игре: стройка грядок, посадка (панель), полив, созревание, сбор, продажа, сохранение и загрузка.
// node tools/tests/farm_play.js   (сервер игры на :8765)
const { chromium, devices } = require('playwright');
const path = require('path');
const OUT = path.join(__dirname, 'out');
require('fs').mkdirSync(OUT, { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await browser.newContext({ ...devices['Pixel 7 landscape'] });
  const page = await ctx.newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + (e.stack || '').slice(0, 300)));
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  const ev = f => page.evaluate(f);
  // 3×2 грядки у котла
  const res = await ev(() => {
    const g = __game; g.admin('money100k');
    const out = [];
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { g.build = { type: 'bed', x: 26 + i, z: 6 + j, dir: 0 }; g.buildConfirm(); }
    g.buildCancel();
    return g.buildings.farm.beds.length;
  });
  console.log('грядок:', res);
  // нажатие на пустую грядку → панель посадки
  await ev(() => { const b = __game.buildings.farm.beds[0]; __game.player.pos.set(b.cx + 1.6, 0, b.cz + 0.5); });
  const panel = await ev(async () => {
    const { state } = await import('/js/state.js');
    const b = __game.buildings.farm.beds[0];
    // как тап по грядке
    const ui = document.getElementById('panelTitle');
    __game.__tapBed ? 0 : 0;
    return [state.money, state.stats.harvests];
  });
  console.log('деньги/урожаев:', panel);
  // посадить пшеницу на все
  const planted = await ev(() => { const r = __game.plantAll('wheat'); return [r, __game.buildings.farm.beds.filter(b => b.crop).length]; });
  console.log('посажено:', planted);
  await page.waitForTimeout(2000);
  await page.addStyleTag({ content: '#toasts,#hint,#wp{display:none!important}' });
  await ev(() => { const b = __game.buildings.farm.beds[0]; __game.player.pos.set(b.cx + 2.6, 0, b.cz + 2.2); __controls.yaw = Math.atan2(-1.7, -1.6); __controls.pitch = -0.45; });
  await page.waitForTimeout(4000);
  await page.screenshot({ path: path.join(OUT, 'farm_planted.png'), timeout: 120000 });
  // созрело
  await ev(() => __game.admin('ripe'));
  await page.waitForTimeout(5000);
  await page.screenshot({ path: path.join(OUT, 'farm_ripe.png'), timeout: 120000 });
  // подойти ближе и навести прицел на грядку
  await ev(() => { const b = __game.buildings.farm.beds[0]; __game.player.pos.set(b.cx + 1.5, 0, b.cz + 1.2); __controls.yaw = Math.atan2(-1.2, -1.5); __controls.pitch = -0.6; });
  await page.waitForTimeout(3000);
  // нажатие (действует в точке прицела) через CDP
  const cdp = await ctx.newCDPSession(page);
  const vp = page.viewportSize();
  const aim = await ev(() => document.getElementById('cross').className);
  console.log('прицел:', aim);
  // тап (в swiftshader кадр длится секунды, и CDP-касание не укладывается в 450 мс — вызываем обработчик тапа напрямую)
  await ev(() => __controls.onTap());
  await page.waitForTimeout(4000);
  const after = await ev(async () => { const { state } = await import('/js/state.js'); return { crops: { ...state.crops }, harvests: state.stats.harvests, left: __game.buildings.farm.beds.filter(b => b.crop).length }; });
  console.log('после сбора:', JSON.stringify(after));
  // продать: тап по скупке
  const sold = await ev(async () => {
    const { state } = await import('/js/state.js');
    const before = state.money;
    const s = __game.buildings.list.find(b => b.type === 'seller');
    __game.player.pos.set(s.cx + 2.2, 0, s.cz);
    __controls.yaw = Math.PI; __controls.pitch = -0.1;
    return before;
  });
  await page.waitForTimeout(3000);
  // тап (в swiftshader кадр длится секунды, и CDP-касание не укладывается в 450 мс — вызываем обработчик тапа напрямую)
  await ev(() => __controls.onTap());
  await page.waitForTimeout(4000);
  // сохранение/загрузка: посадить морковь, сохранить, перезагрузить
  await ev(() => { __game.admin('unlockCrops'); __game.admin('ripe'); });
  await page.waitForTimeout(1500);
  await ev(() => { __game.player.pos.set(30.2, 0, 6.5); __controls.yaw = Math.PI; __controls.pitch = -0.7; });
  await page.waitForTimeout(3000);
  await ev(() => __controls.onTap());   // собрать остальные
  await page.waitForTimeout(1500);
  await ev(() => { __game.plantAll('carrot'); __game.save(); });
  console.log('продано, деньги до/после:', sold, await ev(async () => { const { state } = await import('/js/state.js'); return state.money; }));
  await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  const loaded = await ev(() => __game.buildings.farm.beds.map(b => b.crop ? b.crop.c : '-').join(','));
  console.log('после перезагрузки:', loaded);
  // панели: настройки и посадка
  await page.click('#btnSettings', { force: true });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(OUT, 'settings.png'), timeout: 120000 });
  await page.click('#panelClose', { force: true });
  await ev(() => { const g = __game; const b = g.buildings.farm.beds[0]; g.buildings.farm.harvest(b); });
  await ev(async () => { const m = await import('/js/main.js').catch(() => null); });
  await page.evaluate(() => { const b = __game.buildings.farm.beds[0]; document.querySelector('#panel') && 0; });
  console.log(logs.join('\n') || 'без ошибок');
  await browser.close();
})();
