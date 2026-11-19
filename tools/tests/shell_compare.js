// Дальняя оболочка стога против пучков (35/50/70 м): node tools/tests/shell_compare.js [дистанция оболочки, м]
const { chromium, devices } = require('playwright');
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
(async () => {
  const shellD = +(process.argv[2] || 40);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await (await browser.newContext({ ...devices['Pixel 7 landscape'] })).newPage();
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR: ' + e.message + (e.stack||'').slice(0,300)));
  await page.goto('http://localhost:8765/index.html');
  await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
  await page.addStyleTag({ content: '#hud,#toasts,#hint,#wp,#btnAdmin{display:none!important}' });
  await page.evaluate(() => { __game.world.update = () => {}; });
  const info = () => page.evaluate(async () => { const R = __game.world.renderer, i = R.info; i.autoReset = false; await new Promise(r => requestAnimationFrame(r)); i.reset(); await new Promise(r => requestAnimationFrame(r)); i.autoReset = true; return JSON.stringify({ calls: i.render.calls, tris: i.render.triangles, drawn: __game.stack.lastDrawn }); });
  for (const [name, v] of Object.entries({ d35: [35, 0, 8, Math.PI + 0.22, 0.12], d50: [50, 0, 10, Math.PI + 0.2, 0.08], d70: [-66, 0, 20, -0.3, 0.06] })) {
    await page.evaluate(v => { __game.player.pos.set(v[0], v[1], v[2]); __controls.yaw = v[3]; __controls.pitch = v[4]; }, v);
    for (const [tag, sd] of [['clumps', 1e9], ['shell', shellD]]) {
      await page.evaluate(sd => { const s = __game.stack; s.shellDist = sd; s.cullDirty = true; }, sd);
      await page.waitForTimeout(4000);
      console.log(name, tag, await info());
      await page.screenshot({ path: `${require('path').join(__dirname, 'out')}/sh_${name}_${tag}.png`, timeout: 120000 });
    }
  }
  console.log(logs.join('\n'));
  await browser.close();
})();
