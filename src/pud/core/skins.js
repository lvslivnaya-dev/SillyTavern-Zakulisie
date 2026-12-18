/**
 * Готовые стили оформления: палитра + вид окон и сообщений чата одним нажатием.
 * Цвета лежат в палитрах (core/palettes.js), форма — в style/pud.css под body[data-pud-skin="…"].
 * '' (пусто) — обычная Пудреница. Чистая логика без DOM.
 */
export const SKINS = Object.freeze([
  { id: 'poster', palette: 'poster', title: 'Афиша', mood: 'театр', hint: 'Бумага, чёрные рамки с тенью, пунктирные «билеты», сдержанный кирпичный' },
  { id: 'deco', palette: 'deco', title: 'Ложа', mood: 'театр', hint: 'Тёмно-синий с золотом, скошенные углы, веер на фоне' },
  { id: 'stitch', palette: 'stitch', title: 'Вышивка', mood: 'уют', hint: 'Клетка-канва, стежки вместо рамок, круглые пуговицы' },
  { id: 'note', palette: 'note', title: 'Тетрадь', mood: 'уют', hint: 'Линейка и поля, жёлтый стикер вместо заголовка, шрифт «от руки»' },
  { id: 'cloud', palette: 'cloud', title: 'Облачко', mood: 'мягкое', hint: 'Мятный и сиреневый, всё круглое и пухлое' },
  { id: 'neon', palette: 'neon', title: 'Неон', mood: 'тёмное', hint: 'Сетка, розовое и голубое свечение рамок, стекло' },
  { id: 'film', palette: 'film', title: 'Нуар', mood: 'тёмное', hint: 'Чёрное, тонкие линии, моноширинный шрифт, красная метка у реплик' },
  { id: 'frost', palette: 'frost', title: 'Матовое стекло', mood: 'строгое', hint: 'Холодный градиент, размытие, тонкие светлые кромки' },
]);

export const SKIN_IDS = Object.freeze(SKINS.map(skin => skin.id));

/** Любое значение → id известного стиля или '' (обычная Пудреница). */
export const normalizeSkin = value => (SKIN_IDS.includes(value) ? value : '');

export const skinById = id => SKINS.find(skin => skin.id === id) ?? null;
