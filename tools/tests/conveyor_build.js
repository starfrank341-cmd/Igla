const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + ' ' + (e.stack || '').slice(0, 300)));
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.evaluate(() => { __game.admin('money100k'); });
  const sellerX = await page.evaluate(() => __game.buildings.list.find(b => b.type === 'seller').x);
  console.log('seller at', sellerX);
  // путь: ... от (sx-?) — линия по Z, потом поворот к скупке
  const R = sellerX - 6;
  const cells = [[sellerX - 3, 6], [sellerX - 3, 5], [sellerX - 3, 4], [sellerX - 3, 3], [sellerX - 2, 3], [sellerX - 1, 3], [sellerX - 1, 2]];
  await page.evaluate(() => { __controls.yaw = 0; __controls.pitch = -0.6; __game.buildStart('conveyor'); });
  await page.waitForTimeout(1500);
  const off = await page.evaluate(() => [__game.build.x - __game.player.pos.x, __game.build.z - __game.player.pos.z]);
  console.log('aim offset', off);
  for (const [x, z] of cells) {
    await page.evaluate(([x, z, ox, oz]) => { __game.player.pos.set(x - ox + 0.2, 0, z - oz); }, [x, z, off[0], off[1]]);
    await page.waitForFunction(([x, z]) => __game.build.x === x && __game.build.z === z, [x, z], { timeout: 60000 });
    await page.waitForTimeout(2500);
    const b = await page.evaluate(() => ({ x: __game.build.x, z: __game.build.z, dir: __game.build.dir, turn: !!__game.build.turnFrom }));
    console.log('ghost', x, z, JSON.stringify(b));
    await page.evaluate(() => __game.buildConfirm());
  }
  await page.evaluate(() => __game.buildCancel());
  const convs = await page.evaluate(() => __game.buildings.conveyors.map(c => [c.x, c.z, c.dir, c.shape, c.mirror ? 'M' : '', c.toSeller ? 'S' : ''].join(',')));
  console.log(convs.join(' | '));
  await page.evaluate(([x]) => { __game.player.pos.set(x - 4, 0, 8); __controls.yaw = -0.9; __controls.pitch = -0.45; for (const c of __game.buildings.conveyors) __game.buildings.dropOn(c, 10); }, [sellerX]);
  await page.addStyleTag({ content: '#hud,#toasts,#hint,#wp{display:none!important}' });
  await page.waitForTimeout(8000);
  await page.screenshot({ path: require('path').join(__dirname, 'out') + '/conv_game.png', timeout: 120000 });
  console.log(logs.join('\n'));
  await browser.close();
})();
