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
  hand:     { name: 'Рука',            icon: '✋', price: 0,    desc: 'Наведи прицел на сено. Нажми для разового сбора или удерживай экран для непрерывного.' },
  shovel:   { name: 'Вилы',            icon: '🔱', price: 150,  desc: 'Берут солому сразу из нескольких пучков.' },
  detector: { name: 'Металлоискатель', icon: '📡', price: 400,  desc: 'Пищит тем чаще, чем ближе к тебе спрятанная игла.' },
  magnet:   { name: 'Магнит',          icon: '🧲', price: 8000, desc: 'Нажми на стог — вытянет спрятанные иглы в радиусе. Перезарядка.' },
  lighter:  { name: 'Зажигалка',       icon: '🔥', price: null, desc: 'Выплавлена из всех игл стога. Нажми на стог, чтобы сжечь его!' },
};
export const TOOL_ORDER = ['hand', 'shovel', 'detector', 'magnet', 'lighter'];
export const COOLDOWNS = { magnet: 15 };

// Постройки (ставятся на сетку 1×1 м)
export const BUILDINGS = {
  splitter: { name: 'Разветвитель', icon: '🔀', price: 180, size: 1, rotate: true, desc: 'Направь ленту в разветвитель. От двух жёлтых стрелок поставь ленты наружу. Грузы идут по очереди на свободные линии.' },
  road: { name: 'Мощёная дорога', icon: '🛤️', price: 10, size: 1, desc: 'Каменная плитка для дорожек между постройками.' },
  fence: { name: 'Деревянный забор', icon: '🪵', price: 20, size: 1, rotate: true, desc: 'Белая изгородь с деревянными столбами.' },
  lantern: { name: 'Садовый фонарь', icon: '🏮', price: 80, size: 1, desc: 'Загорается в сумерках и гаснет на рассвете.' },
  maple: { name: 'Клён', icon: '🌳', price: 120, size: 1, desc: 'Листва меняет цвет вместе с сезоном.' },
  conveyor:  { name: 'Конвейер',   icon: '➡️', price: 15,   size: 1, rotate: true, desc: 'Везёт сено по направлению стрелки. Последний конвейер направь в скупку.' },
  harvester: { name: MACHINE_NAME, icon: '🚜', price: 1000, priceMult: 1.6, size: 1, desc: 'Гараж с машиной: она сама разгребает стог. Поставь конвейер вплотную к гаражу с любой стороны — он подключится сам. Без конвейера машина встанет.' },
  seller:    { name: 'Скупка',     icon: '🏚️', price: 400,  size: 2, desc: 'Покупает сено. Принимает с конвейера или из корзины (нажми на неё).' },
  scanner:   { name: 'Сканер',     icon: '🛰️', price: 800,  size: 1, max: 1, desc: 'Обнаруживает выпавшие из сена иглы и подсвечивает их лучом.' },
  bed:       { name: 'Грядка',     icon: '🌱', price: 30, priceMult: 1.06, size: 1, max: 80, desc: 'Сажай семена, поливай и собирай урожай. Растёт по-настоящему — даже когда игра закрыта. Ставь целым участком: нажми на один угол, потом на другой.' },
  coop:      { name: 'Курятник',   icon: '🐔', price: 1500, size: 2, max: 2, desc: 'Куры несут яйца — каждое в 6 раз дороже съеденной соломы. Корми их: нажми на курятник с соломой в корзине или проведи к нему конвейер. Несутся даже когда игра закрыта.' },
  barn:      { name: 'Коровник',   icon: '🐄', price: 6000, size: 3, max: 2, desc: 'Коровы дают молоко — в 7 раз дороже съеденной соломы. Едят больше кур: корми из корзины или проведи конвейер (сеноеды будут кормить сами).' },
  mill:      { name: 'Мельница',   icon: '🌬️', price: 5000, size: 2, max: 2, desc: 'Мелет пшеницу в муку: 2 🌾 → 1 🥣. Нажми с пшеницей в инвентаре — заберёт сырьё и отдаст готовое. Ленту от стены — мука уедет сама.' },
  bakery:    { name: 'Пекарня',    icon: '🥖', price: 12000, size: 2, max: 2, desc: 'Печёт хлеб: 🥣 мука + 🥚 яйцо → 🍞. Хлеб стоит вдвое дороже муки и яйца вместе. Сырьё — из инвентаря или по ленте.' },
  dairy:     { name: 'Сыроварня',  icon: '🧀', price: 20000, size: 2, max: 2, desc: 'Варит сыр: 2 🥛 → 1 🧀 — самый дорогой товар фермы. Проведи ленту от коровника — молоко поедет само.' },
  cauldron:  { name: 'Котёл',      icon: '🫕', price: 2000, size: 1, max: 1, noDemolish: true, desc: 'Переплавляет иглы. Из всех игл стога выплавляется зажигалка.' },
};
export const BUILD_ORDER = ['conveyor', 'splitter', 'harvester', 'seller', 'scanner', 'bed', 'coop', 'barn', 'mill', 'bakery', 'dairy', 'road', 'fence', 'lantern', 'maple'];

// Ферма. time — секунд роста (полив: в 1.67 раза быстрее), yield — штук с грядки, price — цена штуки в скупке
// (умножается на доход), unlock — сколько всего урожаев нужно собрать, чтобы открыть семена.
export const CROPS = {
  wheat:     { name: 'Пшеница',   icon: '🌾', seed: 3,  time: 90,  yield: 3, price: 3,  unlock: 0 },
  carrot:    { name: 'Морковь',   icon: '🥕', seed: 10, time: 240, yield: 4, price: 7,  unlock: 5 },
  sunflower: { name: 'Подсолнух', icon: '🌻', seed: 30, time: 600, yield: 3, price: 26, unlock: 20 },
};
export const CROP_ORDER = ['wheat', 'carrot', 'sunflower'];
export const BUNDLE = 10; // соломинок в одном тюке на конвейере

// Улучшения. value(lvl) — текущее значение.
export const UPGRADES = {
  grab:         { desc: 'Сколько соломинок рука берёт из стога за одно нажатие.', name: 'Хват (соломинок за раз)', icon: '✋', max: 29, base: 40,   mult: 1.42, value: l => 1 + l,             fmt: v => `${v} шт` },
  basket:       { desc: 'Сколько соломы помещается в корзину.', name: 'Корзина',            icon: '🧺', max: 30, base: 50,   mult: 1.4,  value: (l, bonus = 0) => 3 * Math.round((40 + l * 40 + 4 * l * l) * (1 + 0.2 * bonus)), fmt: v => `${v} шт` }, // каждый уровень добавляет больше места: +132, +156, +180…
  hayPrice:     { desc: 'Сколько платит скупка за каждую соломинку.', name: 'Цена соломы',        icon: '💰', max: 30, base: 120,  mult: 1.55, value: l => 0.5 * (1 + l * 0.3),  fmt: v => `$${v.toFixed(2)} / шт` },
  walk:         { desc: 'Как быстро ты ходишь (бег — ещё в 1.7 раза быстрее).', name: 'Скорость ходьбы',    icon: '👟', max: 10, base: 150,  mult: 1.6,  value: l => 4 + l * 0.5,          fmt: v => `${v.toFixed(1)} м/с` },
  conveyor:     { desc: 'Как быстро ленты везут тюки в скупку.', name: 'Скорость конвейеров',icon: '⏩', max: 15, base: 150,  mult: 1.6,  value: l => 1.2 + l * 0.3,        fmt: v => `${v.toFixed(1)} кл/с` },
  shovel:       { desc: 'Вилы захватывают все пучки в этом радиусе.', name: 'Радиус вил',         icon: '🔱', max: 12, base: 200,  mult: 1.6,  value: l => 0.6 + l * 0.10, req: 'shovel',   fmt: v => `${v.toFixed(2)} м` },
  detector:     { desc: 'С какого расстояния металлоискатель слышит спрятанную иглу.', name: 'Дальность детектора',icon: '📡', max: 15, base: 300,  mult: 1.55, value: l => 3 + l * 0.8,   req: 'detector', fmt: v => `${v.toFixed(1)} м` },
  harvSpeed:    { desc: 'Как быстро ездят сеноеды.', name: 'Скорость сеноедов',  icon: '⚙️', max: 15, base: 600,  mult: 1.55, value: l => 1 + l * 0.25,  req: 'harvester', fmt: v => `x${v.toFixed(2)}` },
  harvRate:     { desc: 'Сколько сена сеноед загребает в секунду.', name: 'Аппетит сеноедов',   icon: '😋', max: 20, base: 500,  mult: 1.5,  value: l => 6 + l * 4,     req: 'harvester', fmt: v => `${v} шт/с` },
  harvCap:      { desc: 'Сколько сена сеноед везёт за один рейс.', name: 'Бак сеноедов',       icon: '🛢️', max: 15, base: 500,  mult: 1.5,  value: l => 60 + l * 40,   req: 'harvester', fmt: v => `${v} шт` },
  scanner:      { desc: 'Дрон над сканером сам подбирает иглы, выпавшие на землю, и отдаёт тебе. Чем выше уровень — тем быстрее.', name: 'Дрон-сборщик сканера', icon: '🛸', max: 10, base: 1500, mult: 1.7, value: l => l,             req: 'scanner',  fmt: v => v === 0 ? 'нет' : `ур. ${v} (${(8 / v).toFixed(1)} с)` },
  magnet:       { desc: 'Магнит вытягивает спрятанные иглы в этом радиусе от точки нажатия.', name: 'Радиус магнита',     icon: '🧲', max: 10, base: 4000, mult: 1.65, value: l => 1.2 + l * 0.28, req: 'magnet',   fmt: v => `${v.toFixed(1)} м` },
  hens:         { desc: 'Сколько кур живёт в курятнике — чем больше, тем чаще яйца.', name: 'Куры в курятнике', icon: '🐔', max: 5, base: 900, mult: 1.8, value: l => 3 + l, req: 'coop', fmt: v => `${v} кур` },
  cows:         { desc: 'Сколько коров в коровнике — чем больше, тем чаще молоко.', name: 'Коровы в коровнике', icon: '🐄', max: 3, base: 5000, mult: 2.0, value: l => 2 + l, req: 'barn', fmt: v => `${v} ${v < 5 ? 'коровы' : 'коров'}` },
  luck:         { desc: 'Шанс, что попадётся игла редкой породы.', name: 'Удача (редкие иглы)', icon: '🍀', max: 20, base: 800,  mult: 1.65, value: l => l,                         fmt: v => `+${v * 6}%` },
};

export function upgradeCost(key, lvl) {
  const u = UPGRADES[key];
  return Math.round(u.base * Math.pow(u.mult, lvl));
}

export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]];


export const TRAITS = {
  grip: { name: 'Хват', desc: '+2 к хвату' },
  trade: { name: 'Торговля', desc: '+10% к доходу' },
  reach: { name: 'Размах', desc: '+0,1 м к радиусу вил' },
};
export const SEASONS = ['🌱 Весна', '☀️ Лето', '🍂 Осень', '❄️ Зима'];
// Находки в стоге. Награда зависит от уровня стога.
export const FINDS = [
  { id: 'chest', name: 'Сундук', icon: '🎁', weight: 5, money: [500, 1000], extra: 'rush' },
  { id: 'coin',      name: 'Монетка',     icon: '🪙', weight: 52, money: [25, 70] },
  { id: 'egg',       name: 'Яйцо',        icon: '🥚', weight: 18, money: [40, 90],   extra: 'chicken' },
  { id: 'horseshoe', name: 'Подкова',     icon: '🧲', weight: 15, money: [80, 160],  extra: 'luck' },
  { id: 'key',       name: 'Старый ключ', icon: '🗝️', weight: 11, money: [250, 450] },
  { id: 'ring',      name: 'Перстень',    icon: '💍', weight: 4,  money: [900, 1500], extra: 'ash' },
];
export const findsForLevel = lvl => Math.min(60, 22 + lvl * 3);

// ---------- Особые стоги (со 2-го стога) ----------
export const STACK_MODS = [
  { id: 'plain',   name: '',            desc: 'Обычный стог' },
  { id: 'golden',  name: 'Золотой',     desc: 'Находок в 2.5 раза больше', finds: 2.5 },
  { id: 'prickly', name: 'Колючий',     desc: 'Игл в 1.5 раза больше', needles: 1.5 },
  { id: 'lucky',   name: 'Счастливый',  desc: 'Иглы реже бывают ржавыми (+удача)', luck: 6 },
  { id: 'festive', name: 'Праздничный', desc: '«Золотой час» случается в 2 раза чаще', golden: 2 },
];

// ---------- Престиж: пепел сожжённых стогов → постоянные бонусы ----------
export const PERKS = {
  fortune: { name: 'Процветание', icon: '💎', max: Infinity, cost: l => 5 + l * 2, desc: '+5% к доходу за уровень, без ограничения' },
  strength: { name: 'Сила фермера', icon: '💪', max: Infinity, cost: l => 6 + l * 3, desc: '+1 к хвату за уровень, без ограничения' },
  goldHands: { name: 'Золотые руки',    icon: '✨', max: 10, cost: l => 3 + l * 2, desc: '+10% к цене соломы за уровень' },
  instinct:  { name: 'Чутьё на иглы',   icon: '🍀', max: 10, cost: l => 4 + l * 2, desc: '+2 к удаче за уровень (редкие иглы чаще)' },
  bigBasket: { name: 'Бездонная корзина', icon: '🧺', max: 10, cost: l => 2 + l * 2, desc: '+20% к вместимости корзины' },
  turbo:     { name: 'Турбо-сеноеды',   icon: '🚜', max: 10, cost: l => 4 + l * 3, desc: '+10% к скорости и аппетиту сеноедов' },
  treasure:  { name: 'Кладоискатель',   icon: '💰', max: 10, cost: l => 3 + l * 2, desc: '+25% к наградам за находки' },
};
export const ashForStack = lvl => 2 + Math.floor(lvl * 1.5);

// ---------- Задания дня ----------
export const QUEST_TYPES = [
  { type: 'straws', base: 120, step: 40, text: n => `Собери руками ${n} соломинок` },
  { type: 'sell',   base: 250, step: 80, text: n => `Продай ${n} соломинок` },
  { type: 'needle', base: 1,   step: 0.3, text: n => `Найди ${n} ${n === 1 ? 'иглу' : 'иглы'}` },
  { type: 'find',   base: 3,   step: 0.5, text: n => `Найди ${n} находки в стоге` },
  { type: 'melt',   base: 1,   step: 0.3, text: n => `Переплавь ${n} ${n === 1 ? 'иглу' : 'иглы'} в котле` },
  { type: 'build',  base: 3,   step: 0.5, text: n => `Построй ${n} конвейера` },
  { type: 'crow',   base: 1,   step: 0,   text: () => 'Прогони ворону-воришку' },
  { type: 'golden', base: 60,  step: 20,  text: n => `Продай ${n} соломинок в «Золотой час»` },
  { type: 'chicken',base: 2,   step: 0,   text: n => `Покорми курицу ${n} раза (нажми на неё)` },
  { type: 'eggs',   base: 6,   step: 2,   text: n => `Собери ${n} яиц в курятнике`, req: s => (s.buildings || []).some(b => b.t === 'coop') },
  { type: 'milk',   base: 2,   step: 1,   text: n => `Надои ${n} бидона молока`, req: s => (s.buildings || []).some(b => b.t === 'barn') },
  { type: 'flour',  base: 6,   step: 2,   text: n => `Намели ${n} мешков муки`, req: s => (s.buildings || []).some(b => b.t === 'mill') },
  { type: 'bread',  base: 4,   step: 1,   text: n => `Испеки ${n} буханок хлеба`, req: s => (s.buildings || []).some(b => b.t === 'bakery') },
  { type: 'cheese', base: 2,   step: 1,   text: n => `Свари ${n} головки сыра`, req: s => (s.buildings || []).some(b => b.t === 'dairy') },
  { type: 'harvest',base: 3,   step: 1,   text: n => `Собери урожай с грядок ${n} раз`, req: s => (s.buildings || []).some(b => b.t === 'bed') },
];

// ---------- Достижения ----------
export const ACHIEVEMENTS = [
  { id: 'needle1',  name: 'Первая игла',        icon: '🪡', ash: 1, check: s => s.stats.needles >= 1 },
  { id: 'needle25', name: 'Игольница',          icon: '📌', ash: 3, check: s => s.stats.needles >= 25 },
  { id: 'gold',     name: 'Золотая находка',    icon: '🥇', ash: 2, check: s => (s.album[3]?.count || 0) > 0 },
  { id: 'diamond',  name: 'Алмаз в сене',       icon: '💎', ash: 3, check: s => (s.album[4]?.count || 0) > 0 },
  { id: 'cosmic',   name: 'Космос!',            icon: '🌌', ash: 6, check: s => (s.album[5]?.count || 0) > 0 },
  { id: 'all',      name: 'Полный альбом',      icon: '📖', ash: 8, check: s => [0, 1, 2, 3, 4, 5].every(r => (s.album[r]?.count || 0) > 0) },
  { id: 'q100',     name: 'Безупречная',        icon: '💯', ash: 3, check: s => Object.values(s.album).some(a => a.best >= 100) },
  { id: 'straw10k', name: 'Соломенный магнат',  icon: '🌾', ash: 2, check: s => s.stats.straws >= 10000 },
  { id: 'straw100k',name: 'Король соломы',      icon: '👑', ash: 5, check: s => s.stats.straws >= 100000 },
  { id: 'burn1',    name: 'Первый костёр',      icon: '🔥', ash: 2, check: s => s.stats.stacks >= 1 },
  { id: 'burn5',    name: 'Поджигатель',        icon: '🧯', ash: 5, check: s => s.stats.stacks >= 5 },
  { id: 'finds25',  name: 'Кладоискатель',      icon: '🗝️', ash: 2, check: s => (s.stats.finds || 0) >= 25 },
  { id: 'crows5',   name: 'Гроза ворон',        icon: '🐦', ash: 2, check: s => (s.stats.crows || 0) >= 5 },
  { id: 'streak7',  name: 'Неделя на ферме',    icon: '📅', ash: 4, check: s => (s.streak?.count || 0) >= 7 },
  { id: 'harvest1', name: 'Первый урожай',      icon: '🌱', ash: 1, check: s => (s.stats.harvests || 0) >= 1 },
  { id: 'harvest100', name: 'Фермер',           icon: '👨‍🌾', ash: 4, check: s => (s.stats.harvests || 0) >= 100 },
  { id: 'egg1',     name: 'Свежие яйца',        icon: '🥚', ash: 1, check: s => (s.stats.eggs || 0) >= 1 },
  { id: 'egg200',   name: 'Птичница',           icon: '🐔', ash: 3, check: s => (s.stats.eggs || 0) >= 200 },
  { id: 'milk1',    name: 'Парное молоко',      icon: '🥛', ash: 2, check: s => (s.stats.milk || 0) >= 1 },
  { id: 'flour1',   name: 'Мельник',            icon: '🌬️', ash: 2, check: s => (s.stats.flour || 0) >= 1 },
  { id: 'bread50',  name: 'Пекарь',             icon: '🍞', ash: 4, check: s => (s.stats.bread || 0) >= 50 },
  { id: 'cheese1',  name: 'Сыродел',            icon: '🧀', ash: 3, check: s => (s.stats.cheese || 0) >= 1 },
  { id: 'orders5',  name: 'Поставщик',          icon: '📜', ash: 4, check: s => (s.stats.orders || 0) >= 5 },
  { id: 'quests10', name: 'Исполнительный',     icon: '📋', ash: 3, check: s => (s.stats.quests || 0) >= 10 },
];
