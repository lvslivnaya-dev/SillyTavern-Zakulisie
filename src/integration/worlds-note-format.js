/**
 * The words of a note that carry the settings of a card: when a section goes to the model, its key words, who knows a secret, the forms of
 * the names. One place for the reader (worlds-import.js), the writer (worlds-export.js) and the templates. Pure.
 *
 *     ## Свойства и применение
 *     когда: по словам
 *     слова: отвар, снотворное
 *     знают: Аня, Лео
 *
 * The lines stand right under the heading, all of them may be left out or left empty: an empty «когда» is the rule by the title of the section;
 * words with an empty «когда» make the section go by those words, names in «знают» make it a secret.
 */
import { splitKeys } from '../core/character-cards.js';
import { NAME_CASES } from '../core/name-library.js';

/** The rule of a section → the words of a note. The first word is the one that is written; the others are read too. */
const RULE_NAMES = Object.freeze({
  always: ['всегда'],
  mention: ['когда упомянут', 'упомянут'],
  scene: ['место сцены', 'когда это место сцены'],
  named: ['назван в постах', 'когда назван в постах', 'назван'],
  near: ['рядом связанное', 'когда рядом связанное из сцены'],
  travel: ['в пути', 'когда герои в пути сюда или отсюда'],
  keys: ['по словам', 'по ключевым словам'],
  secret: ['секрет', 'секрет: только тем, кто знает'],
  never: ['никогда'],
});

export const ruleName = rule => RULE_NAMES[rule]?.[0] ?? rule;
export const RULE_WORDS = Object.freeze(Object.values(RULE_NAMES).map(words => words[0]));

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/[«»"'.]/g, '').replace(/\s+/g, ' ').trim();

/** «по словам» → 'keys'; the id of a rule is read too. Unknown → ''. */
export function readRule(value) {
  const word = norm(value);
  if (!word) return '';
  return Object.entries(RULE_NAMES).find(([rule, words]) => rule === word || words.some(item => norm(item) === word))?.[0] ?? '';
}

const plainName = value => String(value ?? '').replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g, '$1').trim();
export const readNames = value => (Array.isArray(value) ? value : String(value ?? '').split(/[,;]/)).map(plainName).filter(Boolean);
export const readKeys = value => (Array.isArray(value) ? value.map(item => String(item).trim()).filter(Boolean) : splitKeys(value));

// lower case only: a sentence of prose that starts with «Когда:» is not a setting
const SETTING = /^(когда|слова|знают):(.*)$/;

/**
 * The lines of a section (comments already removed) → { rest: the lines of the text, rule, keys, knows, badRule }.
 * Settings are only at the top; the first other line ends them.
 */
export function takeSettings(lines) {
  const out = { rest: lines, rule: '', keys: [], knows: [], badRule: '' };
  let at = 0;
  for (; at < lines.length; at += 1) {
    const line = lines[at].trim();
    if (!line) continue;
    const match = SETTING.exec(line);
    if (!match) break;
    const [, key, raw] = match;
    const value = raw.trim();
    if (key === 'слова') out.keys = readKeys(value);
    else if (key === 'знают') out.knows = readNames(value);
    else if (value) {
      const rule = readRule(value);
      if (!rule) { out.badRule = value; break; }
      out.rule = rule;
    }
  }
  out.rest = lines.slice(at);
  return out;
}

/** The lines to write under a heading: nothing when the section follows its title and has no words and no knowers. */
export function settingLines(section, byTitle) {
  const keys = section.keys ?? [];
  const knows = section.knows ?? [];
  if (section.when === byTitle && !keys.length && !knows.length) return [];
  return [`когда: ${ruleName(section.when)}`, ...(keys.length ? [`слова: ${keys.join(', ')}`] : []), ...(knows.length ? [`знают: ${knows.join(', ')}`] : [])];
}

/** «Аспенвич — Аспенвича, Аспенвичу, Аспенвич, Аспенвичем, Аспенвиче» or «Лео — не склоняется» → rows of the forms. */
export function readWords(value) {
  return [].concat(value ?? []).map(line => {
    const match = /^(.+?)\s+[—–]\s+(.+)$/.exec(String(line).trim());
    if (!match) return null;
    const word = plainName(match[1]);
    if (/^не склоняется$/i.test(match[2].trim())) return { word, same: true };
    const forms = match[2].split(',').map(form => form.trim());
    return { word, same: false, ...Object.fromEntries(NAME_CASES.map(([key], i) => [key, /^[-–—]?$/.test(forms[i] ?? '') ? '' : forms[i]])) };
  }).filter(Boolean);
}

export function wordLines(words) {
  return (words ?? []).map(row => (row.same ? `${row.word} — не склоняется` : `${row.word} — ${NAME_CASES.map(([key]) => row[key] || '-').join(', ')}`));
}
