/**
 * The categories of the wardrobe's tags: which lists a piece of a section picks from. The model picks them by the picture;
 * a tag of the person's own stays beside them and is never taken away. «Стиль» is the one every wearable piece must have.
 */
const list = text => Object.freeze(text.split(',').map(word => word.trim()).filter(Boolean));
const group = (id, title, tags, sections, required = '') => Object.freeze({ id, title, tags: list(tags), sections: Object.freeze(sections.split(' ')), required });

const WORN = 'top pants skirts dresses outerwear underwear shoes headwear sets accessories';

export const TAG_GROUPS = Object.freeze([
  group('style', 'Стиль', 'милое, женственное, пацанское, бич момент, с шнуровкой, оверсайз, фембой, универсальное', `${WORN} hair bags jewelry makeup nails tattoos`, 'универсальное'),
  group('bottom', 'Вид: низ', 'штаны, мини-юбка, миди-юбка, макси-юбка, шорты, джинсы, спортивные штаны', 'pants skirts'),
  group('upper', 'Вид: верх', 'майка, топ, корсет, футболка, худи, свитшот, толстовка, водолазка, свитер', 'top'),
  group('outer', 'Вид: верхняя одежда', 'куртка, толстовка, бомбер, кардиган, пальто, олимпийка', 'outerwear'),
  group('under', 'Вид: бельё', 'колготки, чулки, носки, трусики, комплект, ночнушка, гетры', 'underwear'),
  group('shoes', 'Вид: обувь', 'спорт, низкий каблук, ботинки, босоножки, ботфорты', 'shoes'),
  group('season', 'Время года', 'теплое, холодное', WORN),
  group('makeup', 'Макияж', 'глаза, губы, фул', 'makeup'),
]);

/** Old spellings that mean one of the listed tags. */
export const TAG_SPELLINGS = Object.freeze({ женств: 'женственное', женственно: 'женственное', тепло: 'теплое', тёплое: 'теплое' });

const key = tag => String(tag ?? '').trim().toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');

export const tagGroupsFor = category => TAG_GROUPS.filter(item => item.sections.includes(category));

export const respell = tags => [...new Map((tags ?? []).map(tag => TAG_SPELLINGS[key(tag)] ?? tag).map(tag => [key(tag), tag])).values()];

/** Is there a category of this piece with nothing picked in it? */
export function lacksTags(card) {
  const own = new Set(respell(card.tags).map(key));
  return tagGroupsFor(card.category).some(item => !item.tags.some(tag => own.has(key(tag))));
}

/**
 * The tags of a piece after the model has picked: only listed words of its categories count; a category the person has
 * already filled is left as it is; «Стиль» is never left empty.
 */
export function mergeTags(card, picked) {
  const own = respell(card.tags);
  const have = new Set(own.map(key));
  const offered = new Set((Array.isArray(picked) ? picked : []).map(key));
  const added = [];
  for (const item of tagGroupsFor(card.category)) {
    if (item.tags.some(tag => have.has(key(tag)))) continue;
    const found = item.tags.filter(tag => offered.has(key(tag)));
    added.push(...(found.length || !item.required ? found : [item.required]));
  }
  return [...own, ...added.filter((tag, at) => !have.has(key(tag)) && added.indexOf(tag) === at)];
}

/** The words of the request: what to pick from. `category` null: all the lists, each with its sections. */
export function tagRules(category = null) {
  const groups = category ? tagGroupsFor(category) : TAG_GROUPS;
  if (!groups.length) return '';
  const lines = groups.map(item => `- ${item.title}${category ? '' : ` (sections: ${item.sections.join(', ')})`}: ${item.tags.join(', ')}`);
  return `Also pick tags for the piece, ONLY from these lists, spelled exactly as written; a piece may take several from one list. From «Стиль» pick at least one. From another list pick what really fits, or nothing.\n${lines.join('\n')}`;
}
