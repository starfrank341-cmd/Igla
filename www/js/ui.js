import { festivals } from './seasonal.js';
import { syncMusic } from './audio.js';
// HTML-интерфейс поверх 3D: HUD, инструменты, стройка, магазин, иглы, админ-меню.
import { TRAITS, SEASONS, RARITIES, TOOLS, TOOL_ORDER, BUILDINGS, BUILD_ORDER, UPGRADES, upgradeCost, COOLDOWNS, MACHINE_NAME, STACK, CROPS, CROP_ORDER } from './config.js';
import { state, up, needleScore, incomeMult, meltBonusOf, meltValueOf, perk, runtime } from './state.js';
import { PERKS, ACHIEVEMENTS, FINDS } from './config.js';
import { QUALITY } from './world.js';
import { ITEM_ORDER, itemInfo } from './processing.js';

const $ = id => document.getElementById(id);

export function fmt(n) {
  n = Math.floor(n);
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

export function fmtTime(sec) {
  sec = Math.ceil(sec);
  if (sec < 60) return `${sec} с`;
  if (sec < 3600) return `${Math.floor(sec / 60)} мин${sec % 60 ? ' ' + (sec % 60) + ' с' : ''}`;
  return `${Math.floor(sec / 3600)} ч ${Math.floor(sec % 3600 / 60)} мин`;
}

export class UI {
  constructor(game) {
    this.game = game;
    this.panel = null;
    this.shopTab = 'tools';
    this.last = {};
    this.toastsEl = $('toasts');
    this.floatPool = [];

    $('btnBuild').onclick = () => this.open('build');
    $('btnShop').onclick = () => this.open('shop');
    $('btnCol').onclick = () => this.open('needles');
    $('btnQuests').onclick = () => this.open('quests');
    $('btnAdmin').onclick = () => this.open('admin');
    $('btnSettings').onclick = () => this.open('settings');
    if (window.GAME_FLAVOR === 'store') $('btnAdmin').remove();
    $('btnJump').addEventListener('pointerdown', e => { e.preventDefault(); game.player.jump(); });
    // спринт — переключатель (палец занят джойстиком, держать неудобно)
    $('btnSprint').addEventListener('pointerdown', e => { e.preventDefault(); game.toggleSprint(); });
    $('panelClose').onclick = () => this.close();
    $('panelBg').onclick = () => this.close();
    $('scanAlert').onclick = () => game.goToGroundNeedle();
    $('hint').onclick = () => game.hintAction();
    $('bRot').onclick = () => game.buildRotate();
    $('bOk').onclick = () => game.buildConfirm();
    $('bCancel').onclick = () => game.buildCancel();
    $('panelBody').addEventListener('click', e => this.onPanelClick(e));
    $('panelBody').addEventListener('change', e => this.onPanelChange(e));
    // ползунок чувствительности — применяется сразу, пока его двигают
    $('panelBody').addEventListener('input', e => {
      if (e.target.dataset.set === 'musicVolume') {
        state.settings.musicVolume = +e.target.value;
        $('musicVal').textContent = e.target.value + '%';
        syncMusic();
        return;
      }
      if (e.target.dataset.set !== 'sens') return;
      state.settings.sens = +e.target.value; this.game.applySens();
      const v = $('sensVal'); if (v) v.textContent = (+e.target.value).toFixed(1);
    });
    this.buildTools();
  }

  buildTools() {
    const el = $('tools');
    el.innerHTML = '';
    this.toolBtns = {};
    for (const id of TOOL_ORDER) {
      const t = TOOLS[id];
      const b = document.createElement('button');
      b.className = 'tool' + (id === 'lighter' ? ' lighter' : '');
      b.innerHTML = `<span class="ti">${t.icon}</span><span class="tn">${t.name}</span><span class="cd"></span>` +
        (t.price ? `<span class="price">🔒 $${fmt(t.price)}</span>` : '');
      b.onclick = () => this.game.toolPressed(id);
      el.appendChild(b);
      this.toolBtns[id] = b;
    }
  }

  refreshTools(now) {
    for (const id of TOOL_ORDER) {
      const b = this.toolBtns[id];
      if (id === 'lighter') { b.classList.toggle('hidden', !state.hasLighter); }
      const owned = id === 'lighter' ? state.hasLighter : !!state.owned[id];
      b.classList.toggle('locked', !owned);
      b.classList.toggle('active', state.tool === id);
      const left = Math.max(0, (this.game.cooldowns[id] || 0) - now);
      const txt = left > 0 ? Math.ceil(left) + 'с' : '';
      const cd = b.querySelector('.cd');
      if (cd.textContent !== txt) cd.textContent = txt;
      b.classList.toggle('cooling', left > 0);
    }
  }

  setText(id, v) { if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; } }

  refreshHud(now) {
    const g = this.game;
    this.setText('money', '$' + fmt(state.money));
    const cap = up('basket');
    this.setText('basket', `${state.basket}/${cap}`);
    $('basketPill').classList.toggle('full', state.basket >= cap);
    const found = state.stackNeedles - g.needles.hiddenCount();
    this.setText('needleFound', `${found}/${state.stackNeedles}`);
    this.setText('carried', String(state.carried.length));
    $('carriedPill').classList.toggle('hidden', !state.carried.length);
    const inv = k => (CROPS[k] ? state.crops[k] : state.goods && state.goods[k]) || 0;
    const crops = ITEM_ORDER.filter(k => inv(k) > 0).map(k => `${itemInfo(k).icon}${inv(k)}`).join(' ');
    this.setText('crops', crops);
    $('cropsPill').classList.toggle('hidden', !crops);
    const totalStraws = g.stack.total * STACK.straws;
    const pct = totalStraws ? (g.stack.strawsLeft / totalStraws) * 100 : 0;
    this.setText('stackPct', (pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)) + '%');
    this.setText('multVal', `x${incomeMult().toFixed(2)}`);
    const mod = g.stackMod();
    this.setText('lvl', `${SEASONS[state.season]} · Стог №${state.stackLevel}${mod.name ? ' · ' + mod.name : ''}`);
    this.setText('clock', runtime.rain > 0.5 ? g.world.clockText().replace(/^\S+/, '🌧️') : g.world.clockText());
    // таймеры событий
    const evs = [];
    const f = state.festival;
    if (f && !f.rest && f.season === state.season) {
      const d = festivals[f.season];
      evs.push(`<span class="ev luck">${d.title} · ${g.events.fmtLeft(f.left)}<br>${d.task} · ${f.progress}/${d.goal}<br>🎁 ${d.prize}</span>`);
    }
    if (state.goldHay > 0) evs.push(`<span class="ev gold">✨ Золотое сено · ${state.goldHay}</span>`);
    if (state.rush > 0) evs.push(`<span class="ev gold">🎁 Хват ×2 · ${g.events.fmtLeft(state.rush)}</span>`);
    if (state.wetness > 0.01) evs.push(`<span class="ev">💧 Влажность · ${Math.round(state.wetness*100)}%</span>`);
    if (g.events.goldenActive) evs.push(`<span class="ev gold">✨ Золотой час · ${g.events.fmtLeft(g.events.goldenLeft)}</span>`);
    if (g.events.merchantHere) evs.push(`<span class="ev merch">🛒 Торговец · ${g.events.fmtLeft(g.events.merchantLeft)}</span>`);
    if (runtime.luckBuff > 0) evs.push(`<span class="ev luck">🍀 Удача · ${g.events.fmtLeft(runtime.luckBuff)}</span>`);
    const evh = evs.join('');
    if (this.last.ev !== evh) { this.last.ev = evh; $('events').innerHTML = evh; }
    // значок готовых наград на кнопке «Задания»
    const ready = g.quests.readyCount();
    this.setText('qBadge', ready ? String(ready) : '');
    $('qBadge').classList.toggle('hidden', !ready);

    const ground = g.needles.list.filter(n => n.state === 'ground').length;
    const showScan = g.hasBuilding('scanner') && ground > 0;
    $('scanAlert').classList.toggle('hidden', !showScan);
    if (showScan) this.setText('scanAlert', `🛰️ Сканер: на сене лежит игл — ${ground}. Идти к игле`);

    const hint = g.currentHint();
    $('hint').classList.toggle('hidden', !hint);
    if (hint) this.setText('hint', hint);

    $('fps').classList.toggle('hidden', !(state.admin.fps || state.settings.fps));
    $('buildBar').classList.toggle('hidden', !g.build);
    if (g.build) {
      const def = g.build.type === 'demolish' ? { name: 'Снос', icon: '🧨' } : BUILDINGS[g.build.type];
      const area = g.bedArea();
      this.setText('bName', area ? `🌱 Участок ${area.w}×${area.d}: ${area.cells.length} шт · $${fmt(area.price)}`
        : g.build.type === 'bed' ? `${def.icon} Грядки · $${fmt(g.buildPrice('bed'))} — нажми на первый угол участка`
        : `${def.icon} ${def.name}` + (g.build.type === 'demolish' ? ' — нажми на постройку' : ` · $${fmt(g.buildPrice(g.build.type))}`));
      $('bRot').classList.toggle('hidden', !(BUILDINGS[g.build.type] && BUILDINGS[g.build.type].rotate));
      $('bOk').classList.toggle('hidden', g.build.type === 'demolish');
    }
    $('btnSprint').classList.toggle('on', !!g.sprint);
    this.refreshTools(now);

    // автообновление открытой панели (цены/доступность) — по реальному времени, не игровому,
    // и не трогаем панель, пока пользователь работает со списком/полем (иначе список закрывается)
    const real = performance.now() / 1000;
    const busy = document.activeElement && $('panelBody').contains(document.activeElement) && /SELECT|INPUT/.test(document.activeElement.tagName);
    if (this.panel && this.panel !== 'admin' && !busy && real - (this.lastPanelRefresh || 0) > 0.8 && this.last.panelMoney !== Math.floor(state.money)) {
      this.lastPanelRefresh = real;
      this.render();
    }
  }

  // подсказка-обучалка: показывается один раз за всю игру; true — если показана сейчас
  tip(key, text, kind = 'info') {
    if (!state.seenTips) state.seenTips = {};
    if (state.seenTips[key]) return false;
    state.seenTips[key] = 1;
    this.toast(text, kind);
    return true;
  }

  toast(text, kind = 'info', color) {
    const first = this.toastsEl.firstChild;
    if (first && first.dataset.t === text && !first.classList.contains('out')) return;
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    if (color) el.style.setProperty('--needle-c', color);
    el.innerHTML = text;
    el.dataset.t = text;
    this.toastsEl.prepend(el);
    while (this.toastsEl.children.length > 2) this.toastsEl.lastChild.remove();
    const life = 2200 + Math.min(2200, text.replace(/<[^>]+>/g, '').length * 28);   // длинное — дольше
    setTimeout(() => el.classList.add('out'), life);
    setTimeout(() => el.remove(), life + 450);
  }

  float(text, sx, sy, color = '#ffe14d') {
    let el = this.floatPool.pop();
    if (!el) { el = document.createElement('div'); el.className = 'float'; }
    el.textContent = text;
    el.style.color = color;
    el.style.left = sx + 'px';
    el.style.top = sy + 'px';
    el.classList.remove('go');
    $('floats').appendChild(el);
    void el.offsetWidth;
    el.classList.add('go');
    setTimeout(() => { el.remove(); this.floatPool.push(el); }, 1000);
  }

  detector(on, strength, dist, range) {
    const el = $('detMeter');
    el.classList.toggle('hidden', !on);
    if (!on) return;
    const pct = Math.round(strength * 100);
    $('detFill').style.width = pct + '%';
    $('detFill').style.background = `hsl(${(1 - strength) * 220}, 90%, 55%)`;
    this.setText('detText', strength <= 0 ? `📡 Нет сигнала (дальность ${range.toFixed(1)} м)` : `📡 Сигнал ${pct}% — игла в ~${dist.toFixed(1)} м`);
  }

  // ---------- панели ----------
  open(name) {
    this.panel = name;
    $('panel').classList.remove('hidden');
    $('panelBg').classList.remove('hidden');
    this.render();
  }

  close() {
    this.panel = null;
    $('panel').classList.add('hidden');
    $('panelBg').classList.add('hidden');
  }

  render() {
    this.last.panelMoney = Math.floor(state.money);
    const body = $('panelBody');
    const scroll = body.scrollTop;
    const titles = { build: '🏗️ Стройка', shop: '🛒 Магазин', needles: '🪡 Иглы и альбом', admin: '🛠️ Админ-меню', quests: '📋 Задания и достижения', merchant: '🛒 Торговец', settings: '⚙️ Настройки', seeds: '🌱 Посадка' };
    $('panelTitle').textContent = titles[this.panel] || '';
    body.innerHTML = this[this.panel + 'Html']();
    body.scrollTop = scroll;
  }

  card({ icon, name, desc, info, btn, action, disabled, cls = '' }) {
    return `<div class="card ${cls}">
      <div class="ci">${icon}</div>
      <div class="cb"><div class="cn">${name}</div><div class="cd2">${desc || ''}</div>${info ? `<div class="cinfo">${info}</div>` : ''}</div>
      ${btn ? `<button class="buy" data-act="${action}" ${disabled ? 'disabled' : ''}>${btn}</button>` : ''}
    </div>`;
  }

  buildHtml() {
    const g = this.game;
    let h = `<div class="bal">Баланс: <b>$${fmt(state.money)}</b>. Выбери постройку, потом нажимай на землю, чтобы поставить её.</div>`;
    for (const t of BUILD_ORDER) {
      const d = BUILDINGS[t];
      const price = g.buildPrice(t);
      const count = g.buildings.list.filter(b => b.type === t).length;
      const maxed = d.max && count >= d.max;
      h += this.card({
        icon: d.icon, name: `${d.name} <span class="lvl">${count ? `есть: ${count}` : ''}</span>`, desc: d.desc,
        btn: maxed ? 'Есть' : `$${fmt(price)}`, action: `build:${t}`, disabled: maxed || state.money < price,
      });
    }
    h += this.card({ icon: '🧨', name: 'Снос', desc: 'Убрать постройку. Возвращается половина цены.', btn: 'Выбрать', action: 'build:demolish' });
    return h;
  }

  shopHtml() {
    const tabs = [['tools', 'Инструменты'], ['upgrades', 'Улучшения'], ['perks', '🔥 Пепел']];
    let h = `<div class="tabs">${tabs.map(([k, n]) => `<button class="tab ${this.shopTab === k ? 'on' : ''}" data-act="tab:${k}">${n}</button>`).join('')}</div>`;
    h += `<div class="bal">Баланс: <b>$${fmt(state.money)}</b> · Доход x${incomeMult().toFixed(2)}</div>`;
    if (this.shopTab === 'perks') {
      h += `<div class="best-card">🔥 Пепел: <b>${state.ash}</b><br><small>Пепел даётся за сожжённые стоги, задания и достижения. Бонусы постоянные.</small></div>`;
      for (const [k, p] of Object.entries(PERKS)) {
        const l = perk(k), max = l >= p.max, cost = p.cost(l);
        h += this.card({ icon: p.icon, name: `${p.name} <span class="lvl">ур. ${l}/${Number.isFinite(p.max) ? p.max : '∞'}</span>`, desc: p.desc, btn: max ? 'МАКС' : `🔥 ${cost}`, action: `perk:${k}`, disabled: max || state.ash < cost });
      }
    } else if (this.shopTab === 'tools') {
      for (const id of TOOL_ORDER) {
        const t = TOOLS[id];
        if (!t.price) continue;
        const owned = state.owned[id];
        h += this.card({
          icon: t.icon, name: t.name, desc: t.desc + (COOLDOWNS[id] ? ` Перезарядка ${COOLDOWNS[id]} с.` : ''),
          btn: owned ? 'Куплено' : `$${fmt(t.price)}`, action: `buy:${id}`, disabled: owned || state.money < t.price, cls: owned ? 'owned' : '',
        });
      }
    } else {
      for (const [key, u] of Object.entries(UPGRADES)) {
        const lvl = state.upgrades[key];
        const locked = u.req && !this.game.hasReq(u.req);
        const max = lvl >= u.max;
        const cost = upgradeCost(key, lvl);
        const next = max ? '' : ` → <b>${u.fmt(u.value(lvl + 1))}</b>`;
        h += this.card({
          icon: u.icon, name: `${u.name} <span class="lvl">ур. ${lvl}/${u.max}</span>`,
          desc: (u.desc || '') + (locked ? ` <i>Нужно: ${(TOOLS[u.req] || BUILDINGS[u.req]).name}</i>` : ''),
          info: `${u.fmt(u.value(lvl))}${next}`,
          btn: max ? 'МАКС' : `$${fmt(cost)}`, action: `up:${key}`, disabled: locked || max || state.money < cost,
        });
      }
    }
    return h;
  }

  settingsHtml() {
    const q = state.settings;
    return `<div class="set-list">
      <div class="set-row"><span>🔊 Звук</span><label class="sw"><input type="checkbox" data-set="sound" ${q.sound ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>🎵 Музыка</span><span class="sens"><input aria-label="Громкость музыки" type="range" data-set="musicVolume" min="0" max="100" step="5" value="${q.musicVolume}"> <b id="musicVal">${q.musicVolume}%</b></span></div>
      <div class="set-row"><span>📳 Вибрация</span><label class="sw"><input type="checkbox" data-set="vibro" ${q.vibro ? 'checked' : ''}><i></i></label></div>
      <div class="set-row"><span>🖐️ Чувствительность обзора</span><span class="sens"><input type="range" data-set="sens" min="0.3" max="2.5" step="0.1" value="${q.sens || 1}"> <b id="sensVal">${(+q.sens || 1).toFixed(1)}</b></span></div>
      <div class="set-row"><span>🎨 Графика</span><select data-set="quality">${Object.entries(QUALITY).map(([k, v]) => `<option value="${k}" ${q.quality === k ? 'selected' : ''}>${v.name}</option>`).join('')}</select></div>
      <div class="set-row"><span>🎞️ Кадры в секунду</span><select data-set="fpsCap"><option value="0" ${!+q.fpsCap ? 'selected' : ''}>до 60</option><option value="30" ${+q.fpsCap === 30 ? 'selected' : ''}>30 (ровнее)</option></select></div>
      <div class="set-row"><span>📈 Показывать FPS</span><label class="sw"><input type="checkbox" data-set="fps" ${q.fps ? 'checked' : ''}><i></i></label></div>
    </div>
    <p class="cd2">Графика: «Высокая» — максимум травы и деталей сена, чёткая картинка. «Средняя» — почти так же красиво, но легче для телефона. «Низкая» — для слабых телефонов. «Кадры: 30» — плавнее на слабых телефонах (без рывков), меньше греется и тратит батарею. Сглаживание меняется после перезапуска.</p>
    <p class="cd2">🔒 Игра не собирает и никуда не отправляет данные: прогресс хранится только на этом устройстве. Работает без интернета.</p>
    <p class="cd2">Версия игры: ${window.GAME_BUILD || 'dev'}</p>`;
  }

  // выбор семян для пустой грядки
  seedsHtml() {
    const f = this.game.buildings.farm;
    const b = this.seedBed;
    const empty = f.beds.filter(x => !x.crop);
    let h = `<div class="bal">Баланс: <b>$${fmt(state.money)}</b> · пустых грядок: <b>${empty.length}</b>. Политые растут в 1.7 раза быстрее, дождь поливает сам.</div>`;
    const harvested = state.stats.harvests || 0;
    for (const c of CROP_ORDER) {
      const d = CROPS[c];
      const locked = harvested < d.unlock;
      const all = d.seed * empty.length;
      const sale = Math.round(d.yield * d.price * incomeMult());
      h += `<div class="card ${locked ? 'locked' : ''}">
        <div class="ci">${d.icon}</div>
        <div class="cb"><div class="cn">${d.name}</div>
          <div class="cd2">${locked ? `🔒 Откроется после ${d.unlock} урожаев (собрано ${harvested})` : `Растёт ${fmtTime(d.time)} · урожай ${d.yield} шт ≈ $${fmt(sale)} · семена $${d.seed}`}</div></div>
        <div class="btns">
          <button class="buy" data-act="plant:${c}" ${locked || !b || b.crop || state.money < d.seed ? 'disabled' : ''}>Сюда · $${d.seed}</button>
          ${empty.length > 1 ? `<button class="buy alt" data-act="plantall:${c}" ${locked || state.money < d.seed ? 'disabled' : ''}>На все ${empty.length} · $${fmt(all)}</button>` : ''}
        </div>
      </div>`;
    }
    return h;
  }

  questsHtml() {
    const g = this.game;
    const st = state.streak || { count: 1 };
    let h = `<div class="best-card streak"><div class="big">${st.count}<small> дн.</small></div><div><b>${st.count === 1 ? 'Первый день' : `${st.count} дня подряд`}</b><br><small>Заходи каждый день — бонус за вход растёт до 7 дней. Пепел: 🔥 <b>${state.ash}</b></small></div></div>`;
    h += `<div class="album-title">Задания на сегодня</div>`;
    (state.quests ? state.quests.list : []).forEach((q, i) => {
      const done = q.progress >= q.target;
      h += `<div class="card quest ${q.claimed ? 'owned' : ''}">
        <div class="ci">${q.claimed ? '✅' : done ? '🎁' : '📋'}</div>
        <div class="cb"><div class="cn">${g.quests.text(q)}</div>
          <div class="prog"><div style="width:${(q.progress / q.target) * 100}%"></div></div>
          <div class="cd2">${q.progress} / ${q.target} · награда $${fmt(q.reward)}${q.ash ? ' + 🔥' + q.ash : ''}</div></div>
        <button class="buy" data-act="claim:${i}" ${!done || q.claimed ? 'disabled' : ''}>${q.claimed ? 'Готово' : 'Забрать'}</button>
      </div>`;
    });
    h += `<div class="album-title">Достижения <small>${Object.keys(state.achievements).length}/${ACHIEVEMENTS.length}</small></div><div class="achs">`;
    for (const a of ACHIEVEMENTS) {
      const on = state.achievements[a.id];
      h += `<div class="ach ${on ? 'on' : ''}"><span>${on ? a.icon : '🔒'}</span><b>${a.name}</b><small>🔥${a.ash}</small></div>`;
    }
    h += `</div><p class="cd2">Находки в стоге: ${FINDS.map(f => f.icon + ' ' + f.name).join(', ')}. Они подбираются сами, если подойти близко.</p>`;
    return h;
  }

  merchantHtml() {
    const ev = this.game.events;
    if (!ev.merchantHere) return '<p class="empty">Торговец уехал. Он вернётся позже!</p>';
    let h = `<div class="best-card">🧔 «Здравствуй, фермер! Выбирай — продам что-то одно.»<br><small>Уедет через ${ev.fmtLeft(ev.merchantLeft)}. Баланс: $${fmt(state.money)}</small></div>`;
    // заказ: что привезти, сколько есть при себе, награда
    if (ev.order) {
      const o = ev.order;
      const inv = k => (CROPS[k] ? state.crops[k] : state.goods && state.goods[k]) || 0;
      const ok = o.items.every(([k, n]) => inv(k) >= n);
      const list = o.items.map(([k, n]) => `<span class="ord ${inv(k) >= n ? 'ok' : ''}">${itemInfo(k).icon} ${Math.min(inv(k), n)}/${n}</span>`).join(' ');
      h += this.card({ icon: '📜', name: `Заказ ${o.done ? '— выполнен' : ''}`, desc: `Привези: ${list}`, info: `Награда: $${fmt(o.reward)}${o.ash ? ` + 🔥${o.ash}` : ''}`,
        btn: o.done ? 'Готово' : 'Отдать', action: 'order', disabled: o.done || !ok, cls: o.done ? 'owned' : '' });
    }
    (ev.offers || []).forEach((o, i) => {
      h += this.card({ icon: o.icon, name: o.title, desc: o.desc, btn: ev.bought ? 'Продано' : `$${fmt(o.price)}`, action: `offer:${i}`, disabled: ev.bought || state.money < o.price });
    });
    return h;
  }

  needlesHtml() {
    const g = this.game;
    const list = state.carried.slice().sort((a, b) => needleScore(b) - needleScore(a));
    const found = state.stackNeedles - g.needles.hiddenCount();
    let h = `<div class="best-card">
      <div><b>Стог №${state.stackLevel}</b>: найдено игл ${found} из ${state.stackNeedles}, переплавлено ${state.meltedThisStack} из ${state.stackNeedles}</div>
      <div class="prog"><div style="width:${(state.meltedThisStack / Math.max(1, state.stackNeedles)) * 100}%"></div></div>
      <div>${state.hasLighter ? '🔥 Зажигалка готова! Подожги стог.' : 'Переплавь в котле ВСЕ иглы стога — получишь зажигалку и сможешь сжечь стог.'}</div>
      <div>🚚 ${g.stack.fire ? 'Во время пожара поставки остановлены' : g.delivery.job ? 'Идёт разгрузка.' : g.delivery.left ?
        'До поставки собери ещё ' + g.delivery.left.toLocaleString('ru-RU') + ' соломинок. Сеноеды тоже помогают.' :
        'Грузовик уже в пути!'} Когда останется меньше 50%, грузовик пополнит стог до 100%. Иглы останутся внутри.</div>
      <div>Постоянный бонус от переплавки: <b>+${Math.round(state.meltBonus * 100)}%</b> к доходу</div>
      ${state.bestEver ? `<div>Лучшая найденная: <b style="color:${RARITIES[state.bestEver.r].color}">${RARITIES[state.bestEver.r].name} ${state.bestEver.q}%</b></div>` : ''}
    </div>`;
    h += '<p class="cd2">Свойства игл складываются и действуют до передачи в котёл. После переплавки остаётся постоянный бонус к доходу.</p>';
    // альбом: все редкости, неоткрытые — силуэтом
    h += `<div class="album-title">📖 Альбом игл <small>${Object.keys(state.album).length}/6</small></div><div class="album">` + RARITIES.map(r => {
      const a = state.album[r.id];
      return a ? `<div class="alb on" style="--c:${r.color}"><div class="an">🪡</div><b style="color:${r.color}">${r.name}</b><small>найдено ${a.count} · лучшая ${a.best}%</small></div>`
        : `<div class="alb"><div class="an">❔</div><b>???</b><small>ещё не найдена</small></div>`;
    }).join('') + `</div>`;
    if (!list.length) h += `<p class="empty">В инвентаре нет игл. Найди их в стоге!</p>`;
    else h += `<p class="cd2">При себе (лучшие сверху — сравниваются автоматически). Отнеси в котёл 🫕:</p>`;
    list.forEach((n, i) => {
      const r = RARITIES[n.r];
      h += `<div class="nrow ${i === 0 ? 'isbest' : ''}">
        <span class="ndot" style="background:${r.color}"></span>
        <span class="nname" style="color:${r.color}">${r.name}</span>
        <span class="nq">${n.q}%</span>
        <span class="nb">${i === 0 ? '★ лучшая' : ''}</span>
        <span class="nv">+$${fmt(meltValueOf(n))} · +${(meltBonusOf(n) * 100).toFixed(1)}%</span>
      </div>${n.trait ? `<div class="cd2">✨ ${TRAITS[n.trait].name} · ${TRAITS[n.trait].desc}</div>` : ''}`;
    });
    return h;
  }

  adminHtml() {
    const a = state.admin;
    const g = this.game;
    const hidden = g.needles.list.filter(n => n.state === 'hidden');
    return `
      <p class="warn">Временное меню для тестирования.</p>
      <div class="grid2">
        <button data-act="adm:money1k">+ $1 000</button>
        <button data-act="adm:money100k">+ $100 000</button>
        <button data-act="adm:money10m">+ $10 000 000</button>
        <button data-act="adm:basket">Заполнить корзину</button>
        <button data-act="adm:unlock">Все инструменты</button>
        <button data-act="adm:maxup">Макс. улучшения</button>
        <button data-act="adm:reveal">Выбросить все иглы</button>
        <button data-act="adm:collect">Собрать все иглы</button>
        <button data-act="adm:meltall">Переплавить всё</button>
        <button data-act="adm:lighter">Дать зажигалку</button>
        <button data-act="adm:burn">Сжечь стог</button>
        <button data-act="adm:newstack">Новый стог</button>
        <button data-act="adm:tpTop">Телепорт на стог</button>
        <button data-act="adm:tpHome">Телепорт к котлу</button>
        <button data-act="adm:tpNeedle">Телепорт к игле</button>
        <button data-act="adm:cd">Сбросить перезарядки</button>
        <button data-act="adm:golden">✨ Золотой час</button>
        <button data-act="adm:merchant">🛒 Торговец</button>
        <button data-act="adm:ripe">🌾 Урожай созрел</button>
        <button data-act="adm:animals">🐄 Накормить животных</button>
        <button data-act="adm:goods">📦 +30 всех товаров</button>
        <button data-act="adm:unlockCrops">🌻 Все семена</button>
        <button data-act="adm:rain">🌧️ Погода дальше</button>
        <button data-act="adm:crow">🐦 Ворона</button>
        <button data-act="adm:ash">+10 пепла</button>
        <button data-act="adm:newday">📅 Новый день</button>
      </div>
      <label class="row"><input type="checkbox" data-set="adm:showNeedles" ${a.showNeedles ? 'checked' : ''}> Видеть иглы сквозь сено</label>
      <label class="row"><input type="checkbox" data-set="adm:showChests" ${a.showChests ? 'checked' : ''}> 🎁 Сундуки сквозь сено</label>
      <label class="row"><input type="checkbox" data-set="adm:showFinds" ${a.showFinds ? 'checked' : ''}> Остальные находки 🪙 🥚 🧲 🗝️ 💍</label>
      <label class="row"><input type="checkbox" data-set="adm:showGold" ${a.showGold ? 'checked' : ''}> Золотое сено ×10 (до 12 ближайших меток)</label>
      <div class="row">Время года
        ${SEASONS.map((name, i) => `<button class="chip ${state.season === i ? 'on' : ''}" data-act="adm:season:${i}">${name}</button>`).join('')}
      </div>
      <label class="row"><input type="checkbox" data-set="adm:lockSeason" ${a.lockSeason ? 'checked' : ''}> Закрепить сезон</label>
      <label class="row"><input type="checkbox" data-set="adm:fps" ${a.fps ? 'checked' : ''}> Показывать FPS</label>
      <div class="row">Время суток:
        <button class="chip" data-act="adm:time:0.27">🌅 Утро</button>
        <button class="chip" data-act="adm:time:0.5">☀️ День</button>
        <button class="chip" data-act="adm:time:0.74">🌇 Вечер</button>
        <button class="chip" data-act="adm:time:0.95">🌙 Ночь</button>
      </div>
      <div class="row">Скорость суток:
        ${[1, 10, 50].map(v => `<button class="chip ${(a.daySpeed || 1) == v ? 'on' : ''}" data-act="adm:daySpeed:${v}">x${v}</button>`).join('')}
      </div>
      <label class="row">Скорость игры:
        <select data-set="adm:timeScale">${[1, 2, 3, 5].map(v => `<option value="${v}" ${a.timeScale == v ? 'selected' : ''}>x${v}</option>`).join('')}</select>
      </label>
      <div class="row">Спрятать в стог (случайно):
        ${RARITIES.map(r => `<button class="chip" style="border-color:${r.color};color:${r.color}" data-act="adm:hide:${r.id}">${r.name}</button>`).join('')}
      </div>
      <div class="row">Спрятать под прицел:
        ${RARITIES.map(r => `<button class="chip" style="border-color:${r.color};color:${r.color}" data-act="adm:hideAim:${r.id}">${r.name}</button>`).join('')}
      </div>
      <div class="row">Дать в инвентарь:
        ${RARITIES.map(r => `<button class="chip" style="border-color:${r.color};color:${r.color}" data-act="adm:give:${r.id}">${r.name}</button>`).join('')}
      </div>
      <div class="adm-list"><b>Спрятанные иглы (${hidden.length}):</b>
        ${hidden.map(n => `<div style="color:${RARITIES[n.r].color}">● ${RARITIES[n.r].name} ${n.q}% — x ${n.pos.x.toFixed(1)}, высота ${n.pos.y.toFixed(1)}, z ${n.pos.z.toFixed(1)}</div>`).join('') || '—'}
      </div>
      <div class="adm-list">Пучков всего ${g.stack.total}, осталось ${g.stack.remaining}, рисуется ${g.stack.visCount}.<br>
      Соломы продано ${fmt(state.stats.straws)}, игл найдено ${state.stats.needles}, переплавлено ${state.stats.melted}, стогов сожжено ${state.stats.stacks}, заработано $${fmt(state.stats.earned)}<br>
      Сеноедов: ${g.buildings.docks.length}. Качество графики: ${g.pixelRatio.toFixed(2)}</div>
      <button class="wide danger" data-act="adm:reset">Сбросить весь прогресс</button>
    `;
  }

  onPanelClick(e) {
    const b = e.target.closest('[data-act]');
    if (!b || b.disabled) return;
    const [cmd, arg, arg2] = b.dataset.act.split(':');
    const g = this.game;
    if (cmd === 'tab') this.shopTab = arg;
    else if (cmd === 'buy') g.buy(arg);
    else if (cmd === 'up') g.upgrade(arg);
    else if (cmd === 'build') { g.buildStart(arg); this.close(); return; }
    else if (cmd === 'perk') g.buyPerk(arg);
    else if (cmd === 'claim') g.claimQuest(+arg);
    else if (cmd === 'offer') g.buyOffer(+arg);
    else if (cmd === 'order') g.fulfillOrder();
    else if (cmd === 'plant') { if (g.plant(this.seedBed, arg)) { this.close(); return; } }
    else if (cmd === 'plantall') { if (g.plantAll(arg)) { this.close(); return; } }
    else if (cmd === 'adm') { if (g.admin(arg, arg2) === 'close') { this.close(); return; } }
    if (this.panel) this.render();
  }

  onPanelChange(e) {
    const k = e.target.dataset.set;
    if (!k) return;
    if (k.startsWith('adm:')) state.admin[k.slice(4)] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
    else state.settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.type === 'range' ? +e.target.value : e.target.value;
    if (k === 'musicVolume' || k === 'sound') syncMusic();
    if (k === 'quality') this.game.applyQuality();
    if (k === 'sens') this.game.applySens();
    this.game.save();
  }
}

