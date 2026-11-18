// HTML-интерфейс поверх 3D: HUD, инструменты, стройка, магазин, иглы, админ-меню.
import { RARITIES, TOOLS, TOOL_ORDER, BUILDINGS, BUILD_ORDER, UPGRADES, upgradeCost, COOLDOWNS, MACHINE_NAME, STACK } from './config.js';
import { state, up, needleScore, incomeMult, meltBonusOf, meltValueOf } from './state.js';
import { QUALITY } from './world.js';

const $ = id => document.getElementById(id);

export function fmt(n) {
  n = Math.floor(n);
  if (n >= 1e9) return (n / 1e9).toFixed(2) + 'B';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e4) return (n / 1e3).toFixed(1) + 'K';
  return String(n);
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
    $('btnAdmin').onclick = () => this.open('admin');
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
    const totalStraws = g.stack.total * STACK.straws;
    const pct = totalStraws ? (g.stack.strawsLeft / totalStraws) * 100 : 0;
    this.setText('stackPct', (pct >= 10 ? pct.toFixed(0) : pct.toFixed(1)) + '%');
    this.setText('multVal', `x${incomeMult().toFixed(2)}`);
    this.setText('lvl', `Стог №${state.stackLevel}`);
    this.setText('clock', g.world.clockText());

    const ground = g.needles.list.filter(n => n.state === 'ground').length;
    const showScan = g.hasBuilding('scanner') && ground > 0;
    $('scanAlert').classList.toggle('hidden', !showScan);
    if (showScan) this.setText('scanAlert', `🛰️ Сканер: на сене лежит игл — ${ground}. Идти к игле`);

    const hint = g.currentHint();
    $('hint').classList.toggle('hidden', !hint);
    if (hint) this.setText('hint', hint);

    $('fps').classList.toggle('hidden', !state.admin.fps);
    $('buildBar').classList.toggle('hidden', !g.build);
    if (g.build) {
      const def = g.build.type === 'demolish' ? { name: 'Снос', icon: '🧨' } : BUILDINGS[g.build.type];
      this.setText('bName', `${def.icon} ${def.name}` + (g.build.type === 'demolish' ? ' — нажми на постройку' : ` · $${fmt(g.buildPrice(g.build.type))}`));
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

  toast(text, kind = 'info', color) {
    const first = this.toastsEl.firstChild;
    if (first && first.dataset.t === text && !first.classList.contains('out')) return;
    const el = document.createElement('div');
    el.className = 'toast ' + kind;
    if (color) el.style.setProperty('--needle-c', color);
    el.innerHTML = text;
    el.dataset.t = text;
    this.toastsEl.prepend(el);
    while (this.toastsEl.children.length > 3) this.toastsEl.lastChild.remove();
    setTimeout(() => el.classList.add('out'), 2800);
    setTimeout(() => el.remove(), 3300);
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
    const titles = { build: '🏗️ Стройка', shop: '🛒 Магазин', needles: '🪡 Иглы', admin: '⚙️ Админ-меню' };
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
    const tabs = [['tools', 'Инструменты'], ['upgrades', 'Улучшения']];
    let h = `<div class="tabs">${tabs.map(([k, n]) => `<button class="tab ${this.shopTab === k ? 'on' : ''}" data-act="tab:${k}">${n}</button>`).join('')}</div>`;
    h += `<div class="bal">Баланс: <b>$${fmt(state.money)}</b> · Доход x${incomeMult().toFixed(2)}</div>`;
    if (this.shopTab === 'tools') {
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
          desc: locked ? `<i>Нужно: ${(TOOLS[u.req] || BUILDINGS[u.req]).name}</i>` : '',
          info: `${u.fmt(u.value(lvl))}${next}`,
          btn: max ? 'МАКС' : `$${fmt(cost)}`, action: `up:${key}`, disabled: locked || max || state.money < cost,
        });
      }
    }
    h += `<div class="settings">
      <label><input type="checkbox" data-set="sound" ${state.settings.sound ? 'checked' : ''}> Звук</label>
      <label><input type="checkbox" data-set="vibro" ${state.settings.vibro ? 'checked' : ''}> Вибрация</label>
      <label>Графика: <select data-set="quality">${Object.entries(QUALITY).map(([k, q]) => `<option value="${k}" ${state.settings.quality === k ? 'selected' : ''}>${q.name}</option>`).join('')}</select></label>
    </div>
    <p class="cd2">Версия игры: ${window.GAME_BUILD || 'dev'}. Высокая — больше травы и деталей сена, сглаживание. Если игра тормозит, выбери «Среднюю» или «Низкую». Сглаживание меняется после перезапуска.</p>`;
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
      <div>Постоянный бонус от переплавки: <b>+${Math.round(state.meltBonus * 100)}%</b> к доходу</div>
      ${state.bestEver ? `<div>Лучшая найденная: <b style="color:${RARITIES[state.bestEver.r].color}">${RARITIES[state.bestEver.r].name} ${state.bestEver.q}%</b></div>` : ''}
    </div>`;
    h += `<div class="rar-legend">${RARITIES.map(r => `<span style="color:${r.color}">● ${r.name}</span>`).join('')}</div>`;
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
      </div>`;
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
      </div>
      <label class="row"><input type="checkbox" data-set="adm:showNeedles" ${a.showNeedles ? 'checked' : ''}> Видеть иглы сквозь сено</label>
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
    else if (cmd === 'adm') { if (g.admin(arg, arg2) === 'close') { this.close(); return; } }
    if (this.panel) this.render();
  }

  onPanelChange(e) {
    const k = e.target.dataset.set;
    if (!k) return;
    if (k.startsWith('adm:')) state.admin[k.slice(4)] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
    else state.settings[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (k === 'quality') this.game.applyQuality();
    this.game.save();
  }
}
