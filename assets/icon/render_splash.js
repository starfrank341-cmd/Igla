const { chromium } = require('playwright');
const path = require('path');
(async () => {
  const dir = process.argv[2];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1280 } });
  await page.goto('file://' + path.join(dir, 'splash.svg'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(dir, 'splash.png') });
  await browser.close();
})();
