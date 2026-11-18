const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
(async () => {
  const tag = process.argv[2] || 'new';
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + (e.stack||'').slice(0,300)));
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.addStyleTag({ content: '#hud,#toasts,#hint,#wp,#btnAdmin{display:none!important}' });
  const views = { far: [45, 0, 10, Math.PI + 0.2, 0.05], edge: [22.5, 0, 1, Math.PI, 0.25], side: [22, 0, -6, Math.PI / 2 + 0.6, 0.1], top: [0, 20, 0, 0.5, -0.5], away: [24, 0, 0, 0, 0] };
  for (const [name, v] of Object.entries(views)) {
    await page.evaluate(v => { const p = __game.player.pos; p.set(v[0], v[1], v[2]); if (v[1] > 1) p.y = __game.stack.heightAt(v[0], v[2]); __controls.yaw = v[3]; __controls.pitch = v[4]; }, v);
    await page.waitForTimeout(5000);
    const r = await page.evaluate(async () => { const R = __game.world.renderer, i = R.info; i.autoReset = false; await new Promise(r => requestAnimationFrame(r)); i.reset(); await new Promise(r => requestAnimationFrame(r)); i.autoReset = true; return { calls: i.render.calls, tris: i.render.triangles, drawn: __game.stack.lastDrawn, vis: __game.stack.visCount }; });
    console.log(name, JSON.stringify(r));
    await page.evaluate(() => { __game.world.update = () => {}; });
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${require('path').join(__dirname, 'out')}/cmp_on_${name}.png`, timeout: 120000 });
    await page.evaluate(() => { const s = __game.stack; s.cullOn = false; s._lod = s.lodDist; s.lodDist = 1e4; s.cullDirty = true; });
    await page.waitForTimeout(2500);
    await page.screenshot({ path: `${require('path').join(__dirname, 'out')}/cmp_off_${name}.png`, timeout: 120000 });
    await page.evaluate(() => { const s = __game.stack; s.cullOn = true; s.lodDist = s._lod; s.cullDirty = true; });
  }
  console.log(logs.join('\n'));
  await browser.close();
})();
