/**
 * What a tag is about, so that a long filter stands in shelves («Размер», «Опасность»…) and not in one heap.
 * Only the way the filter is drawn: nothing is written on the cards, an unknown tag simply goes to the last shelf.
 */
import { tagKey } from './tags.js';
import { TAG_GROUPS } from './wardrobe-tags.js';

/** The shelves in the order they stand. `words` are listed in the order they are read in (small → huge). */
const SHELVES = [
  ['kind', 'Кто и что это', 'зверь, зверёк, птица, рыба, насекомое, паук, грызун, ящер, дракон, драконид, змееобразный, морской змей, водный зверь, моллюск, медуза, скат, слизень, червь, многоножка, чудовище, растение, дерево, кустарник, трава, цветок, злак, овощ, гриб, лоза, водоросль, мох, лишайник, папоротник, суккулент, хвойное, вечнозелёное, цветущий'],
  ['danger', 'Опасность', 'безвредный, безвредное, мало опасно, умеренная опасность, опасен при угрозе, опасный, опасное, смертельный, смертельное, опасно спящим, опасно без дара, опасно магам, вредно скоту, вредитель, паразит'],
  ['harm', 'Яд и вред', 'не ядовит, частью ядовито, ядовит, ядовитое, ядовитые споры, ядовитый двойник, яд для стрел, едкое, едкий сок, жжёт, жалит, жало, колючки, режет, клешни, когти, рога, душит, хватает, усыпляет, дурман, вызывает привычку, пьёт кровь, заразный, заразно'],
  ['size', 'Размер', 'крошечный, маленький, низкое, средний, среднее, крупный, крупное, огромный, огромное'],
  ['move', 'Как движется', 'наземный, летающий, водный, водное, под землёй, роет норы, лазает, прыгун, бегун, быстрый, ныряет, планирует, ползает, ходит'],
  ['tame', 'Приручение', 'домашний, приручаем, трудно приручить, не приручить, разводят, фамильяр, у людей'],
  ['food', 'Питание и нрав', 'травоядный, всеядный, хищник, хищное, падальщик, ест рыбу, ест мошкару, одиночка, стайный, стадный, пугливый, задиристый, умный, ночной'],
  ['mana', 'Мана и магия', 'мана, без магии, поглощает ману, впитывает ману, отдаёт ману, копит ману, чует ману, дурная мана, взрыв маны, подпитка дара, глушит дар, сосуд маны'],
  ['use', 'Польза', 'еда, напиток, пряность, мясо, молоко, яйца, икра, мёд, шерсть, тёплый пух, шкуры, воск, чернила, перламутр, жемчужина, лекарство, лекарственный, лечебный, жаропонижающее, обезболивающее, от ожогов, зелья, любовные зелья, краска, древесина, волокно, плетение, топливо, масло, смола, кровля, утеплитель, набивка, фитили, веники, листья-посуда, дубление кож, удобрение, корм, корм скота, корм пчёл, корм рыбе, культурное, огородное, ранний урожай, долго хранится, даёт воду, украшение, духи, благовония, оберег, обряды, святыня, любимец, ездовой, вьючный, тягловый, боевой, сторож, дозорный, ловчий, вестник, проводник, крысолов, садовник, светильник, живая изгородь, живая ограда, крепит почву, чистит металл, линзы, полезный'],
  ['habitat', 'Где обитает', 'везде, лес, джунгли, луга, степь, поля, пастбища, пустыня, оазис, пустоши, горы, предгорья, скалы, склоны, пещеры, гроты, разломы, вулкан, снега, север, болото, сырые места, река, озеро, пруд, пресная вода, горячие ключи, тёплые ключи, берег, мелководье, море, риф, глубины, острова, тёплые воды, тёплые края, сад, на деревьях'],
  ...TAG_GROUPS.map(item => [`w-${item.id}`, item.title, item.tags.join(', ')]),
  ['names', 'Земли, народы и названия', ''],
  ['other', 'Умения и особенности', ''],
];

const known = new Map();
for (const [id, , words] of SHELVES) words.split(',').map(tagKey).filter(Boolean).forEach((word, at) => { if (!known.has(word)) known.set(word, { id, at }); });

const NAMED = new Set(['kind', 'danger', 'harm', 'size', 'move', 'tame', 'food', 'mana', 'use', 'habitat']);

/** The shelf of one tag. */
export function shelfOf(tag) {
  const key = tagKey(tag);
  const found = known.get(key);
  if (found) return found.id;
  if (/^магия |(^| )ман(а|ы|у|ой|е)( |$)/.test(key)) return 'mana';
  if (/^опасн/.test(key)) return 'danger';
  if (/^[A-ZА-ЯЁ]/.test(String(tag).trim().replace(/^#+\s*/, ''))) return 'names';
  return 'other';
}

/**
 * Tags on their shelves → [{ id, title, ordered, tags: [{ tag, count }] }], empty shelves left out. On a shelf with a
 * natural order the tags stand in it; on the others the most used come first.
 */
export function groupTags(entries) {
  const shelves = new Map(SHELVES.map(([id, title]) => [id, { id, title, ordered: id === 'danger' || id === 'size', tags: [] }]));
  for (const entry of entries) shelves.get(shelfOf(entry.tag)).tags.push(entry);
  for (const shelf of shelves.values()) {
    const place = entry => known.get(tagKey(entry.tag))?.at ?? Number.MAX_SAFE_INTEGER;
    shelf.tags.sort((a, b) => (shelf.ordered ? place(a) - place(b) : b.count - a.count) || a.tag.localeCompare(b.tag, 'ru'));
  }
  return [...shelves.values()].filter(shelf => shelf.tags.length);
}

/** Shelves are worth drawing: many tags, and they speak of several known things (a world's records, not a dozen own tags). */
export function worthShelving(tags) {
  const shelves = tags.map(shelfOf);
  // the categories of the wardrobe stand on their shelves as soon as there are a few of them
  if (tags.length >= 8 && new Set(shelves.filter(id => id.startsWith('w-'))).size >= 2) return true;
  return tags.length >= 20 && new Set(shelves.filter(id => NAMED.has(id))).size >= 3;
}
