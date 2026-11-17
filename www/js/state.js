// Состояние игрока + сохранение в localStorage.
import { GAME_VERSION, UPGRADES, RARITIES } from './config.js';

const SAVE_KEY = 'igla_save_v1';

function freshState() {
  const upgrades = {};
  for (const k of Object.keys(UPGRADES)) upgrades[k] = 0;
  return {
    v: GAME_VERSION,
    money: 0,
    basket: 0,            // сена в корзине
    tool: 'hand',
    owned: { hand: true }, // купленные инструменты/устройства
    upgrades,
    needles: [],          // коллекция: {id, r, q, t}
    equipped: null,       // id лучшей иглы (выбирается автоматически)
    nextNeedleId: 1,
    machineHay: 0,
    stats: { hay: 0, needles: 0, stacks: 0, earned: 0 },
    stack: null,          // сохранённый стог
    settings: { sound: true, vibro: true },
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
    state.upgrades = Object.assign(base.upgrades, data.upgrades || {});
    state.owned = Object.assign(base.owned, data.owned || {});
    state.stats = Object.assign(base.stats, data.stats || {});
    state.settings = Object.assign(base.settings, data.settings || {});
    state.admin = Object.assign(base.admin, data.admin || {});
    return true;
  } catch (e) {
    console.warn('load failed', e);
    return false;
  }
}

export function saveState(stackSnapshot) {
  try {
    if (stackSnapshot) state.stack = stackSnapshot;
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
  } catch (e) { /* хранилище недоступно — играем без сохранения */ }
}

export function resetState() {
  try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
  const base = freshState();
  for (const k of Object.keys(state)) delete state[k];
  Object.assign(state, base);
}

export const up = key => UPGRADES[key].value(state.upgrades[key] || 0);

// Сила иглы для автоматического сравнения: бонус редкости * качество
export function needleScore(n) {
  return RARITIES[n.r].bonus * (0.5 + n.q / 200);
}

export function bestNeedle() {
  let best = null, bs = -1;
  for (const n of state.needles) {
    const s = needleScore(n);
    if (s > bs) { bs = s; best = n; }
  }
  return best;
}

export function incomeMult() {
  const b = state.needles.find(n => n.id === state.equipped);
  return 1 + (b ? needleScore(b) : 0);
}

export function hayValue() {
  return up('hayPrice') * incomeMult();
}
