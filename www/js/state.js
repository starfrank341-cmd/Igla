// Состояние игрока + сохранение в localStorage.
import { GAME_VERSION, UPGRADES, RARITIES } from './config.js';

const SAVE_KEY = 'igla_save_v3';

function freshState() {
  const upgrades = {};
  for (const k of Object.keys(UPGRADES)) upgrades[k] = 0;
  return {
    v: GAME_VERSION,
    money: 150,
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
    stats: { straws: 0, needles: 0, stacks: 0, earned: 0, melted: 0 },
    stack: null,
    settings: { sound: true, vibro: true, quality: 'high' },
    admin: { showNeedles: false, timeScale: 1, fps: false },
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
    for (const k of ['upgrades', 'owned', 'stats', 'settings', 'admin']) state[k] = Object.assign(base[k], data[k] || {});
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

export const up = key => UPGRADES[key].value(state.upgrades[key] || 0);

// Сила иглы для автоматического сравнения
export function needleScore(n) {
  return (n.r + 1) * 100 + n.q;
}

export function incomeMult() { return 1 + state.meltBonus; }
export function strawValue() { return up('hayPrice') * incomeMult(); }
export function meltBonusOf(n) { return RARITIES[n.r].melt * (0.5 + n.q / 100); }
export function meltValueOf(n) { return Math.round(RARITIES[n.r].value * (0.5 + n.q / 100)); }
