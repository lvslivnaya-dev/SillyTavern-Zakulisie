/**
 * Палитра по описанию: «молочно-розовая» → запрос к подключённой модели → своя палитра.
 * Здесь только чистая логика: текст запроса, разбор ответа и подтяжка контраста,
 * чтобы модель не выдала светлый текст на светлом фоне.
 */
import { COLOR_GROUPS, COLOR_KEYS, makeCustomPalette, normalizeHex, paletteById, setCustomDark } from './palettes.js';

/**
 * Запрос к модели. Описание человека здесь — задание, а не настроение: названные им цвета и есть палитра, фон и подложки строятся из них.
 * Образцы только показывают формат (один тёмный, один светлый): текущую палитру в образец не кладу, иначе модель копирует её светлый розовый.
 * base остаётся в сигнатуре ради вызова из окна, на запрос он не влияет.
 */
export function buildPalettePrompt(description, base) {
  const roles = COLOR_GROUPS.flatMap(group => group.fields.map(([key, label, where]) => `- ${key}: ${label} — ${where}`)).join('\n');
  const sampleOf = id => { const item = paletteById(id); return JSON.stringify({ given: ['#…'], title: item.title, dark: item.dark, ...Object.fromEntries(COLOR_KEYS.map(key => [key, item[key]])) }); };
  const systemPrompt = [
    'You are a UI color designer. The user describes a theme for a chat app. You answer with one JSON object and nothing else.',
    'THE USER\'S COLORS ARE THE THEME. Treat the description as a strict specification, not as a mood:',
    '- First list every color the user named or implied as "#rrggbb" in "given", most important first (a color name like "бордовый" or "ночной синий" becomes a hex).',
    '- The page background (bg), the surfaces (glass, card, tint, tint2, lilacSoft, mintSoft, butterSoft, accent3) and the accents must be built from those colors: the colors themselves or their lighter/darker shades. The first color of "given" is the dominant one.',
    '- Do NOT bring in white, black, gray, beige, pastel pink or any hue the user did not name or imply. Neutral tones are allowed only as very dark or very light shades of the named colors. No white surfaces unless the user asked for white or light.',
    '- Do NOT make the theme "cozy", "soft" or "pastel" by default. If the user named dark or saturated colors, the theme is dark.',
    '- "dark": true when the named colors are dark or the user says dark/night/black; false only when the description is light (white, milk, pastel, light). When in doubt and the colors are deep or saturated, choose dark.',
    '- In a dark theme every surface (bg, glass, card, tint, tint2, lilacSoft, mintSoft, butterSoft, accent3) is dark, and text is light, tinted toward the user\'s colors. In a light theme every surface is light.',
    'Keys of the object: "given", "title" (short theme name in Russian, 1-3 words), "dark", and every color key below as "#rrggbb".',
    'Color roles (descriptions are in Russian):',
    roles,
    'Readability: text colors (ink, ink2, narr, speech, think) must be clearly readable on "card" and on "lilacSoft"; "onAccent" must be readable on "accent" and "accent2".',
    'narr, speech and think must differ from each other so a reader can tell narration, speech and thoughts apart.',
    `Examples of the FORMAT only (do not reuse their colors):\n${sampleOf('graphite')}\n${sampleOf('latte')}`,
  ].join('\n');
  const prompt = `The user's description of the theme: «${String(description).trim()}». Use exactly these colors for the background, surfaces and accents. Reply with the JSON object only.`;
  return { systemPrompt, prompt };
}

/** Достаёт объект из ответа модели: снимает ```json, берёт от первой { до последней }. */
export function parsePaletteReply(text) {
  const raw = String(text ?? '');
  const start = raw.indexOf('{');
  const end = raw.lastIndexOf('}');
  if (start < 0 || end <= start) throw new Error('в ответе модели нет JSON');
  const data = JSON.parse(raw.slice(start, end + 1));
  if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('ответ модели — не объект');
  return data;
}

const channel = value => {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const rgb = hex => [1, 3, 5].map(index => parseInt(hex.slice(index, index + 2), 16));
const toHex = parts => `#${parts.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')}`;
const luminance = hex => {
  const [r, g, b] = rgb(hex).map(channel);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Контраст по WCAG: 1 — одинаковые цвета, 21 — чёрный на белом. */
export function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Тянет цвет к чёрному или белому (куда дальше от фонов), пока он не станет читаемым на всех фонах. */
function pushReadable(color, backgrounds, min) {
  if (backgrounds.every(bg => contrast(color, bg) >= min)) return color;
  const avgBg = backgrounds.reduce((sum, bg) => sum + luminance(bg), 0) / backgrounds.length;
  const target = avgBg > 0.4 ? [0, 0, 0] : [255, 255, 255];
  const from = rgb(color);
  let out = color;
  for (let step = 1; step <= 20; step++) {
    const t = step / 20;
    out = toHex(from.map((v, i) => v + (target[i] - v) * t));
    if (backgrounds.every(bg => contrast(out, bg) >= min)) break;
  }
  return out;
}

/** Пары «текст — фоны — минимальный контраст», которые проверяются у сгенерированной палитры. */
const READABLE = [
  ['ink', ['card', 'lilacSoft'], 4.5],
  ['narr', ['card', 'lilacSoft'], 3.5],
  ['speech', ['card', 'lilacSoft'], 3.5],
  ['think', ['card', 'lilacSoft'], 3.5],
  ['ink2', ['card'], 3.5],
  ['tech', ['card'], 2.5],
  ['accent2', ['card'], 2.5],
  ['onAccent', ['accent', 'accent2'], 2.5],
  ['mintInk', ['mintSoft'], 3.5],
  ['butterInk', ['butterSoft'], 3.5],
];

/** Подтягивает нечитаемые цвета. Возвращает ключи, которые пришлось поправить. */
export function ensureReadable(palette) {
  const fixed = [];
  for (const [key, bgKeys, min] of READABLE) {
    const next = pushReadable(palette[key], bgKeys.map(bg => palette[bg]), min);
    if (next !== palette[key]) { palette[key] = next; fixed.push(key); }
  }
  return fixed;
}

/** Что считается тёмным фоном: относительная яркость ниже. */
const DARK_BELOW = 0.3;
/** Подложки тёмной темы: ярче этого предела они не бывают, всё, что светлее, затемняется в тот же оттенок (так белая подложка не просачивается). */
const DARK_SURFACES = [['bg', 0.1], ['glass', 0.12], ['card', 0.14], ['tint', 0.16], ['tint2', 0.16], ['lilacSoft', 0.16], ['mintSoft', 0.16], ['butterSoft', 0.16], ['accent3', 0.18], ['line2', 0.18], ['line', 0.22]];

/** Тянет цвет к чёрному, пока яркость не опустится до предела; оттенок сохраняется. */
function darken(color, max) {
  if (luminance(color) <= max) return color;
  const from = rgb(color);
  let out = color;
  for (let step = 1; step <= 40; step++) {
    out = toHex(from.map(v => v * (1 - step / 40)));
    if (luminance(out) <= max) break;
  }
  return out;
}

/**
 * Своя палитра из ответа модели. Цвет, которого нет или который битый, берётся из base: той же светлоты, что и ответ
 * (у тёмного ответа и светлой base берётся тёмный образец, иначе белая подложка попала бы в тёмную тему).
 * Тёмная она или светлая, решает фон, который выдала модель, а не её отметка dark: фон и отметка не должны спорить.
 * @returns {{ palette: object, missing: string[], fixed: string[], darkened: string[], given: string[] }}
 */
export function paletteFromReply(data, base, custom = [], description = '') {
  const bg = normalizeHex(data.bg);
  const dark = bg ? luminance(bg) < DARK_BELOW : (typeof data.dark === 'boolean' ? data.dark : Boolean(base.dark));
  const seed = Boolean(base.dark) === dark ? base : paletteById(dark ? 'graphite' : 'latte');
  const palette = makeCustomPalette(seed, custom);
  setCustomDark(palette, dark);
  const missing = [];
  for (const key of COLOR_KEYS) {
    const hex = normalizeHex(data[key]);
    if (hex) palette[key] = hex; else missing.push(key);
  }
  const given = (Array.isArray(data.given) ? data.given : []).map(normalizeHex).filter(Boolean);
  const title = typeof data.title === 'string' && data.title.trim() ? data.title : description;
  palette.title = String(title || palette.title).trim().slice(0, 60);
  palette.hint = 'своя, по описанию';
  const darkened = [];
  if (dark) for (const [key, max] of DARK_SURFACES) { const next = darken(palette[key], max); if (next !== palette[key]) { palette[key] = next; darkened.push(key); } }
  const fixed = ensureReadable(palette);
  return { palette, missing, fixed, darkened, given };
}
