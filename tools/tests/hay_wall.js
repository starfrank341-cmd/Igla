const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const out = require('node:path').join(__dirname, 'out');
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH,
    args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const page = await browser.newPage();
    const errors = [];
    page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.route('**/favicon.ico', route => route.fulfill({ status: 204 }));
    await page.goto('http://127.0.0.1:8765/js/config.js');
    const result = await page.evaluate(async () => {
      const T = await import('/vendor/three.module.min.js');
      const { Haystack, rng } = await import('/js/haystack.js');
      Math.random = rng(8);
      const scene = new T.Scene();
      scene.background = new T.Color(0x99ccff);
      scene.add(new T.HemisphereLight(0xffffff, 0xffddaa, 1.6));
      const light = new T.DirectionalLight(0xffffff, 2);
      light.position.set(1, 2, 1);
      scene.add(light);
      const camera = new T.PerspectiveCamera(68, 2, 0.05, 400);
      const renderer = new T.WebGLRenderer();
      renderer.setSize(720, 360);
      const s = new Haystack(scene, 20);
      s.generate(42);
      const data = s.snapshot().split('');
      for (const c of s.colList) {
        if (c.ix > 0 && c.ix < 14 && Math.abs(c.iz) < 8)
          for (const id of c.cells) data[id] = '0';
      }
      s.generate(42, data.join(''));
      camera.position.set(1.6, 1.62, 0);
      camera.lookAt(0, 1.62, 0);
      s.update(0.1, 0, camera.position, camera);
      renderer.render(scene, camera);
      const ray = new T.Ray(new T.Vector3(), new T.Vector3(-1,0,0));
      let misses = 0;
      for (let z = -2; z < 2; z += 0.025) for (let y = 0.25; y < 2.25; y += 0.05) {
        ray.origin.set(1.6,y,z);
        const hit = s.raycast(ray);
        if (!hit || hit.t > 2.5 || !s.alive[hit.id]) misses++;
      }
      const pos = s.core.geometry.attributes.position;
      const wall = s.N * s.W + s.N;
      const inner = s.colAt(-1, 0).cells[4];
      return { misses, shot: renderer.domElement.toDataURL(), drawn: s.lastDrawn,
        backing: s.lastDrawn - s.surfaceDrawn, hidden: s.slot[inner] === -1,
        recessed: pos.getY(wall) < 0 && pos.getY(wall - 1) > 15,
        far: s.core.geometry.attributes.shellY.getX(wall) > 15 };
    });
    fs.writeFileSync(out + '/wall.png', Buffer.from(result.shot.split(',')[1], 'base64'));
    assert.deepEqual(errors, []);
    assert.equal(result.misses, 0, 'unreachable points on solid wall');
    assert.ok(result.hidden && result.backing > 0, 'backing separate from surface');
    assert.ok(result.recessed && result.far, 'recessed wall and intact distant silhouette');
    console.log(result.drawn, result.backing);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
