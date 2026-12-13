const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const out = require('node:path').join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 900, height: 450 } });
    const errors = [];
    page.on('pageerror', e => { errors.push(e.message); console.error(e); });
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('http://127.0.0.1:8765/index.html');
    const ready = () => page.waitForFunction(() => window.__game, null, { timeout: 60000 });
    await ready();
    const result = await page.evaluate(async () => {
      const { state, up, saleValue, strawValue, incomeMult, runtime } = await import('/js/state.js');
      const { stack:s, buildings:b, finds, needles, player, weather, camera, world } = __game;
      const check = (v, msg) => { if (!v) throw Error(msg); };
      state.settings.sound = false;
      const gold = s.gold.reduce((a,b) => a+b);
      check(gold > 500 && gold < 2500, 'gold frequency');
      check(saleValue(10, 4) === 46 * strawValue(), 'gold price');
      const dock = b.place('harvester',40,8,0);
      const machine = dock.vehicle;
      machine.col = s.colList.find(c => s.gold[c.cells[0]] && !b.needleIn(c.cells[0]));
      machine.mode = 'eat';
      b.updateVehicle(dock, 0.5);
      check(machine.hay > 0 && machine.gold === machine.hay, 'machine harvest');
      machine.mode = 'unload';
      b.updateVehicle(dock, 1);
      check(dock.gold > 0 && dock.store === dock.gold, 'unload gold');
      b.remove(dock);
      const chest = finds.list.find(f => f.kind.id === 'chest');
      check(chest, 'guaranteed chest');
      const cash = state.money;
      s.removeChunk(chest.chunk);
      finds.update(0,0,player.pos,player.hand);
      finds.update(1,1,player.pos,player.hand);
      const near = chest.mesh.position.clone();
      finds.update(0.1,2,near,player.hand);
      finds.update(1,3,near,player.hand);
      check(state.money > cash && state.rush === 90 && up('grab') === 2, 'chest bonus');
      state.rush = 0;
      for (let i=0; i<7; i++) needles.onCollected({r:0,q:55});
      check(up('grab') === 3 && up('shovel') === 0.7 && incomeMult() === 1.1, 'needle traits');
      state.ash = 5000;
      for (const k of ['fortune','strength']) {
        state.perks[k] = 100;
        __game.buyPerk(k);
        check(state.perks[k] === 101, 'uncapped upgrade');
      }
      check(up('grab') === 104 && incomeMult() > 6, 'perks');
      const speed = up('harvRate');
      state.wetness = 1;
      check(up('harvRate') < speed, 'wet hay');
      weather.state = 'rain';
      weather.timer = 60;
      weather.update(4,camera.position,world.lightDir,0,false);
      check(runtime.rain > 0.9, 'rain');
      weather.update(4,camera.position,world.lightDir,0,true);
      check(!runtime.rain && weather.rain.visible, 'snow');
      for (const [i,type] of ['lantern','road','fence','maple'].entries()) {
        b.setGhost(type, 34, i, 0, true);
        b.place(type,34,i,0);
      }
      b.setGhost(null);
      const tiles = Array.from({length:40}, (_,i) => b.place("road",42,i-20,0));
      const roads = b.decor.batch("road");
      check(roads.isInstancedMesh && roads.count === 41, "road batching");
      for (const tile of tiles) b.remove(tile);
      for (let i=0;i<4;i++) { world.setSeason(i); b.decor.update(i,0.9); }
      const input = b.place('conveyor',31,0,0);
      const splitter = b.place('splitter',32,0,0);
      const right = b.place('conveyor',32,1,1);
      const left = b.place('conveyor',32,-1,3);
      b.dropOn(input,20,7);
      for (let i=0;i<30;i++) b.update(0.1,i/10);
      check(right.items.length === 1 && left.items.length === 1, 'alternating branches');
      check(right.items[0].gold + left.items[0].gold === 7, 'gold preserved');
      right.items[0].p = 0;
      check(b.splitOutput(splitter) === left, 'blocked output');
      left.items[0].p = 0;
      check(!b.splitOutput(splitter), 'both blocked');
      b.place('seller',32,2,0);
      b.place('seller',32,-3,0);
      const earned = state.stats.earned;
      for (let i=0;i<30;i++) b.update(0.1,i/10);
      check(Math.abs(state.stats.earned-earned-saleValue(20,7)) < 0.001, 'conveyor sale');
      const flour = state.stats.earned;
      input.pendingGoods.push({k:'flour',n:1},{k:'flour',n:1});
      for (let i=0;i<60;i++) b.update(0.1,i/10);
      check(state.stats.earned > flour && !input.items.length, 'splitter goods');
      state.season = 3;
      state.rush = 80;
      state.basket = 20;
      state.goldHay = 3;
      player.pos.set(38,0,1);
      __controls.yaw = Math.PI;
      __controls.pitch = -0.16;
      __game.save();
      return { gold, finds: finds.list.length };
    });
    await page.reload();
    await ready();
    await page.evaluate(async expected => {
      const { state } = await import('/js/state.js');
      const { buildings:b, finds } = __game;
      if (b.at(32,0).type !== 'splitter') throw Error('splitter save');
      if (state.season !== 3 || state.goldHay !== 3 || state.rush <= 0 ||
          state.perks.fortune !== 101 || !state.carried[0].trait || finds.list.length !== expected ||
          b.decor.batch('maple').count !== 1) throw Error('save');
      document.getElementById('btnShop').click();
      document.querySelector('[data-act="tab:perks"]').click();
      if (!document.getElementById('panelBody').innerText.includes('101/∞')) throw Error('ash shop');
      document.getElementById('panelClose').click();
      document.getElementById('btnBuild').click();
      if (!document.getElementById('panelBody').innerText.includes('Разветвитель')) throw Error('menu');
      document.getElementById('panelClose').click();
    }, result.finds);
    await page.screenshot({path:out+'/winter.png',timeout:90000});
    assert.deepEqual(errors, []);
    console.log('OK',result);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
