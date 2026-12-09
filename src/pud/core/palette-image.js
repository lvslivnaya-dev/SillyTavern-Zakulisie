/**
 * Палитра под картинку фона. Модель здесь не нужна: цвета достаются из самих пикселей картинки, а палитра собирается по правилам,
 * поэтому основа всегда цвета картинки, а не чьё-то «уютное» умолчание. Чистая логика: на вход пиксели RGBA, на выход палитра.
 */
import { makeCustomPalette, paletteById, setCustomDark } from './palettes.js';
import { ensureReadable } from './palette-ai.js';

const hex2 = value => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, '0');
const toHex = (r, g, b) => `#${hex2(r)}${hex2(g)}${hex2(b)}`;

/** RGB (0..255) → { h: 0..360, s: 0..1, l: 0..1 }. */
export function toHsl(r, g, b) {
  const [R, G, B] = [r, g, b].map(v => v / 255);
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h;
  if (max === R) h = ((G - B) / d) % 6;
  else if (max === G) h = (B - R) / d + 2;
  else h = (R - G) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

/** Оттенок, насыщенность, светлота → «#rrggbb». */
export function hsl(h, s, l) {
  const hue = ((h % 360) + 360) % 360;
  const sat = Math.min(1, Math.max(0, s));
  const lig = Math.min(1, Math.max(0, l));
  const c = (1 - Math.abs(2 * lig - 1)) * sat;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lig - c / 2;
  const [r, g, b] = hue < 60 ? [c, x, 0] : hue < 120 ? [x, c, 0] : hue < 180 ? [0, c, x] : hue < 240 ? [0, x, c] : hue < 300 ? [x, 0, c] : [c, 0, x];
  return toHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

const distance = (a, b) => Math.hypot(a.r - b.r, a.g - b.g, a.b - b.b);

/**
 * Главные цвета картинки. Пиксели складываются в корзины по 4 бита на канал, корзины похожих цветов сливаются.
 * @param {ArrayLike<number>} data RGBA, как в ImageData.data
 * @returns {{ colors: Array<{ hex: string, share: number, h: number, s: number, l: number }>, brightness: number }} цвета от самого весомого; brightness 0..1 — средняя яркость картинки
 */
export function dominantColors(data, count = 6) {
  const buckets = new Map();
  let total = 0;
  let sum = 0;
  for (let at = 0; at + 3 < data.length; at += 4) {
    if (data[at + 3] < 128) continue;
    const r = data[at]; const g = data[at + 1]; const b = data[at + 2];
    total += 1;
    sum += 0.299 * r + 0.587 * g + 0.114 * b;
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4);
    const bucket = buckets.get(key) ?? { n: 0, r: 0, g: 0, b: 0 };
    bucket.n += 1; bucket.r += r; bucket.g += g; bucket.b += b;
    buckets.set(key, bucket);
  }
  if (!total) return { colors: [], brightness: 0.5 };
  const list = [...buckets.values()].map(item => ({ n: item.n, r: item.r / item.n, g: item.g / item.n, b: item.b / item.n })).sort((a, b) => b.n - a.n);
  const clusters = [];
  for (const item of list) {
    const near = clusters.find(cluster => distance(cluster, item) < 56);
    if (near) {
      const n = near.n + item.n;
      near.r = (near.r * near.n + item.r * item.n) / n; near.g = (near.g * near.n + item.g * item.n) / n; near.b = (near.b * near.n + item.b * item.n) / n; near.n = n;
    } else clusters.push({ ...item });
  }
  clusters.sort((a, b) => b.n - a.n);
  const colors = clusters.slice(0, count).map(item => ({ hex: toHex(item.r, item.g, item.b), share: item.n / total, ...toHsl(item.r, item.g, item.b) }));
  return { colors, brightness: sum / total / 255 };
}

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/** Градусы между двумя оттенками, 0..180. */
const hueGap = (a, b) => { const d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

/** Какими оттенками красить: главный (фон), акцент (самый яркий заметный), второй и третий (речь, мысли, второстепенное). */
function pickHues(colors, variant = 0) {
  const main = colors[0];
  // the accent is what stands out: lively, not nearly black or white, and better of another hue than the background colour
  const colorful = colors.filter(item => item.s >= 0.2 && item.l > 0.22 && item.l < 0.9);
  const score = item => (item.share ** 0.4) * item.s * (1 - Math.abs(item.l - 0.55)) * (0.6 + (main.s >= 0.12 ? hueGap(item.h, main.h) / 180 : 0.4));
  const accent0 = [...colorful].sort((a, b) => score(b) - score(a))[0] ?? main;
  const neutral = main.s < 0.12;

  // the pool of hues of the picture: the ones that colour the background and the buttons trade places between variants
  const pool = [];
  for (const item of [neutral ? accent0 : main, accent0, ...colors]) if (item.s >= 0.12 && !pool.some(other => hueGap(other.h, item.h) < 20)) pool.push(item);
  if (pool.length < 2) { // one hue in the picture: the neighbours of it stand in
    const only = pool[0] ?? accent0;
    const s = Math.max(only.s, 0.45);
    pool.splice(0, pool.length, only, { h: only.h + 40, s, l: 0.5, share: 0 }, { h: only.h - 40, s, l: 0.5, share: 0 }, { h: only.h + 180, s, l: 0.5, share: 0 });
  }
  const pairs = []; // [background hue, accent hue]: the picture's own pair first, then it swapped, then the others
  for (let j = 1; j < pool.length; j++) for (let i = 0; i < j; i++) pairs.push([i, j], [j, i]);
  const count = Math.min(pairs.length, 12);
  const at = ((variant % count) + count) % count;

  if (at === 0) {
    const rest = colors.filter(item => item !== accent0 && item.s >= 0.12);
    const second = rest.find(item => hueGap(item.h, accent0.h) >= 25) ?? { h: accent0.h + 45, s: accent0.s };
    const third = rest.find(item => item !== second && hueGap(item.h, accent0.h) >= 25 && hueGap(item.h, second.h) >= 25) ?? { h: accent0.h - 45, s: accent0.s };
    return { accent: accent0, second, third, hue: neutral ? accent0.h : main.h, tint: neutral ? Math.min(0.12, main.s + 0.04) : clamp(main.s, 0.2, 0.55), variant: at, variants: count };
  }
  const [bgAt, accentAt] = pairs[at];
  const bgItem = pool[bgAt];
  const accent = pool[accentAt];
  const others = pool.filter((_, index) => index !== bgAt && index !== accentAt);
  const second = others.find(item => hueGap(item.h, accent.h) >= 25) ?? { h: accent.h + 45, s: accent.s };
  const third = others.find(item => item !== second && hueGap(item.h, accent.h) >= 25 && hueGap(item.h, second.h) >= 25) ?? { h: accent.h - 45, s: accent.s };
  return { accent, second, third, hue: bgItem.h, tint: clamp(bgItem.s, 0.2, 0.55), variant: at, variants: count };
}

/**
 * Палитра из цветов картинки. Темнее картинка средней яркости — тема тёмная, светлее — светлая (это можно переключить в редакторе палитры).
 * Фон, подложки и тени идут оттенком главного цвета картинки, акценты и цвета текста сообщений оттенками самых заметных.
 * variant: 0 — как картинка сама (фон главным цветом, кнопки самым заметным); следующие меняют цвета ролями местами: фон одним оттенком картинки, кнопки другим, потом наоборот и т. д. По кругу.
 * @returns {{ palette: object, dark: boolean, colors: string[], variant: number, variants: number } | null} null, если на картинке нечего взять (она пустая или прозрачная)
 */
export function paletteFromImage({ colors, brightness }, base, custom = [], title = '', variant = 0) {
  if (!colors?.length) return null;
  const dark = brightness < 0.5;
  const seed = Boolean(base.dark) === dark ? base : paletteById(dark ? 'graphite' : 'latte');
  const palette = makeCustomPalette(seed, custom);
  setCustomDark(palette, dark);
  const { accent, second, third, hue, tint, variant: at, variants } = pickHues(colors, variant);
  const a = accent.h; const b = second.h; const c = third.h;
  const sat = clamp(accent.s, 0.45, 0.85);
  if (dark) {
    Object.assign(palette, {
      bg: hsl(hue, tint, 0.07), glass: hsl(hue, tint, 0.1), card: hsl(hue, tint, 0.135), line: hsl(hue, tint * 0.7, 0.25), line2: hsl(hue, tint * 0.7, 0.18),
      shade: '#000000', puffline: hsl(hue, tint, 0.04),
      tint: hsl(a, tint, 0.18), tint2: hsl(a, tint, 0.135), lilacSoft: hsl(b, tint, 0.17), accent3: hsl(a, tint, 0.24),
      ink: hsl(hue, 0.22, 0.92), ink2: hsl(hue, 0.15, 0.74), tech: hsl(hue, 0.1, 0.56),
      accent: hsl(a, sat, 0.6), accent2: hsl(a, sat, 0.7), onAccent: hsl(hue, tint, 0.07),
      lilac: hsl(b, sat * 0.8, 0.7),
      narr: hsl(a, 0.6, 0.78), speech: hsl(b, 0.5, 0.74), think: hsl(c, 0.55, 0.8),
    });
  } else {
    Object.assign(palette, {
      bg: hsl(hue, tint, 0.94), glass: hsl(hue, tint, 0.97), card: hsl(hue, tint * 0.4, 0.995), line: hsl(hue, tint, 0.82), line2: hsl(hue, tint, 0.89),
      shade: hsl(hue, 0.4, 0.35), puffline: hsl(hue, tint, 0.8),
      tint: hsl(a, tint, 0.9), tint2: hsl(a, tint, 0.95), lilacSoft: hsl(b, tint, 0.92), accent3: hsl(a, tint + 0.1, 0.85),
      ink: hsl(hue, 0.35, 0.2), ink2: hsl(hue, 0.25, 0.38), tech: hsl(hue, 0.15, 0.55),
      accent: hsl(a, sat, 0.62), accent2: hsl(a, sat, 0.5), onAccent: hsl(hue, tint * 0.4, 0.995),
      lilac: hsl(b, sat * 0.8, 0.65),
      narr: hsl(a, 0.45, 0.4), speech: hsl(b, 0.45, 0.33), think: hsl(c, 0.45, 0.35),
    });
  }
  palette.title = String(title || 'Под фон').trim().slice(0, 60);
  palette.hint = 'своя, под картинку фона';
  ensureReadable(palette);
  return { palette, dark, colors: colors.map(item => item.hex), variant: at, variants };
}
