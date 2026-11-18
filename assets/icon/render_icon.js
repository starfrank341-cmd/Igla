// Рендер SVG → PNG нужных размеров (Playwright/Chromium)
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const dir = process.argv[2];
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const jobs = [];
  const add = (svg, out, size, round) => jobs.push({ svg, out, size, round });
  // web
  add('icon.svg', 'icon-512.png', 512); add('icon.svg', 'icon-192.png', 192);
  // android legacy + адаптивная
  const dens = { mdpi: [48, 108], hdpi: [72, 162], xhdpi: [96, 216], xxhdpi: [144, 324], xxxhdpi: [192, 432] };
  for (const [d, [s, a]] of Object.entries(dens)) {
    add('icon.svg', `android/mipmap-${d}/ic_launcher.png`, s, false);
    add('icon.svg', `android/mipmap-${d}/ic_launcher_round.png`, s, true);
    add('foreground.svg', `android/mipmap-${d}/ic_launcher_foreground.png`, a);
    add('background.svg', `android/mipmap-${d}/ic_launcher_background.png`, a);
  }
  for (const j of jobs) {
    const svg = fs.readFileSync(path.join(dir, j.svg), 'utf8');
    const radius = j.round ? '50%' : (j.svg === 'icon.svg' && j.out.startsWith('android') ? '18%' : '0');
    await page.setViewportSize({ width: j.size, height: j.size });
    await page.setContent(`<html><body style="margin:0;background:transparent"><div style="width:${j.size}px;height:${j.size}px;border-radius:${radius};overflow:hidden">${svg.replace('<svg ', `<svg width="${j.size}" height="${j.size}" `)}</div></body></html>`);
    const out = path.join(dir, j.out);
    fs.mkdirSync(path.dirname(out), { recursive: true });
    await page.screenshot({ path: out, omitBackground: true });
  }
  console.log('rendered', jobs.length);
  await browser.close();
})();
