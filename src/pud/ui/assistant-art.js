/**
 * Картинка Сиесты для маленького чата и настроек: вырезанное из её кадра лицо (assets/siesta/avatar.webp).
 * Единственная помощница, поэтому картинка одна.
 */
const AVATAR = new URL('../../../assets/siesta/avatar.webp', import.meta.url).href;

export function assistantAvatar() {
  return AVATAR;
}
