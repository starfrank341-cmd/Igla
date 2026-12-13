const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const fs = require('node:fs');
const out = require('node:path').join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 400 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.goto('http://127.0.0.1:8765/index.html');
    await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
    const result = await page.evaluate(async () => {
      const T = await import('/vendor/three.module.min.js');
      const { state } = await import('/js/state.js');
      const { stack: s, needles, delivery, player } = __game;
      const check = (v, msg) => { if (!v) throw Error(msg); };
      const total = s.strawsLeft, every = total / 2 + 1;
      const { UPGRADES } = await import('/js/config.js');
      check(UPGRADES.basket.value(0) === 120 && UPGRADES.basket.value(30) === 14520, 'capacity');
      check(Math.abs(UPGRADES.shovel.value(12) - 1.8) < 1e-6, 'fork radius');
      needles.clear();
      const deep = needles.add(0, 50, s.colAt(0, 0).cells[0]);
      const near = needles.add(0, 65, s.colAt(3, 0).cells.at(-2));
      const edge = needles.add(0, 60, s.colAt(39, 0).cells[0]);
      const found = needles.add(0, 70, s.colAt(6, 0).cells[2]);
      needles.expose(found);
      const target = found.to.clone();
      function halfStack() {
        const data = s.snapshot().split('');
        let left = total / 2;
        for (const c of s.colList) {
          // После первой доставки иглы смещаются и могут покинуть ряд iz=0.
          if (c.iz === 0 || needles.list.some(n => n.state === 'hidden' && c.cells.includes(n.chunk))) continue;
          for (const id of c.cells) {
            if (!left) break;
            data[id] = '0';
            left -= 10;
          }
        }
        s.generate(s.seed, data.join(''));
      }
      halfStack();
      delivery.update(1);
      check(s.strawsLeft === total/2 && delivery.time === null && delivery.left === 1, 'exactly half');
      s.take(s.colAt(0, 25).cells.at(-1), 1);
      delivery.update(6.99);
      check(delivery.time !== null && s.strawsLeft === total - every, 'below half');
      s.take(s.colAt(0, 25).cells.at(-1), 7);
      const scene = new T.Scene();
      const truck = delivery.truck.group;
      const parent = truck.parent;
      scene.add(truck);
      const camera = new T.PerspectiveCamera(42, 2, 0.05, 200);
      const focus = truck.position.clone();
      focus.y = 1.95;
      camera.position.copy(focus).add(new T.Vector3(4.5, 1.8, 7.5).applyAxisAngle(new T.Vector3(0, 1, 0), truck.rotation.y));
      camera.lookAt(focus);
      scene.background = new T.Color(0x9fd4f2);
      scene.add(new T.HemisphereLight(0xffffff, 0xffddaa, 1.7));
      const light = new T.DirectionalLight(0xffffff, 1.8);
      light.position.set(1, 2, 1);
      scene.add(light);
      const renderer = new T.WebGLRenderer({ antialias: true });
      renderer.setSize(800, 400);
      renderer.render(scene, camera);
      const loaded = renderer.domElement.toDataURL();
      const driving = { ...renderer.info.render };
      delivery.update(2.41);
      renderer.render(scene, camera);
      const unloading = { ...renderer.info.render };
      const shot = renderer.domElement.toDataURL();
      check(driving.calls <= 6 && unloading.calls <= 7 && unloading.triangles < 12000, 'truck rendering budget');
      renderer.dispose();
      parent.add(truck);
      const times = [], slow = [];
      function finish() {
        for (let frame = 0; delivery.job && frame < 1000; frame++) {
          const start = performance.now();
          delivery.update(1 / 30);
          const ms = performance.now() - start;
          if (ms > 5) slow.push([frame, delivery.job?.index, ms]);
          times.push(ms);
        }
        check(!delivery.job, 'delivery stalled');
      }
      s.take(s.colList[0].cells[0], 5);
      finish();
      __game.save();
      const added = s.strawsLeft - (total - every - 7);
      check(s.strawsLeft === total && s.remaining === s.total, 'full even when harvesting during unloading');
      check(deep.state === 'hidden' && Math.hypot(deep.pos.x, deep.pos.z) > 1, 'outward');
      check(edge.state === 'hidden' && edge.chunk === s.colAt(39, 0).cells[0], 'edge stays inside');
      check(near.state === 'hidden' && s.slot[near.chunk] < 0 && target.equals(found.to), 'surface and existing find');
      const pos = deep.pos.clone();
      delivery.update(12);
      check(!truck.visible && s.snapshot() === state.stack.data, 'single discharge');
      s.generate(state.stack.seed, state.stack.data);
      needles.restore(state.stack.needles);
      check(needles.list[0].pos.equals(pos) && needles.hiddenCount() === 3, 'restore');
      halfStack();
      s.take(s.colAt(0, 25).cells.at(-1), 1);
      delivery.update(8.5);
      for (let frame = 0; frame < 500 && s.strawsLeft < total * 0.6; frame++) delivery.update(0.03);
      __game.save();
      check(state.stack.delivery.full && state.stack.delivery.added < added, 'partial load');
      delivery.reset();
      s.generate(state.stack.seed, state.stack.data);
      needles.restore(state.stack.needles);
      delivery.job = { index: 0, added: state.stack.delivery.added };
      finish();
      check(s.strawsLeft === total && s.straws.every(n => n === 10), 'exact load after resume');
      delivery.update(12);
      check(s.remaining === s.alive.reduce((a,b) => a+b, 0), 'count');
      check(needles.hiddenCount() === 3, 'no exposed needles');
      halfStack();
      s.take(s.colAt(0, 25).cells.at(-1), 1);
      delivery.update(5);
      s.ignite(player.pos);
      const before = s.strawsLeft;
      delivery.update(10);
      check(!truck.visible && s.strawsLeft === before, 'fire cancels delivery');
      __game.newStack();
      check(delivery.left === every && s.strawsLeft === total, 'new stack');
      times.sort((a,b) => a-b);
      return { shot, loaded, driving, unloading, every, added, before,
        frames: times.length, slow, p95ms: times[Math.floor(times.length * 0.95)], maxMs: times.at(-1) };
    });
    fs.writeFileSync(out + '/truck.png', Buffer.from(result.shot.split(',')[1], 'base64'));
    fs.writeFileSync(out + '/loaded.png', Buffer.from(result.loaded.split(',')[1], 'base64'));
    delete result.loaded;
    delete result.shot;
    await page.addInitScript(() => {
      const old = JSON.parse(localStorage.getItem('igla_save_v3'));
      delete old.stack.delivery;
      old.stack.data = '0'.repeat(old.stack.data.length);
      old.stack.needles = [];
      old.meltedThisStack = old.stackNeedles;
      old.hasLighter = false;
      localStorage.setItem('igla_save_v3', JSON.stringify(old));
    });
    await page.reload();
    await page.waitForFunction(() => window.__game, null, { timeout: 60000 });
    const recovered = await page.evaluate(async () => {
      const { state } = await import('/js/state.js');
      __game.delivery.update(11);
      for (let i = 0; i < 1000 && __game.delivery.job; i++) __game.delivery.update(1/30);
      return state.hasLighter && __game.stack.strawsLeft === __game.stack.total * 10;
    });
    assert.ok(recovered, 'empty legacy stack');
    assert.deepEqual(errors, []);
    console.log('OK', result);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
