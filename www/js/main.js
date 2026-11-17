// Точка входа: игровой цикл, обработка нажатий, экономика.
import * as THREE from '../vendor/three.module.min.js';
import { RARITIES, TOOLS, DEVICES, UPGRADES, upgradeCost, COOLDOWNS, MACHINE_NAME } from './config.js';
import { state, loadState, saveState, resetState, up, needleScore, bestNeedle, hayValue } from './state.js';
import { createWorld } from './world.js';
import { Haystack } from './haystack.js';
import { Needles, rollQuality } from './needles.js';
import { Conveyor } from './conveyor.js';
import { Machine } from './machine.js';
import { CameraRig } from './input.js';
import { UI, fmt, needleValue } from './ui.js';
import { sfx, vibrate } from './audio.js';

const canvas = document.getElementById('c');
const { renderer, scene, camera, ground } = createWorld(canvas);
const rig = new CameraRig(camera, canvas);
const stack = new Haystack(scene);
const needles = new Needles(scene, stack);
const conveyor = new Conveyor(scene);
const machine = new Machine(scene);
const scanner = makeScannerTower(scene);
const fx = makeFx(scene);

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmpV = new THREE.Vector3();
const tmpV2 = new THREE.Vector3();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hits = [];

let time = 0;
let stackDoneT = -1;
let saveT = 0;

const game = {
  stack, needles, machine, conveyor, camera,
  cooldowns: {},
  xrayUntil: 0,
  pixelRatio: Math.min(window.devicePixelRatio || 1, 2),
  maxPixelRatio: Math.min(window.devicePixelRatio || 1, 2),

  xrayActive() { return time < this.xrayUntil; },

  toolPressed(id) {
    sfx.unlock();
    if (!state.owned[id]) {
      const t = TOOLS[id];
      ui.toast(`${t.icon} ${t.name} — купите в магазине за $${fmt(t.price)}`, 'info');
      return;
    }
    if (id === 'xray') {
      // рентген включается сразу, без выбора цели
      if (this.cooldowns.xray > time) { sfx.error(); return; }
      this.xrayUntil = time + up('xray');
      this.cooldowns.xray = time + COOLDOWNS.xray;
      sfx.xray();
      ui.toast(`👁️ Рентген на ${up('xray')} с`, 'info');
      return;
    }
    state.tool = id;
    ui.toast(`${TOOLS[id].icon} ${TOOLS[id].name}: ${TOOLS[id].desc}`, 'info');
  },

  buy(id) {
    const item = TOOLS[id] || DEVICES[id];
    if (!item || state.owned[id] || state.money < item.price) { sfx.error(); return; }
    if (item.requires && !state.owned[item.requires]) { sfx.error(); return; }
    state.money -= item.price;
    state.owned[id] = true;
    sfx.buy();
    ui.toast(`Куплено: ${item.icon} ${item.name}`, 'good');
    if (TOOLS[id] && id !== 'xray') state.tool = id;
    applyOwned();
    this.save();
  },

  upgrade(key) {
    const u = UPGRADES[key];
    const lvl = state.upgrades[key];
    const cost = upgradeCost(key, lvl);
    if (lvl >= u.max || state.money < cost || (u.req && !state.owned[u.req])) { sfx.error(); return; }
    state.money -= cost;
    state.upgrades[key]++;
    sfx.buy();
    applyOwned();
    this.save();
  },

  sellNeedle(id) {
    const i = state.needles.findIndex(n => n.id === id);
    if (i < 0) return;
    const n = state.needles[i];
    state.money += needleValue(n);
    state.needles.splice(i, 1);
    sfx.coin();
    autoEquip();
    this.save();
  },

  sellWorse() {
    const best = bestNeedle();
    let sum = 0;
    state.needles = state.needles.filter(n => {
      if (n === best) return true;
      sum += needleValue(n);
      return false;
    });
    state.money += sum;
    if (sum) { sfx.coin(); ui.toast(`Продано игл на $${fmt(sum)}`, 'good'); }
    autoEquip();
    this.save();
  },

  newStack(manual) {
    // иглы, лежащие на земле, собираются автоматически
    for (const n of needles.list) if (n.state === 'ground' || n.state === 'flying') addNeedleToCollection(n, true);
    needles.clear();
    stack.generate((Math.random() * 1e9) | 0);
    needles.spawnForStack(up('needles'), state.upgrades.luck);
    state.stats.stacks++;
    stackDoneT = -1;
    if (manual) ui.toast('🌾 Новый стог! Иглы спрятаны заново.', 'good');
    this.save();
  },

  focusGroundNeedle() {
    const n = needles.list.find(n => n.state === 'ground');
    if (!n) return;
    rig.yaw = Math.atan2(n.to.z, n.to.x);
    rig.vyaw = 0;
    rig.pitch = Math.max(rig.pitch, 0.7);
  },

  admin(cmd, arg) {
    switch (cmd) {
      case 'money1k': state.money += 1000; break;
      case 'money100k': state.money += 100000; break;
      case 'money10m': state.money += 1e7; break;
      case 'basket': state.basket = up('basket'); break;
      case 'unlock':
        for (const k of Object.keys(TOOLS)) state.owned[k] = true;
        for (const k of Object.keys(DEVICES)) state.owned[k] = true;
        break;
      case 'maxup':
        for (const k of Object.keys(TOOLS)) state.owned[k] = true;
        for (const k of Object.keys(DEVICES)) state.owned[k] = true;
        for (const [k, u] of Object.entries(UPGRADES)) state.upgrades[k] = u.max;
        break;
      case 'reveal': needles.revealAll(); break;
      case 'collect':
        needles.revealAll();
        for (const n of needles.list) if (n.state !== 'collecting') needles.collect(n, collectTarget());
        break;
      case 'newstack': this.newStack(true); break;
      case 'cd': this.cooldowns = {}; break;
      case 'give': {
        const n = { r: +arg, q: rollQuality(state.upgrades.luck) };
        addNeedleToCollection(n);
        break;
      }
      case 'reset':
        if (!confirm('Сбросить весь прогресс?')) return;
        resetState();
        applyOwned();
        machine.hay = 0;
        this.newStack(false);
        ui.close();
        ui.toast('Прогресс сброшен', 'info');
        break;
    }
    applyOwned();
    this.save();
  },

  save() {
    state.machineHay = machine.hay;
    const snap = stack.snapshot();
    snap.needles = needles.snapshot();
    saveState(snap);
  },
};

const ui = new UI(game);

// ---------- иглы ----------
function autoEquip() {
  const b = bestNeedle();
  state.equipped = b ? b.id : null;
}

function addNeedleToCollection(n, silent) {
  const prevBest = bestNeedle();
  const rec = { id: state.nextNeedleId++, r: n.r, q: n.q, t: Date.now() };
  state.needles.push(rec);
  state.stats.needles++;
  autoEquip();
  if (silent) return;
  const r = RARITIES[n.r];
  // автоматическое сравнение с текущей лучшей
  let cmp;
  if (!prevBest) cmp = 'Первая игла! Экипирована автоматически.';
  else if (needleScore(rec) > needleScore(prevBest)) {
    cmp = `🏆 Лучше прежней (${RARITIES[prevBest.r].name} ${prevBest.q}%) — экипирована! Бонус +${Math.round(needleScore(rec) * 100)}%`;
  } else {
    cmp = `Слабее лучшей (${RARITIES[prevBest.r].name} ${prevBest.q}%): ${Math.round((needleScore(rec) - needleScore(prevBest)) * 100)}%`;
  }
  ui.toast(`<b style="color:${r.color}">${r.name} игла</b> · качество ${n.q}%<br><small>${cmp}</small>`, 'needle', r.color);
  sfx.needle(n.r);
  vibrate(n.r >= 3 ? [60, 40, 120] : 50);
}

needles.onCollected = n => addNeedleToCollection(n);
needles.onExposed = n => {
  if (state.owned.scanner) {
    const r = RARITIES[n.r];
    ui.toast(`🛰️ Сканер обнаружил: <b style="color:${r.color}">${r.name} игла</b>`, 'scan', r.color);
    sfx.reveal();
  } else {
    sfx.reveal();
  }
};

function collectTarget() {
  // точка "в руки" игрока — чуть ниже камеры
  return tmpV2.copy(camera.position).lerp(rig.target, 0.25).add(tmpV.set(0, -1.2, 0)).clone();
}

// ---------- продажа ----------
conveyor.onSold = hay => {
  const money = hay * hayValue();
  state.money += money;
  state.stats.earned += money;
  state.stats.hay += hay;
  tmpV.set(conveyor.hitBox.max.x - 1.5, 2.6, 0).project(camera);
  if (tmpV.z < 1) ui.float('+$' + fmt(Math.max(1, money)), (tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight);
  sfx.coin();
};

machine.onEat = id => stack.remove(id, tmpV.copy(machine.group.position).setY(0.9));
machine.onUnload = k => conveyor.add(k);

// ---------- нажатия ----------
rig.onTap = (x, y) => {
  sfx.unlock();
  ndc.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const ray = raycaster.ray;

  // 1) иглы на земле — самый щедрый радиус нажатия
  const n = needles.pickScreen(x, y, camera, innerWidth, innerHeight);
  if (n) { needles.collect(n, collectTarget()); return; }

  // 2) ближайший объект по лучу
  const hay = stack.raycast(ray);
  const hayT = hay ? hay.t : Infinity;
  const convPt = conveyor.hit(ray) ? ray.intersectBox(conveyor.hitBox, new THREE.Vector3()) : null;
  const convT = convPt ? convPt.distanceTo(ray.origin) : Infinity;
  const machT = machine.hit(ray) ? ray.origin.distanceTo(machine.group.position) : Infinity;
  const minT = Math.min(hayT, convT, machT);

  if (convT === minT && convT < Infinity) return tapConveyor();
  if (machT === minT && machT < Infinity) return tapMachine();

  let point = null;
  if (hay) point = ray.at(hay.t, new THREE.Vector3());
  else if (ray.intersectPlane(groundPlane, tmpV)) point = tmpV.clone();
  if (!point) return;

  switch (state.tool) {
    case 'hand': if (hay) takeHay([hay.id]); break;
    case 'shovel': if (hay) {
      const r = up('shovel');
      stack.inSphere(point, r, hits);
      fx.ring(point, r, 0xffd27a);
      if (takeHay(hits.slice())) sfx.scoop();
    } break;
    case 'detector': useDetector(point); break;
    case 'magnet': useMagnet(point); break;
  }
};

function takeHay(ids) {
  const cap = up('basket');
  const free = cap - state.basket;
  if (free <= 0) {
    sfx.full();
    ui.toast('🧺 Корзина полна! Нажми на жёлтую воронку конвейера, чтобы продать сено.', 'warn');
    return false;
  }
  const target = collectTarget();
  let taken = 0;
  for (const id of ids) {
    if (taken >= free) break;
    if (stack.remove(id, target)) taken++;
  }
  state.basket += taken;
  if (taken) sfx.pick();
  return taken > 0;
}

function tapConveyor() {
  if (state.basket <= 0) {
    ui.toast('Корзина пуста — собери сено со стога', 'info');
    return;
  }
  conveyor.add(state.basket);
  ui.toast(`⬇️ ${state.basket} сена на конвейере`, 'good');
  state.basket = 0;
  sfx.scoop();
}

function tapMachine() {
  const cap = machine.capacity;
  if (!state.owned.dock) {
    if (machine.hay > 0) {
      const free = up('basket') - state.basket;
      const k = Math.min(free, Math.floor(machine.hay));
      if (k > 0) {
        machine.hay -= k; state.basket += k;
        ui.toast(`🚜 Перегружено в корзину: ${k} сена. Купите «Стыковку с конвейером», чтобы ${MACHINE_NAME} продавал сам.`, 'info');
        sfx.scoop();
        if (machine.mode === 'full') machine.mode = 'seek';
        return;
      }
    }
    ui.toast(`🚜 ${MACHINE_NAME}: бак ${Math.floor(machine.hay)}/${cap}. Не подключён к конвейеру.`, 'info');
  } else {
    ui.toast(`🚜 ${MACHINE_NAME}: бак ${Math.floor(machine.hay)}/${cap}. Подключён — продаёт сам.`, 'info');
  }
}

let detBeepT = 0;
function useDetector(point) {
  const range = up('detector');
  const d = needles.nearestHidden(point);
  const s = Math.max(0, 1 - d / range);
  fx.ring(point, 0.35 + (1 - s) * 0.6, new THREE.Color().setHSL((1 - s) * 0.6, 0.9, 0.55).getHex());
  ui.detector(s, d, range);
  const beeps = s <= 0 ? 1 : 1 + Math.round(s * 4);
  for (let i = 0; i < beeps; i++) setTimeout(() => sfx.detector(s), i * (220 - s * 150));
  if (s > 0.85) vibrate(40);
}

function useMagnet(point) {
  if (game.cooldowns.magnet > time) { sfx.error(); ui.toast(`🧲 Магнит перезаряжается: ${Math.ceil(game.cooldowns.magnet - time)} с`, 'warn'); return; }
  const r = up('magnet');
  fx.ring(point, r, 0x66aaff);
  sfx.magnet();
  const c = needles.pullInRadius(point, r);
  game.cooldowns.magnet = time + COOLDOWNS.magnet;
  ui.toast(c ? `🧲 Магнит вытянул игл: ${c}!` : '🧲 Рядом с этим местом игл нет', c ? 'good' : 'info');
}

// ---------- устройства ----------
function applyOwned() {
  machine.setEnabled(!!state.owned.machine);
  machine.docked = !!state.owned.dock;
  machine.capacity = up('machineCap');
  machine.speed = up('machineSpeed');
  scanner.visible = !!state.owned.scanner;
  needles.setScanner(!!state.owned.scanner);
  if (!state.owned[state.tool]) state.tool = 'hand';
}

function makeScannerTower(scene) {
  const g = new THREE.Group();
  const mat = new THREE.MeshLambertMaterial({ color: 0xd8dde3 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, 2.6, 6), mat);
  pole.position.y = 1.3;
  const dish = new THREE.Mesh(new THREE.SphereGeometry(0.55, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2.5), new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  dish.rotation.x = Math.PI / 2.2;
  dish.position.set(0, 2.6, 0.15);
  const head = new THREE.Group();
  head.add(dish);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 6, 4), new THREE.MeshBasicMaterial({ color: 0x33ff66 }));
  lamp.position.y = 2.75;
  g.add(pole, head, lamp);
  g.position.set(-6, 0, -5);
  g.userData.head = head;
  g.userData.lamp = lamp;
  g.visible = false;
  scene.add(g);
  return g;
}

// эффекты: расходящееся кольцо
function makeFx(scene) {
  const pool = [];
  const geo = new THREE.RingGeometry(0.9, 1, 32);
  geo.rotateX(-Math.PI / 2);
  const active = [];
  return {
    ring(p, r, color) {
      let m = pool.pop();
      if (!m) {
        m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide }));
        m.renderOrder = 5;
        scene.add(m);
      }
      m.visible = true;
      m.material.color.setHex(color);
      m.position.copy(p).setY(Math.max(0.05, p.y));
      m.userData.r = r; m.userData.t = 0;
      active.push(m);
    },
    update(dt) {
      for (let i = active.length - 1; i >= 0; i--) {
        const m = active[i];
        m.userData.t += dt * 1.6;
        const k = m.userData.t;
        m.scale.setScalar(m.userData.r * (0.3 + k * 0.7));
        m.material.opacity = Math.max(0, 1 - k);
        if (k >= 1) { m.visible = false; active.splice(i, 1); pool.push(m); }
      }
    },
  };
}

// ---------- размер / качество ----------
function resize() {
  renderer.setPixelRatio(game.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  // в портретной ориентации отодвигаем камеру, чтобы стог влезал
  camera.fov = camera.aspect < 1 ? 62 : 50;
  camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

// адаптивное разрешение: если FPS проседает — снижаем pixelRatio
let perfAcc = 0, perfFrames = 0, fpsShown = 0;
function adaptQuality(dt) {
  perfAcc += dt; perfFrames++;
  if (perfAcc >= 2) {
    const fps = perfFrames / perfAcc;
    fpsShown = fps;
    if (fps < 42 && game.pixelRatio > 0.75) { game.pixelRatio = Math.max(0.75, game.pixelRatio - 0.25); resize(); }
    else if (fps > 58 && game.pixelRatio < game.maxPixelRatio) { game.pixelRatio = Math.min(game.maxPixelRatio, game.pixelRatio + 0.125); resize(); }
    perfAcc = 0; perfFrames = 0;
    if (state.admin.fps) document.getElementById('fps').textContent = `${fps.toFixed(0)} FPS · x${game.pixelRatio.toFixed(2)}`;
  }
}

// ---------- старт ----------
const hadSave = loadState();
applyOwned();
machine.hay = state.machineHay || 0;
if (state.stack && state.stack.cols) {
  stack.generate(state.stack.seed, state.stack.cols);
  needles.restore(state.stack.needles);
  if (!needles.list.length && stack.remaining > 0) needles.spawnForStack(up('needles'), state.upgrades.luck);
} else {
  game.newStack(false);
}
autoEquip();
resize();
if (!hadSave) {
  setTimeout(() => ui.toast('👋 Нажимай на сено, чтобы собирать его. Где-то внутри спрятаны иглы!', 'info'), 400);
  setTimeout(() => ui.toast('🌾 Полную корзину неси на конвейер — нажми на жёлтую воронку.', 'info'), 3500);
}

const clock = new THREE.Clock();
function frame() {
  requestAnimationFrame(frame);
  const rawDt = Math.min(clock.getDelta(), 0.1);
  adaptQuality(rawDt);
  const dt = rawDt * (state.admin.timeScale || 1);
  time += dt;

  rig.update(rawDt);
  stack.update(dt);
  needles.setXray(state.admin.showNeedles || game.xrayActive());
  needles.update(dt, time, camera, state.owned.scanner ? state.upgrades.scanner : 0);
  conveyor.update(dt, time, up('conveyor'), state.basket >= up('basket') * 0.6);
  machine.update(dt, time, stack);
  fx.update(dt);
  if (scanner.visible) {
    scanner.userData.head.rotation.y += dt * 1.5;
    scanner.userData.lamp.visible = needles.list.some(n => n.state === 'ground') ? (time * 4 | 0) % 2 === 0 : true;
  }

  // стог закончился — через пару секунд новый
  if (stack.remaining === 0 && needles.hiddenCount() === 0 && !needles.list.some(n => n.state === 'flying')) {
    if (stackDoneT < 0) stackDoneT = time;
    else if (time - stackDoneT > 2.5) game.newStack(true);
  }

  ui.refreshHud(time);
  renderer.render(scene, camera);

  saveT += rawDt;
  if (saveT > 5) { saveT = 0; game.save(); }
}
frame();

document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
addEventListener('pagehide', () => game.save());

// Для отладки из консоли
window.__game = game;
