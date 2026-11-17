// Игровые константы, редкости игл, инструменты и улучшения.

export const GAME_VERSION = 1;

// Редкости игл: шанс (вес), цена продажи, бонус к доходу (при качестве 100%)
export const RARITIES = [
  { id: 0, name: 'Ржавая',      color: '#9a6b4f', hex: 0x9a6b4f, weight: 55,  value: 40,    bonus: 0.03 },
  { id: 1, name: 'Стальная',    color: '#b8c4cc', hex: 0xb8c4cc, weight: 25,  value: 120,   bonus: 0.08 },
  { id: 2, name: 'Серебряная',  color: '#e6eef5', hex: 0xe6eef5, weight: 12,  value: 450,   bonus: 0.18 },
  { id: 3, name: 'Золотая',     color: '#ffcc33', hex: 0xffcc33, weight: 5.5, value: 1800,  bonus: 0.40 },
  { id: 4, name: 'Алмазная',    color: '#5ff3ff', hex: 0x5ff3ff, weight: 2,   value: 7500,  bonus: 0.90 },
  { id: 5, name: 'Космическая', color: '#d36bff', hex: 0xd36bff, weight: 0.5, value: 40000, bonus: 2.50 },
];

// Название авто-машины
export const MACHINE_NAME = 'Сеноед-3000';

// Инструменты (выбираются в нижней панели)
export const TOOLS = {
  hand:     { id: 'hand',     name: 'Рука',          icon: '✋', price: 0,    desc: 'Нажми на сено, чтобы взять его. Нажми на иглу, чтобы подобрать.' },
  shovel:   { id: 'shovel',   name: 'Лопата',        icon: '🪏', price: 150,  desc: 'Берёт сразу много сена в радиусе.' },
  detector: { id: 'detector', name: 'Металлоискатель', icon: '📡', price: 400,  desc: 'Нажми на стог — покажет, насколько близко спрятанная игла.' },
  magnet:   { id: 'magnet',   name: 'Магнит',        icon: '🧲', price: 3000, desc: 'Вытягивает спрятанные иглы из сена в радиусе. Перезарядка.' },
  xray:     { id: 'xray',     name: 'Рентген',       icon: '👁️', price: 6000, desc: 'На несколько секунд показывает все иглы сквозь сено.' },
};
export const TOOL_ORDER = ['hand', 'shovel', 'detector', 'magnet', 'xray'];

// Покупаемые устройства (не инструменты в руке)
export const DEVICES = {
  machine:  { id: 'machine',  name: MACHINE_NAME, icon: '🚜', price: 1500, desc: 'Автоматически разгребает стог. Без подключения к конвейеру остановится, когда заполнится.' },
  dock:     { id: 'dock',     name: 'Стыковка с конвейером', icon: '🔌', price: 400, requires: 'machine', desc: `${MACHINE_NAME} сам отвозит сено на конвейер и продаёт его.` },
  scanner:  { id: 'scanner',  name: 'Сканер',        icon: '🛰️', price: 800,  desc: 'Обнаруживает найденные (выпавшие из сена) иглы и подсвечивает их.' },
};

// Улучшения. value(lvl) — текущее значение параметра.
export const UPGRADES = {
  basket:       { name: 'Корзина',            icon: '🧺', max: 25, base: 60,   mult: 1.45, value: l => 10 + l * 8,              fmt: v => `${v} сена` },
  hayPrice:     { name: 'Цена сена',          icon: '💰', max: 30, base: 100,  mult: 1.55, value: l => 1 + l * 0.35,            fmt: v => `$${v.toFixed(2)} / шт` },
  conveyor:     { name: 'Скорость конвейера', icon: '⏩', max: 15, base: 120,  mult: 1.6,  value: l => 1 + l * 0.25,            fmt: v => `x${v.toFixed(2)}` },
  shovel:       { name: 'Радиус лопаты',      icon: '🪏', max: 12, base: 200,  mult: 1.6,  value: l => 0.55 + l * 0.12, req: 'shovel',   fmt: v => `${v.toFixed(2)} м` },
  detector:     { name: 'Дальность детектора',icon: '📡', max: 12, base: 300,  mult: 1.6,  value: l => 2.5 + l * 0.6,  req: 'detector', fmt: v => `${v.toFixed(1)} м` },
  machineSpeed: { name: 'Скорость машины',    icon: '⚙️', max: 15, base: 600,  mult: 1.55, value: l => 1 + l * 0.3,    req: 'machine',  fmt: v => `x${v.toFixed(1)}` },
  machineCap:   { name: 'Бак машины',         icon: '🛢️', max: 15, base: 500,  mult: 1.5,  value: l => 30 + l * 20,    req: 'machine',  fmt: v => `${v} сена` },
  scanner:      { name: 'Сканер: дрон-сборщик', icon: '🛸', max: 10, base: 1500, mult: 1.7, value: l => l,              req: 'scanner',  fmt: v => v === 0 ? 'нет' : `ур. ${v} (${(6 / v).toFixed(1)} с)` },
  magnet:       { name: 'Радиус магнита',     icon: '🧲', max: 10, base: 2500, mult: 1.6,  value: l => 1.2 + l * 0.3,  req: 'magnet',   fmt: v => `${v.toFixed(1)} м` },
  xray:         { name: 'Длительность рентгена', icon: '👁️', max: 10, base: 4000, mult: 1.6, value: l => 3 + l * 1, req: 'xray',     fmt: v => `${v} с` },
  luck:         { name: 'Удача (редкие иглы)', icon: '🍀', max: 20, base: 800,  mult: 1.65, value: l => l,                         fmt: v => `+${v * 6}%` },
  needles:      { name: 'Игл в стоге',        icon: '📍', max: 12, base: 700,  mult: 1.7,  value: l => 3 + l,                     fmt: v => `${v} шт` },
};

export function upgradeCost(key, lvl) {
  const u = UPGRADES[key];
  return Math.round(u.base * Math.pow(u.mult, lvl));
}

// Перезарядки инструментов (сек)
export const COOLDOWNS = { magnet: 15, xray: 25 };

// Параметры стога
export const STACK = {
  cell: 0.5,        // размер ячейки
  baseRadius: 3.6,  // радиус основания
  layers: 12,       // слоёв в высоту
  chunkSize: 0.36,
};

// Положение конвейера/скупки
export const CONVEYOR = {
  startX: 5.4, endX: 11.5, z: 0, height: 0.75, width: 1.1,
  haySpacing: 0.28, // сек между тюками
  travelTime: 3.2,  // базовое время проезда
  perBale: 5,       // сена в одном тюке
};
