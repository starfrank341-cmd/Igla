const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
(async () => {
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + (e.stack||'').slice(0,300)));
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.addStyleTag({ content: '#hud,#toasts,#hint,#wp,#btnAdmin{display:none!important}' });
  for (const q of ['medium', 'low', 'high']) {
    await page.evaluate(async q => { const { state } = await import('/js/state.js'); state.settings.quality = q; __game.applyQuality(); }, q);
    await page.evaluate(() => { __game.player.pos.set(24, 0, 2); __controls.yaw = Math.PI - 0.3; __controls.pitch = 0.15; });
    await page.waitForTimeout(5000);
    const r = await page.evaluate(async () => { const R = __game.world.renderer, i = R.info; i.autoReset = false; await new Promise(r => requestAnimationFrame(r)); i.reset(); await new Promise(r => requestAnimationFrame(r)); i.autoReset = true; return JSON.stringify({ calls: i.render.calls, tris: i.render.triangles, pr: __game.pixelRatio, lod: __game.stack.lodDist, blades: __game.stack.blades }); });
    console.log(q, r);
    await page.screenshot({ path: `${require('path').join(__dirname, 'out')}/q_${q}.png`, timeout: 120000 });
  }
  console.log(logs.join('\n'));
  await browser.close();
})();
