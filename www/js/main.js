import { advanceFestival, updateFestival } from './seasonal.js';
import { AdminMarkers } from './adminMarkers.js';
// Точка входа: игровой цикл, взаимодействия, стройка, экономика.
import * as THREE from '../vendor/three.module.min.js';
import { TRAITS, SEASONS, RARITIES, TOOLS, BUILDINGS, UPGRADES, upgradeCost, COOLDOWNS, MACHINE_NAME, PLAYER, DIRS, STACK, needlesForLevel, findsForLevel, STACK_MODS, PERKS, ashForStack, CROPS, CROP_ORDER } from './config.js';
import { state, loadState, saveState, resetState, up, needleScore, saleValue, meltBonusOf, meltValueOf, runtime, perk, luckTotal, incomeMult } from './state.js';
import { Finds } from './finds.js';
import { Quests } from './quests.js';
import { Events } from './events.js';
import { Weather } from './weather.js';
import { Animals } from './animals.js';
import { createWorld, QUALITY } from './world.js';
import { ViewModel } from './viewmodel.js';
import { HayDelivery } from './delivery.js';
import { Haystack } from './haystack.js';
import { Needles, rollQuality } from './needles.js';
import { Buildings } from './buildings.js';
import { LIVESTOCK, GOODS, animalsIn, tickProduction, secondsToNext } from './livestock.js';
import { lsHooks } from './livestock.js';
import { RECIPES, PRODUCTS, ITEM_ORDER, itemInfo, unitValue, tickProcessing, acceptInput, secondsToNextProduct, procHooks } from './processing.js';
import { Player } from './player.js';
import { Controls } from './input.js';
import { UI, fmt, fmtTime } from './ui.js';
import { sfx, vibrate, syncMusic } from './audio.js';

// дождаться игрового шрифта (для вывесок на холстах), но не дольше 1.5 с
try { await Promise.race([Promise.all([document.fonts.load('900 32px Rubik'), document.fonts.load('700 16px Rubik')]), new Promise(r => setTimeout(r, 1500))]); } catch (e) {}

const DAY_LENGTH = 720; // секунд на сутки
// сборка для магазина: без админ-меню и тестовых настроек
const STORE = window.GAME_FLAVOR === 'store';
const canvas = document.getElementById('c');
const hadSave = loadState();
if (STORE) Object.assign(state.admin, { showNeedles: false, timeScale: 1, daySpeed: 1 });
const world = createWorld(canvas, state.settings.quality);
const { renderer, scene, camera } = world;
renderer.autoClear = false;

// Потеря WebGL-контекста (сбой/перегрузка видеодрайвера Android — холст становится белым с «грустным» значком):
// сохраняемся, ждём восстановления; если система не вернула графику — перезапускаем игру с сохранением.
let glLost = false, glReloadT = 0;
canvas.addEventListener('webglcontextlost', e => {
  e.preventDefault();
  glLost = true;
  try { game.save(); } catch (err) {}
  document.getElementById('glLost').classList.remove('hidden');
  clearTimeout(glReloadT);
  glReloadT = setTimeout(() => location.reload(), 4000);
}, false);
canvas.addEventListener('webglcontextrestored', () => {
  glLost = false;
  clearTimeout(glReloadT);
  document.getElementById('glLost').classList.add('hidden');
}, false);
const vm = new ViewModel();
const controls = new Controls(camera, canvas, document.getElementById('joy'), document.getElementById('knob'));
const stack = new Haystack(scene, (QUALITY[state.settings.quality] || QUALITY.high).blades);
const needles = new Needles(scene, stack);
const buildings = new Buildings(scene, stack);
// под постройками нет травы, цветов и кустов (пересчёт — не чаще раза за кадр)
let groundDirty = true;
buildings.onChange = () => { groundDirty = true; };
buildings.animalCount = b => animalsIn(b, up);
buildings.onSellGoods = (k, n, seller) => {
  const money = Math.round(n * unitValue(k));
  state.money += money; state.stats.earned += money;
  const dist = Math.hypot(seller.cx - player.pos.x, seller.cz - player.pos.z);
  sfx.coinAt(dist);
  if (dist < 30) {
    tmpV.set(seller.cx, 2.4, seller.cz).project(camera);
    if (tmpV.z < 1) ui.float(`+$${fmt(money)}`, (tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight, '#9be86a');
  }
};
buildings.onJam = (b, k) => {
  const what = k === 'hay' ? '🌾 сено' : `${itemInfo(k).icon} ${itemInfo(k).name.toLowerCase()}`;
  ui.tip('jam:' + b.type + ':' + k, `⚠️ ${BUILDINGS[b.type].name} не принимает ${what} — лента встала. Направь её в скупку или в подходящий цех`, 'warn');
};
buildings.onAnimalSound = (b, d) => { if (b.type === 'coop') sfx.cluck(d); else sfx.moo(d, 0.92 + ((b.x * 7 + b.z * 3) % 5) * 0.04); };   // сколько кур/коров (улучшения «Куры», «Коровы»)
const player = new Player(scene);
buildings.viewer = player.pos;   // животных анимируем только рядом с игроком
const delivery = new HayDelivery(scene, stack, needles, buildings, player);
const finds = new Finds(scene, stack);
const markers = STORE ? null : new AdminMarkers();
const quests = new Quests();
const events = new Events(scene);
const weather = new Weather(scene);
const animals = new Animals(scene, stack);
const stackMod = () => STACK_MODS.find(m => m.id === state.stackMod) || STACK_MODS[0];
const luckNow = () => luckTotal(stackMod().luck || 0);
// точка "в руке" (куда летят соломинки и иглы) — прикреплена к камере
const handPoint = new THREE.Object3D();
handPoint.position.set(0.18, -0.3, -0.7);
camera.add(handPoint);
player.hand = handPoint;
controls.onJump = () => player.jump();
let eyeY = 0, detS = 0, lowFps = 0;
const fx = makeFx(scene);
const straws = makeStrawFx(scene);

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const tmpV = new THREE.Vector3();
const focus = new THREE.Vector3();
const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const hits = [];

let time = 0, saveT = 0, detBeepT = 0;
const meltQueue = state.melting || [];
state.melting = meltQueue;
let meltT = 0;

const game = {
  stack, needles, buildings, player, camera, quests, events, weather, finds, animals, delivery,
  stackMod,
  claimQuest(i) {
    const q = quests.claim(i);
    if (!q) return;
    sfx.claim();
    ui.toast(`🎁 Награда: +$${fmt(q.reward)}${q.ash ? ` и +${q.ash} пепла 🔥` : ''}`, 'good');
    quests.checkAchievements();
    this.save();
  },
  buyPerk(k) {
    const p = PERKS[k], l = perk(k);
    if (l >= p.max || state.ash < p.cost(l)) { sfx.error(); return; }
    state.ash -= p.cost(l);
    state.perks[k] = l + 1;
    sfx.buy();
    this.save();
  },
  fulfillOrder() {
    const o = events.order;
    if (!o || o.done || !events.merchantHere) return;
    if (!o.items.every(([k, n]) => invGet(k) >= n)) { sfx.error(); ui.toast('Не хватает товара для заказа', 'warn'); return; }
    for (const [k, n] of o.items) invAdd(k, -n);
    state.money += o.reward; state.stats.earned += o.reward;
    if (o.ash) state.ash += o.ash;
    state.stats.orders = (state.stats.orders || 0) + 1;
    o.done = true;
    sfx.claim();
    ui.toast(`📜 Заказ выполнен: +$${fmt(o.reward)}${o.ash ? ` и +${o.ash} пепла 🔥` : ''}`, 'good');
    quests.checkAchievements();
    this.save();
  },
  buyOffer(i) {
    const o = events.offers && events.offers[i];
    if (!o || events.bought || !events.merchantHere) return;
    if (state.money < o.price) { sfx.error(); ui.toast('Не хватает денег', 'warn'); return; }
    state.money -= o.price;
    events.bought = true;
    o.apply();
    sfx.buy();
    this.save();
  },
  cooldowns: {},
  build: null, // {type, x, z, dir}
  pixelRatio: 1,
  maxPixelRatio: 1,
  minPixelRatio: 1,
  lodK: 1,
  world,

  // чувствительность обзора (свайп/мышь): множитель из настроек
  applySens() { controls.sens = 0.0055 * (+state.settings.sens || 1); },

  applyQuality() {
    const Q = QUALITY[state.settings.quality] || QUALITY.high;
    const dpr = window.devicePixelRatio || 1;
    this.maxPixelRatio = Math.min(dpr, Q.maxDpr);
    this.minPixelRatio = Math.min(dpr, Q.minDpr);
    this.pixelRatio = this.maxPixelRatio;
    this.lodK = 1;
    world.setShadows(Q.shadows);
    world.setDetail(Q);
    stack.setBlades(Q.blades);
    stack.setTuftMax(Q.tufts);
    stack.tuftRadius = Q.tuftR || 11;
    stack.lodDist = Q.lod;
    stack.shellDist = Q.shell || Infinity;
    resize();
  },

  sprint: false,
  toggleSprint() { this.sprint = !this.sprint; sfx.pick(); },
  hasBuilding(t) { return buildings.list.some(b => b.type === t); },
  hasReq(r) { return TOOLS[r] ? !!state.owned[r] : this.hasBuilding(r); },

  toolPressed(id) {
    sfx.unlock();
    if (id === 'lighter') {
      if (!state.hasLighter) return;
      state.tool = 'lighter';
      ui.toast('🔥 Нажми на стог, чтобы поджечь его!', 'info');
      return;
    }
    if (!state.owned[id]) {
      const t = TOOLS[id];
      ui.toast(`${t.icon} ${t.name} — купи в магазине за $${fmt(t.price)}`, 'info');
      return;
    }
    state.tool = id;
    ui.tip('tool:' + id, `${TOOLS[id].icon} ${TOOLS[id].name}: ${TOOLS[id].desc}`);
  },

  buy(id) {
    const t = TOOLS[id];
    if (!t || !t.price || state.owned[id] || state.money < t.price) { sfx.error(); return; }
    state.money -= t.price;
    state.owned[id] = true;
    state.tool = id;
    sfx.buy();
    ui.toast(`Куплено: ${t.icon} ${t.name}`, 'good');
    this.save();
  },

  upgrade(key) {
    const u = UPGRADES[key];
    const lvl = state.upgrades[key];
    const cost = upgradeCost(key, lvl);
    if (lvl >= u.max || state.money < cost || (u.req && !this.hasReq(u.req))) { sfx.error(); return; }
    state.money -= cost;
    state.upgrades[key]++;
    sfx.buy();
    this.save();
  },

  // ---------- стройка ----------
  buildPrice(t) {
    const d = BUILDINGS[t];
    if (!d) return 0;
    if (d.priceMult) return Math.round(d.price * Math.pow(d.priceMult, buildings.list.filter(b => b.type === t).length));
    return d.price;
  },

  buildStart(type) {
    const h = controls.yaw;
    this.build = { type, x: Math.round(player.pos.x + Math.cos(h) * 2), z: Math.round(player.pos.z + Math.sin(h) * 2), dir: 0 };
    const a = Math.atan2(this.build.z, this.build.x); // по умолчанию — от стога
    this.build.dir = ((Math.round(a / (Math.PI / 2)) % 4) + 4) % 4;
    state.tool = 'hand';
    ui.tip(type === 'demolish' ? 'demolish' : 'build', type === 'demolish' ? '🧨 Наведи прицел на постройку и нажми на экран' : '🏗️ Наведи прицел на место и нажми на экран (или ✔). ⟳ — повернуть');
  },
  buildRotate() { if (this.build) { this.build.dir = (this.build.dir + 1) & 3; this.build.manual = true; sfx.pick(); } },
  buildCancel() { this.build = null; buildings.setGhost(null); },
  // участок грядок: первое нажатие — угол, второе — построить все грядки прямоугольника
  bedArea() {
    const b = this.build;
    if (!b || b.type !== 'bed' || !b.start) return null;
    const x0 = Math.min(b.start.x, b.x), x1 = Math.max(b.start.x, b.x);
    const z0 = Math.min(b.start.z, b.z), z1 = Math.max(b.start.z, b.z);
    const MAXS = 8; // не больше 8×8 за раз
    const ax1 = Math.min(x1, x0 + MAXS - 1), az1 = Math.min(z1, z0 + MAXS - 1);
    const cells = [];
    let price = 0, n = buildings.list.filter(x => x.type === 'bed').length;
    const d = BUILDINGS.bed;
    for (let x = x0; x <= ax1; x++) for (let z = z0; z <= az1; z++) {
      if (!buildings.canPlace('bed', x, z) || n >= d.max) continue;
      cells.push([x, z]);
      price += Math.round(d.price * Math.pow(d.priceMult, n++));
    }
    return { x0, z0, w: ax1 - x0 + 1, d: az1 - z0 + 1, cells, price };
  },

  buildConfirm() {
    const b = this.build;
    if (!b || b.type === 'demolish') return;
    if (b.type === 'bed') {
      if (!b.start) { b.start = { x: b.x, z: b.z }; sfx.pick(); ui.tip('bedArea', '🌱 Угол участка отмечен. Наведи прицел на другой угол и нажми ещё раз — построятся все грядки внутри (или нажми сюда же — одна грядка)'); return; }
      const a = this.bedArea();
      b.start = null;
      if (!a.cells.length) { sfx.error(); ui.toast('Сюда нельзя: занято или слишком близко к стогу', 'warn'); return; }
      // строим, пока хватает денег
      let built = 0;
      for (const [x, z] of a.cells) {
        const price = this.buildPrice('bed');
        if (state.money < price) break;
        state.money -= price;
        buildings.place('bed', x, z, 0);
        built++;
      }
      if (!built) { sfx.error(); ui.toast('Не хватает денег', 'warn'); return; }
      sfx.build();
      if (built < a.cells.length) ui.toast(`🌱 Построено грядок: ${built} из ${a.cells.length} — не хватило денег`, 'warn');
      ui.tip('bedPlant', '🌱 Нажми на пустую грядку, чтобы посадить семена');
      this.save();
      return;
    }
    const price = this.buildPrice(b.type);
    if (state.money < price) { sfx.error(); ui.toast('Не хватает денег', 'warn'); return; }
    if (!buildings.canPlace(b.type, b.x, b.z)) { sfx.error(); ui.toast('Сюда нельзя: занято или слишком близко к стогу', 'warn'); return; }
    state.money -= price;
    // поворот линии: тупиковый конец соседней ленты разворачиваем к новой клетке
    if (b.type === 'conveyor' && b.turnFrom && buildings.list.includes(b.turnFrom)) {
      const t = deadEndNeighbour(b.x, b.z);
      if (t && t.c === b.turnFrom) t.c.dir = t.d;
    }
    buildings.place(b.type, b.x, b.z, b.dir);
    sfx.build();
    if (b.type === 'conveyor') quests.track('build');
    if (b.type === 'splitter') ui.tip('splitter', '🔀 Подведи ленту к боку без стрелки. От жёлтых стрелок проложи две ленты наружу.');
    if (LIVESTOCK[b.type]) ui.tip('feedAnimals', `${BUILDINGS[b.type].icon} Животных надо кормить соломой: нажми на постройку с полной корзиной или проведи к ней конвейер. Готовую продукцию забирай нажатием`);
    if (!['conveyor', 'road', 'fence', 'lantern', 'maple'].includes(b.type)) this.buildCancel();
    this.save();
  },

  // ---------- ферма ----------
  cropUnlocked(c) { return (state.stats.harvests || 0) >= CROPS[c].unlock; },
  plant(b, c) {
    const d = CROPS[c];
    if (!b || b.crop || !this.cropUnlocked(c)) return false;
    if (state.money < d.seed) { sfx.error(); ui.toast('Не хватает денег на семена', 'warn'); return false; }
    state.money -= d.seed;
    buildings.farm.plant(b, c);
    state.seed = c;
    sfx.plant();
    ui.tip('water', '💧 Нажми на растущую грядку — польёшь её и соседние: растут в 1.7 раза быстрее');
    this.save();
    return true;
  },
  plantAll(c) {
    const d = CROPS[c];
    if (!this.cropUnlocked(c)) return false;
    let n = 0;
    for (const b of buildings.farm.beds) {
      if (b.crop) continue;
      if (state.money < d.seed) break;
      state.money -= d.seed; buildings.farm.plant(b, c); n++;
    }
    if (!n) { sfx.error(); ui.toast('Не хватает денег на семена', 'warn'); return false; }
    state.seed = c;
    sfx.plant();
    ui.tip('water', '💧 Нажми на растущую грядку — польёшь её и соседние: растут в 1.7 раза быстрее');
    this.save();
    return true;
  },

  // ---------- подсказки ----------
  currentHint() {
    if (this.build || stack.fire) return null;
    if (state.hasLighter) return '🔥 Зажигалка готова — нажми, потом на стог';
    if (stalledDock()) return '🚜 Сеноед нашёл иглу — нажми на него';
    if (state.carried.length) return `🫕 Иглы (${state.carried.length}) — в котёл`;
    if (state.basket >= up('basket')) return '🧺 Корзина полна — в скупку';
    return null;
  },
  hintAction() {
    if (state.hasLighter) { this.toolPressed('lighter'); return; }
    ui.toast('Иди к метке на экране джойстиком 🕹️', 'info');
  },

  goToGroundNeedle() {
    let best = null, bd = Infinity;
    for (const n of needles.list) if (n.state === 'ground') { const d = player.distTo(n.pos); if (d < bd) { bd = d; best = n; } }
    if (best) { this.wpNeedle = best; ui.toast('🪡 Метка поставлена — иди к игле', 'info'); }
  },

  newStack() {
    delivery.reset();
    stack.generate((Math.random() * 1e9) | 0);
    needles.clear();
    finds.clear();
    // со 2-го стога — случайный «особый» стог
    state.stackMod = state.stackLevel >= 2 && Math.random() < 0.7 ? STACK_MODS[1 + (Math.random() * (STACK_MODS.length - 1) | 0)].id : 'plain';
    const mod = stackMod();
    state.stackNeedles = needles.spawnForStack(Math.round(needlesForLevel(state.stackLevel) * (mod.needles || 1)), luckNow(), state.stackLevel);
    state.findsLeft = Math.round(findsForLevel(state.stackLevel) * (mod.finds || 1));
    finds.spawn(state.findsLeft, used => needles.pickHiddenChunk(used));
    if (mod.name) setTimeout(() => ui.toast(`🌾 Стог №${state.stackLevel}: <b>${mod.name}</b> — ${mod.desc}`, 'good'), 1800);
    state.meltedThisStack = 0;
    for (const d of buildings.docks) { d.vehicle.col = null; d.vehicle.mode = 'idle'; d.vehicle.needle = null; }
    if (Math.hypot(player.pos.x, player.pos.z) < STACK.radius + 1) player.pos.set(STACK.radius + 3, 0, 3);
    this.save();
  },

  admin(cmd, arg) {
    if (STORE) return;
    switch (cmd) {
      case 'money1k': state.money += 1000; break;
      case 'money100k': state.money += 1e5; break;
      case 'money10m': state.money += 1e7; break;
      case 'basket': state.basket = up('basket'); break;
      case 'unlock': for (const k of Object.keys(TOOLS)) if (TOOLS[k].price) state.owned[k] = true; break;
      case 'maxup':
        for (const k of Object.keys(TOOLS)) if (TOOLS[k].price) state.owned[k] = true;
        for (const [k, u] of Object.entries(UPGRADES)) state.upgrades[k] = u.max;
        break;
      case 'reveal': needles.revealAll(); break;
      case 'collect':
        needles.revealAll();
        for (const n of needles.list) needles.collect(n, player.hand);
        return 'close';
      case 'meltall':
        while (state.carried.length) meltNeedle(state.carried.pop());
        break;
      case 'lighter': state.hasLighter = true; state.tool = 'lighter'; return 'close';
      case 'burn': state.hasLighter = false; state.tool = 'hand'; stack.ignite(new THREE.Vector3(0, 1, 0)); sfx.fire(); return 'close';
      case 'newstack': this.newStack(); return 'close';
      case 'tpTop': player.pos.set(0.3, stack.heightAt(0.3, 0) + 0.5, 0); return 'close';
      case 'tpHome': { const c = buildings.list.find(b => b.type === 'cauldron'); if (c) { player.pos.set(c.cx + 2, 0, c.cz); controls.yaw = Math.PI; controls.pitch = -0.2; } return 'close'; }
      case 'tpNeedle': {
        const n = needles.list.find(n => n.state === 'hidden');
        if (n) player.pos.set(n.pos.x + 0.6, stack.heightAt(n.pos.x + 0.6, n.pos.z) + 0.3, n.pos.z);
        return 'close';
      }
      case 'cd': this.cooldowns = {}; break;
      case 'time': state.dayTime = +arg; world.setTime(state.dayTime); break;
      case 'season':
        if (!SEASONS[+arg]) return;
        state.season = +arg;
        state.seasonTime = 0;
        world.setSeason(state.season);
        break;
      case 'daySpeed': state.admin.daySpeed = +arg; break;
      case 'give': addNeedle({ r: +arg, q: rollQuality(luckNow()) }); break;
      case 'ash': state.ash += 10; break;
      case 'golden': events.goldenT = 0; break;
      case 'merchant': events.merchantT = 0; break;
      case 'animals': for (const b of buildings.list) if (LIVESTOCK[b.type]) { b.feed = LIVESTOCK[b.type].feedCap; b.prod = LIVESTOCK[b.type].cap - 2; b.ts = Date.now(); } break;
      case 'goods': for (const k of ITEM_ORDER) invAdd(k, 30); break;
      case 'ripe': for (const b of buildings.farm.beds) if (b.crop) { b.crop.p = 1; b.crop.ts = Date.now(); } buildings.farm.dirty = true; break;
      case 'unlockCrops': state.stats.harvests = Math.max(state.stats.harvests || 0, 20); break;
      case 'rain': weather.timer = 0; break;
      case 'crow': animals.crowAI.t = 0; if (state.basket < 6) state.basket = Math.min(up('basket'), 10); break;
      case 'newday': state.quests = null; state.streak = null; { const r = quests.checkDay(); if (r) ui.toast(`📅 Новый день (тест): серия ${r.streak}, +$${fmt(r.bonus)}`, 'good'); } break;
      case 'hide': case 'hideAim': {
        // спрятать иглу внутри стога: случайно или в пучок под прицелом (глубже на 2 слоя)
        let id = -1;
        if (cmd === 'hideAim') {
          const h = stack.raycast(aimRay());
          if (h) {
            const c = stack.colList[stack.col[h.id]];
            const l = c.cells.indexOf(h.id);
            id = c.cells[Math.max(0, l - 2)];
          }
        } else id = needles.pickHiddenChunk();
        const n = needles.hide(+arg, rollQuality(luckNow()), id);
        if (n) { state.stackNeedles++; ui.toast(`🪡 ${RARITIES[n.r].name} игла спрятана в стог`, 'info'); }
        else ui.toast('Не получилось: наведи прицел на стог', 'warn');
        break;
      }
      case 'reset':
        if (!confirm('Сбросить весь прогресс?')) return;
        resetState();
        buildings.clearAll();
        meltQueue.length = 0;
        setupNewGame();
        syncMusic();
        ui.toast('Прогресс сброшен', 'info');
        return 'close';
    }
    this.save();
  },

  save() {
    state.melting = meltQueue;
    state.buildings = buildings.serialize();
    state.player = { x: +player.pos.x.toFixed(2), y: +player.pos.y.toFixed(2), z: +player.pos.z.toFixed(2) };
    state.look = { y: +controls.yaw.toFixed(3), p: +controls.pitch.toFixed(3) };
    state.stack = { seed: stack.seed, delivery: delivery.job && { full: true, added: delivery.job.added }, data: stack.snapshot(), needles: needles.snapshot() };
    state.findsLeft = finds.hiddenCount();
    state.finds = finds.snapshot();
    saveState();
  },
};

const ui = new UI(game);
function festivalNotice(text, kind) {
  ui.toast(text, kind);
  if (kind === 'good') sfx.claim();
}
delivery.onApproach = () => ui.toast('🚚 К стогу едет грузовик с сеном!', 'info');
delivery.onUnload = added => {
  ui.toast('🚚 Привезли <b>+' + fmt(added) + '</b> соломы!' +
    (needles.hiddenCount() ? ' Иглы остаются в сене ближе к краю.' : ''), 'good');
  saveT = 7; // сохраняем через секунду, не нагружая кадр разгрузки
};

// ---------- иглы ----------
function addNeedle(n) {
  // «Мешок удачи» от торговца: ближайшая найденная игла — не хуже золотой
  if (runtime.luckyNext && n.r < 3) { n = { r: 3 + (Math.random() < 0.25 ? 1 : 0), q: Math.max(n.q, 60) }; runtime.luckyNext = false; }
  const rec = { id: state.nextNeedleId++, r: n.r, q: n.q, s: state.stackLevel };
  // Свойство работает, пока игла у игрока. Каждая третья находка особая.
  if (rec.id % 3 === 1 || n.r >= 3) rec.trait = Object.keys(TRAITS)[(rec.id + state.stackLevel + Math.floor(rec.id / 3)) % 3];
  const al = state.album[n.r] || (state.album[n.r] = { count: 0, best: 0 });
  const newInAlbum = al.count === 0;
  al.count++; al.best = Math.max(al.best, n.q);
  if (newInAlbum) setTimeout(() => ui.toast(`📖 Новая страница альбома: <b style="color:${RARITIES[n.r].color}">${RARITIES[n.r].name} игла</b>`, 'good'), 900);
  quests.track('needle');
  setTimeout(() => quests.checkAchievements(), 1200);
  const prevBest = state.carried.reduce((b, x) => (!b || needleScore(x) > needleScore(b) ? x : b), null);
  state.carried.push(rec);
  state.stats.needles++;
  advanceFestival(3, 1, festivalNotice);
  const r = RARITIES[n.r];
  // автоматическое сравнение
  let cmp = '';
  if (!state.bestEver || needleScore(rec) > needleScore(state.bestEver)) {
    cmp = state.bestEver ? '🏆 Лучшая из всех найденных! ' : 'Первая игла! ';
    state.bestEver = { r: n.r, q: n.q };
  } else if (prevBest) {
    cmp = needleScore(rec) > needleScore(prevBest) ? 'Лучше остальных при себе. ' : `Слабее лучшей при себе (${RARITIES[prevBest.r].name} ${prevBest.q}%). `;
  }
  ui.toast(`<b style="color:${r.color}">${r.name} игла</b> · качество ${n.q}%${rec.trait ? ' · ' + TRAITS[rec.trait].desc : ''}${cmp ? `<br><small>${cmp}</small>` : ''}`, 'needle', r.color);
  ui.tip('cauldron', '🫕 Найденные иглы отнеси в котёл — метка на экране покажет дорогу');
  sfx.needle(n.r);
  vibrate(n.r >= 3 ? [60, 40, 120] : 50);
}

function meltNeedle(n) {
  const v = meltValueOf(n), b = meltBonusOf(n);
  quests.track('melt');
  state.money += v;
  state.meltBonus += b;
  state.stats.melted++;
  if (n.s === state.stackLevel) state.meltedThisStack = Math.min(state.stackNeedles, state.meltedThisStack + 1);
  if (state.meltedThisStack >= state.stackNeedles && !state.hasLighter && !stack.fire) {
    state.hasLighter = true;
    state.tool = 'lighter';
    setTimeout(() => { ui.toast('🔥 Все иглы переплавлены — выплавлена ЗАЖИГАЛКА! Подожги стог.', 'good'); sfx.lighter(); vibrate([80, 50, 80, 50, 200]); }, 300);
  }
  return { v, b };
}

needles.onCollected = n => addNeedle(n);
needles.onExposed = n => {
  sfx.reveal();
  if (game.hasBuilding('scanner')) {
    const r = RARITIES[n.r];
    ui.tip('scanner', '🛰️ Сканер нашёл выпавшую иглу — нажми на кнопку со стрелкой, чтобы поставить метку');
  }
};

// ---------- продажа ----------
// сеноед подцепляет иглу из пучка, который ест, и глохнет
buildings.needleIn = id => needles.list.find(n => n.state === 'hidden' && n.chunk === id) || null;
buildings.onNeedleCaught = (dock, n) => {
  needles.catchBy(n, dock.vehicle.group);
  sfx.stall();
  vibrate([40, 60, 40]);
  const r = RARITIES[n.r];
  ui.toast(`🚜 ${MACHINE_NAME} подцепил <b style="color:${r.color}">${r.name.toLowerCase()} иглу</b> и заглох! Подойди и нажми на него`, 'needle', r.color);
};
function stalledDock() { return buildings.docks.find(d => d.vehicle.mode === 'stalled' && d.vehicle.needle); }

buildings.onSell = (hay, b, gold) => sell(hay, tmpV.set(b.cx, 2.4, b.cz), gold);

function sell(hay, worldPos, gold = 0) {
  const money = saleValue(hay, gold);
  quests.track('sell', hay);
  if (runtime.golden) quests.track('golden', hay);
  state.money += money;
  state.stats.earned += money;
  state.stats.straws += hay;
  advanceFestival(2, hay, festivalNotice);
  // звук и надпись — только рядом со скупкой
  const dist = Math.hypot(worldPos.x - player.pos.x, worldPos.z - player.pos.z);
  sfx.coinAt(dist);
  if (dist < 30) {
    tmpV.copy(worldPos).project(camera);
    if (tmpV.z < 1) ui.float('+$' + (money >= 10 ? fmt(money) : money.toFixed(1)), (tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight);
  }
}

stack.onBurnedOut = () => {
  delivery.reset(true);
  const reward = 2000 * state.stackLevel;
  const ash = ashForStack(state.stackLevel);
  state.money += reward;
  state.ash += ash;
  state.stats.stacks++;
  ui.toast(`🔥 Стог №${state.stackLevel} сгорел! Награда $${fmt(reward)} и <b>${ash} пепла</b> — трать в Магазине → «Пепел»`, 'good');
  setTimeout(() => quests.checkAchievements(), 2000);
  state.stackLevel++;
  sfx.lighter();
  setTimeout(() => game.newStack(), 1500);
};

// ---------- находки, животные, события ----------
finds.onCollect = f => {
  advanceFestival(3, 1, festivalNotice);
  const k = f.kind;
  const money = Math.round((k.money[0] + Math.random() * (k.money[1] - k.money[0])) * Math.max(1, state.stackLevel * 0.6) * (1 + 0.25 * perk('treasure')));
  state.money += money;
  state.stats.finds = (state.stats.finds || 0) + 1;
  let extra = '';
  if (k.extra === 'chicken' && (state.chickens || 4) < 12) { state.chickens = (state.chickens || 4) + 1; animals.setChickenCount(state.chickens); extra = ' — из него вылупился цыплёнок! 🐣'; }
  if (k.extra === 'luck') { runtime.luckBuff = 180; extra = ' — на 3 минуты удача выше 🍀'; }
  if (k.extra === 'rush') { state.rush += 90; extra = ' и двойной хват на 90 секунд!'; }
  if (k.extra === 'ash') { state.ash += 2; extra = ' и +2 пепла 🔥'; }
  ui.toast(`${k.icon} <b>${k.name}</b>: +$${fmt(money)}${extra}`, 'good');
  sfx.find();
  quests.track('find');
  quests.checkAchievements();
};
quests.onToast = (t, k) => { ui.toast(t, k); sfx.claim(); };
events.onToast = (t, k) => { ui.toast(t, k); if (t.includes('Золотой час»!')) sfx.golden(); };
weather.onToast = (t, k) => ui.tip('weather:' + t.slice(0, 6), t, k);   // про дождь и радугу — один раз за игру
weather.onRainSound = k => sfx.rain(k);
animals.onCluck = d => sfx.cluck(d);
animals.onCrowArrive = () => { sfx.caw(); if (!ui.tip('crow', '🐦 <b>Ворона летит за соломой!</b> Нажми на неё, чтобы прогнать', 'warn')) ui.toast('🐦 Ворона!', 'warn'); };
animals.onCrowSteal = () => {
  const n = Math.min(state.basket, 3 + (Math.random() * 6 | 0));
  consumeHay(n);
  if (n) { sfx.caw(); ui.toast(`🐦 Ворона утащила ${n} соломинок!`, 'warn'); }
  return n;
};
// место для повозки торговца: у края поля, где нет построек (повозка ~6×3 м)
events.pickSpot = () => {
  const R = STACK.radius;
  for (const r of [R + 9, R + 13, R + 17, R + 22]) {
    for (let i = 0; i < 24; i++) {
      const a = -0.35 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.26;
      const x = Math.cos(a) * r, z = Math.sin(a) * r;
      let free = true;
      for (let dx = -4; dx <= 4 && free; dx++) for (let dz = -3; dz <= 3; dz++) if (buildings.at(Math.round(x + dx), Math.round(z + dz))) { free = false; break; }
      if (free) return { x, z, ry: -a - Math.PI / 2 };
    }
  }
  return null;
};
// предложения торговца
// заказ торговца: «привези N такого-то» — платит в 1.8 раза дороже скупки (+ иногда пепел)
const ORDER_BASE = { wheat: 18, carrot: 12, sunflower: 6, egg: 12, milk: 4, flour: 6, bread: 4, cheese: 2 };
events.makeOrder = () => {
  const has = t => buildings.list.some(b => b.type === t);
  const kinds = [];
  if (has('bed')) for (const c of CROP_ORDER) if (game.cropUnlocked(c)) kinds.push(c);
  if (has('coop')) kinds.push('egg');
  if (has('barn')) kinds.push('milk');
  if (has('mill')) kinds.push('flour');
  if (has('bakery')) kinds.push('bread');
  if (has('dairy')) kinds.push('cheese');
  if (!kinds.length) return null;
  // продукты цехов — в приоритете (они интереснее)
  kinds.sort((a, b) => (PRODUCTS[b] ? 1 : 0) - (PRODUCTS[a] ? 1 : 0) || Math.random() - 0.5);
  const pick = kinds.slice(0, Math.min(2, kinds.length));
  const lvl = state.stackLevel;
  const items = pick.map(k => [k, Math.max(1, Math.round(ORDER_BASE[k] * (1 + 0.25 * (lvl - 1)) * (0.8 + Math.random() * 0.4)))]);
  const value = items.reduce((a, [k, n]) => a + unitValue(k) * n, 0);
  return { items, reward: Math.max(50, Math.round(value * 1.8 / 10) * 10), ash: Math.random() < 0.5 ? 1 : 0, done: false };
};
events.makeOffers = () => {
  const lvl = state.stackLevel;
  const offers = [];
  offers.push({ icon: '🍀', title: 'Мешок удачи', desc: 'Следующая найденная игла будет не хуже золотой', price: 1500 * lvl, apply: () => { runtime.luckyNext = true; ui.toast('🍀 Следующая игла будет золотой или лучше!', 'good'); } });
  const ups = Object.entries(UPGRADES).filter(([k, u]) => state.upgrades[k] < u.max && (!u.req || game.hasReq(u.req)));
  if (ups.length) {
    const [k, u] = ups[(Math.random() * ups.length) | 0];
    const price = Math.round(upgradeCost(k, state.upgrades[k]) * 0.5);
    offers.push({ icon: u.icon, title: `${u.name} +1`, desc: 'Улучшение за полцены', price, apply: () => { state.upgrades[k]++; ui.toast(`${u.icon} ${u.name}: уровень ${state.upgrades[k]}`, 'good'); } });
  }
  offers.push({ icon: '🔥', title: '3 пепла', desc: 'Для постоянных бонусов престижа', price: 4000 * lvl, apply: () => { state.ash += 3; } });
  return offers;
};

// ---------- нажатия ----------
function nearBuilding(b) { return Math.hypot(b.cx - player.pos.x, b.cz - player.pos.z) <= b.size / 2 + 2.2; }

// луч из центра экрана (белая точка-прицел)
function aimRay() {
  ndc.set(0, 0);
  camera.updateMatrixWorld();
  raycaster.setFromCamera(ndc, camera);
  return raycaster.ray;
}

// Игла за стогом может проецироваться прямо на прицел.
function aimedNeedle(hayT) {
  return needles.pickScreen(innerWidth / 2, innerHeight / 2, camera, innerWidth, innerHeight, 70, hayT + 0.35);
}

function tooFar(d) {
  sfx.error();
  ui.tip('far', `Слишком далеко — подойди ближе джойстиком. Если прицел серый, до цели не дотянуться`);
}

// нажатие в любом месте экрана — действие в точке прицела
controls.onTap = () => interact(false);
controls.onHold = () => {
  camera.updateMatrixWorld();
  interact(true);
};
function interact(holding) {
  if (ui.panel || glLost) return;
  if (holding && (game.build || state.tool === 'lighter' || state.tool === 'magnet' || state.basket >= up('basket'))) return;
  sfx.unlock();
  const ray = aimRay();
  if (game.build) return tapBuild(ray);

  // животные и торговец — только если они ближе постройки/стога на линии прицела
  // (иначе курица за грядкой перехватывает нажатие)
  const hay = stack.raycast(ray);
  const bh = buildings.raycast(ray);
  const hayT = hay ? hay.t : Infinity;
  const nearT = Math.min(bh?.t ?? Infinity, hayT);
  let ah = animals.hit(ray);
  if (ah && ah.t > nearT + 0.3) ah = null;
  let mt = events.hit(ray);
  if (mt !== null && mt > nearT + 0.3) mt = null;
  // Удержание не должно гладить животных, открывать меню или подбирать иглы.
  if (holding && (mt !== null || (ah && ah.t < 12))) return;
  if (mt !== null && (!ah || mt < ah.t)) {
    if (mt > 7) return tooFar(mt);
    ui.open('merchant');
    return;
  }
  if (ah && ah.t < 12) {
    if (ah.what === 'crow') {
      animals.scareCrow();
      state.stats.crows = (state.stats.crows || 0) + 1;
      state.money += 50 * state.stackLevel;
      quests.track('crow');
      sfx.caw();
      ui.toast(`🐦 Кыш! Ворона улетела ни с чем (+$${fmt(50 * state.stackLevel)})`, 'good');
      quests.checkAchievements();
      return;
    }
    if (ah.t > 4) return tooFar(ah.t);
    if (ah.what === 'cat') {
      sfx.meow();
      if (animals.catAI.petT <= 0) { animals.catAI.petT = 60; state.money += 25 * state.stackLevel; ui.toast(`🐱 Мур-р! Кот доволен (+$${fmt(25 * state.stackLevel)})`, 'good'); }
      // «мяу» слышно — без сообщения
      animals.catAI.sit = true; animals.catAI.wait = 6;
      return;
    }
    if (ah.what === 'chicken') {
      sfx.cluck(1);
      if (state.basket > 0) { consumeHay(1); quests.track('chicken'); }
      else ui.tip('chicken', '🐔 Чтобы покормить курицу, нужна солома в корзине');
      ah.c.wait = 2; ah.c.peck = 0;
      return;
    }
  }

  const n = holding ? null : aimedNeedle(hayT);
  if (n) {
    const d = player.dist3(n.mesh.position);
    if (d <= 6) needles.collect(n, player.hand); else tooFar(d);
    return;
  }

  if (bh && bh.t < hayT) {
    if (holding) return;
    if (bh.v) { // нажали на саму машину
      const vp = bh.b.vehicle.group.position;
      const d = Math.hypot(vp.x - player.pos.x, vp.z - player.pos.z);
      if (d <= 4) interactBuilding(bh.b); else tooFar(d);
    } else if (nearBuilding(bh.b)) interactBuilding(bh.b);
    else tooFar(Math.hypot(bh.b.cx - player.pos.x, bh.b.cz - player.pos.z));
    return;
  }
  if (hay) {
    const point = ray.at(hay.t, new THREE.Vector3());
    const lim = state.tool === 'lighter' || state.tool === 'magnet' ? 9 : PLAYER.reach;
    const d = player.dist3(point);
    if (d <= lim) useToolOnHay(hay.id, point); else if (!holding) tooFar(d);
  }
}

// подсветка прицела: что под ним и можно ли дотянуться
const crossEl = document.getElementById('cross');
let aimT = 0, aimState = '';
function updateAim(dt) {
  aimT -= dt;
  if (aimT > 0) return;
  aimT = 0.1;
  let st = '';
  if (!game.build) {
    const ray = aimRay();
    const hay = stack.raycast(ray);
    const bh = buildings.raycast(ray);
    const hayT = hay ? hay.t : Infinity;
    const n = aimedNeedle(hayT);
    if (n) st = player.dist3(n.mesh.position) <= 6 ? 'needle' : 'far';
    else if (bh && bh.t < hayT) {
      const near = bh.v ? bh.b.vehicle.group.position.distanceTo(tmpV.set(player.pos.x, bh.b.vehicle.group.position.y, player.pos.z)) <= 4 : nearBuilding(bh.b);
      st = near ? (bh.v && bh.b.vehicle.mode === 'stalled' ? 'needle' : 'bld') : 'far';
    }
    else if (hay) {
      const lim = state.tool === 'lighter' || state.tool === 'magnet' ? 9 : PLAYER.reach;
      st = player.dist3(ray.at(hay.t, tmpV)) <= lim ? (stack.gold[hay.id] ? 'hay gold' : 'hay') : 'far';
    }
  } else st = 'build';
  if (st !== aimState) { aimState = st; crossEl.className = st; }
}

// метка цели (котёл / скупка / игла) с расстоянием и стрелкой, если цель за экраном
const wpEl = document.getElementById('wp');
const wpText = wpEl.querySelector('.wt');
const wpArrow = wpEl.querySelector('.arr');
const wpPos = new THREE.Vector3();
function waypointTarget() {
  if (game.build) return null;
  if (game.wpNeedle && game.wpNeedle.state === 'ground') return { p: wpPos.copy(game.wpNeedle.pos), label: '🪡 Игла' };
  game.wpNeedle = null;
  const sd = stalledDock();
  if (sd) return { p: wpPos.copy(sd.vehicle.group.position).setY(1.5), label: '🚜 Сеноед с иглой' };
  if (state.carried.length) {
    const c = buildings.list.find(b => b.type === 'cauldron');
    if (c) return { p: wpPos.set(c.cx, 1.4, c.cz), label: '🫕 Котёл' };
  }
  if (state.basket >= up('basket')) {
    let best = null, bd = Infinity;
    for (const b of buildings.list) {
      if (b.type !== 'seller' && b.type !== 'conveyor') continue;
      const d = Math.hypot(b.cx - player.pos.x, b.cz - player.pos.z);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) return { p: wpPos.set(best.cx, best.type === 'seller' ? 2.2 : 0.8, best.cz), label: best.type === 'seller' ? '🏚️ Скупка' : '➡️ Конвейер' };
  }
  return null;
}
function updateWaypoint() {
  const t = waypointTarget();
  const d = t ? Math.hypot(t.p.x - player.pos.x, t.p.z - player.pos.z) : 0;
  if (!t || d < 2.2) { wpEl.classList.add('hidden'); return; }
  wpEl.classList.remove('hidden');
  tmpV.copy(t.p).project(camera);
  let x = tmpV.x, y = tmpV.y;
  const behind = tmpV.z > 1;
  if (behind) { x = -x; y = -y; }
  const off = behind || Math.abs(x) > 0.88 || Math.abs(y) > 0.8;
  if (off) { const k = Math.max(Math.abs(x) / 0.88, Math.abs(y) / 0.8, 1e-3); x /= k; y /= k; }
  wpEl.style.left = ((x * 0.5 + 0.5) * innerWidth) + 'px';
  wpEl.style.top = ((-y * 0.5 + 0.5) * innerHeight) + 'px';
  wpArrow.style.display = off ? 'inline-block' : 'none';
  if (off) wpArrow.style.transform = `rotate(${Math.atan2(-y, x)}rad)`;
  const txt = `${t.label} · ${d.toFixed(0)} м`;
  if (wpText.textContent !== txt) wpText.textContent = txt;
}

let lastGrab = -Infinity;
function useToolOnHay(id, point) {
  // Частые ручные нажатия тоже учитывают влажность. Магнит и зажигалка работают сразу.
  if (state.tool !== 'magnet' && state.tool !== 'lighter' &&
      performance.now() - lastGrab < 220 * state.wetness) return;
  switch (state.tool) {
    case 'lighter': {
      if (!state.hasLighter) return;
      state.hasLighter = false;
      state.tool = 'hand';
      stack.ignite(point);
      vm.grab();
      sfx.fire();
      ui.toast('🔥 Стог горит!', 'warn');
      return;
    }
    case 'magnet': {
      if (game.cooldowns.magnet > time) { sfx.error(); ui.toast(`🧲 Перезарядка: ${Math.ceil(game.cooldowns.magnet - time)} с`, 'warn'); return; }
      const r = up('magnet');
      fx.ring(point, r, 0x66aaff);
      sfx.magnet();
      vm.grab();
      const c = needles.pullInRadius(point, r);
      game.cooldowns.magnet = time + COOLDOWNS.magnet;
      ui.toast(c ? `🧲 Магнит вытянул игл: ${c}!` : '🧲 Рядом с этим местом игл нет', c ? 'good' : 'info');
      return;
    }
    case 'shovel': {
      stack.visibleInSphere(point, up('shovel'), hits);
      if (stack.slot[id] < 0) hits.unshift(id);
      fx.ring(point, up('shovel'), 0xffd27a);
      takeStraws(hits.slice(), point, up('grab') * 2);
      return;
    }
    default:
      takeStraws([id], point, up('grab'));
  }
}

// взять соломинки: perChunk из каждого пучка, общий лимит — свободное место в корзине
function takeStraws(ids, point, perChunk) {
  const free = up('basket') - state.basket;
  if (free <= 0) {
    sfx.full();
    ui.tip('basketFull', '🧺 Корзина полна! Неси солому на конвейер или в скупку — подсказка внизу покажет дорогу', 'warn');
    return;
  }
  let left = free, total = 0, gold = 0;
  const p = new THREE.Vector3();
  for (const id of ids) {
    if (left <= 0) break;
    stack.chunkPos(id, p);
    const got = stack.take(id, Math.min(perChunk, left));
    if (got) { if (stack.gold[id]) gold += got; straws.spawn(p, Math.min(got, 4)); total += got; left -= got; }
  }
  // если хват больше, чем было в пучке — добираем из соседних
  if (ids.length === 1 && total < perChunk && left > 0) {
    stack.visibleInSphere(point, 0.6, hits);
    for (const id of hits) {
      const need = Math.min(perChunk - total, left);
      if (need <= 0) break;
      stack.chunkPos(id, p);
      const got = stack.take(id, need);
      if (got) { if (stack.gold[id]) gold += got; straws.spawn(p, Math.min(got, 3)); total += got; left -= got; }
    }
  }
  if (total) {
    lastGrab = performance.now();
    state.basket += total;
    state.goldHay += gold;
    advanceFestival(0, total, festivalNotice);
    advanceFestival(1, gold, festivalNotice);
    if (gold) ui.tip('goldHay', '✨ Золотое сено продаётся в 10 раз дороже! Отнеси в скупку или положи на конвейер.');
    quests.track('straws', total);
    player.grab();
    vm.grab();
    sfx.pick();
    vibrate(18);
  }
}

function consumeHay(n) {
  state.basket -= n;
  state.goldHay = Math.min(state.goldHay, state.basket);
}

function interactBuilding(b) {
  switch (b.type) {
    case 'conveyor':
      if (state.basket <= 0) { ui.tip('conveyorEmpty', 'Корзина пуста — набери соломы из стога и нажми на конвейер'); return; }
      buildings.dropOn(b, state.basket, state.goldHay);

      consumeHay(state.basket);
      sfx.scoop();
      return;
    case 'seller': {
      const crops = sellCrops(tmpV.set(b.cx, 2.4, b.cz));
      if (state.basket <= 0) { if (!crops) ui.tip('seller', '🏚️ Скупка: принеси солому или урожай, или проведи сюда конвейер'); return; }
      sell(state.basket, tmpV.set(b.cx, 2.4, b.cz), state.goldHay);
      consumeHay(state.basket);
      return;
    }
    case 'bed':
      tapBed(b);
      return;
    case 'coop':
    case 'barn':
      tapLivestock(b);
      return;
    case 'mill':
    case 'bakery':
    case 'dairy':
      tapProcessing(b);
      return;
    case 'cauldron':
      if (!state.carried.length) {
        ui.toast(`🫕 Котёл: переплавлено ${state.meltedThisStack}/${state.stackNeedles} игл стога. Найди остальные!`, 'info');
        return;
      }
      meltQueue.push(...state.carried.sort((a, c) => needleScore(c) - needleScore(a)));
      state.carried = [];
      meltT = 0;
      return;
    case 'harvester': {
      const v = b.vehicle;
      if (v.mode === 'stalled' && v.needle) {
        needles.collect(v.needle, player.hand);
        v.needle = null;
        v.mode = 'idle';
        sfx.scoop();
        ui.toast(`🚜 Игла у тебя! ${MACHINE_NAME} снова завёлся`, 'good');
        return;
      }
      const conn = buildings.connected(b);
      ui.toast(`🚜 ${MACHINE_NAME}: бак ${Math.floor(v.hay)}/${buildings.harv.cap}, в гараже ${Math.floor(b.store)}. ` +
        (conn ? 'Подключён к конвейеру ✅' : '❗ Не подключён: поставь конвейер вплотную к гаражу (с любой стороны) и доведи до скупки.'), conn ? 'info' : 'warn');
      return;
    }
    case 'scanner':
      ui.toast(`🛰️ Сканер работает. Дрон-сборщик: ${state.upgrades.scanner ? 'ур. ' + state.upgrades.scanner : 'не куплен (Магазин → Улучшения)'}`, 'info');
      return;
  }
}

// инвентарь: сколько штук вида k при себе / изменить
function invGet(k) { return (CROPS[k] ? state.crops[k] : state.goods[k]) || 0; }
function invAdd(k, n) { const box = CROPS[k] ? state.crops : state.goods; box[k] = (box[k] || 0) + n; }

// производство (в том числе когда игра была закрыта): статистика и задания
const STAT_OF = { egg: 'eggs', milk: 'milk', flour: 'flour', bread: 'bread', cheese: 'cheese' };
function onProduced(kind, n) {
  const st = STAT_OF[kind];
  if (!st) return;
  state.stats[st] = (state.stats[st] || 0) + n;
  quests.track(st, n);
  quests.checkAchievements();
}
lsHooks.produced = onProduced;
procHooks.produced = onProduced;

// цех (мельница, пекарня, сыроварня): забрать готовое, загрузить сырьё из инвентаря
function tapProcessing(b) {
  const R = RECIPES[b.type];
  tickProcessing(b);
  tmpV.set(b.cx, 1.4, b.cz).project(camera);
  const sx = (tmpV.x * 0.5 + 0.5) * innerWidth, sy = (-tmpV.y * 0.5 + 0.5) * innerHeight;
  const out = itemInfo(R.out);
  let did = false, line = 0;
  if (b.out > 0) {
    const k = b.out; b.out = 0;
    invAdd(R.out, k);
    sfx.harvest(); vibrate(15);
    ui.float(`+${k} ${out.icon}`, sx, sy, '#fff2c0'); line++;
    ui.tip('sellProducts', `${out.icon} Готовое продаётся в скупке. Ленту от стены цеха — продукция поедет сама (в скупку или в следующий цех)`);
    did = true;
  }
  for (const k of Object.keys(R.inputs)) {
    const have = invGet(k);
    if (have <= 0) continue;
    const m = acceptInput(b, k, have);
    if (m <= 0) continue;
    invAdd(k, -m);
    sfx.scoop();
    ui.float(`${itemInfo(k).icon} → ${m}`, sx, sy + line * 34, '#e8c35a'); line++;
    did = true;
  }
  if (!did) {
    const need = Object.entries(R.inputs).map(([k, n]) => `${n} ${itemInfo(k).icon}`).join(' + ');
    const name = BUILDINGS[b.type].name;
    const next = secondsToNextProduct(b);
    if (b.out >= R.outCap) ui.toast(`${name}: склад полон — забери ${out.icon}`, 'info');
    else if (next === Infinity) ui.toast(`${name}: нужно сырьё — ${need} → 1 ${out.icon}. Принеси в инвентаре или проведи ленту`, 'warn');
    else ui.toast(`${name}: следующее ${out.icon} через ${fmtTime(next)}`, 'info');
  }
  game.save();
}

// продать весь урожай при себе; возвращает выручку
function sellCrops(worldPos) {
  let money = 0, n = 0;
  for (const k of ITEM_ORDER) {
    const c = invGet(k);
    if (!c) continue;
    money += c * unitValue(k);   // урожай — по цене культуры, яйца/молоко — дороже съеденной соломы, продукты цехов — дороже сырья
    n += c; invAdd(k, -c);
  }
  if (!n) return 0;
  money = Math.round(money);
  state.money += money;
  state.stats.earned += money;
  sfx.coinAt(0);
  tmpV.copy(worldPos).project(camera);
  if (tmpV.z < 1) ui.float('+$' + fmt(money), (tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight, '#9be86a');

  game.save();
  return money;
}

// грядки рядом с данной (для сбора и полива сразу нескольких — удобно в коротких сессиях)
function bedsNear(b, r = 2.6) { return buildings.farm.beds.filter(x => Math.hypot(x.cx - b.cx, x.cz - b.cz) <= r); }

function tapBed(b) {
  const f = buildings.farm;
  if (!b.crop) { ui.seedBed = b; ui.open('seeds'); return; }
  if (f.progress(b) >= 1) {
    // собрать спелое с этой грядки и соседних
    const got = {};
    let beds = 0;
    for (const x of bedsNear(b)) {
      if (!x.crop || f.progress(x) < 1) continue;
      const c = f.harvest(x);
      got[c] = (got[c] || 0) + CROPS[c].yield;
      beds++;
    }
    for (const [c, k] of Object.entries(got)) state.crops[c] = (state.crops[c] || 0) + k;
    state.stats.harvests = (state.stats.harvests || 0) + beds;
    quests.track('harvest', beds);
    quests.checkAchievements();
    sfx.harvest(); vibrate(15);
    const txt = Object.entries(got).map(([c, k]) => `${CROPS[c].icon} ${k}`).join(' ');
    tmpV.set(b.cx, 0.8, b.cz).project(camera);
    ui.float(txt, (tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight, '#bff08a');
    // открылись новые семена?
    for (const c of CROP_ORDER) {
      const u = CROPS[c].unlock;
      if (u && state.stats.harvests >= u && state.stats.harvests - beds < u) ui.toast(`🎉 Новые семена: ${CROPS[c].icon} ${CROPS[c].name}!`, 'good');
    }
    ui.tip('sellCrops', '🧺 Урожай продаётся в скупке — нажми на неё, когда подойдёшь');
    game.save();
    return;
  }
  // растёт: полить эту и соседние
  let w = 0;
  for (const x of bedsNear(b)) if (x.crop && f.progress(x) < 1 && f.water(x)) w++;
  const d = CROPS[b.crop.c];
  if (w) { sfx.water(); tmpV.set(b.cx, 0.7, b.cz).project(camera); ui.float(`💧 ${fmtTime(f.timeLeft(b))}`, (tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight, '#8fd0ff'); game.save(); }
  else ui.toast(`${d.icon} ${d.name}: созреет через ${fmtTime(f.timeLeft(b))}${b.crop.w ? ' (полито 💧)' : ''}`, 'info');
}

// курятник/коровник: забрать продукцию, затем насыпать солому из корзины в кормушку
function tapLivestock(b) {
  const L = LIVESTOCK[b.type], n = animalsIn(b, up);
  tickProduction(b, n);
  tmpV.set(b.cx, 1.3, b.cz).project(camera);
  const sx = (tmpV.x * 0.5 + 0.5) * innerWidth, sy = (-tmpV.y * 0.5 + 0.5) * innerHeight;
  let did = false;
  if (b.prod > 0) {
    const k = b.prod;
    b.prod = 0;
    state.goods[L.product] = (state.goods[L.product] || 0) + k;
    sfx.harvest(); vibrate(15);
    if (b.type === 'coop') sfx.cluck(1); else sfx.moo(2);
    ui.float(`+${k} ${L.icon}`, sx, sy, '#fff2c0');
    ui.tip('sellGoods', `${L.icon} Яйца и молоко продаются в скупке — нажми на неё`);
    did = true;
  }
  const room = Math.floor(L.feedCap - b.feed);
  if (state.basket > 0 && room > 0) {
    const k = Math.min(state.basket, room);
    consumeHay(k); b.feed += k;
    sfx.scoop();
    ui.float(`🌾 +${k}`, sx, sy + (did ? 34 : 0), '#e8c35a');
    did = true;
  }
  if (!did) {
    const next = secondsToNext(b, n);
    const who = b.type === 'coop' ? `🐔 Кур: ${n}` : `🐄 Коров: ${n}`;
    if (b.feed < L.cost) ui.toast(`${who}. Кормушка пуста — принеси соломы в корзине или проведи конвейер`, 'warn');
    else if (b.prod >= L.cap) ui.toast(`${who}. Всё заполнено — забери продукцию`, 'info');
    else ui.toast(`${who}. Корма: ${Math.floor(b.feed)}/${L.feedCap}. Следующее ${L.one} через ${fmtTime(next)}`, 'info');
  }
  game.save();
}

function tapBuild(ray) {
  const b = game.build;
  if (b.type === 'demolish') {
    const h = buildings.raycast(ray);
    if (!h) return;
    const def = BUILDINGS[h.b.type];
    if (def.noDemolish) { sfx.error(); ui.toast(`${def.name} снести нельзя`, 'warn'); return; }
    buildings.remove(h.b);
    const refund = Math.round(game.buildPrice(h.b.type) / 2);
    state.money += refund;
    sfx.scoop();
    ui.toast(`Снесено: ${def.name} (+$${fmt(refund)})`, 'info');
    game.save();
    return;
  }
  game.buildConfirm(); // призрак всегда стоит там, куда смотрит прицел
}

// призрак постройки следует за прицелом
function aimBuild() {
  const b = game.build;
  if (!b || b.type === 'demolish') return;
  const ray = aimRay();
  if (!ray.intersectPlane(groundPlane, tmpV)) return;
  if (tmpV.distanceTo(player.pos) > 25) return;
  const s = BUILDINGS[b.type].size;
  const nx = Math.round(tmpV.x - (s - 1) / 2), nz = Math.round(tmpV.z - (s - 1) / 2);
  if (nx !== b.x || nz !== b.z) { b.x = nx; b.z = nz; b.manual = false; }
  // конвейер сам продолжает линию: если в эту клетку смотрит конец ленты — то же направление,
  // а если рядом скупка — поворачиваем к ней (пока игрок не повернул вручную)
  if (b.type === 'conveyor' && !b.manual) {
    let dir = -1;
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = DIRS[d];
      const n = buildings.at(b.x - dx, b.z - dz);
      if (n?.type === 'splitter' && (d + n.dir) % 2) { dir = d; break; }
      if (n && n.type === 'conveyor' && n.dir === d) { dir = d; break; }
    }
    // рядом скупка — ведём ленту в неё (если клетка не продолжение прямой линии)
    for (let d = 0; d < 4; d++) {
      const [dx, dz] = DIRS[d];
      const n = buildings.at(b.x + dx, b.z + dz);
      if (n && n.type === 'seller' && (dir < 0 || d !== (dir + 2) % 4)) { dir = d; break; }
    }
    // клетка сбоку от тупикового конца ленты — поворот: тот конец развернём сюда при постройке
    b.turnFrom = null;
    if (dir < 0 || !feedsInto(b)) {
      const t = deadEndNeighbour(b.x, b.z);
      if (t) { b.turnFrom = t.c; if (dir < 0) dir = t.d; }
    }
    if (dir >= 0) b.dir = dir;
  }
}
// есть ли лента, уже смотрящая в клетку призрака
function feedsInto(b) {
  for (let d = 0; d < 4; d++) {
    const n = buildings.at(b.x - DIRS[d][0], b.z - DIRS[d][1]);
    if (n && n.type === 'conveyor' && n.dir === d) return true;
  }
  return false;
}
// соседний конвейер, лента которого никуда не ведёт (впереди пусто), — его можно повернуть к (x, z)
function deadEndNeighbour(x, z) {
  for (let d = 0; d < 4; d++) {
    const c = buildings.at(x - DIRS[d][0], z - DIRS[d][1]);
    if (!c || c.type !== 'conveyor' || c.dir === d) continue;
    const [fx, fz] = DIRS[c.dir];
    if (buildings.at(c.x + fx, c.z + fz)) continue;           // лента куда-то уже ведёт
    if (c.dir === (d + 2) % 4) continue;                      // смотрит прямо от клетки — это не поворот
    return { c, d };
  }
  return null;
}

// ---------- ферма: дождь поливает, сообщение о созревшем урожае ----------
let farmT = 0, ripeKnown = -1, rainToast = false;
function farmTick(dt) {
  farmT -= dt;
  if (farmT > 0) return;
  farmT = 2;
  const f = buildings.farm;
  if (!f.beds.length) return;
  if (runtime.rain > 0.5) {
    const n = f.rain();
    if (n && !rainToast) { rainToast = true; ui.tip('rainWater', '🌧️ Дождь сам поливает грядки'); }
  } else rainToast = false;
  const ripe = f.beds.filter(b => b.crop && f.progress(b) >= 1).length;
  if (ripeKnown >= 0 && ripe > ripeKnown) { ui.toast(`🌾 Урожай созрел: ${ripe} ${ripe === 1 ? 'грядка' : ripe < 5 ? 'грядки' : 'грядок'}`, 'good'); sfx.pick(); }
  ripeKnown = ripe;
}

// ---------- эффекты ----------
function makeFx(scene) {
  const pool = [], active = [];
  const geo = new THREE.RingGeometry(0.9, 1, 32);
  geo.rotateX(-Math.PI / 2);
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

// летящие к игроку соломинки
function makeStrawFx(scene) {
  const MAX = 96;
  const geo = new THREE.BoxGeometry(0.5, 0.03, 0.03);
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ color: 0xf0d070 }), MAX);
  mesh.frustumCulled = false;
  mesh.count = 0;
  scene.add(mesh);
  const list = [];
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(1, 1, 1), p = new THREE.Vector3(), to = new THREE.Vector3();
  return {
    spawn(from, n) {
      for (let i = 0; i < n && list.length < MAX; i++) {
        list.push({ from: from.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.3, Math.random() * 0.2, (Math.random() - 0.5) * 0.3)), t: -i * 0.05, rx: Math.random() * 6, ry: Math.random() * 6 });
      }
    },
    update(dt) {
      player.hand.getWorldPosition(to);
      let n = 0;
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i];
        it.t += dt * 3;
        if (it.t >= 1) { list.splice(i, 1); continue; }
        const k = Math.max(0, it.t);
        p.lerpVectors(it.from, to, k * k);
        p.y += Math.sin(k * Math.PI) * 0.6;
        e.set(it.rx + k * 8, it.ry + k * 5, 0);
        q.setFromEuler(e);
        m.compose(p, q, s.setScalar(1 - k * 0.5));
        mesh.setMatrixAt(n++, m);
      }
      mesh.count = n;
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}

// ---------- размер / качество ----------
function resize() {
  renderer.setPixelRatio(game.pixelRatio);
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.fov = camera.aspect < 1 ? 80 : 68;
  camera.updateProjectionMatrix();
  vm.resize(camera.aspect);
}
addEventListener('resize', resize);

let perfAcc = 0, perfFrames = 0;
function adaptQuality(dt) {
  perfAcc += dt; perfFrames++;
  if (perfAcc >= 2) {
    const fps = perfFrames / perfAcc;
    // Адаптивное качество: сначала чуть снижаем разрешение, но не ниже предела пресета (иначе картинка «мылится»),
    // затем — дальность детальных пучков стога. При запасе FPS всё возвращается обратно.
    const Q = QUALITY[state.settings.quality] || QUALITY.high;
    const target = +state.settings.fpsCap || 60;   // при ограничении 30 FPS пороги тоже ниже
    if (fps < target * 0.7) {
      if (game.pixelRatio > game.minPixelRatio + 0.01) { game.pixelRatio = Math.max(game.minPixelRatio, game.pixelRatio - 0.1); resize(); }
      else if (game.lodK > 0.6) { game.lodK = Math.max(0.6, game.lodK - 0.1); stack.lodDist = Q.lod * game.lodK; stack.shellDist = Math.max(28, (Q.shell || 60) * game.lodK); }
    } else if (fps > target * 0.93) {
      if (game.lodK < 1) { game.lodK = Math.min(1, game.lodK + 0.1); stack.lodDist = Q.lod * game.lodK; stack.shellDist = Math.max(28, (Q.shell || 60) * game.lodK); }
      else if (game.pixelRatio < game.maxPixelRatio - 0.01) { game.pixelRatio = Math.min(game.maxPixelRatio, game.pixelRatio + 0.1); resize(); }
    }
    perfAcc = 0; perfFrames = 0;
    if (state.admin.fps || state.settings.fps) document.getElementById('fps').textContent = `${fps.toFixed(0)} FPS · x${game.pixelRatio.toFixed(2)} · пучков ${stack.lastDrawn || 0}/${stack.visCount}`;
  }
}

// ---------- старт ----------
function setupNewGame() {
  const R = STACK.radius;
  buildings.place('cauldron', R + 2, 5, 2);
  buildings.place('seller', R + 6, -1, 0);
  for (let x = R + 2; x <= R + 5; x++) buildings.place('conveyor', x, 0, 0);
  player.pos.set(R + 4.5, 0, 3);
  controls.yaw = Math.PI + 0.15;
  controls.pitch = 0.22;
  game.newStack();
}

if (hadSave && state.stack && state.stack.data && state.buildings) {
  for (const b of state.buildings) buildings.place(b.t, b.x, b.z, b.d, b);
  stack.generate(state.stack.seed, state.stack.data);
  if (!stack.remaining && state.stackNeedles > 0 && state.meltedThisStack >= state.stackNeedles) {
    // В старой версии на пустом стоге зажигалку могли не выдать.
    state.hasLighter = true;
  }
  // Повторный проход пропустит уже заполненные колонки и учтёт свежие выемки.
  if (state.stack.delivery?.full) delivery.job = { index: 0, added: state.stack.delivery.added };
  needles.restore(state.stack.needles);
  if (state.player) player.pos.set(state.player.x, state.player.y, state.player.z);
  if (state.look) { controls.yaw = state.look.y; controls.pitch = state.look.p; }
} else {
  setupNewGame();
}
// В старом сохранении известен только остаток находок.
if (hadSave && !finds.list.length) finds.spawn(state.findsLeft || 0, used => needles.pickHiddenChunk(used), state.finds);
animals.setChickenCount(state.chickens || 4);
{
  const r = quests.checkDay();
  if (r) setTimeout(() => ui.toast(`📅 <b>День ${r.streak} подряд!</b> Бонус за вход: +$${fmt(r.bonus)}<br><small>Загляни в «Задания» — там 3 задания на сегодня</small>`, 'good'), hadSave ? 600 : 7500);
}
eyeY = player.pos.y + PLAYER.eye;
game.applyQuality();
game.applySens();
if (!hadSave) {
  setTimeout(() => ui.tip('hello', '👋 Джойстик — слева внизу, поворот камеры — свайп. Наведи прицел на сено и удерживай экран для сбора.'), 400);
  setTimeout(() => ui.tip('goal', '🪡 В стоге спрятаны иглы. Найди все, переплавь в котле 🫕 и сожги стог зажигалкой!'), 4500);
}

const clock = new THREE.Clock();
let lastFrameTs = 0;
function frame(ts = 0) {
  requestAnimationFrame(frame);
  if (glLost) return; // пока графика не восстановлена — ничего не рисуем
  // ограничение FPS (настройка): ровные 30 кадров вместо скачков 45→25, телефон меньше греется
  const cap = +state.settings.fpsCap || 0;
  if (cap && ts - lastFrameTs < 1000 / cap - 4) return;
  lastFrameTs = ts;
  const rawDt = Math.min(clock.getDelta(), 0.1);
  adaptQuality(rawDt);
  const dt = rawDt * (state.admin.timeScale || 1);
  state.rush = Math.max(0, state.rush - dt);
  time += dt;

  // параметры из улучшений
  const sprinting = (game.sprint || controls.shift) && player.moving;
  player.speed = up('walk') * (1 - 0.15 * state.wetness * Math.min(1, state.basket / up('basket'))) * (game.sprint || controls.shift ? 1.7 : 1);
  // при беге чуть расширяется обзор
  const fovBase = camera.aspect < 1 ? 80 : 68;
  const fovWant = fovBase + (sprinting ? 7 : 0);
  if (Math.abs(camera.fov - fovWant) > 0.05) { camera.fov += (fovWant - camera.fov) * Math.min(1, rawDt * 6); camera.updateProjectionMatrix(); }
  buildings.speed = up('conveyor');
  buildings.harv.speed = up('harvSpeed');
  buildings.harv.rate = up('harvRate');
  buildings.harv.cap = up('harvCap');

  const fill = Math.min(1, state.basket / up('basket'));
  player.update(dt, controls.input(), controls.yaw, stack, fill);
  // глаза: плавно поднимаемся на ступеньки, падаем — сразу
  const wantEye = player.pos.y + PLAYER.eye;
  eyeY = wantEye < eyeY ? wantEye : eyeY + (wantEye - eyeY) * Math.min(1, rawDt * 14);
  focus.set(player.pos.x, eyeY, player.pos.z);
  controls.update(focus);
  controls.repeatMs = Math.round(160 * (1 + 0.6 * state.wetness));
  if (ui.panel) controls.looks.clear();
  else controls.updateHold(ts);
  // смена дня и ночи: полный цикл — 12 минут (ночь короче за счёт быстрого хода в тёмное время)
  const nightK = world.night > 0.6 ? 1.6 : 1;
  state.dayTime = ((state.dayTime ?? 0.32) + dt * nightK * (state.admin.daySpeed || 1) / DAY_LENGTH) % 1;
  if (STORE || !state.admin.lockSeason) state.seasonTime += dt * nightK * (state.admin.daySpeed || 1);
  if (state.seasonTime >= DAY_LENGTH) {
    state.seasonTime %= DAY_LENGTH;
    state.season = (state.season + 1) % 4;
    ui.toast(SEASONS[state.season], 'info');
  }
  world.setSeason(state.season);
  world.setTime(state.dayTime);
  buildings.night = world.night;
  vm.setDaylight(1 - world.night);
  weather.update(dt, camera.position, world.lightDir || tmpV.set(0.5, 0.7, 0.3), world.night, state.season === 3);
  state.wetness = THREE.MathUtils.clamp(state.wetness + (runtime.rain > 0.25 ? dt / 12 : -dt / 90), 0, 1);
  stack.material.color.setRGB(1 - 0.33 * state.wetness, 1 - 0.38 * state.wetness, 1 - 0.2 * state.wetness);
  world.overcast = weather.k;
  world.update(time, player.pos);
  updateFestival(dt, festivalNotice);
  events.update(dt, time, stackMod().golden || 1, world.night);
  finds.update(dt, time, player.pos, player.hand);
  animals.update(dt, time, player.pos, state.basket, world.night);
  runtime.luckBuff = Math.max(0, runtime.luckBuff - dt);
  if (((time * 4) | 0) % 40 === 0) quests.checkDay(); // смена даты, если играют за полночь
  vm.setTool(state.tool);
  vm.update(rawDt * (sprinting ? 1.6 : 1), time, player.moving, fill, state.tool === 'detector' ? detS : 0);

  stack.update(dt, time, player.pos, camera);
  const scanner = buildings.list.find(b => b.type === 'scanner');
  needles.setScanner(!!scanner);
  needles.setXray(state.admin.showNeedles); // рентгена в игре нет — только в админ-меню
  if (scanner) {
    scanner.drone.visible = state.upgrades.scanner > 0;
    scanner.drone.position.y = 3.2 + Math.sin(time * 3) * 0.1;
    scanner.drone.rotation.y += dt * 2;
  }
  needles.update(dt, time, scanner ? state.upgrades.scanner : 0, scanner ? scanner.drone : null);
  delivery.update(dt);
  buildings.cauldronInfo = { melted: state.meltedThisStack, total: state.stackNeedles, melting: meltQueue.length > 0, ready: state.hasLighter };
  buildings.decor.update(state.season, world.night);
  buildings.update(dt, time);
  farmTick(rawDt);
  if (groundDirty) { groundDirty = false; world.clearUnder((x, z) => !!buildings.at(x, z)); }
  fx.update(dt);
  straws.update(dt);

  aimBuild();
  updateAim(rawDt);
  updateWaypoint();
  const area = game.bedArea();
  if (area) buildings.setGhost('bed', area.x0, area.z0, 0, area.cells.length > 0 && state.money >= game.buildPrice('bed'), area.w, area.d);
  else if (game.build && game.build.type !== 'demolish') buildings.setGhost(game.build.type, game.build.x, game.build.z, game.build.dir, buildings.canPlace(game.build.type, game.build.x, game.build.z));
  else if (game.build && game.build.type === 'demolish') { const h = buildings.raycast(aimRay()); buildings.setDemolishGhost(h && !BUILDINGS[h.b.type].noDemolish ? h.b : null); }
  else buildings.setGhost(null);

  // переплавка
  if (meltQueue.length) {
    meltT -= dt;
    if (meltT <= 0) {
      meltT = 0.7;
      const n = meltQueue.shift();
      const { v, b } = meltNeedle(n);
      const c = buildings.list.find(x => x.type === 'cauldron');
      if (c) {
        tmpV.set(c.cx, 1.8, c.cz).project(camera);
        ui.float(`+$${fmt(v)} +${(b * 100).toFixed(1)}%`, (tmpV.x * 0.5 + 0.5) * innerWidth, (-tmpV.y * 0.5 + 0.5) * innerHeight, RARITIES[n.r].color);
        fx.ring(new THREE.Vector3(c.cx, 1.05, c.cz), 0.8, 0xff8a20);
      }
      sfx.melt();
    }
  }

  // металлоискатель: пищит тем чаще, чем ближе игла к игроку
  if (state.tool === 'detector') {
    const range = up('detector');
    tmpV.set(player.pos.x, player.pos.y + 0.8, player.pos.z);
    const d = needles.nearestHidden(tmpV);
    const s = Math.max(0, 1 - d / range);
    detS = s;
    ui.detector(true, s, d, range);
    detBeepT -= dt;
    if (s > 0 && detBeepT <= 0) { sfx.detector(s); detBeepT = 1.1 - s * 1.0; if (s > 0.85) vibrate(30); }
  } else ui.detector(false);

  ui.refreshHud(time);
  renderer.clear();
  renderer.render(scene, camera);
  markers?.update(camera, stack, finds, state.admin);
  renderer.clearDepth();
  renderer.render(vm.scene, vm.camera);

  saveT += rawDt;
  if (saveT > 8) { saveT = 0; game.save(); }
}
frame();

document.addEventListener('visibilitychange', () => { if (document.hidden) game.save(); });
// полноэкранный горизонтальный режим (в браузере — после первого касания; в APK ориентация задана в манифесте)
addEventListener('pointerdown', function goLandscape() {
  removeEventListener('pointerdown', goLandscape);
  const el = document.documentElement;
  if (el.requestFullscreen && !document.fullscreenElement) {
    el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {});
  }
}, { once: false });
addEventListener('pagehide', () => game.save());
if (!STORE) { window.__game = game; window.__controls = controls; window.__vm = vm; }
