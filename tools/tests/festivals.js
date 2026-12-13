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
    await page.addInitScript(() => {
      const Audio = window.Audio;
      window.Audio = class extends Audio {
        constructor(src) { super(src); window.track = this; }
      };
    });
    await page.goto('http://127.0.0.1:8765/index.html');
    await page.waitForFunction(() => window.__game, null, {timeout:60000});
    await page.click('#btnSettings');
    await page.waitForFunction(() => window.track?.currentTime > 0);
    const result = await page.evaluate(async () => {
      const {state} = await import('/js/state.js');
      const {updateFestival, advanceFestival, festivals} = await import('/js/seasonal.js');
      const check = (v, msg) => { if (!v) throw Error(msg); };
      const sound = document.querySelector('[data-set="sound"]');
      const volume = document.querySelector('[data-set="musicVolume"]');
      const decoded = await new AudioContext().decodeAudioData(await (await fetch(track.src)).arrayBuffer());
      check(track.loop && decoded.duration > 95 && Math.abs(track.volume-0.3)<0.001, 'music '+[track.duration,track.volume,track.loop]);
      volume.value = 0;
      volume.dispatchEvent(new Event('input',{bubbles:true}));
      check(track.paused, 'mute');
      volume.value = 45;
      volume.dispatchEvent(new Event('input',{bubbles:true}));
      volume.dispatchEvent(new Event('change',{bubbles:true}));
      check(!track.paused && Math.abs(track.volume-0.45)<0.001, 'volume');
      sound.click();
      check(track.paused, 'master');
      sound.click();
      document.querySelector('#panelClose').click();
      const {world,camera} = __game;
      const notices = [];
      const notify = (t,k) => { if (k === 'good') notices.push(t); };
      const {money,ash,rush} = state;
      const shots = [];
      for (let i=0;i<4;i++) {
        __game.admin('season',i);
        updateFestival(0,notify);
        check(state.festival.season === i,'season');
        const cam = camera.clone();
        cam.position.set(19.5,1.55,5.5);
        cam.lookAt(22.93,0.84,7.09);
        world.renderer.clear();
        world.renderer.render(world.scene,cam);
        shots.push(world.renderer.domElement.toDataURL());
        advanceFestival((i+1)%4,1000,notify);
        check(!state.festival.progress,'wrong season');
        advanceFestival(i,festivals[i].goal,notify);
        advanceFestival(i,festivals[i].goal,notify);
        check(state.festival.rest && notices.length === i+1, 'one reward');
      }
      check(state.ash===ash+8 && state.money===money+1000 && state.rush===rush+60,'prizes');
      updateFestival(181,notify);
      updateFestival(1,notify);
      check(!state.festival.rest && !state.festival.progress,'repeat');
      updateFestival(181,notify);
      check(state.festival.rest && notices.length===4,'timeout');
      __game.save();
      const saved = JSON.parse(localStorage.getItem('igla_save_v3'));
      check(saved.festival.rest && saved.settings.musicVolume===45,'save');
      return {shots,notices};
    });
    result.shots.forEach((s,i)=>fs.writeFileSync(out+'/festival'+i+'.png',Buffer.from(s.split(',')[1],'base64')));
    assert.deepEqual(errors,[]);
    console.log(result.notices);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
