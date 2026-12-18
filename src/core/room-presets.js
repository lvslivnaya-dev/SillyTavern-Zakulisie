/**
 * Room presets: a room of a kind with its furniture already standing, taken from the catalogue.
 * Pure: no DOM, no SillyTavern. A row of a preset: [name in the catalogue, x, y] — metres from the upper left corner of the room.
 */
import { CATALOG, catalogParts } from './furniture-catalog.js';
import { cleanItems } from './furniture.js';

export const ROOM_PRESETS = Object.freeze([
  { id: 'bedroom', name: 'Спальня', w: 4, h: 3.5, items: [['Кровать двуспальная', 1.2, 0], ['Тумбочка', 0.7, 0], ['Тумбочка', 2.85, 0], ['Шкаф распашной', 0, 2.9], ['Комод', 2.9, 3.05], ['Коврик у кровати', 1.5, 2.05]] },
  { id: 'guest', name: 'Спальня односпальная', w: 3, h: 3.5, items: [['Кровать односпальная', 0, 0], ['Тумбочка', 0.95, 0], ['Комод', 1.9, 0.1], ['Шкаф распашной', 1.7, 2.9]] },
  { id: 'living', name: 'Гостиная', w: 5, h: 4.5, items: [['Ковёр средний', 1.7, 1.2], ['ТВ-тумба', 1.7, 0], ['Диван трёхместный', 1.45, 3.45], ['Журнальный столик', 2, 2.5], ['Кресло', 0.2, 1.8], ['Кресло', 3.95, 1.8], ['Книжный шкаф', 0, 0]] },
  { id: 'kitchen', name: 'Кухня', w: 4, h: 3.5, items: [['Кухонный гарнитур прямой', 0, 0], ['Плита', 2.4, 0], ['Холодильник', 3.3, 0], ['Кухонный стол', 1.4, 2.3], ['Стул', 1.6, 1.8], ['Стул', 2.4, 1.8], ['Стул', 1.6, 3], ['Стул', 2.4, 3]] },
  { id: 'dining', name: 'Столовая', w: 4.5, h: 4, items: [['Буфет', 1.55, 0], ['Обеденный стол', 1.45, 1.55], ['Стул', 1.7, 1.05], ['Стул', 2.9, 1.05], ['Стул', 1.7, 2.5], ['Стул', 2.9, 2.5]] },
  { id: 'bath', name: 'Ванная', w: 2.5, h: 2.5, items: [['Ванна', 0, 0], ['Раковина', 1.85, 0.8], ['Унитаз', 2.05, 1.8], ['Стиральная машина', 0, 1.9]] },
  { id: 'study', name: 'Кабинет', w: 3.5, h: 3.5, items: [['Картотечный шкаф', 0, 0], ['Письменный стол', 1, 0.2], ['Офисное кресло', 1.4, 1], ['Книжные полки', 2.4, 3.2], ['Сейф', 3.05, 2.6]] },
  { id: 'nursery', name: 'Детская', w: 3.5, h: 3.5, items: [['Кровать односпальная', 0, 0], ['Детский стол', 2, 0.2], ['Детский стул', 2.2, 0.8], ['Игровой домик', 2, 2], ['Корзина с игрушками', 3, 3]] },
  { id: 'hall', name: 'Прихожая', w: 2.5, h: 2.5, items: [['Шкаф-прихожая', 0, 0], ['Обувница', 1.5, 0], ['Коврик у двери', 1, 1.4], ['Банкетка прихожей', 0, 2.1]] },
  { id: 'pantry', name: 'Кладовая', w: 2, h: 2, items: [['Стеллаж кладовки', 0, 0], ['Стеллаж кладовки', 0, 1.5]] },
]);

/** The pieces of a preset for a room, with ids made from `base`; pieces that do not fit the room are pushed in by cleanItems. */
export function presetItems(preset, room, base) {
  const raw = preset.items.map(([name, x, y], index) => {
    const entry = CATALOG.find(item => item.name === name);
    if (!entry) return null;
    const parts = catalogParts(entry).map(part => ({ ...part, x: part.x + x, y: part.y + y }));
    return { id: `${base}-${index}`, name: entry.name, ...(entry.look ? { look: entry.look } : {}), ...(entry.rug ? { rug: true } : {}), parts };
  }).filter(Boolean);
  return cleanItems(raw, room);
}
