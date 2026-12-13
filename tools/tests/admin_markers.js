const assert = require('node:assert/strict');
const { chromium } = require('playwright');

(async () => {
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  try {
    const page = await browser.newPage({viewport: {width: 900, height: 450}, hasTouch: true});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:8765/index.html');
    const ready = () => page.waitForFunction(() => window.__game, null, {timeout: 60000});
    await ready();
    await page.evaluate(async () => {
      const {state} = await import('/js/state.js');
      document.querySelector('#btnAdmin').click();
      for (const i of [1,2,0,3]) {
        document.querySelector('[data-act="adm:season:' + i + '"]').click();
        if (state.season !== i || state.seasonTime !== 0) throw Error('season ' + i);
      }
      for (const key of ['showChests','showFinds','showGold','lockSeason'])
        document.querySelector('[data-set="adm:' + key + '"]').click();
      document.querySelector('#panelClose').click();
    });
    await page.reload();
    await ready();
    const result = await page.evaluate(async () => {
      const {state} = await import('/js/state.js');
      const {camera, stack, finds} = __game;
      const {AdminMarkers} = await import('/js/adminMarkers.js');
      const markers = new AdminMarkers();
      const f = finds.list.find(o => o.kind.id === 'chest');
      const cam = camera.clone();
      const target = stack.chunkPos(f.chunk, cam.position.clone());
      cam.position.copy(target);
      cam.position.z += 20;
      cam.lookAt(target);
      cam.updateMatrixWorld();
      markers.update(cam, stack, finds, state.admin);
      const visible = type => markers.layer.querySelectorAll(type + ':not([hidden])').length;
      const result = [state.season, state.seasonTime, state.admin.lockSeason, visible('.chest'),
        visible('.gold'), visible('.admin-marker:not(.gold):not(.chest)')];
      markers.update(cam, stack, finds, {showChests:true});
      if (visible('.admin-marker') !== visible('.chest')) throw Error('filter');
      markers.update(cam, stack, finds, {});
      if (visible('.admin-marker') || f.state !== 'hidden') throw Error('visibility');
      return result;
    });
    assert.deepEqual(result.slice(0,3), [3,0,true]);
    assert.ok(result[3] && result[4] && result[4] <= 12 && result[5]);
    assert.deepEqual(errors, []);
    console.log('OK', result);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
