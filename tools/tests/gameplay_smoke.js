const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + (e.stack||'').slice(0,300)));
  page.on('console', m => { if (m.type() === 'error') logs.push('CONSOLE: ' + m.text()); });
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.evaluate(() => { __game.player.pos.set(21.5, 0, 0); __controls.yaw = Math.PI; __controls.pitch = 0.1; });
  await page.waitForTimeout(3000);
  const cdp = await page.context().newCDPSession(page);
  const vp = page.viewportSize();
  const before = await page.evaluate(() => [__game.stack.strawsLeft, __game.stack.remaining]);
  for (let i = 0; i < 5; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: vp.width * 0.7, y: vp.height * 0.3 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(3000);
  }
  const after = await page.evaluate(() => [__game.stack.strawsLeft, __game.stack.remaining, __game.stack.lastDrawn, __game.stack.visCount]);
  console.log('before', before, 'after', after);
  await page.evaluate(() => __game.admin('burn'));
  await page.waitForTimeout(60000);
  console.log('burn', await page.evaluate(() => [__game.stack.remaining, !!__game.stack.fire, __game.stack.lastDrawn]));
  console.log(logs.join('\n') || 'no errors');
  await browser.close();
})();
