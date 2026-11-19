// Задания дня, серия входов и достижения.
import { QUEST_TYPES, ACHIEVEMENTS } from './config.js';
import { state } from './state.js';

const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const yesterday = () => { const d = new Date(Date.now() - 864e5); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };

export class Quests {
  constructor() {
    this.onToast = null;   // (html, kind) => {}
  }

  // новый день: 3 задания + бонус за серию входов. Возвращает {bonus, streak} при первом входе за день
  checkDay() {
    let result = null;
    const t = today();
    if (!state.quests || state.quests.date !== t) {
      const lvl = state.stackLevel;
      const pool = QUEST_TYPES.filter(q => !q.req || q.req(state)).sort(() => Math.random() - 0.5).slice(0, 3);
      state.quests = {
        date: t,
        list: pool.map(q => {
          const target = Math.max(1, Math.round(q.base + q.step * (lvl - 1)));
          return { type: q.type, target, progress: 0, reward: Math.round((250 + 120 * lvl) * (1 + Math.random() * 0.5)), ash: Math.random() < 0.4 ? 1 : 0, claimed: false };
        }),
      };
    }
    if (!state.streak || state.streak.last !== t) {
      const cont = state.streak && state.streak.last === yesterday();
      const count = cont ? state.streak.count + 1 : 1;
      state.streak = { last: t, count };
      const bonus = 150 * Math.min(count, 7) * Math.max(1, state.stackLevel);
      state.money += bonus;
      result = { bonus, streak: count };
    }
    return result;
  }

  text(q) { return QUEST_TYPES.find(t => t.type === q.type).text(q.target); }

  // событие в игре → прогресс заданий
  track(type, amount = 1) {
    if (!state.quests) return;
    for (const q of state.quests.list) {
      if (q.type !== type || q.claimed || q.progress >= q.target) continue;
      q.progress = Math.min(q.target, q.progress + amount);
      if (q.progress >= q.target) this.onToast && this.onToast(`📋 Задание выполнено: <b>${this.text(q)}</b><br><small>Забери награду в «Задания»</small>`, 'good');
    }
  }

  claim(i) {
    const q = state.quests && state.quests.list[i];
    if (!q || q.claimed || q.progress < q.target) return false;
    q.claimed = true;
    state.money += q.reward;
    state.ash += q.ash;
    state.stats.quests = (state.stats.quests || 0) + 1;
    return q;
  }

  readyCount() {
    let n = 0;
    if (state.quests) for (const q of state.quests.list) if (!q.claimed && q.progress >= q.target) n++;
    return n;
  }

  // проверить достижения; новые — награждаются пеплом
  checkAchievements() {
    for (const a of ACHIEVEMENTS) {
      if (state.achievements[a.id]) continue;
      if (a.check(state)) {
        state.achievements[a.id] = true;
        state.ash += a.ash;
        this.onToast && this.onToast(`🏆 Достижение: <b>${a.icon} ${a.name}</b><br><small>+${a.ash} пепла 🔥</small>`, 'good');
      }
    }
  }
}
