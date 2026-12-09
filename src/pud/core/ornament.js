/**
 * Узор на верхнем крае окон: настройки и переменные CSS, по которым его рисуют все окна (style/pud.css и STYLE студии).
 * Переменные ставятся на <html>, поэтому доходят и до окон в shadow DOM, и до окна, вынесенного в отдельное окно браузера.
 * Чистый модуль: без DOM.
 */
export const ORNAMENT_LIMITS = Object.freeze({
  /** Длина data-ссылки своей картинки: настройки таверны целиком уходят на сервер при каждом сохранении. */
  image: 200000,
});

export const ORNAMENT_PAD = '28px';
const TYPES = /^data:image\/(png|webp|gif|jpeg|svg\+xml)[;,]/i;

export function defaultOrnament() {
  return { on: true, image: '', tint: false };
}

export const isOrnamentImage = value => typeof value === 'string' && value.length <= ORNAMENT_LIMITS.image && TYPES.test(value);

export function normalizeOrnament(raw) {
  return {
    on: raw?.on !== false,
    image: isOrnamentImage(raw?.image) ? raw.image : '',
    tint: raw?.tint === true,
  };
}

/**
 * Узор по умолчанию — картинка Ани (веточки с цветком), разложенная на две маски: тёмные линии и листочки. Каждая красится своим цветом
 * палитры, поэтому узор виден и на светлых, и на тёмных окнах.
 */
const art = name => `url("${new URL(`../../../assets/ornament/${name}.png`, import.meta.url).href}")`;
/** Листочки и точки (первый цвет палитры). */
const LEAVES = art('leaves');
/** Цветок, завитки и стебли (второй цвет палитры). */
const LINES = art('lines');

export const ORNAMENT_VARS = Object.freeze([
  '--zk-orn-content', '--zk-orn-pad', '--zk-orn-mask', '--zk-orn-fill', '--zk-orn-flower-content', '--zk-orn-flower-mask',
]);

/**
 * Значения переменных; null = переменную убрать. Без «--zk-orn-content» окна узор не рисуют.
 * Своя картинка показывается как есть, а с «tint» берёт только форму и красится цветом палитры.
 */
export function ornamentVars(raw) {
  const settings = normalizeOrnament(raw);
  const vars = Object.fromEntries(ORNAMENT_VARS.map(name => [name, null]));
  if (!settings.on) return vars;
  vars['--zk-orn-content'] = '""';
  vars['--zk-orn-pad'] = ORNAMENT_PAD;
  if (!settings.image) {
    return { ...vars, '--zk-orn-mask': LEAVES, '--zk-orn-flower-content': '""', '--zk-orn-flower-mask': LINES };
  }
  const url = `url("${settings.image.replace(/["\\\r\n]/g, '')}")`;
  if (settings.tint) return { ...vars, '--zk-orn-mask': url };
  return { ...vars, '--zk-orn-mask': 'none', '--zk-orn-fill': `${url} center / contain no-repeat` };
}
