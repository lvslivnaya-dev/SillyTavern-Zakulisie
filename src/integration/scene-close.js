/**
 * Closing a scene: one place where the chronicle and the events come from.
 *
 *   1. The list: every thread of the scene in story order, each with who saw it, a mark for a turning point of a pair (a
 *      milestone), a secret, a retelling. Her posts count like everyone else's: what her character does and says is story.
 *   2. The summary, written from the messages AND that list: every item must be in it. Its length follows the length of
 *      the scene (a «рассказ» gets more room), so a long post with two threads keeps both.
 *   3. The check: a name the list speaks of and the summary never mentions is a gap; the summary is asked once more,
 *      and what is still missing is reported, never dropped in silence.
 *
 * In the manual mode she sees the list (step 1) before the summary is written and can tick, fix or add items.
 */
import { storyText } from '../core/phone.js';
import { looksRefused } from '../core/index.js';
import { parseModelObject } from './analyzer.js';
import { withBusy } from './busy.js';

/** Words of summary per characters of scene, and the bounds; a scene with a «рассказ» may be longer. */
export const SCENE_VOLUME = Object.freeze({ charactersPerWord: 50, minWords: 80, maxWords: 350, storyMaxWords: 600 });
/** How much of the scene goes to the model in one request (the analysis model takes far more; this is a safety bound). */
export const SCENE_REQUEST_CHARACTERS = 60000;
/** Where a «рассказ» keeps its marker (index.js STORY_EXTRA). */
export const STORY_MARKER = 'zk_story';
export const BOND_KINDS = Object.freeze(['first-kiss', 'first-sex', 'confession', 'oath', 'betrayal', 'break-up', 'rescue', 'other']);

/** How many words the summary of a scene of `characters` gets. */
export function summaryWords(characters, story = false) {
  const words = Math.round((Number(characters) || 0) / SCENE_VOLUME.charactersPerWord);
  return Math.max(SCENE_VOLUME.minWords, Math.min(story ? SCENE_VOLUME.storyMaxWords : SCENE_VOLUME.maxWords, words));
}

/** The scene as text for the model: «[#12] Риша (персонаж пользователя): …». Her posts are marked, never left out. */
export function sceneTranscript(chat, indices, { persona = '' } = {}) {
  return indices.map(index => {
    const message = chat[index];
    const name = message?.name || (message?.is_user ? 'Пользователь' : 'Narrator');
    const who = message?.is_user ? `${persona || name} (персонаж пользователя)` : name;
    return `[#${index}] ${who}: ${storyText(message).trim()}`;
  }).join('\n\n');
}

export const sceneHasStory = (chat, indices) => indices.some(index => Boolean(chat[index]?.extra?.[STORY_MARKER]));

/** The model's answer was a refusal (a filter), not an empty one. */
export class RefusedError extends Error {
  constructor(quote) {
    super(`Модель отказалась писать сводку (похоже на фильтр): «${String(quote).replace(/\s+/g, ' ').slice(0, 140)}». Сводка не записана. Можно выбрать для хроники другую модель: «Настройки → Модели и API → Вспомогательный API → Анализ ответов и истории».`);
    this.name = 'RefusedError';
  }
}

const said = raw => String(typeof raw === 'string' ? raw : raw?.text ?? raw?.message ?? '').replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '').trim();

const SYSTEM = 'You keep the chronicle of a roleplay. Write in Russian. Follow the requested output format exactly; no reasoning in the answer.';

/** Step 1: the list of everything that happened. */
export function buildLinesRequest(text, { persona = '', cast = [], previous = '' } = {}) {
  const names = cast.length ? `Known characters (use these exact names): ${cast.join(', ')}.\n` : '';
  return [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: `${previous ? `What happened just before (context only, do not list it again):\n${previous}\n\n` : ''}${names}${persona ? `The user's character is ${persona}. Her posts are part of the story: what she does and says counts exactly like anyone else's.\n` : ''}Messages of ONE scene:\n---\n${text}\n---\nList EVERYTHING that happened in these messages, in story order, as JSON:
{"items":[{"text":"…","where":"…","present":["…"],"told":["…"],"bond":null,"secret":false,"retold":false}]}
Rules:
- One item per happening: an action, a decision, a promise or threat, a revelation, a change in how someone treats someone. One or two Russian sentences, exact names, numbers and objects.
- When the text cuts between places («а внизу в это время…», another room, a phone call), every place is its own items. Never drop a thread because another one is longer or more vivid.
- present: everyone who saw or heard it happen (the user's character too when she was there). told: who only heard about it later within these messages.
- bond: only for a turning point between two characters — {"pair":["A","B"],"kind":"${BOND_KINDS.join('|')}","strength":1-5} (1 small, 3 notable, 5 changes everything). The pair is the two people the turning point is between (the one acted upon included). A first kiss or the first sex of a pair is always a bond.
- secret: true only when someone explicitly hides it from a named person or tells not to tell.
- retold: true when a character only tells about something that already happened before (then "told" are the listeners). A retelling is not a new happening.
- Do not skip intimate or violent happenings; describe them plainly and briefly.`,
    },
  ];
}

const list = value => (Array.isArray(value) ? value.map(item => String(item ?? '').trim()).filter(Boolean) : []);

/** The list from the model's answer; items without text are dropped. */
export function parseSceneLines(raw) {
  const data = parseModelObject(raw);
  const items = Array.isArray(data?.items) ? data.items : Array.isArray(data) ? data : [];
  return items.map(item => {
    const text = String(item?.text ?? '').replace(/\s+/g, ' ').trim();
    if (!text) return null;
    const pair = list(item?.bond?.pair).slice(0, 2);
    const bond = pair.length === 2 ? {
      pair,
      kind: BOND_KINDS.includes(item.bond.kind) ? item.bond.kind : 'other',
      strength: Math.max(1, Math.min(5, Math.round(Number(item.bond.strength) || 3))),
    } : null;
    return {
      text,
      where: String(item?.where ?? '').trim(),
      present: list(item?.present),
      told: list(item?.told),
      bond,
      secret: item?.secret === true,
      retold: item?.retold === true,
      on: true,
    };
  }).filter(Boolean);
}

/** Step 2: the summary, from the messages and the (checked) list. */
export function buildSummaryRequest(text, items, { persona = '', words = 200, previous = '', missing = [], title = false, brief = false } = {}) {
  const chosen = items.filter(item => item.on !== false);
  const numbered = chosen.map((item, index) => `${index + 1}. ${item.text}${item.where ? ` (${item.where})` : ''}`).join('\n');
  return [
    { role: 'system', content: SYSTEM },
    {
      role: 'user',
      content: `${previous ? `The scene before (context only, do not repeat it):\n${previous}\n\n` : ''}${persona ? `The user's character is ${persona}; her actions and words are part of the story.\n` : ''}${text ? `Messages of the scene:\n---\n${text}\n---\n` : ''}What happened in it (checked by the user), in order:\n${numbered}\n\n${title ? 'First line: «Название: …» — a short title of two to six words. Then an empty line, then the summary.\n' : ''}Write the summary of this scene: about ${words} words (${brief ? `no more than ${Math.round(words * 1.3)}` : `no fewer than ${Math.round(words * 0.7)}`}), past tense, Russian, plain prose, no title, no list. ${brief ? 'Be brief: only what matters for the rest of the story, in story order; join neighbouring items in one sentence and leave minor details out;' : 'Every numbered item above must be in it, in story order — each at least a clause;'} where the scene moves between places, say so («тем временем в гостиной…»). Keep names, places, numbers exact. Do not add what is not in the messages; do not repeat the scene before.${missing.length ? `\nThe previous attempt left out: ${missing.join(', ')}. Put them in.` : ''}`,
    },
  ];
}

/** «Название: …» on the first line of a summary and the rest: { title, text }. */
export function splitTitle(summary) {
  const found = /^\s*(?:название|title)\s*:\s*([^\n]{1,120})\n+([\s\S]+)$/i.exec(String(summary ?? ''));
  return found ? { title: found[1].replace(/^[«"“]|[»"”.]$/g, '').trim(), text: found[2].trim() } : { title: '', text: String(summary ?? '').trim() };
}

/** The plain text of a summary answer; a refusal or an empty answer → null. */
export function parseSummary(raw) {
  const text = String(typeof raw === 'string' ? raw : raw?.text ?? raw?.message ?? '')
    .replace(/<think\b[^>]*>[\s\S]*?<\/think>/gi, '')
    .replace(/^```[a-z]*\s*|\s*```$/gi, '')
    .replace(/^\s*(сводка|summary)\s*:\s*/i, '')
    .trim();
  return text.length >= 20 && !looksRefused(text) ? text : null;
}

/** The start of a name that its Russian forms share («Мочидзуки» → «мочидз», «Ран» → «ран»). */
const stem = name => {
  const value = String(name).toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').trim();
  return value.length <= 4 ? value : value.slice(0, Math.max(4, value.length - 2));
};

/**
 * Who the list speaks of and the summary never names: the gaps. A name counts as present by any of its forms
 * (`aliases(name)` → other names of the same character, e.g. «Майки» for «Манджиро»). The user's character is not checked.
 */
export function missingNames(summary, items, { aliases = () => [], persona = '' } = {}) {
  const text = String(summary ?? '').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
  const wanted = new Map();
  for (const item of items.filter(entry => entry.on !== false)) {
    for (const name of [...(item.bond?.pair ?? []), ...item.present]) {
      if (!name || name === persona) continue;
      // only those the item is about: named in its text by some form
      const forms = [name, ...aliases(name)];
      const itemText = item.text.toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
      if (forms.some(form => itemText.includes(stem(form)))) wanted.set(name, forms);
    }
  }
  return [...wanted].filter(([, forms]) => !forms.some(form => text.includes(stem(form)))).map(([name]) => name);
}

async function ask(context, prompt, label, responseLength) {
  return withBusy(label, () => context.generateRaw({ prompt, trimNames: false, responseLength }));
}

/** Step 1 for a scene: its list (the scene is read in parts when it is very long). */
export async function sceneLines(context, chat, indices, { persona = '', cast = [], previous = '' } = {}) {
  const parts = [];
  let current = [];
  let size = 0;
  for (const index of indices) {
    const length = storyText(chat[index]).length + 60;
    if (current.length && size + length > SCENE_REQUEST_CHARACTERS) { parts.push(current); current = []; size = 0; }
    current.push(index);
    size += length;
  }
  if (current.length) parts.push(current);
  const items = [];
  for (const [at, part] of parts.entries()) {
    const label = `хроника: что было в сцене${parts.length > 1 ? ` (часть ${at + 1} из ${parts.length})` : ''}…`;
    let parsed = null;
    for (let attempt = 0; attempt < 2 && !parsed; attempt += 1) {
      const raw = await ask(context, buildLinesRequest(sceneTranscript(chat, part, { persona }), { persona, cast, previous }), label, 6000);
      try { parsed = parseSceneLines(raw); }
      catch (error) {
        if (looksRefused(said(raw))) throw new RefusedError(said(raw));
        if (attempt) throw new Error(`Модель не вернула список событий сцены: ${error?.message ?? error}`);
      }
    }
    items.push(...parsed);
  }
  if (!items.length) throw new Error('Модель вернула пустой список событий сцены.');
  return items;
}

/**
 * Step 2 and 3: the summary from the messages and the list, checked against the list; one more try with the gaps named.
 * → { text, missing } (missing: names still left out — reported, the summary is kept).
 */
export async function sceneSummary(context, chat, indices, items, { persona = '', previous = '', aliases = () => [], words = null, title = false, brief = false } = {}) {
  const full = sceneTranscript(chat, indices, { persona });
  const text = full.length <= SCENE_REQUEST_CHARACTERS ? full : '';
  const size = words ?? summaryWords(full.length, sceneHasStory(chat, indices));
  // only a ceiling (the size is asked in words): a thinking model spends it on thoughts first and answers nothing if it is small
  const length = Math.min(16000, Math.max(6000, Math.round(size * 4) + 800));
  let missing = [];
  let best = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const raw = await ask(context, buildSummaryRequest(text, items, { persona, words: size, previous, missing, title, brief }), attempt ? 'хроника: дописываю пропущенное…' : 'хроника: сводка…', length);
    const answer = parseSummary(raw);
    if (!answer) {
      if (looksRefused(said(raw))) throw new RefusedError(said(raw));
      continue;
    }
    const { title: name, text: summary } = title ? splitTitle(answer) : { title: '', text: answer };
    const gaps = missingNames(summary, items, { aliases, persona });
    if (!best || gaps.length < best.missing.length) best = { text: summary, title: name, missing: gaps };
    if (!gaps.length) break;
    missing = gaps;
  }
  if (!best) throw new Error('Модель дважды вернула пустую сводку.');
  return best;
}
