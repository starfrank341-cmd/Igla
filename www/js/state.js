// Состояние игрока + сохранение в localStorage.
import { GAME_VERSION, UPGRADES, RARITIES, PERKS } from './config.js';

const SAVE_KEY = 'igla_save_v3';

function freshState() {
  const upgrades = {};
  for (const k of Object.keys(UPGRADES)) upgrades[k] = 0;
  return {
    v: GAME_VERSION,
    money: 150,
    goldHay: 0,
    festival: null, season: 0, seasonTime: 0, wetness: 0, rush: 0,
    basket: 0,              // соломинок в корзине
    tool: 'hand',
    owned: { hand: true },  // купленные инструменты
    upgrades,
    carried: [],            // найденные, но не переплавленные иглы {id, r, q}
    nextNeedleId: 1,
    meltBonus: 0,           // постоянный бонус к доходу от переплавки
    bestEver: null,         // лучшая найденная игла {r, q}
    stackLevel: 1,
    stackNeedles: 0,        // сколько игл спрятано в текущем стоге
    meltedThisStack: 0,
    hasLighter: false,
    buildings: null,        // [{t, x, z, d, s}]
    harvestersBuilt: 0,
    player: null,           // {x, y, z}
    stats: { straws: 0, needles: 0, stacks: 0, earned: 0, melted: 0, finds: 0, crows: 0, quests: 0, hand: 0, harvests: 0, eggs: 0, milk: 0, flour: 0, bread: 0, cheese: 0, orders: 0 },
    crops: { wheat: 0, carrot: 0, sunflower: 0 }, // урожай при себе (продаётся в скупке)
    goods: { egg: 0, milk: 0, flour: 0, bread: 0, cheese: 0 },  // продукция при себе (продаётся в скупке, идёт в переработку)
    seed: 'wheat',          // какие семена сажать на пустую грядку
    seenTips: {},           // подсказки-обучалки, которые уже показывались (каждая — один раз)
    // прогресс-фичи
    ash: 0,                 // пепел (престиж)
    perks: {},              // уровни перков за пепел
    album: {},              // {r: {count, best}}
    achievements: {},       // {id: true}
    quests: null,           // {date, list: [{type, target, progress, reward, ash, claimed}]}
    streak: null,           // {last: 'YYYY-MM-DD', count}
    stackMod: 'plain',
    chickens: 4,
    findsLeft: 0,
    stack: null,
    settings: { sound: true, musicVolume: 30, vibro: true, quality: 'high', sens: 1, fpsCap: 0 },
    admin: { showNeedles: false, showChests: false, showFinds: false, showGold: false, lockSeason: false, timeScale: 1, fps: false },
  };
}

export const state = freshState();

export function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const data = JSON.parse(raw);
    const base = freshState();
    Object.assign(state, base, data);
    for (const k of ['upgrades', 'owned', 'stats', 'settings', 'admin', 'perks', 'album', 'achievements', 'crops', 'goods']) state[k] = Object.assign(base[k], data[k] || {});
    return true;
  } catch (e) {
    console.warn('load failed', e);
    return false;
  }
}

export function saveState() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* без сохранения */ }
}

export function resetState() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  const base = freshState();
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, base);
}

// временные эффекты (не сохраняются): золотой час, бафф удачи от подковы, дождь
export const runtime = { golden: false, luckBuff: 0, rain: 0, luckyNext: false };
export const perk = k => state.perks[k] || 0;

// значение улучшения с учётом перков за пепел
export function traitCount(key) {
  let count = 0;
  for (const n of state.carried) if (n.trait === key) count++;
  return count;
}
export function saleValue(count, gold = 0) {
  return (count + 9 * Math.min(count, gold)) * strawValue();
}
export const up = key => {
  const level = state.upgrades[key] || 0;
  if (key === 'basket') return UPGRADES.basket.value(level, perk('bigBasket'));
  const v = UPGRADES[key].value(level);
  switch (key) {
    case 'grab': return (v + perk('strength') + 2 * traitCount('grip')) * (state.rush > 0 ? 2 : 1);
    case 'shovel': return v + 0.1 * traitCount('reach');
    case 'hayPrice': return v * (1 + 0.1 * perk('goldHands'));
    case 'harvRate': return v * (1 + 0.1 * perk('turbo')) * (1 - 0.35 * state.wetness);
    case 'harvSpeed': return v * (1 + 0.1 * perk('turbo')) * (1 - 0.3 * runtime.rain);
    default: return v;
  }
};
// итоговая удача: улучшение + перк + особый стог + подкова
export function luckTotal(modLuck = 0) { return up('luck') + 2 * perk('instinct') + modLuck + (runtime.luckBuff > 0 ? 5 : 0); }

// Сила иглы для автоматического сравнения
export function needleScore(n) {
  return (n.r + 1) * 100 + n.q;
}

export function incomeMult() { return 1 + state.meltBonus + 0.05 * perk('fortune') + 0.1 * traitCount('trade'); }
export function strawValue() { return up('hayPrice') * incomeMult() * (runtime.golden ? 2 : 1); }
export function meltBonusOf(n) { return RARITIES[n.r].melt * (0.5 + n.q / 100); }
export function meltValueOf(n) { return Math.round(RARITIES[n.r].value * (0.5 + n.q / 100)); }
