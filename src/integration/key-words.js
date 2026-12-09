/**
 * «Подобрать слова»: for sections that go to the model by key words, the helper model offers words, every word is counted over
 * the chats (in how many messages it really turns up), and the person ticks the ones to keep.
 *
 * target = { id, name, title, text, near, keys }; kind: 'world' (a record of an encyclopedia) | 'card' (a character sheet).
 * Lives in SillyTavern's popup (styled by style.css with theme variables only). All text is set with textContent.
 */
import { parseModelObject, requestStructured } from './analyzer.js';
import { entryKeysHit } from './lore-gate.js';
import { keyHits } from '../core/worlds-prompt.js';

export const KEY_TARGETS_MAX = 25;
const PER_REQUEST = 8;
const CHATS_MAX = 40;

const SYSTEM = `You pick trigger words for the sections of a roleplay encyclopedia. A section is sent to the narrator only when one of its words turns up in the latest posts; the posts are in Russian. For every section give 6-12 words or short phrases (1-3 words), in Russian, in the dictionary form, that the players and the narrator would REALLY write when exactly this section is about to matter: names and nicknames, concrete things, actions and places of the section, as people say them in everyday speech. Case endings are matched automatically. Do not give generic words that fit many sections (дом, комната, человек, сегодня, говорить), nor words that fit a neighbouring record better than this one. Output ONLY valid JSON: {"sections":[{"n":1,"words":["…"]}]}`;

const clip = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** The model's answer → Map number of the section → words. */
export function parseKeyWords(raw, count) {
  const data = typeof raw === 'object' && raw !== null && !('text' in raw) ? raw : parseModelObject(raw);
  const out = new Map();
  for (const item of Array.isArray(data.sections) ? data.sections : []) {
    const n = Math.round(Number(item?.n));
    if (!(n >= 1 && n <= count)) continue;
    const words = [...new Set((Array.isArray(item.words) ? item.words : []).map(word => clip(word, 60).replace(/[,\n/]/g, ' ').trim().toLocaleLowerCase('ru-RU')).filter(word => word.length >= 3))].slice(0, 14);
    if (words.length) out.set(n, words);
  }
  if (!out.size) throw new SyntaxError('Модель не прислала слов.');
  return out;
}

/**
 * A word of the dictionary form as a key that also finds its case forms: the last vowel (two letters of an adjective) is let go
 * and up to three letters may follow.
 */
export function wordKey(phrase) {
  const stems = String(phrase).trim().split(/\s+/).map(word => {
    const low = word.toLocaleLowerCase('ru-RU');
    let stem = low;
    if (/[а-яё]/.test(low)) {
      if (low.length >= 5 && /(ый|ий|ой|ая|яя|ое|ее|ые|ие)$/.test(low)) stem = low.slice(0, -2);
      else if (low.length >= 4 && /[аяоеьйыиую]$/.test(low)) stem = low.slice(0, -1);
    }
    return `${stem.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&').replace(/[её]/g, '[её]')}\\p{L}{0,3}`;
  });
  return `/(?<![\\p{L}\\p{N}_])${stems.join('\\s+')}(?![\\p{L}\\p{N}_])/iu`;
}

const testOf = kind => (kind === 'card' ? (key, text) => entryKeysHit({ key: [key] }, text) : keyHits);

/** In how many of the texts a key is found. */
export function countKey(key, texts, kind = 'world') {
  const test = testOf(kind);
  return texts.reduce((sum, text) => sum + (test(key, text) ? 1 : 0), 0);
}

/** The words of the chat that is open and of the other chats of its character: one text per message. */
export async function collectChatTexts({ context, fetchImpl = globalThis.fetch }) {
  const texts = [];
  const take = messages => { for (const message of Array.isArray(messages) ? messages : []) if (!message?.is_system && typeof message?.mes === 'string' && message.mes) texts.push(message.mes); };
  take(context.chat);
  const character = context.groupId ? null : context.characters?.[context.characterId];
  if (!character?.avatar) return { texts, chats: texts.length ? 1 : 0 };
  const post = async (url, body) => {
    const response = await fetchImpl(url, { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify(body) });
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
  };
  let chats = texts.length ? 1 : 0;
  try {
    const list = await post('/api/characters/chats', { avatar_url: character.avatar, simple: true });
    const open = String(context.getCurrentChatId?.() ?? context.chatId ?? '');
    for (const item of (Array.isArray(list) ? list : []).slice(-CHATS_MAX)) {
      const file = String(item.file_id ?? item.file_name ?? '').replace(/\.jsonl$/, '');
      if (!file || file === open) continue;
      try { take(await post('/api/chats/get', { avatar_url: character.avatar, file_name: file })); chats += 1; } catch (error) { console.warn('[Zakulisie] A chat was not read for the word count.', error); }
    }
  } catch (error) {
    console.warn('[Zakulisie] The list of chats was not read: only the open chat is counted.', error);
  }
  return { texts, chats };
}

/**
 * The candidates of every target with their counts: [{ id, name, title, words: [{ key, label, count, checked, kept }] }].
 * The words already there come first and stay ticked; a new one is ticked when it is found, but not in a third of all messages.
 */
export function rankWords(targets, offered, texts, kind) {
  const total = texts.length;
  const common = count => total >= 20 && count > total * 0.35;
  return targets.map((target, index) => {
    const kept = (target.keys ?? []).map(key => ({ key, label: key, count: countKey(key, texts, kind), checked: true, kept: true }));
    const known = new Set(kept.map(item => item.key.toLocaleLowerCase('ru-RU')));
    const fresh = (offered.get(index + 1) ?? []).map(word => ({ key: wordKey(word), label: word }))
      .filter(item => !known.has(item.label.toLocaleLowerCase('ru-RU')) && !known.has(item.key.toLocaleLowerCase('ru-RU')))
      .map(item => { const count = countKey(item.key, texts, kind); return { ...item, count, checked: total ? count > 0 && !common(count) : true, kept: false, common: common(count) }; })
      .sort((a, b) => b.count - a.count);
    return { id: target.id, name: target.name, title: target.title, words: [...kept, ...fresh] };
  });
}

export async function proposeKeyWords(context, targets) {
  const offered = new Map();
  for (let start = 0; start < targets.length; start += PER_REQUEST) {
    const part = targets.slice(start, start + PER_REQUEST);
    const list = part.map((item, index) => `### ${index + 1}. ${clip(item.name, 120)} — section «${clip(item.title, 80)}»\n${item.near ? `Around it: ${clip(item.near, 600)}\n` : ''}${clip(item.text, 2500)}`).join('\n\n');
    const found = await requestStructured(context, {
      prompt: [{ role: 'system', content: SYSTEM }, { role: 'user', content: `${list}\n\nReturn JSON only.` }],
      trimNames: false,
      busyLabel: 'подбираю ключевые слова…',
    }, raw => parseKeyWords(raw, part.length));
    for (const [n, words] of found) offered.set(start + n, words);
  }
  return offered;
}

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

/** The window with the ticks → { [targetId]: keys } or null (cancelled). */
export async function openKeyWordsDialog(ctx, { rows, total, chats }) {
  const body = node('div', 'ku-sd ku-kw');
  body.append(node('h3', 'ku-sd-title', 'Подобрать слова'),
    node('div', 'ku-sd-hint', total ? `Цифра: в скольких сообщениях слово встретилось (всего ${total} в ${chats} чат.). Отмеченные станут ключевыми словами раздела.` : 'Сообщений для подсчёта пока нет. Отмеченные слова станут ключевыми словами раздела.'));
  const boxes = [];
  for (const row of rows) {
    const block = node('div', 'ku-sd-field');
    block.append(node('div', 'ku-sd-label', `${row.name} · ${row.title}`));
    const list = node('div', 'ku-kw-list');
    for (const word of row.words) {
      const label = node('label', `ku-kw-word${word.count ? '' : ' none'}`);
      const box = node('input');
      box.type = 'checkbox';
      box.checked = word.checked;
      label.title = word.key;
      label.append(box, node('span', null, word.label), node('small', null, ` ${word.count}${word.kept ? ' · уже есть' : word.common ? ' · слишком часто' : ''}`));
      list.append(label);
      boxes.push({ row: row.id, key: word.key, box });
    }
    if (!row.words.length) list.append(node('span', 'ku-sd-hint', 'Слов не нашлось.'));
    block.append(list);
    body.append(block);
  }
  const popup = new ctx.Popup(body, ctx.POPUP_TYPE.TEXT, '', { okButton: 'Сохранить', cancelButton: 'Отмена', leftAlign: true, wide: true, allowVerticalScrolling: true });
  const result = await popup.show();
  if (result !== ctx.POPUP_RESULT.AFFIRMATIVE) return null;
  const out = Object.fromEntries(rows.map(row => [row.id, []]));
  for (const item of boxes) if (item.box.checked) out[item.row].push(item.key);
  return out;
}
