const assert = require('node:assert/strict');
const { chromium, devices } = require('playwright');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
  });
  try {
    const page = await browser.newPage({ ...devices['Pixel 7 landscape'], deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    await page.goto('http://127.0.0.1:8765/index.html');
    await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
    const result = await page.evaluate(async () => {
      const { state, up } = await import('/js/state.js');
      const { stack: s, camera, player } = __game;
      const controls = __controls;
      const check = (v, msg) => { if (!v) throw Error(msg); };
      s.generate(42);
      const center = s.colAt(0, 0), wall = s.colAt(1, 0);
      const side = wall.cells[3];
      check(s.slot[side] < 0, 'interior initially hidden');
      s.removeChunk(center.cells[3]);
      check(s.slot[side] >= 0, 'exposed side during fall');
      for (let i = 0; i < 10; i++) s.update(0.05, i * 0.05);
      check(s.slot[side] < 0, 'interior hidden after settling');
      while (center.cells.length) s.removeChunk(center.cells.at(-1));
      check(s.slot[side] >= 0, 'deep shaft wall');
      const snapshot = s.snapshot();
      s.generate(42, snapshot);
      check(s.slot[side] >= 0, 'shaft wall after reload');
      const initialCapacity = s.MAXVIS;
      // Тонкая стенка с двумя противоположными открытыми сторонами.
      const ridge = snapshot.split('');
      for (const ix of [11, 13]) for (const id of s.colAt(ix, 0).cells) ridge[id] = '0';
      s.generate(42, ridge.join(''));
      const id = s.colAt(12, 0).cells[3];
      camera.position.set(0, s.y[id], 0);
      camera.lookAt(6, s.y[id], 0);
      s.cull(camera, player.pos);
      const matrices = s.mesh.instanceMatrix.array;
      let drawn = false;
      for (let i = 0; i < s.mesh.count; i++) {
        const offset = i * 16 + 12;
        if (matrices[offset] === s.x[id] && matrices[offset + 1] === s.y[id] && matrices[offset + 2] === s.z[id]) drawn = true;
      }
      check(drawn, 'inner face of narrow wall');
      const cut = snapshot.split('');
      for (const c of s.colList) {
        if (c.ix % 3 === 0 && c.iz % 3 === 0 && c.d < 11)
          for (const id of c.cells) cut[id] = '0';
      }
      s.generate(42, cut.join(''));
      check(s.visCount > initialCapacity, 'stress test must exceed original capacity');
      for (const c of s.colList) {
        const h = Math.min(s.colHeight(c.ix + 1, c.iz), s.colHeight(c.ix - 1, c.iz),
          s.colHeight(c.ix, c.iz + 1), s.colHeight(c.ix, c.iz - 1), c.cells.length - 1);
        c.cells.forEach((id, i) => check(i >= h ? s.vis[s.slot[id]] === id : s.slot[id] === -1, 'slot mismatch'));
      }
      const exposed = s.visCount;
      s.cullOn = false;
      s.shellDist = Infinity;
      s.cull(camera, player.pos);
      check(s.surfaceDrawn === s.visCount, 'draw count');
      s.cullOn = true;
      s.generate(42, snapshot);
      player.pos.set(0, 0, 0);
      controls.yaw = 0;
      controls.pitch = 0;
      controls.update(player.pos.clone().setY(1.62));
      camera.updateMatrixWorld();
      state.settings.sound = false;
      state.basket = 0;
      const pulses = [];
      navigator.vibrate = ms => pulses.push(ms);
      const canvas = document.getElementById('c');
      const touch = (type, x = 500) => canvas.dispatchEvent(new PointerEvent(type, {
        pointerType: 'touch', pointerId: 7, clientX: x, clientY: 220, bubbles: true
      }));
      const needle = __game.needles.add(0, 60, -1);
      needle.state = 'ground';
      needle.mesh.position.set(2, 1.62, 0);
      touch('pointerdown');
      touch('pointerup');
      check(needle.state === 'ground', 'tap must not pick through the wall');
      needle.mesh.position.set(0.12, 1.62, 0);
      check(state.basket === 1 && pulses.length === 1, 'short tap');
      touch('pointerdown');
      const t = controls.looks.get(7).t;
      for (const x of [502, 498, 502, 497, 500]) touch('pointermove', x);
      for (const dt of [100, 320, 330, 480, 640]) controls.updateHold(t + dt);
      touch('pointerup');
      controls.updateHold(t + 900);
      check(state.basket === 4 && pulses.length === 4, 'hold and release');
      touch('pointerdown');
      touch('pointermove', 530);
      controls.updateHold(t + 1200);
      touch('pointercancel');
      touch('pointerdown', 60);
      controls.updateHold(t + 1500);
      touch('pointerup', 60);
      check(state.basket === 4, 'swipe and joystick');
      check(needle.state === 'ground', 'hold must not collect needles');
      __game.needles.clear();
      state.settings.vibro = false;
      state.tool = 'shovel';
      controls.onHold();
      check(state.basket > 4 && pulses.length === 4, 'forks with vibration off');
      state.settings.vibro = true;
      state.basket = up('basket');
      controls.onHold();
      check(pulses.length === 4, 'full basket');
      state.basket = 0;
      state.tool = 'lighter';
      state.hasLighter = true;
      controls.onHold();
      check(!s.fire && state.hasLighter, 'hold cannot ignite hay');
      state.tool = 'hand';
      state.hasLighter = false;
      s.generate(42, snapshot);
      // Одна непрерывная цепочка касаний: стог → пустое поле → стог.
      const eye = player.pos.clone().set(21.5, 1.62, 0);
      player.pos.set(21.5, 0, 0);
      controls.yaw = Math.PI;
      controls.pitch = 0.1;
      controls.update(eye);
      touch('pointerdown');
      const start = controls.looks.get(7).t;
      controls.updateHold(start + 320);
      check(state.basket === 1, 'hold starts on hay');
      touch('pointermove', 100);
      controls.update(eye);
      controls.updateHold(start + 480);
      controls.updateHold(start + 640);
      check(state.basket === 1, 'hold pauses over empty field');
      touch('pointermove', 500);
      controls.update(eye);
      controls.updateHold(start + 800);
      check(state.basket === 2, 'hold resumes on return without lifting finger');
      touch('pointerup');
      controls.updateHold(start + 960);
      check(state.basket === 2, 'release after aiming stops collection');
      player.pos.set(0, 0, 0);
      controls.yaw = controls.pitch = 0;
      window.nativePulses = [];
      window.Capacitor = { Plugins: { Haptics: {
        vibrate: async ({ duration }) => nativePulses.push(duration)
      } } };
      return { initialCapacity, exposed, capacity: s.MAXVIS, pulses };
    });
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    await touch('touchStart', [{ x: 510, y: 180 }]);
    await page.waitForFunction(() => nativePulses.length >= 2, null, { timeout: 60000 });
    await touch('touchEnd', []);
    const count = await page.evaluate(() => nativePulses.length);
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    assert.deepEqual(await page.evaluate(() => nativePulses), Array(count).fill(18));
    assert.deepEqual(errors, []);
    console.log('OK', result);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
