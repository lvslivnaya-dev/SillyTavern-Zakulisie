/**
 * The one text of «Навыки» → the fighting skills and the everyday ones. The model only says which sentence is which:
 * nothing is rewritten, so nothing gets lost or made up.
 */
const SENTENCE = /(?<=[.!?…])\s+(?=[\p{Lu}«"—-])/u;

/** The text as paragraphs of sentences; every sentence has its number (from 1) through the whole text. */
export function skillUnits(text) {
  let n = 0;
  return String(text ?? '').split(/\n+/).map(line => line.trim()).filter(Boolean)
    .map(line => line.split(SENTENCE).map(sentence => ({ n: ++n, text: sentence })));
}

export function splitPrompt(name, paragraphs) {
  const list = paragraphs.flat().map(unit => `${unit.n}. ${unit.text}`).join('\n');
  return [
    { role: 'system', content: 'You sort the sentences of a character\'s skills. EVERYDAY = household and work life: cooking, cleaning, driving, repairs, money, hobbies, habits, social and study skills, what the character cannot do in daily life. COMBAT = fighting, weapons, powers, techniques, physical prowess and weaknesses that matter in a fight. A sentence about both counts as COMBAT. Answer with JSON only: {"daily":[numbers of the EVERYDAY sentences]}.' },
    { role: 'user', content: `Character: ${name}\n${list}\n\nReturn JSON only.` },
  ];
}

/** The model's answer → the set of numbers of the everyday sentences; throws when the answer has no such list. */
export function parseSplit(raw) {
  const found = /\{[^{}]*"daily"\s*:\s*\[[^\]]*\][^{}]*\}/.exec(String(raw ?? ''));
  if (!found) throw new Error('Модель не вернула список бытовых предложений');
  return new Set(JSON.parse(found[0]).daily.map(Number));
}

/** { combat, daily }: the sentences in their order, paragraphs kept. */
export function divideSkills(paragraphs, daily) {
  const join = keep => paragraphs.map(line => line.filter(keep).map(unit => unit.text).join(' ')).filter(Boolean).join('\n\n');
  return { combat: join(unit => !daily.has(unit.n)), daily: join(unit => daily.has(unit.n)) };
}

/** The sections of a card with the skills divided; null when there is nothing to divide (no text, or the everyday part is already written). */
export function needsSplit(sections) {
  const list = sections ?? [];
  if (list.some(section => section.kind === 'daily' && section.text.trim())) return null;
  return list.find(section => section.kind === 'skills' && section.text.trim()) ?? null;
}
