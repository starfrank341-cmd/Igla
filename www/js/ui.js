// HTML-интерфейс поверх 3D: HUD, панель инструментов, магазин, коллекция игл, админ-меню.
import { RARITIES, TOOLS, TOOL_ORDER, DEVICES, UPGRADES, upgradeCost, MACHINE_NAME, COOLDOWNS } from './config.js';
import { state, up, needleScore, incomeMult } from './state.js';

const $ = id => document.getElementById(id);

export function fmt(n) {
  n = Math.floor(n);
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
}

export function needleValue(n) {
  return Math.round(RARITIES[n.r].value * (0.5 + n.q / 100));
}

export class UI {
  constructor(game) {
    this.game = game;
    this.panel = null;      // 'shop' | 'needles' | 'admin'
    this.shopTab = 'tools';
    this.last = {};
    this.toastsEl = $('toasts');
    this.floatPool = [];

    $('btnShop').onclick = () => this.open('shop');
    $('btnCol').onclick = () => this.open('needles');
    $('btnAdmin').onclick = () => this.open('admin');
    $('panelClose').onclick = () => this.close();
    $('panelBg').onclick = () => this.close();
    $('newStackBtn').onclick = () => game.newStack(true);
    $('scanAlert').onclick = () => game.focusGroundNeedle();
    $('basketPill').onclick = () => this.toast('Нажми на жёлтую воронку конвейера, чтобы продать сено', 'info');
    $('panelBody').addEventListener('click', e => this.onPanelClick(e));
    $('panelBody').addEventListener('change', e => this.onPanelChange(e));
    this.buildTools();
  }

  // ---------- нижняя панель инструментов ----------
  buildTools() {
    const el = $('tools');
    el.innerHTML = '';
    this.toolBtns = {};
    for (const id of TOOL_ORDER) {
      const t = TOOLS[id];
      const b = document.createElement('button');
      b.className = 'tool';
      b.innerHTML = `<span class="ti">${t.icon}</span><span class="tn">${t.name}</span><span class="cd"></span><span class="lock">🔒 $${fmt(t.price)}</span>`;
      b.onclick = () => this.game.toolPressed(id);
      el.appendChild(b);
      this.toolBtns[id] = b;
    }
  }

  refreshTools(now) {
    for (const id of TOOL_ORDER) {
      const b = this.toolBtns[id];
      const owned = !!state.owned[id];
      b.classList.toggle('locked', !owned);
      b.classList.toggle('active', state.tool === id);
      const cdEnd = this.game.cooldowns[id] || 0;
      const left = Math.max(0, cdEnd - now);
      const cd = b.querySelector('.cd');
      const txt = left > 0 ? Math.ceil(left) + 'с' : '';
      if (cd.textContent !== txt) cd.textContent = txt;
      b.classList.toggle('cooling', left > 0);
      if (id === 'xray') b.classList.toggle('on', this.game.xrayActive());
    }
  }

  // ---------- HUD ----------
  setText(id, v) {
    if (this.last[id] !== v) { this.last[id] = v; $(id).textContent = v; }
  }

  refreshHud(now) {
    const g = this.game;
    this.setText('money', '$' + fmt(state.money));
    const cap = up('basket');
    this.setText('basket', `${state.basket}/${cap}`);
    $('basketPill').classList.toggle('full', state.basket >= cap);
    const pct = g.stack.total ? Math.round((g.stack.remaining / g.stack.total) * 100) : 0;
    this.setText('stackPct', pct + '%');
    this.setText('needleLeft', `${g.needles.hiddenCount()}`);
    const mult = incomeMult();
    this.setText('multVal', `x${mult.toFixed(2)}`);

    const ground = g.needles.list.filter(n => n.state === 'ground').length;
    const sa = $('scanAlert');
    const showScan = state.owned.scanner && ground > 0;
    sa.classList.toggle('hidden', !showScan);
    if (showScan) this.setText('scanAlert', `🛰️ Сканер: найдено игл на земле — ${ground}. Показать`);

    $('newStackBtn').classList.toggle('hidden', !(g.needles.activeCount() === 0 && g.stack.remaining > 0));
    $('fps').classList.toggle('hidden', !state.admin.fps);
    this.refreshTools(now);

    if (this.panel && now - (this.lastPanelRefresh || 0) > 0.6 && this.last.panelMoney !== Math.floor(state.money)) {
      this.lastPanelRefresh = now;
      this.render();
    }
  }

  // ---------- уведомления ----------
  toast(text, kind = 'info', color) {
    // не повторять одно и то же сообщение подряд
    const first = this.toastsEl.firstChild;
    if (first && first.dataset.t === text && !first.classList.contains('out')) return;
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    if (color) el.style.borderColor = color;
    el.innerHTML = text;
    el.dataset.t = text;
    this.toastsEl.prepend(el);
    while (this.toastsEl.children.length > 4) this.toastsEl.lastChild.remove();
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(() => el.remove(), 3100);
  }

  // всплывающий текст над точкой мира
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

  detector(strength, dist, range) {
    const el = $('detMeter');
    el.classList.remove('hidden');
    const pct = Math.round(strength * 100);
    $('detFill').style.width = pct + '%';
    $('detFill').style.background = `hsl(${(1 - strength) * 220}, 90%, 55%)`;
    $('detText').textContent = strength <= 0
      ? `Нет сигнала (дальность ${range.toFixed(1)} м)`
      : `Сигнал ${pct}% — игла в ~${dist.toFixed(1)} м`;
    clearTimeout(this.detTimer);
    this.detTimer = setTimeout(() => el.classList.add('hidden'), 3500);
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
    if (this.panel === 'shop') { $('panelTitle').textContent = '🛒 Магазин'; body.innerHTML = this.shopHtml(); }
    else if (this.panel === 'needles') { $('panelTitle').textContent = '📍 Коллекция игл'; body.innerHTML = this.needlesHtml(); }
    else if (this.panel === 'admin') { $('panelTitle').textContent = '⚙️ Админ-меню'; body.innerHTML = this.adminHtml(); }
    body.scrollTop = scroll;
  }

  card({ icon, name, desc, info, btn, action, disabled, cls = '' }) {
    return `<div class="card ${cls}">
      <div class="ci">${icon}</div>
      <div class="cb"><div class="cn">${name}</div><div class="cd2">${desc || ''}</div>${info ? `<div class="cinfo">${info}</div>` : ''}</div>
      ${btn ? `<button class="buy" data-act="${action}" ${disabled ? 'disabled' : ''}>${btn}</button>` : ''}
    </div>`;
  }

  shopHtml() {
    const tabs = [['tools', 'Инструменты'], ['devices', 'Устройства'], ['upgrades', 'Улучшения']];
    let h = `<div class="tabs">${tabs.map(([k, n]) => `<button class="tab ${this.shopTab === k ? 'on' : ''}" data-act="tab:${k}">${n}</button>`).join('')}</div>`;
    h += `<div class="bal">Баланс: <b>$${fmt(state.money)}</b> · Доход x${incomeMult().toFixed(2)}</div>`;
    if (this.shopTab === 'tools') {
      for (const id of TOOL_ORDER) {
        const t = TOOLS[id];
        if (id === 'hand') continue;
        const owned = state.owned[id];
        h += this.card({
          icon: t.icon, name: t.name, desc: t.desc + (COOLDOWNS[id] ? ` Перезарядка ${COOLDOWNS[id]} с.` : ''),
          btn: owned ? 'Куплено' : `$${fmt(t.price)}`, action: `buy:${id}`, disabled: owned || state.money < t.price,
          cls: owned ? 'owned' : '',
        });
      }
    } else if (this.shopTab === 'devices') {
      for (const d of Object.values(DEVICES)) {
        const owned = state.owned[d.id];
        const locked = d.requires && !state.owned[d.requires];
        h += this.card({
          icon: d.icon, name: d.name, desc: d.desc + (locked ? ` <i>Сначала купите ${DEVICES[d.requires].name}.</i>` : ''),
          btn: owned ? 'Куплено' : `$${fmt(d.price)}`, action: `buy:${d.id}`, disabled: owned || locked || state.money < d.price,
          cls: owned ? 'owned' : '',
        });
      }
    } else {
      for (const [key, u] of Object.entries(UPGRADES)) {
        const lvl = state.upgrades[key];
        const locked = u.req && !state.owned[u.req];
        const max = lvl >= u.max;
        const cost = upgradeCost(key, lvl);
        const next = max ? '' : ` → <b>${u.fmt(u.value(lvl + 1))}</b>`;
        h += this.card({
          icon: u.icon, name: `${u.name} <span class="lvl">ур. ${lvl}/${u.max}</span>`,
          desc: locked ? `<i>Нужно: ${(TOOLS[u.req] || DEVICES[u.req]).name}</i>` : '',
          info: `${u.fmt(u.value(lvl))}${next}`,
          btn: max ? 'МАКС' : `$${fmt(cost)}`, action: `up:${key}`, disabled: locked || max || state.money < cost,
        });
      }
    }
    h += `<div class="settings">
      <label><input type="checkbox" data-set="sound" ${state.settings.sound ? 'checked' : ''}> Звук</label>
      <label><input type="checkbox" data-set="vibro" ${state.settings.vibro ? 'checked' : ''}> Вибрация</label>
    </div>`;
    return h;
  }

  needlesHtml() {
    const list = state.needles.slice().sort((a, b) => needleScore(b) - needleScore(a));
    const best = list[0];
    let h = '';
    if (best) {
      const r = RARITIES[best.r];
      h += `<div class="best-card" style="border-color:${r.color}">
        <div>🏆 Лучшая игла (выбрана автоматически)</div>
        <div class="bn" style="color:${r.color}">${r.name} · качество ${best.q}%</div>
        <div>Бонус к доходу: <b>+${Math.round(needleScore(best) * 100)}%</b></div>
      </div>`;
      h += `<button class="wide" data-act="sellworse" ${list.length < 2 ? 'disabled' : ''}>Продать все, кроме лучшей</button>`;
    } else {
      h += `<p class="empty">Пока нет игл. Разгребай стог и ищи!</p>`;
    }
    h += `<div class="rar-legend">${RARITIES.map(r => `<span style="color:${r.color}">● ${r.name} +${Math.round(r.bonus * 100)}%</span>`).join('')}</div>`;
    for (const n of list) {
      const r = RARITIES[n.r];
      const isBest = n === best;
      const diff = best && !isBest ? Math.round((needleScore(n) - needleScore(best)) * 100) : 0;
      h += `<div class="nrow ${isBest ? 'isbest' : ''}">
        <span class="ndot" style="background:${r.color}"></span>
        <span class="nname" style="color:${r.color}">${r.name}</span>
        <span class="nq">${n.q}%</span>
        <span class="nb">${isBest ? '★ лучшая' : `${diff}%`}</span>
        <button class="sell" data-act="sell:${n.id}">$${fmt(needleValue(n))}</button>
      </div>`;
    }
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
        <button data-act="adm:unlock">Открыть всё</button>
        <button data-act="adm:maxup">Макс. улучшения</button>
        <button data-act="adm:reveal">Выбросить все иглы</button>
        <button data-act="adm:collect">Собрать все иглы</button>
        <button data-act="adm:newstack">Новый стог</button>
        <button data-act="adm:cd">Сбросить перезарядки</button>
      </div>
      <label class="row"><input type="checkbox" data-set="adm:showNeedles" ${a.showNeedles ? 'checked' : ''}> Видеть иглы сквозь сено</label>
      <label class="row"><input type="checkbox" data-set="adm:fps" ${a.fps ? 'checked' : ''}> Показывать FPS</label>
      <label class="row">Скорость игры:
        <select data-set="adm:timeScale">${[1, 2, 3, 5].map(v => `<option value="${v}" ${a.timeScale == v ? 'selected' : ''}>x${v}</option>`).join('')}</select>
      </label>
      <div class="row">Создать иглу:
        ${RARITIES.map(r => `<button class="chip" style="border-color:${r.color};color:${r.color}" data-act="adm:give:${r.id}">${r.name}</button>`).join('')}
      </div>
      <div class="adm-list"><b>Спрятанные иглы (${hidden.length}):</b>
        ${hidden.map(n => `<div style="color:${RARITIES[n.r].color}">● ${RARITIES[n.r].name} ${n.q}% — x ${n.pos.x.toFixed(1)}, y ${n.pos.y.toFixed(1)}, z ${n.pos.z.toFixed(1)}</div>`).join('') || '—'}
      </div>
      <div class="adm-list">Статистика: сена продано ${fmt(state.stats.hay)}, игл найдено ${state.stats.needles}, стогов ${state.stats.stacks}, заработано $${fmt(state.stats.earned)}<br>
      ${MACHINE_NAME}: ${state.owned.machine ? `бак ${Math.floor(g.machine.hay)}/${g.machine.capacity}, ${state.owned.dock ? 'подключён к конвейеру' : 'НЕ подключён'}` : 'не куплен'}<br>
      Качество графики: ${g.pixelRatio.toFixed(2)}</div>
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
    else if (cmd === 'sell') g.sellNeedle(+arg);
    else if (cmd === 'sellworse') g.sellWorse();
    else if (cmd === 'adm') g.admin(arg, arg2);
    this.render();
  }

  onPanelChange(e) {
    const key = e.target.dataset.set;
    if (!key) return;
    if (key.startsWith('adm:')) {
      const k = key.slice(4);
      state.admin[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
    } else {
      state.settings[key] = e.target.checked;
    }
    this.game.save();
  }
}
