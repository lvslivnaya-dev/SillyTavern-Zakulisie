/**
 * Общее для разделов справочника: карточка и адреса картинок. Только данные (без DOM).
 * Картинки лежат в assets/help: сняты на пустой таверне с выдуманными данными (tools/help-shots).
 * Карточка: { id, cover, title, badge, summary, parts: [[подпись, текст, [картинки]?]] }.
 */
// где лежит расширение, знает только браузер: папка у каждого может называться по-своему
const PICTURES = new URL('../../../assets/help/', import.meta.url).pathname.replace(/^\/+/, '');

/** pic('a', 'b') → the pictures of a part. */
export const pic = (...names) => names.map(name => `${PICTURES}${name}.webp`);
export const card = (id, cover, title, summary, ...parts) => ({ id, cover, title, badge: '', summary, parts });
