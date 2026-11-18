// Снимок модели из tools/viewer.html: сервер из корня репо на :8770, затем
// node tools/tests/shot_model.js out.png "m=merchant&yaw=0.9&pitch=0.2&dist=6" [ширина высота]
require('fs').mkdirSync(require('path').join(__dirname, 'out'), { recursive: true });
const { chromium } = require('playwright');
(async () => {
  const [out, qs, w = 900, h = 600] = process.argv.slice(2);
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: +w, height: +h } });
  const logs = []; page.on('pageerror', e => logs.push('PAGEERROR ' + e.message)); page.on('console', m => { if (m.type() === 'error') logs.push(m.text()); });
  await page.goto('http://localhost:8770/tools/viewer.html?' + qs);
  await page.waitForFunction(() => window.__ready, null, { timeout: 60000 }).catch(() => {});
  await page.screenshot({ path: out });
  if (logs.length) console.log(logs.join('\n'));
  await browser.close();
})();
