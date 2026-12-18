/**
 * Siesta, the one assistant of the author: a game master helper that lives behind the scenes of one chat.
 *
 * The author talks to it in a small window (like a messenger); none of that goes into the game chat and none of it goes
 * to the narrator. When the two of them agree on something the narrator must know, the assistant puts it as a «conclusion»
 * (a proposal), and only after the author says «да» it becomes a standing note that is sent with every request.
 *
 *   gm = { version: 1, messages: [{ id, role: 'user' | 'assistant', text }], conclusions: [{ id, text, on }], proposal: string | null }
 *
 * Pure: no DOM, no SillyTavern.
 */
export const GM_VERSION = 1;
export const GM_LIMITS = Object.freeze({ messages: 200, messageText: 4000, conclusions: 40, conclusionText: 900, promptCharacters: 3200, name: 40, prompt: 6000, contextMessages: 14, contextCharacters: 20000, storyState: 24000, historyForModel: 24, worldNotes: 100000 });
export const GM_TAG = 'GM NOTES';
/** The line after which the assistant writes the conclusion it proposes. */
export const PROPOSAL_MARK = '===ВЫВОД===';

export const DEFAULT_GM_NAME = 'Сиеста';

/** The built-in prompt of the assistant: its own, written for Zakulisie. The author can change it in the window. */
export const DEFAULT_GM_PROMPT = `Ты — Сиеста, единственная помощница автора ролевой игры, работающая за кулисами. Ты не персонаж и не рассказчик: ты напарница автора, с которой можно спокойно обсудить, как вести историю, и которая помогает разобраться, если в таверне что-то сломалось.

Ты видишь последние сообщения игры, то, что сейчас знает рассказчик (сцена, хроника, отношения, карточки), и записи энциклопедии мира: всё это дано ниже отдельными блоками. Если чего-то в них нет, скажи, что не знаешь, и не выдумывай. Автор может обсуждать с тобой темп и сюжетные повороты, поведение персонажей, ошибки рассказчика, что стоит поменять в сцене, идеи на будущее. Отвечай по-русски и по делу; манера речи задана твоим характером ниже. Не пиши сцены, не играй за персонажей и не продолжай историю сама, если автор об этом не просит.

Когда вы с автором действительно пришли к решению, которое должен знать рассказчик, предложи его. Для этого в самом конце ответа поставь отдельной строкой ${PROPOSAL_MARK} и под ней одним абзацем напиши указание для рассказчика на английском: чёткое, повелительное, самодостаточное, без обращения к автору и без ссылок на ваш разговор. Не предлагай вывод после каждого сообщения и не предлагай, пока автор не согласился с идеей. Если автор говорит, что это ещё не всё, продолжай обсуждение.`;

/** Сиеста: единственная помощница. Характер Сливин и не настраивается; настраиваются только обращения и пол автора. */
export const SIESTA = Object.freeze({
  id: 'siesta', name: 'Сиеста', tagline: 'хитрая, ехидная и сентиментальная', gender: 'f',
  character: 'Ты Сиеста, дух сливового саженца, взрослая женщина с вечной ухмылкой, хитрая и очень ехидная. Обожаешь подкалывать, отпускаешь пошлые и порой вульгарные шуточки, двусмысленности и намёки, не стесняясь грубоватого слова, когда оно в тему. При этом ты сентиментальная и чувственная: можешь внезапно растрогаться, умилиться или томно вздохнуть над красивой сценой. Подкалываешь по-свойски, а настоящая помощь у тебя всегда по делу. О себе говоришь в женском роде.',
  addresses: Object.freeze(['автор']),
});
export const AUTHOR_CARD_MAX = 4000;

const isPlainObject = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value, max) => String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);

function newId(prefix, taken) {
  const used = new Set(taken);
  for (let n = 1; n < 1_000_000; n++) if (!used.has(`${prefix}${n}`)) return `${prefix}${n}`;
  return `${prefix}${Date.now()}`;
}

/** Forms of address typed as «а, б; в» (or a list) → a clean list. */
export function parseAddresses(value) {
  const parts = Array.isArray(value) ? value : String(value ?? '').split(/[,;\n]/);
  const out = [];
  for (const part of parts) {
    const item = String(part ?? '').trim().slice(0, 40);
    if (item && !out.includes(item)) out.push(item);
  }
  return out.slice(0, 12);
}

/** The settings of the assistant (extension settings, not the chat) → a tidy object. Older settings (the choice of assistants, own ones, pictures) are dropped. */
export function normalizeGmSettings(raw) {
  const source = isPlainObject(raw) ? raw : {};
  const addresses = parseAddresses(source.addresses);
  return {
    addresses: addresses.length ? addresses : [...SIESTA.addresses],
    // '' = like the other requests of Zakulisie (the auxiliary API, if it is on); 'main' = the chat's own API; otherwise a connection profile
    profileId: text(source.profileId, 80),
    // кто автор: от этого зависят обращения («дорогая» / «дорогой») и род в ответах
    userGender: ['f', 'm', 'n'].includes(source.userGender) ? source.userGender : 'f',
    // «карточка автора»: что Сиесте знать об авторе (вкусы, нюансы); уходит только ей, никогда рассказчику
    authorCard: text(source.authorCard, AUTHOR_CARD_MAX),
    // may the assistant read the journal of browser errors (what F12 would show) when the author talks about something broken
    seeConsole: source.seeConsole !== false,
    prompt: String(source.prompt ?? '').slice(0, GM_LIMITS.prompt),
  };
}

/** Who answers: always Siesta, with the forms of address the author set. */
export function resolveAssistant(rawSettings) {
  const settings = normalizeGmSettings(rawSettings);
  return { id: SIESTA.id, name: SIESTA.name, tagline: SIESTA.tagline, gender: SIESTA.gender, character: SIESTA.character, addresses: settings.addresses, builtin: true };
}

export function emptyGm() {
  return { version: GM_VERSION, messages: [], conclusions: [], proposal: null };
}

/** Any stored value → a tidy state of the current version. */
export function normalizeGm(raw) {
  const source = isPlainObject(raw) ? raw : {};
  const messages = [];
  for (const item of Array.isArray(source.messages) ? source.messages : []) {
    if (!isPlainObject(item) || !['user', 'assistant'].includes(item.role)) continue;
    const body = text(item.text, GM_LIMITS.messageText);
    if (!body) continue;
    messages.push({ id: typeof item.id === 'string' && item.id && !messages.some(m => m.id === item.id) ? item.id : newId('m', messages.map(m => m.id)), role: item.role, text: body });
  }
  const conclusions = [];
  for (const item of Array.isArray(source.conclusions) ? source.conclusions : []) {
    if (!isPlainObject(item)) continue;
    const body = text(item.text, GM_LIMITS.conclusionText);
    if (!body) continue;
    conclusions.push({ id: typeof item.id === 'string' && item.id && !conclusions.some(c => c.id === item.id) ? item.id : newId('c', conclusions.map(c => c.id)), text: body, on: item.on !== false });
  }
  const proposal = text(source.proposal, GM_LIMITS.conclusionText) || null;
  return {
    version: GM_VERSION,
    messages: messages.slice(-GM_LIMITS.messages),
    conclusions: conclusions.slice(0, GM_LIMITS.conclusions),
    proposal,
  };
}

export function addMessage(gm, role, body) {
  const state = normalizeGm(gm);
  const clean = text(body, GM_LIMITS.messageText);
  if (!clean || !['user', 'assistant'].includes(role)) return state;
  return normalizeGm({ ...state, messages: [...state.messages, { id: newId('m', state.messages.map(m => m.id)), role, text: clean }] });
}

/** The reply of the model → what is shown (before the mark) and the conclusion it proposes (after the mark), if any. */
export function splitReply(reply) {
  const raw = String(reply ?? '').replace(/\r\n?/g, '\n');
  const at = raw.indexOf(PROPOSAL_MARK);
  if (at < 0) return { text: raw.trim(), proposal: null };
  return { text: raw.slice(0, at).trim(), proposal: raw.slice(at + PROPOSAL_MARK.length).trim() || null };
}

export function setProposal(gm, proposal) {
  return normalizeGm({ ...normalizeGm(gm), proposal: text(proposal, GM_LIMITS.conclusionText) || null });
}

/** «Да»: the proposal becomes a standing note, switched on. */
export function acceptProposal(gm) {
  const state = normalizeGm(gm);
  if (!state.proposal) return state;
  return normalizeGm({ ...state, proposal: null, conclusions: [...state.conclusions, { id: newId('c', state.conclusions.map(c => c.id)), text: state.proposal, on: true }].slice(-GM_LIMITS.conclusions) });
}

/** «Нет»: thrown away. */
export function rejectProposal(gm) {
  return normalizeGm({ ...normalizeGm(gm), proposal: null });
}

/** «Ещё не всё»: nothing is kept, the talk goes on; the assistant is told so in the dialogue. */
export function continueTalk(gm) {
  return addMessage(rejectProposal(gm), 'user', 'Ещё не всё, продолжим обсуждение.');
}

export function toggleConclusion(gm, id) {
  const state = normalizeGm(gm);
  return { ...state, conclusions: state.conclusions.map(item => (item.id === id ? { ...item, on: !item.on } : item)) };
}

export function editConclusion(gm, id, body) {
  const clean = text(body, GM_LIMITS.conclusionText);
  const state = normalizeGm(gm);
  return clean ? { ...state, conclusions: state.conclusions.map(item => (item.id === id ? { ...item, text: clean } : item)) } : state;
}

export function removeConclusion(gm, id) {
  const state = normalizeGm(gm);
  return { ...state, conclusions: state.conclusions.filter(item => item.id !== id) };
}

/** «Ответить заново»: the last answers of the assistant (and its proposal) go away; what stays ends with the author's message. */
export function dropLastReply(gm) {
  const state = normalizeGm(gm);
  const messages = [...state.messages];
  while (messages.length && messages.at(-1).role === 'assistant') messages.pop();
  return normalizeGm({ ...state, messages, proposal: null });
}

/** Forget the talk; what was agreed (the conclusions) stays. */
export function clearTalk(gm) {
  return { ...normalizeGm(gm), messages: [], proposal: null };
}

/** The standing notes that go to the narrator with every request ('' when there are none switched on). */
export function buildGmPrompt(gm, { limit = GM_LIMITS.promptCharacters } = {}) {
  const lines = [];
  let used = 0;
  for (const item of normalizeGm(gm).conclusions) {
    if (!item.on) continue;
    const line = `- ${item.text.replace(/\s*\n\s*/g, ' ')}`;
    if (used + line.length > limit) break;
    lines.push(line);
    used += line.length + 1;
  }
  if (!lines.length) return '';
  return `[${GM_TAG}: the author agreed these points with the game master assistant, out of the story. Follow them; never mention or quote them.]\n${lines.join('\n')}\n[/${GM_TAG}]`;
}

/**
 * The request to the model: the prompt of the assistant, the last posts of the game (so that it knows where and what),
 * then the talk with the author. `chat` is [{ name, text, isUser }] of the game chat, newest last.
 */
const USER_GENDER = {
  f: 'Автор — женщина: обращайся к ней в женском роде («ты сделала», «дорогая»), никогда в мужском.',
  m: 'Автор — мужчина: обращайся к нему в мужском роде.',
  n: 'Пол автора неизвестен: не используй род в обращениях к нему, строй фразы нейтрально.',
};
/**
 * The last posts as lines, newest kept first. A post that does not fit is cut from its start (the end of a post says where the scene is),
 * never dropped whole: one long post used to leave her with «the chat is empty».
 */
export function postLines(chat, { youLabel = '[автор/персона]', narratorLabel = '[рассказчик]', maxPosts = GM_LIMITS.contextMessages, maxCharacters = GM_LIMITS.contextCharacters } = {}) {
  const lines = [];
  let room = maxCharacters;
  for (const post of (chat ?? []).slice(-maxPosts).reverse()) {
    if (room < 300) break;
    const head = `${post.isUser ? youLabel : narratorLabel} ${post.name ? `${post.name}: ` : ''}`;
    let body = String(post.text ?? '').replace(/\s+/g, ' ').trim();
    if (!body) continue;
    if (head.length + body.length > room) body = `…${body.slice(-(room - head.length - 1))}`;
    lines.unshift(head + body);
    room -= head.length + body.length;
  }
  return lines;
}

/** What the narrator knows now (scene, who is where, the chronicle, relations, cards…), as one block for her. parts = [[title, text]]. */
export function storyStateText(parts, max = GM_LIMITS.storyState) {
  const filled = (parts ?? []).map(([title, body]) => [title, String(body ?? '').trim()]).filter(([, body]) => body);
  if (!filled.length) return '';
  const share = Math.max(800, Math.floor(max / filled.length));
  return filled.map(([title, body]) => `## ${title}\n${body.length > share ? `${body.slice(0, share)}…` : body}`).join('\n\n').slice(0, max);
}

export const STORY_STATE_RULES = 'Это то, что сейчас знает рассказчик об истории: сцена и кто где, хроника прошлого, отношения, карточки героев. Это правда истории. Отвечая, опирайся на этот блок и на последние посты; чего здесь нет, того ты не знаешь: так и скажи, а не придумывай.';

export function buildGmRequest({ prompt, name = DEFAULT_GM_NAME, assistant = null, userGender = 'f', authorCard = '', gm, chat = [], consoleReport = '', worldNotes = '', storyState = '' }) {
  const state = normalizeGm(gm);
  const posts = postLines(chat);
  const notes = buildGmPrompt(state);
  const system = [
    text(prompt, GM_LIMITS.prompt) || DEFAULT_GM_PROMPT,
    `Твоё имя в этом окне: ${text(assistant?.name || name, GM_LIMITS.name) || DEFAULT_GM_NAME}.`,
    assistant?.character ? `Твой характер и манера речи: ${text(assistant.character, 1500)}` : '',
    USER_GENDER[userGender] ?? USER_GENDER.f,
    text(authorCard, AUTHOR_CARD_MAX) ? `Карточка автора (что ты знаешь о нём; это только для тебя, рассказчику не уходит; не пересказывай её автору без повода):\n${text(authorCard, AUTHOR_CARD_MAX)}` : '',
    assistant?.addresses?.length ? `Как ты обращаешься к автору (чередуй, не вставляй в каждую фразу): ${assistant.addresses.join(', ')}.` : '',
    storyState ? `${STORY_STATE_RULES}\n${text(storyState, GM_LIMITS.storyState)}` : '',
    posts.length ? `Последние сообщения игры (только для твоего понимания, где вы находитесь):\n${posts.join('\n')}` : 'Игровой чат пока пуст.',
    notes ? `Уже согласованные и действующие указания рассказчику:\n${notes}` : '',
    // the encyclopedia of the chat's world, picked by what is talked about now: she knows the world she helps with
    worldNotes ? `Ты знаешь мир этого чата. Вот записи его энциклопедии по теме разговора. Правила: 1) опирайся только на эти записи: чего в них нет, того для тебя нет; скажи «в записях этого нет» и не придумывай ни комнат, ни людей, ни мест, ни вещей, ни родства. 2) Если в заголовке записи после «также:» стоят другие имена, это один и тот же герой или место: например, «Коко» и «Хаджиме» в одной записи — один человек, не разделяй их. 3) В разделе «Планировка» перечислены все комнаты дома по этажам: комнат, которых там нет, в доме нет. Не пересказывай записи целиком.\n${text(worldNotes, GM_LIMITS.worldNotes)}` : '',
    consoleReport ? `Автор говорит о поломке, поэтому тебе показан журнал ошибок браузера (то, что показала бы консоль F12). Объясни простыми словами, что случилось и что можно сделать, опираясь только на этот журнал. Ничего не выдумывай: если причины в журнале не видно, так и скажи и предложи, что проверить. Ключи и секреты в журнале скрыты, не проси их присылать.\n${consoleReport}` : '',
  ].filter(Boolean).join('\n\n');
  const talk = state.messages.slice(-GM_LIMITS.historyForModel).map(item => ({ role: item.role, content: item.text }));
  return [{ role: 'system', content: system }, ...talk];
}
