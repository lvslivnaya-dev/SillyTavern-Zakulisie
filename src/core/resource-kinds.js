/**
 * The sections of «Ресурсы»: what a resource is good for. One resource is one card, and a card may stand in several sections
 * (fat is both food and perfume). Kept on the card as fields['вид_ресурса']: the words below, as a note writes them. Pure, no DOM.
 */
export const RESOURCE_FIELD = 'вид_ресурса';

export const RESOURCE_KINDS = Object.freeze([
  { id: 'пища', label: 'Пища и напитки', hint: 'мясо, молоко, яйца, плоды, зерно, приправы' },
  { id: 'лекарства', label: 'Лекарства', hint: 'сырьё для лечения' },
  { id: 'яды', label: 'Яды', hint: 'сырьё для отрав и дурмана' },
  { id: 'парфюмерия', label: 'Парфюмерия и уход', hint: 'благовония, масла, мыло, краски для лица' },
  { id: 'украшения', label: 'Украшения', hint: 'камни, жемчуг, кость, перья, редкие металлы' },
  { id: 'ткани', label: 'Ткани, кожа, мех', hint: 'шерсть, шкуры, волокна, шёлк' },
  { id: 'стройка', label: 'Стройка и ремесло', hint: 'дерево, камень, глина, клей, кость на поделки' },
  { id: 'руды', label: 'Руды и камни', hint: 'металлы, минералы, кристаллы' },
  { id: 'краски', label: 'Краски', hint: 'красители и чернила' },
  { id: 'магия', label: 'Магическое сырьё', hint: 'то, из чего делают сосуды и амулеты, то, что держит ману' },
  { id: 'хозяйство', label: 'Корм и топливо', hint: 'корм скоту, дрова, горючее масло, удобрения' },
]);

const known = new Set(RESOURCE_KINDS.map(kind => kind.id));

/** The sections a resource card stands in, in the order of the list above. */
export function resourceKinds(entry) {
  const said = new Set([].concat(entry?.fields?.[RESOURCE_FIELD] ?? []).flatMap(value => String(value).split(',')).map(value => value.trim().toLocaleLowerCase('ru')).filter(value => known.has(value)));
  return RESOURCE_KINDS.map(kind => kind.id).filter(id => said.has(id));
}

/** Which drawing a card without a picture wears: a resource has one for each section (the first of the card's). */
export function pictureKey(entry) {
  const first = entry?.type === 'resource' ? resourceKinds(entry)[0] : '';
  return first ? `resource:${first}` : entry?.type;
}
