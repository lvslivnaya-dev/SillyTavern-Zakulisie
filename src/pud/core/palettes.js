/**
 * Палитры Пудреницы. «Пудра» — та, что записана в style.css; остальные меняют те же токены
 * инлайн-переменными на body. Картинки-лапки и ушки — data:-URL, в них переменные не работают,
 * поэтому их собираю здесь под цвета палитры.
 */
export const DEFAULT_PALETTE = 'pink';

const hexToRgb = hex => {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map(ch => ch + ch).join('') : value;
  return [0, 2, 4].map(index => parseInt(full.slice(index, index + 2), 16)).join(' ');
};

/**
 * Цвета палитры. accent/accent2/accent3 ложатся в токены --pud-rose/--pud-rose2/--pud-rose3:
 * так зовутся в CSS исторически, а значат «акцент», «акцент насыщенный», «акцент мягкий».
 */
export const PALETTES = [
  {
    id: 'pink', title: 'Пудра', hint: 'розовая, как была',
    dark: false,
    bg: '#fbeef3', card: '#ffffff', glass: '#fff9fb', rim: 'rgba(255, 255, 255, 0.85)',
    line: '#f0cbd8', line2: '#f7e1e9', ink: '#5b3a4a', ink2: '#8d6a7a', tech: '#a8949d',
    accent: '#e8899f', accent2: '#d4688a', accent3: '#fbd3de', onAccent: '#ffffff',
    tint: '#fde3ea', tint2: '#fff0f4', puffline: '#f3cbd8', shade: '#be6082',
    lilac: '#b79be0', lilacSoft: '#f3dcf5', mint: '#86cdb3', mintSoft: '#dcf3e9', mintInk: '#3f8a6d',
    butter: '#f2cf7c', butterSoft: '#fff4d9', butterInk: '#8a6a1f', danger: '#c2465f',
    catFur: '#ffffff', catEye: '#5b3a4a',
    narr: '#bd6d9d', speech: '#99ba52', think: '#69318E', skip: '#c08a5a',
  },
  {
    id: 'graphite', title: 'Графит и мёд', hint: 'тёмно-серая с жёлтым',
    dark: true,
    bg: '#26272b', card: '#33343a', glass: '#2c2d32', rim: 'rgba(255, 255, 255, 0.08)',
    line: '#4a4b53', line2: '#3b3c42', ink: '#eceae3', ink2: '#bcb9ae', tech: '#8f8c84',
    accent: '#f2c94c', accent2: '#e2b22d', accent3: '#4f4528', onAccent: '#26272b',
    tint: '#433d2a', tint2: '#3a3931', puffline: '#1d1e21', shade: '#000000',
    lilac: '#b9a6e8', lilacSoft: '#3c3850', mint: '#7cc9ad', mintSoft: '#2e4440', mintInk: '#a3e2c9',
    butter: '#f2cf7c', butterSoft: '#4a4230', butterInk: '#f4d78f', danger: '#ef6b6b',
    catFur: '#e8e4d8', catEye: '#26272b',
    narr: '#e3c77c', speech: '#a9d27c', think: '#bca5f2', skip: '#d8a66c',
  },
  {
    id: 'noir', title: 'Ночь и вишня', hint: 'чёрная с красным',
    dark: true,
    bg: '#111113', card: '#1d1d20', glass: '#18181b', rim: 'rgba(255, 255, 255, 0.06)',
    line: '#3d2a2e', line2: '#2a2124', ink: '#efe7e8', ink2: '#bcaaad', tech: '#8c7e80',
    accent: '#e04a5a', accent2: '#c92f43', accent3: '#4a1c24', onAccent: '#ffffff',
    tint: '#3b1a20', tint2: '#2a1619', puffline: '#08080a', shade: '#000000',
    lilac: '#b78ddb', lilacSoft: '#33263d', mint: '#6fc2a2', mintSoft: '#1f3530', mintInk: '#92dec2',
    butter: '#e8c26a', butterSoft: '#3d3220', butterInk: '#f1d28d', danger: '#ff6b6b',
    catFur: '#2a2a2f', catEye: '#f2c94c',
    narr: '#e5808f', speech: '#b9d17c', think: '#bc9fe9', skip: '#d3986c',
  },
  {
    id: 'latte', title: 'Кофе с молоком', hint: 'кофейная с молочным',
    dark: false,
    bg: '#f3ebe1', card: '#fffaf3', glass: '#fcf6ee', rim: 'rgba(255, 255, 255, 0.8)',
    line: '#dccab4', line2: '#eadfce', ink: '#4a3426', ink2: '#7a5f4c', tech: '#a08b7a',
    accent: '#b07a55', accent2: '#8f5b3a', accent3: '#ead7c2', onAccent: '#fffaf3',
    tint: '#f0e2d0', tint2: '#f8efe4', puffline: '#e2cfb8', shade: '#785032',
    lilac: '#b49ac4', lilacSoft: '#efe3ef', mint: '#8fbf9f', mintSoft: '#e3f0e4', mintInk: '#4f7d5d',
    butter: '#e2b866', butterSoft: '#f7ead0', butterInk: '#7d5c1e', danger: '#b5493d',
    catFur: '#f7e9d6', catEye: '#4a3426',
    narr: '#9a6a4a', speech: '#7f9a45', think: '#6e4a7e', skip: '#b0804f',
  },
  {
    id: 'matcha', title: 'Салат и роза', hint: 'мягкая салатовая с розовым',
    dark: false,
    bg: '#eef5e8', card: '#fcfff9', glass: '#f8fdf4', rim: 'rgba(255, 255, 255, 0.85)',
    line: '#cfe2c2', line2: '#e2eed9', ink: '#3d4a36', ink2: '#6a7a5f', tech: '#95a08c',
    accent: '#e8899f', accent2: '#d4688a', accent3: '#fbd3de', onAccent: '#ffffff',
    tint: '#fde6ec', tint2: '#f3f9ee', puffline: '#d5e6c8', shade: '#6e8c5a',
    lilac: '#b79be0', lilacSoft: '#efe6f7', mint: '#9ccf86', mintSoft: '#e4f2da', mintInk: '#4d7a3c',
    butter: '#f2cf7c', butterSoft: '#fbf3d9', butterInk: '#7d6420', danger: '#c2465f',
    catFur: '#ffffff', catEye: '#3d4a36',
    narr: '#bd6d9d', speech: '#7aa346', think: '#69318E', skip: '#b98a52',
  },
  {
    id: 'poster', title: 'Афиша', hint: 'из стиля «Афиша»: бумага и кирпичный',
    dark: false,
    bg: '#f1e9d8', card: '#fffaf0', glass: '#fbf6ea', rim: 'rgba(255, 255, 255, 0.85)',
    line: '#cdbf9f', line2: '#e3d8bf', ink: '#2a2620', ink2: '#5c5446', tech: '#8d8470',
    accent: '#b5523f', accent2: '#9a4130', accent3: '#f0d9cf', onAccent: '#fffaf0',
    tint: '#efdcc9', tint2: '#f7efdf', puffline: '#d9cbaa', shade: '#7a5a3a',
    lilac: '#8e7aa8', lilacSoft: '#ece6ef', mint: '#7fae8e', mintSoft: '#e0eee3', mintInk: '#3f6c4e',
    butter: '#d9b45c', butterSoft: '#f7ecd0', butterInk: '#7a5c1a', danger: '#b03a36',
    catFur: '#f6efe0', catEye: '#2a2620',
    narr: '#6b5a45', speech: '#5b7a34', think: '#7a4f78', skip: '#a8743c',
  },
  {
    id: 'deco', title: 'Ложа', hint: 'из стиля «Ложа»: тёмно-синяя с золотом',
    dark: true,
    bg: '#0f1830', card: '#17234a', glass: '#111b38', rim: 'rgba(255, 255, 255, 0.08)',
    line: '#3b4676', line2: '#27315a', ink: '#eadfc0', ink2: '#c3b98f', tech: '#8e8a72',
    accent: '#d4af37', accent2: '#e3c565', accent3: '#4a4122', onAccent: '#101a33',
    tint: '#3a3a2c', tint2: '#1d2a52', puffline: '#080e20', shade: '#000000',
    lilac: '#a8b4e8', lilacSoft: '#263463', mint: '#7cc9ad', mintSoft: '#213f46', mintInk: '#a3e2c9',
    butter: '#e3c565', butterSoft: '#433c22', butterInk: '#f0d98a', danger: '#ef7070',
    catFur: '#e8e0c8', catEye: '#101a33',
    narr: '#b9b08f', speech: '#9fd3a8', think: '#9fb4e8', skip: '#c9a15a',
  },
  {
    id: 'stitch', title: 'Вышивка', hint: 'из стиля «Вышивка»: канва и коралловый',
    dark: false,
    bg: '#f5ecdc', card: '#fffaf0', glass: '#fbf3e4', rim: 'rgba(255, 255, 255, 0.85)',
    line: '#e2c5ba', line2: '#eedcd2', ink: '#4b3a2c', ink2: '#7d6551', tech: '#a8927c',
    accent: '#d27c6b', accent2: '#b5604f', accent3: '#f6d8cf', onAccent: '#fffaf0',
    tint: '#f7dfd6', tint2: '#fdf0e6', puffline: '#ebc9bd', shade: '#8a5a46',
    lilac: '#a794c8', lilacSoft: '#efe8f4', mint: '#8fbf9f', mintSoft: '#e3f0e4', mintInk: '#4f7d5d',
    butter: '#e2b866', butterSoft: '#f7ead0', butterInk: '#7d5c1e', danger: '#b5493d',
    catFur: '#fff6ea', catEye: '#4b3a2c',
    narr: '#8a6f58', speech: '#6e8a45', think: '#7f6aa8', skip: '#b0804f',
  },
  {
    id: 'note', title: 'Тетрадь', hint: 'из стиля «Тетрадь»: бумага и синие чернила',
    dark: false,
    bg: '#fbfaf3', card: '#ffffff', glass: '#fffdf0', rim: 'rgba(255, 255, 255, 0.85)',
    line: '#cdd8ea', line2: '#e2e9f4', ink: '#2d3550', ink2: '#5b6485', tech: '#8f97b3',
    accent: '#3b6fd4', accent2: '#2c57b0', accent3: '#d6e2fa', onAccent: '#ffffff',
    tint: '#e3ecfb', tint2: '#f2f6fd', puffline: '#c1cfe9', shade: '#3b4a7a',
    lilac: '#a15cc0', lilacSoft: '#f1e6f6', mint: '#6fbf9a', mintSoft: '#ddf2e7', mintInk: '#2f7a58',
    butter: '#f2c94c', butterSoft: '#fff3b8', butterInk: '#7a5f00', danger: '#c0392b',
    catFur: '#ffffff', catEye: '#2d3550',
    narr: '#5b6485', speech: '#3f8f4f', think: '#a15cc0', skip: '#c27a2c',
  },
  {
    id: 'cloud', title: 'Облачко', hint: 'из стиля «Облачко»: мятная с сиреневым',
    dark: false,
    bg: '#e6f4f1', card: '#ffffff', glass: '#f3fbf9', rim: 'rgba(255, 255, 255, 0.85)',
    line: '#bfe0d9', line2: '#d9eee9', ink: '#40605b', ink2: '#6f948d', tech: '#9bb8b2',
    accent: '#7cc9ad', accent2: '#4fa88a', accent3: '#cdeee3', onAccent: '#ffffff',
    tint: '#d9f1ea', tint2: '#effaf6', puffline: '#bfe0d9', shade: '#4f8a7e',
    lilac: '#a98ad6', lilacSoft: '#f3dcf5', mint: '#7cc9ad', mintSoft: '#dcf3e9', mintInk: '#3f8a6d',
    butter: '#f2cf7c', butterSoft: '#fff4d9', butterInk: '#8a6a1f', danger: '#d0607a',
    catFur: '#ffffff', catEye: '#40605b',
    narr: '#5a8279', speech: '#6aa04a', think: '#8f6bc4', skip: '#c08a5a',
  },
  {
    id: 'neon', title: 'Неон', hint: 'из стиля «Неон»: ночная с розовым и голубым',
    dark: true,
    bg: '#0a0720', card: '#151038', glass: '#0f0a2c', rim: 'rgba(255, 255, 255, 0.08)',
    line: '#3b2f86', line2: '#251d63', ink: '#e7eaff', ink2: '#aab2e6', tech: '#7c84b8',
    accent: '#ff3dcb', accent2: '#ff7ad9', accent3: '#4a1148', onAccent: '#0a0720',
    tint: '#3a1240', tint2: '#1a1245', puffline: '#05030f', shade: '#000000',
    lilac: '#b69cff', lilacSoft: '#2a2268', mint: '#27f0ff', mintSoft: '#0f3a4a', mintInk: '#7ff6ff',
    butter: '#ffd54a', butterSoft: '#433a12', butterInk: '#ffe58a', danger: '#ff5a6e',
    catFur: '#e7eaff', catEye: '#0a0720',
    narr: '#9aa4e6', speech: '#6ef2b4', think: '#ff8de0', skip: '#ffb454',
  },
  {
    id: 'film', title: 'Нуар', hint: 'из стиля «Нуар»: чёрная с красной меткой',
    dark: true,
    bg: '#0c0c0e', card: '#17171a', glass: '#111114', rim: 'rgba(255, 255, 255, 0.08)',
    line: '#3a3a40', line2: '#26262b', ink: '#e4e4e4', ink2: '#b0b0b6', tech: '#81818a',
    accent: '#c1272d', accent2: '#e04a50', accent3: '#3a1214', onAccent: '#ffffff',
    tint: '#3a1c1e', tint2: '#1d1d21', puffline: '#050506', shade: '#000000',
    lilac: '#9a9ab8', lilacSoft: '#26262f', mint: '#7fb59a', mintSoft: '#1f332b', mintInk: '#a6d8bf',
    butter: '#cdb15b', butterSoft: '#38321c', butterInk: '#e3cf8a', danger: '#ff5a5f',
    catFur: '#d9d9d9', catEye: '#0c0c0e',
    narr: '#9a9aa2', speech: '#c9d6a8', think: '#c97a7f', skip: '#b09a6a',
  },
  {
    id: 'frost', title: 'Матовое стекло', hint: 'из стиля «Матовое стекло»: холодная голубая',
    dark: false,
    bg: '#cfdcea', card: '#f7fafd', glass: '#eef4fa', rim: 'rgba(255, 255, 255, 0.85)',
    line: '#b4c6da', line2: '#d2deeb', ink: '#1d2b3d', ink2: '#46586e', tech: '#6f8197',
    accent: '#3b6ea8', accent2: '#2a5388', accent3: '#cfe0f3', onAccent: '#ffffff',
    tint: '#dbe7f5', tint2: '#eaf1f9', puffline: '#b4c6da', shade: '#2a4a73',
    lilac: '#8a7bc8', lilacSoft: '#e9e5f6', mint: '#6fb8a4', mintSoft: '#dcf0ea', mintInk: '#2f7a66',
    butter: '#e0b45c', butterSoft: '#f7ecd2', butterInk: '#7a5a1e', danger: '#c04458',
    catFur: '#ffffff', catEye: '#1d2b3d',
    narr: '#42566e', speech: '#3f8a5a', think: '#5b4b9b', skip: '#a87a45',
  },
];

/** Свои палитры Ани (settings.customPalettes) ищутся вместе со встроенными. */
export const paletteById = (id, custom = []) => [...PALETTES, ...custom].find(item => item.id === id) ?? PALETTES[0];

/**
 * Поля редактора своей палитры, сгруппированные по смыслу. Сюда входят все цвета палитры,
 * кроме rim: он полупрозрачный и зависит только от «тёмная/светлая».
 */
export const COLOR_GROUPS = [
  { title: 'Сообщения в чате', open: true, fields: [
    ['narr', 'Повествование', 'обычный текст сообщений'],
    ['speech', 'Речь', 'текст в «кавычках»'],
    ['think', 'Мысли', 'текст в *звёздочках*'],
    ['skip', 'Таймскипы', 'надпись и пунктир [Timeskip …]'],
    ['lilacSoft', 'Фон твоих сообщений', 'подложка сообщений персоны; ещё кружки-заглушки вместо фото'],
    ['lilac', 'Уголки твоих сообщений', 'цветная рамка-уголок у сообщений персоны'],
  ] },
  { title: 'Фон и окна', open: true, fields: [
    ['bg', 'Фон страницы', 'сплошной цвет под картинкой фона'],
    ['glass', 'Стекло', 'верхняя панелька, окна Закулисья, шторки, панель поля ввода, меню-лапка'],
    ['card', 'Подложка', 'фон сообщений персонажа, кнопок, полей, карточек в библиотеках'],
    ['line', 'Рамки', 'обводка полей ввода, чекбоксов, кнопок пресета, кода в сообщениях'],
    ['line2', 'Разделители', 'тонкие линии в окнах: под заголовком, между вкладками и пунктами; контур ушек'],
    ['shade', 'Тени', 'тени под окнами, кнопками и аватарками'],
  ] },
  { title: 'Кнопки и значки', open: false, fields: [
    ['accent2', 'Значки и заголовки', 'значки верхней панельки, текст кнопок, имена в чате, заголовки, галочки, стрелки свайпа, бледные лапки на фоне'],
    ['accent', 'Нажатое и выбранное', 'открытая кнопка верхней панельки, включённые кнопки, ползунки, полоса прокрутки, рамка поля в фокусе, уголки сообщений персонажа, лапки-значки'],
    ['accent3', 'Ореол при наведении', 'свечение вокруг кнопки под мышкой, выделенный текст, розовое внутри ушек'],
    ['tint', 'Низ пуговок', 'нижняя половина градиента у кнопок и значков верхней панельки, заглушки обложек'],
    ['tint2', 'Выбранная строка', 'отмеченные строки в списках, пункт меню-лапки под мышкой, сами ушки окон'],
    ['puffline', 'Ступенька под пуговками', 'тёмный край под кнопками, кнопками у поля ввода, ползунком прокрутки'],
    ['onAccent', 'Текст на нажатом', 'значок открытой кнопки панельки, текст на включённых кнопках, крестик окна, кнопка «Отправить»'],
  ] },
  { title: 'Текст в окнах', open: false, fields: [
    ['ink', 'Основной текст', 'окна, поля ввода, поле сообщения, всплывашки, выпадающие списки'],
    ['ink2', 'Второстепенный текст', 'подсказки в окнах, названия вкладок, кнопки пресета, ссылки'],
    ['tech', 'Мелкие подписи', 'плейсхолдеры, номер и время сообщения, подписи над полями, даты чатов'],
  ] },
  { title: 'Метки', open: false, fields: [
    ['mint', 'Включено', 'точка у включённой кнопки пресета, переключатели расширений, всплывашка «успех»'],
    ['mintSoft', 'Включено: фон', 'включённая кнопка пресета, метка «надета» у персоны'],
    ['mintInk', 'Включено: текст', 'надпись на метках «надета» и «глобальный»'],
    ['butter', 'Папки и избранное', 'значки папок, звёздочки избранного, всплывашка-предупреждение'],
    ['butterSoft', 'Избранное: фон', 'открытая папка, метки «избранное» и «есть обновление», кнопка перезагрузки'],
    ['butterInk', 'Избранное: текст', 'надпись на этих метках и кнопках'],
    ['danger', 'Опасное', 'удаление, кнопка «Стоп» генерации, всплывашка-ошибка'],
  ] },
  { title: 'Котик', open: false, fields: [
    ['catFur', 'Шёрстка', 'котик, который гуляет по полю ввода, пока ИИ пишет'],
    ['catEye', 'Глазки', 'глазки этого котика'],
  ] },
];
export const COLOR_KEYS = COLOR_GROUPS.flatMap(group => group.fields.map(([key]) => key));

/** «#abc», «abc», «#AABBCC» → «#aabbcc»; всё остальное → null. Только такие строки попадают в стили. */
export function normalizeHex(text) {
  const value = String(text ?? '').trim().replace(/^#/, '');
  if (/^[0-9a-f]{3}$/i.test(value)) return `#${value.split('').map(ch => ch + ch).join('')}`.toLowerCase();
  if (/^[0-9a-f]{6}$/i.test(value)) return `#${value}`.toLowerCase();
  return null;
}

const rimFor = dark => dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.85)';
export const CUSTOM_PREFIX = 'my-';

/** Новая своя палитра — копия base (встроенной или своей). */
export function makeCustomPalette(base, custom = [], now = Date.now()) {
  let id = `${CUSTOM_PREFIX}${now.toString(36)}`;
  while (custom.some(item => item.id === id)) id += 'x';
  const copy = { id, title: base.id.startsWith(CUSTOM_PREFIX) ? `${base.title}, копия` : `${base.title} (моя)`, hint: 'своя', base: base.base ?? base.id, dark: Boolean(base.dark), rim: rimFor(Boolean(base.dark)) };
  for (const key of COLOR_KEYS) copy[key] = normalizeHex(base[key]) ?? paletteById(copy.base)[key];
  return copy;
}

/** Чистит сохранённые свои палитры: битый цвет берётся из палитры-основы, чужие поля выбрасываются. */
export function sanitizeCustomPalettes(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const raw of list) {
    if (!raw || typeof raw !== 'object' || typeof raw.id !== 'string' || !raw.id.startsWith(CUSTOM_PREFIX) || seen.has(raw.id)) continue;
    seen.add(raw.id);
    const base = paletteById(typeof raw.base === 'string' ? raw.base : DEFAULT_PALETTE);
    const dark = typeof raw.dark === 'boolean' ? raw.dark : base.dark;
    const clean = { id: raw.id, title: String(raw.title ?? '').trim().slice(0, 60) || 'Моя палитра', hint: 'своя', base: base.id, dark, rim: rimFor(dark) };
    for (const key of COLOR_KEYS) clean[key] = normalizeHex(raw[key]) ?? base[key];
    out.push(clean);
  }
  return out;
}

/** Переключатель «тёмная»: меняет и полупрозрачный ободок. */
export function setCustomDark(palette, dark) {
  palette.dark = Boolean(dark);
  palette.rim = rimFor(palette.dark);
}

const enc = color => color.replace('#', '%23');
const PAW = "%3Cellipse cx='12' cy='15.5' rx='5' ry='4.2'/%3E%3Cellipse cx='5.6' cy='10' rx='2' ry='2.6'/%3E%3Cellipse cx='9.4' cy='6.2' rx='2' ry='2.7'/%3E%3Cellipse cx='14.6' cy='6.2' rx='2' ry='2.7'/%3E%3Cellipse cx='18.4' cy='10' rx='2' ry='2.6'/%3E";
const svg = body => `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' ${body}%3C/svg%3E")`;

/** Картинки палитры: лапка, бледные лапки фона, белая лапка, ушки. */
export function paletteImages(p) {
  return {
    '--pud-paw': svg(`viewBox='0 0 24 24' fill='${enc(p.accent)}'%3E${PAW}`),
    '--pud-paw-faint': svg(`viewBox='0 0 120 120' fill='${enc(p.accent2)}' fill-opacity='${p.dark ? 0.2 : 0.28}'%3E%3Cg transform='translate(18 20) rotate(-14 12 12)'%3E${PAW}%3C/g%3E%3Cg transform='translate(76 72) rotate(12 12 12)'%3E${PAW}%3C/g%3E`),
    '--pud-paw-white': svg(`viewBox='0 0 24 24' fill='${enc(p.onAccent)}'%3E${PAW}`),
    '--pud-ears': svg(`viewBox='0 0 80 22'%3E%3Cg stroke='${enc(p.line)}' stroke-width='1.2' stroke-linejoin='round'%3E%3Cpath d='M3 22 Q8 3 15 1.5 Q22 3 27 22Z' fill='${enc(p.tint2)}'/%3E%3Cpath d='M53 22 Q58 3 65 1.5 Q72 3 77 22Z' fill='${enc(p.tint2)}'/%3E%3C/g%3E%3Cg fill='${enc(p.accent3)}'%3E%3Cpath d='M9 22 Q12 9 15 8 Q18 9 21 22Z'/%3E%3Cpath d='M59 22 Q62 9 65 8 Q68 9 71 22Z'/%3E%3C/g%3E`),
  };
}

/**
 * Переменные палитры для body.style. «Пудре» они не нужны: она уже в style.css.
 * @param {string|object} idOrPalette id палитры или сама палитра
 * @param {object[]} [custom] свои палитры, среди которых тоже искать id
 */
export function paletteVars(idOrPalette, custom = []) {
  const p = typeof idOrPalette === 'object' && idOrPalette ? idOrPalette : paletteById(idOrPalette, custom);
  if (p.id === DEFAULT_PALETTE) return {};
  const glass = hexToRgb(p.glass);
  const [r, g, b] = hexToRgb(p.accent).split(' ');
  return {
    '--pud-bg': p.bg,
    '--pud-glass': `rgb(${glass} / ${p.dark ? 0.62 : 0.46})`,
    '--pud-glass-hi': `rgb(${glass} / ${p.dark ? 0.86 : 0.78})`,
    '--pud-glass-lo': `rgb(${glass} / ${p.dark ? 0.4 : 0.28})`,
    '--pud-rim': p.rim,
    '--pud-line': p.line, '--pud-line2': p.line2,
    '--pud-ink': p.ink, '--pud-ink2': p.ink2, '--pud-tech': p.tech,
    '--pud-rose': p.accent, '--pud-rose2': p.accent2, '--pud-rose3': p.accent3,
    '--pud-lilac': p.lilac, '--pud-mint': p.mint, '--pud-butter': p.butter, '--pud-danger': p.danger,
    '--pud-narr': p.narr, '--pud-speech': p.speech, '--pud-think': p.think, '--pud-skip': p.skip,
    '--pud-card': p.card, '--pud-on-accent': p.onAccent,
    '--pud-tint': p.tint, '--pud-tint2': p.tint2, '--pud-puffline': p.puffline,
    '--pud-lilac-soft': p.lilacSoft, '--pud-mint-soft': p.mintSoft, '--pud-mint-ink': p.mintInk,
    '--pud-butter-soft': p.butterSoft, '--pud-butter-ink': p.butterInk,
    '--pud-cat-fur': p.catFur, '--pud-cat-eye': p.catEye,
    '--pud-card-rgb': hexToRgb(p.card), '--pud-glass-rgb': glass, '--pud-shade-rgb': hexToRgb(p.shade),
    '--pud-rose-rgb': hexToRgb(p.accent), '--pud-rose2-rgb': hexToRgb(p.accent2), '--pud-rose3-rgb': hexToRgb(p.accent3),
    '--pud-lilac-soft-rgb': hexToRgb(p.lilacSoft), '--pud-mint-soft-rgb': hexToRgb(p.mintSoft), '--pud-butter-soft-rgb': hexToRgb(p.butterSoft),
    '--SmartThemeCheckboxBgColorR': r, '--SmartThemeCheckboxBgColorG': g, '--SmartThemeCheckboxBgColorB': b,
    ...paletteImages(p),
  };
}
