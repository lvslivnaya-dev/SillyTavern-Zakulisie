import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import { PALETTES, paletteVars } from '../src/pud/core/palettes.js';
import { migrateSettings } from '../src/pud/core/settings.js';
import { DARK_CLASS, startPalette } from '../src/pud/ui/palette.js';

const CSS = readFileSync(new URL('../style/pud.css', import.meta.url), 'utf8');

test('палитры: пять своих и восемь из стилей, каждая задаёт все токены, которыми пользуется style.css', () => {
  assert.deepEqual(PALETTES.map(p => p.id), ['pink', 'graphite', 'noir', 'latte', 'matcha', 'poster', 'deco', 'stitch', 'note', 'cloud', 'neon', 'film', 'frost']);
  assert.deepEqual(paletteVars('pink'), {}, 'розовая уже в style.css');
  const used = new Set([...CSS.matchAll(/var\((--pud-[\w-]+)/g)].map(match => match[1]));
  for (const local of ['--pud-toast', '--pud-depth', '--pud-f-mono']) used.delete(local);
  const defined = new Set([...CSS.matchAll(/^\s*(--pud-[\w-]+):/gm)].map(match => match[1]));
  for (const name of used) assert.ok(defined.has(name), `токен ${name} используется, но не задан в style.css`);
  // цветовые токены: значение — цвет, тройка чисел или картинка
  const colorTokens = [...CSS.matchAll(/^\s*(--pud-[\w-]+):\s*(#|rgba?\(|\d+ \d+ \d+;|url\()/gm)].map(match => match[1]);
  for (const p of PALETTES.slice(1)) {
    const vars = paletteVars(p.id);
    for (const name of colorTokens) assert.ok(name in vars, `${p.id}: нет ${name}`);
    assert.match(vars['--pud-card-rgb'], /^\d+ \d+ \d+$/);
    assert.match(vars['--pud-paw'], /^url\("data:image\/svg\+xml,/);
  }
});

test('в стилях не осталось литеральных цветов вне определения токенов', () => {
  const body = CSS.replace(/\/\*[\s\S]*?\*\//g, '').split('\n')
    .filter(line => !/^\s*--pud-[\w-]+:\s*(#[0-9a-fA-F]+|rgba?\([^)]*\)|[\d ]+)\s*;\s*$/.test(line) && !line.includes('url("data:'));
  const left = body.filter(line => /#[0-9a-fA-F]{3,8}\b|rgba?\(\s*\d/.test(line) && !/#000\b/.test(line));
  assert.deepEqual(left, []);
});

test('выбор палитры ставит переменные на body, запоминается, откат возвращает розовую', () => {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const settings = migrateSettings({});
  const tabs = {};
  const shared = { hub: { addTab: (id) => { const pane = document.createElement('div'); document.body.append(pane); tabs[id] = pane; return { pane, remove: () => pane.remove() }; } } };
  let saved = 0;
  const undo = startPalette(document, { settings, save: () => { saved++; }, shared });
  assert.equal(document.body.style.getPropertyValue('--pud-bg'), '');
  tabs.palette.querySelector('[data-palette="noir"]').click();
  assert.equal(settings.palette, 'noir');
  assert.equal(saved, 1);
  assert.equal(document.body.style.getPropertyValue('--pud-bg'), '#111113');
  assert.ok(document.body.classList.contains(DARK_CLASS));
  assert.equal(tabs.palette.querySelector('.pud-pal.on').dataset.palette, 'noir');
  tabs.palette.querySelector('[data-palette="latte"]').click();
  assert.equal(document.body.classList.contains(DARK_CLASS), false);
  undo();
  assert.equal(document.body.style.getPropertyValue('--pud-bg'), '');
  assert.equal(document.body.style.getPropertyValue('--pud-paw'), '');
});

test('коды цветов: короткие, без решётки и мусор', async () => {
  const { normalizeHex } = await import('../src/pud/core/palettes.js');
  assert.equal(normalizeHex('#F8C'), '#ff88cc');
  assert.equal(normalizeHex(' e8899F '), '#e8899f');
  assert.equal(normalizeHex('#12345'), null);
  assert.equal(normalizeHex('red;background:url(x)'), null);
});

test('сохранённые свои палитры чистятся: битый цвет берётся из основы, чужие id выкидываются', async () => {
  const { COLOR_KEYS, sanitizeCustomPalettes, paletteById } = await import('../src/pud/core/palettes.js');
  const out = sanitizeCustomPalettes([
    { id: 'my-a', title: 'Моя', base: 'noir', dark: true, bg: '#123', narr: 'нет", onclick="x' },
    { id: 'pink', title: 'чужая' },
    { id: 'my-a', title: 'дубль' },
    null,
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].bg, '#112233');
  assert.equal(out[0].narr, paletteById('noir').narr);
  for (const key of COLOR_KEYS) assert.match(out[0][key], /^#[0-9a-f]{6}$/);
  // редактор покрывает все цвета встроенных палитр, кроме полупрозрачного rim
  const builtIn = Object.keys(paletteById('pink')).filter(key => !['id', 'title', 'hint', 'dark', 'rim'].includes(key));
  assert.deepEqual([...COLOR_KEYS].sort(), builtIn.sort());
});

test('своя палитра: копия текущей, цвет кодом и пипеткой, тёмная, удаление в два нажатия', () => {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const settings = migrateSettings({});
  assert.deepEqual(settings.customPalettes, []);
  let pane;
  const shared = { hub: { addTab: () => { pane = document.createElement('div'); document.body.append(pane); return { pane, remove: () => pane.remove() }; } } };
  let saved = 0;
  const undo = startPalette(document, { settings, save: () => { saved++; }, shared });
  pane.querySelector('[data-palette="latte"]').click();
  pane.querySelector('[data-pal-new]').click();
  assert.equal(settings.customPalettes.length, 1);
  const mine = settings.customPalettes[0];
  assert.equal(settings.palette, mine.id);
  assert.equal(mine.base, 'latte');
  assert.equal(document.body.style.getPropertyValue('--pud-bg'), '#f3ebe1');

  const text = pane.querySelector('[data-color="bg"] [data-color-text]');
  text.value = '#abc';
  text.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
  assert.equal(mine.bg, '#aabbcc');
  assert.equal(document.body.style.getPropertyValue('--pud-bg'), '#aabbcc');
  assert.equal(pane.querySelector('[data-color="bg"] [data-color-pick]').value, '#aabbcc');

  text.value = 'zzz';
  text.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
  assert.ok(pane.querySelector('[data-color="bg"]').classList.contains('bad'));
  assert.equal(mine.bg, '#aabbcc', 'мусор не применяется');
  text.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  assert.equal(text.value, '#aabbcc', 'при уходе с поля код возвращается');

  const pick = pane.querySelector('[data-color="narr"] [data-color-pick]');
  pick.value = '#ff0000';
  pick.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
  assert.equal(document.body.style.getPropertyValue('--pud-narr'), '#ff0000');

  const dark = pane.querySelector('[data-pal-dark]');
  dark.checked = true;
  dark.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  assert.ok(document.body.classList.contains(DARK_CLASS));
  assert.ok(saved >= 3);

  pane.querySelector('[data-pal-del]').click();
  assert.equal(settings.customPalettes.length, 1, 'первое нажатие только спрашивает');
  pane.querySelector('[data-pal-del]').click();
  assert.equal(settings.customPalettes.length, 0);
  assert.equal(settings.palette, 'latte');
  undo();
  assert.equal(document.body.style.getPropertyValue('--pud-bg'), '');
});

test('своя палитра переживает перезапуск', () => {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const settings = migrateSettings({ palette: 'my-x', customPalettes: [{ id: 'my-x', title: 'X', base: 'pink', bg: '#010203' }] });
  const undo = startPalette(document, { settings, save: () => {} });
  assert.equal(document.body.style.getPropertyValue('--pud-bg'), '#010203');
  undo();
});

test('палитра по описанию: запрос, разбор ответа, подтяжка контраста, новая своя палитра', async () => {
  const { buildPalettePrompt, parsePaletteReply, contrast } = await import('../src/pud/core/palette-ai.js');
  const { paletteById: byId, COLOR_KEYS } = await import('../src/pud/core/palettes.js');
  const asked = buildPalettePrompt('молочно-розовая', byId('pink'));
  assert.match(asked.prompt, /молочно-розовая/);
  for (const key of COLOR_KEYS) assert.ok(asked.systemPrompt.includes(`- ${key}:`), key);
  assert.throws(() => parsePaletteReply('не знаю'));

  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const settings = migrateSettings({});
  let pane;
  const shared = { hub: { addTab: () => { pane = document.createElement('div'); document.body.append(pane); return { pane, remove: () => pane.remove() }; } } };
  let request;
  const reply = '```json\n{"title":"Молочный","dark":false,"bg":"#fff6f2","card":"#fffdfb","narr":"#fff0f0","speech":"#7a9a50","think":"#7a4a90"}\n```';
  const undo = startPalette(document, { settings, save: () => {}, shared, generate: async opts => { request = opts; return reply; } });
  const input = pane.querySelector('[data-pal-desc]');
  input.value = 'молочно-розовая';
  input.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
  pane.querySelector('[data-pal-gen]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.match(request.prompt, /молочно-розовая/);
  const made = settings.customPalettes.at(-1);
  assert.equal(made.title, 'Молочный');
  assert.equal(settings.palette, made.id);
  assert.equal(made.bg, '#fff6f2');
  assert.notEqual(made.narr, '#fff0f0', 'светлый текст на светлом фоне подтянут');
  assert.ok(contrast(made.narr, made.card) >= 3.5);
  assert.equal(made.lilac, byId('pink').lilac, 'недостающий цвет взят из прошлой палитры');
  assert.equal(document.body.style.getPropertyValue('--pud-bg'), '#fff6f2');
  assert.match(pane.querySelector('.pud-palai-note').textContent, /Готово/);
  undo();
});

test('палитра по описанию: ошибка модели не ломает вкладку', async () => {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const settings = migrateSettings({});
  let pane;
  const shared = { hub: { addTab: () => { pane = document.createElement('div'); document.body.append(pane); return { pane, remove: () => pane.remove() }; } } };
  const original = console.error; console.error = () => {};
  try {
    const undo = startPalette(document, { settings, save: () => {}, shared, generate: async () => { throw new Error('нет соединения'); } });
    const input = pane.querySelector('[data-pal-desc]');
    input.value = 'мятная';
    input.dispatchEvent(new document.defaultView.Event('input', { bubbles: true }));
    pane.querySelector('[data-pal-gen]').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(settings.customPalettes.length, 0);
    assert.match(pane.querySelector('.pud-palai-note').textContent, /нет соединения/);
    assert.equal(pane.querySelector('[data-pal-gen]').disabled, false);
    undo();
  } finally { console.error = original; }
});

test('лапки на фоне и в чате выключаются галочками и запоминаются', async () => {
  const { NO_PAW_CLASSES } = await import('../src/pud/ui/palette.js');
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const settings = migrateSettings({});
  assert.deepEqual(settings.paws, { background: true, chat: true });
  let pane;
  const shared = { hub: { addTab: () => { pane = document.createElement('div'); document.body.append(pane); return { pane, remove: () => pane.remove() }; } } };
  let saved = 0;
  const undo = startPalette(document, { settings, save: () => { saved++; }, shared });
  const box = pane.querySelector('[data-paws="background"]');
  assert.equal(box.checked, true);
  box.checked = false;
  box.dispatchEvent(new document.defaultView.Event('change', { bubbles: true }));
  assert.equal(settings.paws.background, false);
  assert.equal(settings.paws.chat, true);
  assert.ok(document.body.classList.contains(NO_PAW_CLASSES.background));
  assert.equal(document.body.classList.contains(NO_PAW_CLASSES.chat), false);
  assert.equal(saved, 1);
  undo();
  assert.equal(document.body.classList.contains(NO_PAW_CLASSES.background), false);

  const again = startPalette(document, { settings: migrateSettings({ paws: { chat: false } }), save: () => {} });
  assert.ok(document.body.classList.contains(NO_PAW_CLASSES.chat));
  assert.equal(document.body.classList.contains(NO_PAW_CLASSES.background), false);
  again();
});

test('палитра по описанию: названные цвета — основа; тёмный фон не пускает белую подложку, недостающее берётся из тёмного образца', async () => {
  const { buildPalettePrompt, paletteFromReply, contrast } = await import('../src/pud/core/palette-ai.js');
  const { paletteById: byId } = await import('../src/pud/core/palettes.js');
  const asked = buildPalettePrompt('бордовый и чёрный', byId('pink'));
  assert.match(asked.systemPrompt, /THE USER'S COLORS ARE THE THEME/);
  assert.match(asked.systemPrompt, /Do NOT bring in white/);
  assert.ok(!asked.systemPrompt.includes(byId('pink').bg), 'текущая светлая палитра не лежит в запросе образцом');
  // the model paints a dark background but lets a white card through and leaves most keys out; the current palette is the light pink one
  const { palette, missing, darkened, given } = paletteFromReply({ given: ['#5a0f1f', '#0d0b0c'], dark: false, bg: '#120a0c', card: '#ffffff', ink: '#f2e6e8', accent: '#9b1d35' }, byId('pink'));
  assert.equal(palette.dark, true, 'тёмной её делает фон, а не отметка модели');
  assert.deepEqual(given, ['#5a0f1f', '#0d0b0c']);
  assert.ok(missing.length > 10);
  assert.ok(darkened.includes('card'));
  assert.notEqual(palette.card, '#ffffff');
  assert.ok(contrast(palette.ink, palette.card) >= 4.5);
  for (const key of ['glass', 'tint', 'tint2', 'lilacSoft', 'mintSoft', 'butterSoft']) assert.ok(contrast(palette[key], '#000000') < 3.2, `${key} тёмный: ${palette[key]}`);
  assert.equal(palette.accent, '#9b1d35', 'названный цвет не тронут');
  assert.equal(palette.bg, '#120a0c');
});

const pixels = (parts, total = 400) => {
  const data = new Uint8ClampedArray(total * 4);
  let at = 0;
  for (const [share, rgb] of parts) for (let i = 0; i < Math.round(total * share); i++, at += 4) { data[at] = rgb[0]; data[at + 1] = rgb[1]; data[at + 2] = rgb[2]; data[at + 3] = 255; }
  return data;
};

test('палитра под фон: главные цвета берутся из пикселей, тема по яркости картинки', async () => {
  const { dominantColors, paletteFromImage, toHsl } = await import('../src/pud/core/palette-image.js');
  const { contrast } = await import('../src/pud/core/palette-ai.js');
  const { paletteById: byId } = await import('../src/pud/core/palettes.js');
  // a dark picture: night blue sky and a warm orange lamp
  const found = dominantColors(pixels([[0.7, [16, 24, 58]], [0.2, [30, 40, 90]], [0.1, [240, 140, 40]]]));
  assert.ok(found.brightness < 0.3);
  assert.equal(found.colors[0].share > 0.5, true);
  const made = paletteFromImage(found, byId('pink'), [], 'Под фон: ночь');
  assert.equal(made.dark, true, 'тёмная картинка: тёмная тема');
  assert.equal(made.palette.dark, true);
  assert.equal(made.palette.title, 'Под фон: ночь');
  const hueOf = hex => toHsl(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)).h;
  assert.ok(Math.abs(hueOf(made.palette.bg) - 227) < 15, `фон синий: ${made.palette.bg}`);
  assert.ok(Math.abs(hueOf(made.palette.accent) - 30) < 15, `акцент оранжевый: ${made.palette.accent}`);
  assert.ok(contrast(made.palette.ink, made.palette.card) >= 4.5);
  assert.ok(contrast(made.palette.narr, made.palette.card) >= 3.5);
  assert.ok(contrast(made.palette.bg, '#000000') < 1.5, 'фон почти чёрный, белого нет');
  // a light picture: a pale pink wall with a green plant
  const light = paletteFromImage(dominantColors(pixels([[0.8, [250, 232, 238]], [0.2, [90, 160, 90]]])), byId('graphite'));
  assert.equal(light.dark, false);
  assert.ok(contrast(light.palette.ink, light.palette.card) >= 4.5);
  assert.equal(paletteFromImage(dominantColors(new Uint8ClampedArray(16)), byId('pink')), null, 'прозрачная картинка: брать нечего');
});

test('кнопка «Подобрать под фон»: новая своя палитра без модели; ошибка чтения не ломает вкладку', async () => {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const settings = migrateSettings({});
  let pane;
  const shared = { hub: { addTab: () => { pane = document.createElement('div'); document.body.append(pane); return { pane, remove: () => pane.remove() }; } } };
  let fail = false;
  const readBackground = async () => { if (fail) throw new Error('сейчас стоит не картинка'); return { data: pixels([[0.8, [60, 20, 30]], [0.2, [200, 60, 90]]]), name: 'вишня' }; };
  const original = console.error; console.error = () => {};
  try {
    const undo = startPalette(document, { settings, save: () => {}, shared, readBackground });
    assert.ok(pane.querySelector('[data-pal-bg]'), 'кнопка есть и без подключённой модели');
    pane.querySelector('[data-pal-bg]').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    const made = settings.customPalettes.at(-1);
    assert.equal(made.title, 'Под фон: вишня');
    assert.equal(settings.palette, made.id);
    assert.equal(made.dark, true);
    assert.match(pane.querySelector('.pud-palbg-note').textContent, /Готово/);
    fail = true;
    pane.querySelector('[data-pal-bg]').click();
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.equal(settings.customPalettes.length, 1);
    assert.match(pane.querySelector('.pud-palbg-note').textContent, /Не вышло: сейчас стоит не картинка/);
    assert.equal(pane.querySelector('[data-pal-bg]').disabled, false);
    undo();
  } finally { console.error = original; }
});

test('палитра под фон: другой вариант меняет роли цветов картинки местами, по кругу', async () => {
  const { dominantColors, paletteFromImage, toHsl } = await import('../src/pud/core/palette-image.js');
  const { paletteById: byId } = await import('../src/pud/core/palettes.js');
  const hueOf = hex => toHsl(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)).h;
  const gap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
  // a violet picture with pink flowers
  const found = dominantColors(pixels([[0.7, [70, 30, 120]], [0.3, [230, 90, 160]]]));
  const first = paletteFromImage(found, byId('pink'), [], 'Фон', 0);
  assert.equal(first.variant, 0);
  assert.ok(first.variants >= 2);
  assert.ok(gap(hueOf(first.palette.bg), 268) < 15, `фон фиолетовый: ${first.palette.bg}`);
  assert.ok(gap(hueOf(first.palette.accent), 333) < 15, `кнопки розовые: ${first.palette.accent}`);
  const swapped = paletteFromImage(found, byId('pink'), [], 'Фон', 1);
  assert.equal(swapped.variant, 1);
  assert.ok(gap(hueOf(swapped.palette.bg), 333) < 15, `теперь фон розовый: ${swapped.palette.bg}`);
  assert.ok(gap(hueOf(swapped.palette.accent), 268) < 15, `а кнопки фиолетовые: ${swapped.palette.accent}`);
  assert.equal(swapped.dark, first.dark, 'яркость картинки та же: тёмная или светлая не меняется');
  // round and round
  assert.equal(paletteFromImage(found, byId('pink'), [], 'Фон', first.variants).variant, 0);
  // one hue only: the neighbours stand in, still several variants
  const mono = dominantColors(pixels([[1, [40, 60, 140]]]));
  assert.ok(paletteFromImage(mono, byId('pink')).variants >= 4);
});

test('кнопка «Другой вариант»: переделывает палитру на месте, новая не копится', async () => {
  const { document } = new JSDOM('<!doctype html><body></body>').window;
  const settings = migrateSettings({});
  let pane;
  const shared = { hub: { addTab: () => { pane = document.createElement('div'); document.body.append(pane); return { pane, remove: () => pane.remove() }; } } };
  const readBackground = async () => ({ data: pixels([[0.7, [70, 30, 120]], [0.3, [230, 90, 160]]]), name: 'цветы' });
  const undo = startPalette(document, { settings, save: () => {}, shared, readBackground });
  assert.equal(pane.querySelector('[data-pal-bg-next]'), null, 'пока ничего не подобрано, второй кнопки нет');
  pane.querySelector('[data-pal-bg]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  const firstBg = settings.customPalettes[0].bg;
  const id = settings.customPalettes[0].id;
  assert.match(pane.querySelector('.pud-palbg-note').textContent, /Вариант 1 из/);
  pane.querySelector('[data-pal-bg-next]').click();
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(settings.customPalettes.length, 1, 'палитра переделана, а не добавлена');
  assert.equal(settings.customPalettes[0].id, id);
  assert.notEqual(settings.customPalettes[0].bg, firstBg, 'фон другого цвета');
  assert.equal(settings.palette, id);
  assert.match(pane.querySelector('.pud-palbg-note').textContent, /Вариант 2 из/);
  undo();
});
