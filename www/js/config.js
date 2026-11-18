// Игровые константы: редкости игл, инструменты, постройки, улучшения.

export const GAME_VERSION = 2;

// Редкости игл. value — деньги при переплавке, melt — постоянный бонус к доходу за переплавку.
export const RARITIES = [
  { id: 0, name: 'Ржавая',      color: '#9a6b4f', hex: 0x9a6b4f, weight: 55,  value: 60,    melt: 0.01 },
  { id: 1, name: 'Стальная',    color: '#b8c4cc', hex: 0xb8c4cc, weight: 25,  value: 180,   melt: 0.02 },
  { id: 2, name: 'Серебряная',  color: '#e6eef5', hex: 0xe6eef5, weight: 12,  value: 600,   melt: 0.04 },
  { id: 3, name: 'Золотая',     color: '#ffcc33', hex: 0xffcc33, weight: 5.5, value: 2500,  melt: 0.08 },
  { id: 4, name: 'Алмазная',    color: '#5ff3ff', hex: 0x5ff3ff, weight: 2,   value: 10000, melt: 0.15 },
  { id: 5, name: 'Космическая', color: '#d36bff', hex: 0xd36bff, weight: 0.5, value: 50000, melt: 0.40 },
];

export const MACHINE_NAME = 'Сеноед-3000';

// Стог
export const STACK = {
  cell: 0.5,          // шаг сетки колонок (м)
  radius: 20,         // радиус основания (м)
  layers: 48,         // слоёв в центре (~19 м)
  layerH: 0.4,
  straws: 10,         // соломинок в одном пучке
  chunkSize: 0.37,
};
export const needlesForLevel = lvl => Math.min(40, 8 + lvl * 2);

// Игрок
export const PLAYER = { reach: 3.8, stepUp: 1.05, radius: 0.3, eye: 1.62, world: 68 };

// Инструменты (нижняя панель)
export const TOOLS = {
  hand:     { name: 'Рука',            icon: '✋', price: 0,    desc: 'Нажми на сено рядом — возьмёшь соломинки. Нажми на землю — пойдёшь туда.' },
  shovel:   { name: 'Вилы',            icon: '🔱', price: 150,  desc: 'Берут солому сразу из нескольких пучков.' },
  detector: { name: 'Металлоискатель', icon: '📡', price: 400,  desc: 'Пищит тем чаще, чем ближе к тебе спрятанная игла.' },
  magnet:   { name: 'Магнит',          icon: '🧲', price: 3000, desc: 'Нажми на стог — вытянет спрятанные иглы в радиусе. Перезарядка.' },
  xray:     { name: 'Рентген',         icon: '👁️', price: 6000, desc: 'На несколько секунд показывает все иглы сквозь сено.' },
  lighter:  { name: 'Зажигалка',       icon: '🔥', price: null, desc: 'Выплавлена из всех игл стога. Нажми на стог, чтобы сжечь его!' },
};
export const TOOL_ORDER = ['hand', 'shovel', 'detector', 'magnet', 'xray', 'lighter'];
export const COOLDOWNS = { magnet: 15, xray: 25 };

// Постройки (ставятся на сетку 1×1 м)
export const BUILDINGS = {
  conveyor:  { name: 'Конвейер',   icon: '➡️', price: 15,   size: 1, rotate: true, desc: 'Везёт сено по направлению стрелки. Последний конвейер направь в скупку.' },
  harvester: { name: MACHINE_NAME, icon: '🚜', price: 1000, priceMult: 1.6, size: 1, rotate: true, desc: 'Гараж с машиной: она сама разгребает стог. Сено выгружается на конвейер перед гаражом — без конвейера машина встанет.' },
  seller:    { name: 'Скупка',     icon: '🏚️', price: 400,  size: 2, desc: 'Покупает сено. Принимает с конвейера или из корзины (нажми на неё).' },
  scanner:   { name: 'Сканер',     icon: '🛰️', price: 800,  size: 1, max: 1, desc: 'Обнаруживает выпавшие из сена иглы и подсвечивает их лучом.' },
  cauldron:  { name: 'Котёл',      icon: '🫕', price: 2000, size: 1, max: 1, noDemolish: true, desc: 'Переплавляет иглы. Из всех игл стога выплавляется зажигалка.' },
};
export const BUILD_ORDER = ['conveyor', 'harvester', 'seller', 'scanner'];
export const BUNDLE = 10; // соломинок в одном тюке на конвейере

// Улучшения. value(lvl) — текущее значение.
export const UPGRADES = {
  grab:         { name: 'Хват (соломинок за раз)', icon: '✋', max: 29, base: 40,   mult: 1.42, value: l => 1 + l,             fmt: v => `${v} шт` },
  basket:       { name: 'Корзина',            icon: '🧺', max: 30, base: 50,   mult: 1.4,  value: l => 30 + l * 25,          fmt: v => `${v} шт` },
  hayPrice:     { name: 'Цена соломы',        icon: '💰', max: 30, base: 120,  mult: 1.55, value: l => 0.5 * (1 + l * 0.3),  fmt: v => `$${v.toFixed(2)} / шт` },
  walk:         { name: 'Скорость ходьбы',    icon: '👟', max: 10, base: 150,  mult: 1.6,  value: l => 4 + l * 0.5,          fmt: v => `${v.toFixed(1)} м/с` },
  conveyor:     { name: 'Скорость конвейеров',icon: '⏩', max: 15, base: 150,  mult: 1.6,  value: l => 1.2 + l * 0.3,        fmt: v => `${v.toFixed(1)} кл/с` },
  shovel:       { name: 'Радиус вил',         icon: '🔱', max: 12, base: 200,  mult: 1.6,  value: l => 0.6 + l * 0.12, req: 'shovel',   fmt: v => `${v.toFixed(2)} м` },
  detector:     { name: 'Дальность детектора',icon: '📡', max: 15, base: 300,  mult: 1.55, value: l => 3 + l * 0.8,   req: 'detector', fmt: v => `${v.toFixed(1)} м` },
  harvSpeed:    { name: 'Скорость сеноедов',  icon: '⚙️', max: 15, base: 600,  mult: 1.55, value: l => 1 + l * 0.25,  req: 'harvester', fmt: v => `x${v.toFixed(2)}` },
  harvRate:     { name: 'Аппетит сеноедов',   icon: '😋', max: 20, base: 500,  mult: 1.5,  value: l => 6 + l * 4,     req: 'harvester', fmt: v => `${v} шт/с` },
  harvCap:      { name: 'Бак сеноедов',       icon: '🛢️', max: 15, base: 500,  mult: 1.5,  value: l => 60 + l * 40,   req: 'harvester', fmt: v => `${v} шт` },
  scanner:      { name: 'Дрон-сборщик сканера', icon: '🛸', max: 10, base: 1500, mult: 1.7, value: l => l,             req: 'scanner',  fmt: v => v === 0 ? 'нет' : `ур. ${v} (${(8 / v).toFixed(1)} с)` },
  magnet:       { name: 'Радиус магнита',     icon: '🧲', max: 10, base: 2500, mult: 1.6,  value: l => 1.5 + l * 0.35, req: 'magnet',   fmt: v => `${v.toFixed(1)} м` },
  xray:         { name: 'Длительность рентгена', icon: '👁️', max: 10, base: 4000, mult: 1.6, value: l => 3 + l,   req: 'xray',     fmt: v => `${v} с` },
  luck:         { name: 'Удача (редкие иглы)', icon: '🍀', max: 20, base: 800,  mult: 1.65, value: l => l,                         fmt: v => `+${v * 6}%` },
};

export function upgradeCost(key, lvl) {
  const u = UPGRADES[key];
  return Math.round(u.base * Math.pow(u.mult, lvl));
}

export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];
