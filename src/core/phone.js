/**
 * «Телефон»: the correspondence of the story, shown as a phone window inside the posts.
 *
 * The chat itself is the store, so a swipe or a deletion takes the messages away together with the post:
 *   - messages the model wrote in a post: <phone chat="…" time="23:14">  💬 Имя: текст  </phone> inside its text;
 *   - messages typed in the window (and the answers to them): message.extra[PHONE_EXTRA] = { messages, open }.
 *
 * `people`: [{ name, names: [every spelling and case form], persona?: true, image?: url }].
 * Pure: no DOM, no SillyTavern.
 */
export const PHONE_EXTRA = 'zk_phone';
export const PHONE_LIMITS = Object.freeze({ text: 1000, perMessage: 300, replies: 8, promptMessages: 40, promptCharacters: 4000, history: 40, scene: 2500, scenePrompt: 700, witnessed: 6 });

const BLOCK = /(?:```[a-z]*[ \t]*\n)?<phone\b([^>]*)>([\s\S]*?)<\/phone>(?:[ \t]*\n```)?/gi;
const LINE = /^(?:💬\s*)?([^:\n]{1,60}?)\s*:\s*(.+)$/;
/** The prose of a parallel scene: its paragraphs stay. */
const cleanScene = value => String(value ?? '').replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim().slice(0, PHONE_LIMITS.scene);

const clean = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
export const keyOf = value => clean(value, 200).toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
const attribute = (attributes, name) => clean(new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(attributes)?.slice(1).find(item => item !== undefined), 80);

export function findPerson(people, name) {
  const wanted = keyOf(name);
  if (!wanted) return null;
  return (people ?? []).find(person => keyOf(person.name) === wanted)
    ?? (people ?? []).find(person => (person.names ?? []).some(item => keyOf(item) === wanted))
    ?? null;
}

const nameOf = (people, name) => findPerson(people, name)?.name ?? clean(name, 60);
const isPersona = (people, personaName, name) => Boolean(findPerson(people, name)?.persona) || (Boolean(personaName) && keyOf(name) === keyOf(personaName));

function bodyLines(body) {
  const out = [];
  for (const raw of String(body ?? '').replace(/<br\s*\/?>/gi, '\n').split('\n')) {
    const line = raw.trim();
    if (!line) continue;
    const found = LINE.exec(line);
    if (found) out.push({ from: clean(found[1].replace(/\*+/g, ''), 60), text: clean(found[2], PHONE_LIMITS.text) });
    else if (out.length) out[out.length - 1].text = clean(`${out.at(-1).text} ${line}`, PHONE_LIMITS.text);
  }
  return out.filter(item => item.from && item.text);
}

/** The phone blocks of a text, in order, and the text with ⟦zkphone:N⟧ in place of each. */
export function splitPhoneBlocks(text) {
  const blocks = [];
  if (!/<phone/i.test(String(text ?? ''))) return { marked: String(text ?? ''), blocks };
  const marked = String(text ?? '').replace(BLOCK, (whole, attributes, body) => {
    const lines = bodyLines(body);
    if (!lines.length) return whole;
    blocks.push({ chat: attribute(attributes, 'chat'), time: attribute(attributes, 'time'), lines });
    return `\n\n⟦zkphone:${blocks.length - 1}⟧\n\n`;
  });
  return { marked, blocks };
}

/**
 * Which conversation a block belongs to. A talk of one character with the persona is theirs however the block is headed
 * (the character's name, or the persona's own); everything else is told apart by its title.
 */
export function threadOfBlock(block, { people = [], personaName = '' } = {}) {
  const senders = [...new Set(block.lines.map(line => nameOf(people, line.from)))];
  const others = senders.filter(name => !isPersona(people, personaName, name));
  const titled = findPerson(people, block.chat);
  if (titled && !titled.persona && others.every(name => name === titled.name)) return { key: `dm:${keyOf(titled.name)}`, title: titled.name, members: [titled.name] };
  if ((!block.chat || isPersona(people, personaName, block.chat)) && others.length === 1) return { key: `dm:${keyOf(others[0])}`, title: others[0], members: others };
  const title = block.chat || others.join(', ') || 'Переписка';
  return { key: `g:${keyOf(title)}`, title, members: others };
}

/** A conversation the user starts: with one character, or a group with its own name. */
export function threadOfChoice(names, title = '', { people = [] } = {}) {
  const members = [...new Set((names ?? []).map(name => nameOf(people, name)).filter(Boolean))];
  if (!members.length) return null;
  const named = clean(title, 80);
  if (members.length === 1 && !named) return { key: `dm:${keyOf(members[0])}`, title: members[0], members };
  const heading = named || members.join(', ').slice(0, 80);
  return { key: `g:${keyOf(heading)}`, title: heading, members };
}

/**
 * Has the persona ever written in a chat with this one (`names`: every spelling)? Only such a one may text first on
 * their own: that the persona has a phone, and that they have a way to it, is then known and not made up.
 */
export function personaTexted(phone, names) {
  const wanted = new Set((names ?? []).map(keyOf).filter(Boolean));
  return [...(phone?.threads.values() ?? [])].some(thread => thread.members.some(name => wanted.has(keyOf(name))) && thread.entries.some(entry => entry.mine));
}

/** Whether the chat holds any correspondence at all: a cheap look before the list of people is gathered. */
export function hasPhone(chat) {
  return (chat ?? []).some(message => message && (message.extra?.[PHONE_EXTRA] || /<phone/i.test(String(message.extra?.display_text ?? message.mes ?? ''))));
}

const cleanThread = raw => {
  const key = clean(raw?.key, 220);
  if (!key) return null;
  return { key, title: clean(raw.title, 80) || 'Переписка', members: (Array.isArray(raw.members) ? raw.members : []).map(name => clean(name, 60)).filter(Boolean).slice(0, 20) };
};

/** What a message of the chat keeps of the phone: { messages: [{ …thread, id, from, text, time, mine }], open: [thread] }. */
export function readPhoneExtra(message) {
  const raw = message?.extra?.[PHONE_EXTRA];
  const messages = (Array.isArray(raw?.messages) ? raw.messages : []).map(item => {
    const thread = cleanThread(item);
    const from = clean(item?.from, 60);
    const text = clean(item?.text, PHONE_LIMITS.text);
    const scene = cleanScene(item?.scene);
    return thread && from && text ? { ...thread, id: clean(item.id, 80), from, text, time: clean(item.time, 20), mine: item.mine === true, ...(scene ? { scene } : {}) } : null;
  }).filter(Boolean).slice(-PHONE_LIMITS.perMessage);
  const open = (Array.isArray(raw?.open) ? raw.open : []).map(cleanThread).filter(Boolean).slice(0, 20);
  return { messages, open };
}

/**
 * The whole correspondence of a chat.
 * → { threads: Map key → { key, title, members, entries: [{ id, from, text, time, mine, at, source: 'story' | 'app' }], last },
 *     windows: Map message index → [{ key, block: number | null }] }
 * `last` of a thread is the index of the post that shows its newest window.
 */
export function readPhone(chat, { people = [], personaName = '' } = {}) {
  const threads = new Map();
  const windows = new Map();
  const thread = (found, at) => {
    let known = threads.get(found.key);
    if (!known) { known = { key: found.key, title: found.title, members: [], entries: [], last: at }; threads.set(found.key, known); }
    for (const name of found.members) if (!known.members.includes(name)) known.members.push(name);
    known.last = at;
    return known;
  };
  (chat ?? []).forEach((message, at) => {
    if (!message || message.is_system) return;
    const shown = [];
    const show = (key, block = null) => { if (!shown.some(item => item.key === key)) shown.push({ key, block }); };
    splitPhoneBlocks(message.extra?.display_text ?? message.mes).blocks.forEach((block, index) => {
      const known = thread(threadOfBlock(block, { people, personaName }), at);
      block.lines.forEach((line, number) => {
        const from = nameOf(people, line.from);
        const mine = isPersona(people, personaName, from);
        known.entries.push({ id: `s${at}.${index}.${number}`, from, text: line.text, time: block.time, mine, at, source: 'story' });
      });
      show(known.key, index);
    });
    const extra = readPhoneExtra(message);
    for (const item of extra.messages) {
      const known = thread(item, at);
      known.entries.push({ id: item.id, from: item.from, text: item.text, time: item.time, mine: item.mine, at, source: 'app', ...(item.scene ? { scene: item.scene } : {}) });
      show(known.key);
    }
    for (const item of extra.open) show(thread(item, at).key);
    if (shown.length) windows.set(at, shown);
  });
  return { threads, windows };
}

/** Where a reply keeps which messages of the window its analysis has already read. */
export const PHONE_READ = 'zk_phone_read';
const READER_NOTE = 'PHONE MESSAGES (written by phone, not spoken aloud). Only the members of a chat know them. Texting does not bring anyone into the scene and does not move anyone. What was said, promised or found out there did happen. A «behind the scenes» passage tells what the writer lived before texting, away from the user\'s character: only the writer knows it, and its place is not the place of the current scene.';

function chatLines(entries) {
  const chats = new Map();
  for (const entry of entries) {
    if (!chats.has(entry.key)) chats.set(entry.key, { title: entry.title, members: entry.members, lines: [] });
    if (entry.scene) chats.get(entry.key).lines.push(`(Behind the scenes, lived by ${entry.from} before texting: ${entry.scene})`);
    chats.get(entry.key).lines.push(`${entry.time ? `${entry.time} ` : ''}${entry.from}: ${entry.text}`);
  }
  return [...chats.values()].map(chat => `Chat «${chat.title}» (members: the user's character, ${chat.members.join(', ')}):\n${chat.lines.join('\n')}`).join('\n');
}

const transcriptOf = entries => (entries.length ? `[${READER_NOTE}]\n${chatLines(entries)}\n[END OF PHONE MESSAGES]` : '');

/** A post as the chronicle reads it: its text and what was typed in the phone window under it. */
export function storyText(message) {
  const text = String(message?.mes ?? '');
  const phone = transcriptOf(readPhoneExtra(message).messages);
  return phone ? `${text}\n\n${phone}` : text;
}

/**
 * What the analysis of the reply `index` has to read besides its text: the messages of the window up to this post that no other
 * reply has taken in yet. → { text: the reply with them (before it what came earlier, after it what was typed under it), ids }.
 */
export function replyWithPhone(chat, index) {
  const message = chat?.[index];
  const done = new Set((chat ?? []).flatMap((item, at) => (at !== index && Array.isArray(item?.extra?.[PHONE_READ]) ? item.extra[PHONE_READ] : [])));
  const fresh = [];
  for (let at = 0; at <= index; at += 1) {
    for (const entry of readPhoneExtra(chat?.[at]).messages) if (!done.has(entry.id)) fresh.push({ ...entry, at });
  }
  const taken = fresh.slice(-PHONE_LIMITS.history);
  const text = [transcriptOf(taken.filter(entry => entry.at < index)), String(message?.mes ?? ''), transcriptOf(taken.filter(entry => entry.at === index))].filter(Boolean).join('\n\n');
  return { text, ids: taken.map(entry => entry.id) };
}

/** The messages of the window no analysis has taken in yet → { text, ids, at: the post of the newest one (-1: nothing) }. */
export function pendingPhone(chat) {
  const done = new Set((chat ?? []).flatMap(message => (Array.isArray(message?.extra?.[PHONE_READ]) ? message.extra[PHONE_READ] : [])));
  const fresh = (chat ?? []).flatMap((message, at) => readPhoneExtra(message).messages.filter(entry => !done.has(entry.id)).map(entry => ({ ...entry, at })));
  const taken = fresh.slice(-PHONE_LIMITS.history);
  return { text: transcriptOf(taken), ids: taken.map(entry => entry.id), at: taken.at(-1)?.at ?? -1 };
}

/** The readings of the phone made on their own, kept in the post their results belong to: [{ id, ids, operationIds, …plaques }]. */
export const PHONE_PASSES = 'zk_phone_passes';
const PLAQUES = ['leaks', 'quests', 'reveals', 'secrets', 'records'];

/**
 * Messages of the window were taken away: what was written down from them has to go.
 * A reading of the phone that saw one of them is dropped whole and its other messages count as unread again; the posts are changed in place.
 * `markerKey`: where a post keeps what its analysis wrote.
 * → { operationIds: Set of the results to take out, replies: indices of the replies whose own analysis saw a removed message }.
 */
export function dropPhoneReadings(chat, goneIds, markerKey) {
  const gone = new Set(goneIds);
  const sees = ids => (ids ?? []).some(id => gone.has(id));
  const passes = (chat ?? []).flatMap(message => message?.extra?.[PHONE_PASSES] ?? []);
  const byPass = new Set(passes.filter(pass => sees(pass.ids)).flatMap(pass => pass.ids));
  const operationIds = new Set();
  const replies = [];
  (chat ?? []).forEach((message, at) => {
    const extra = message?.extra;
    if (!extra) return;
    const mine = extra[PHONE_PASSES] ?? [];
    const dropped = mine.filter(pass => sees(pass.ids));
    // a removed message no pass accounts for was read together with the reply itself
    if ((extra[PHONE_READ] ?? []).some(id => gone.has(id) && !byPass.has(id))) replies.push(at);
    if (dropped.length) {
      const marker = extra[markerKey];
      for (const pass of dropped) {
        for (const id of pass.operationIds ?? []) operationIds.add(id);
        for (const kind of PLAQUES) {
          if (!marker?.[kind] || !pass[kind]?.length) continue;
          const theirs = new Set(pass[kind].map(item => JSON.stringify(item)));
          marker[kind] = marker[kind].filter(item => !theirs.has(JSON.stringify(item)));
        }
      }
      if (marker?.operationIds) marker.operationIds = marker.operationIds.filter(id => !operationIds.has(id));
      extra[PHONE_PASSES] = mine.filter(pass => !dropped.includes(pass));
    }
    if (extra[PHONE_READ]) extra[PHONE_READ] = extra[PHONE_READ].filter(id => !byPass.has(id) && !gone.has(id));
  });
  return { operationIds, replies };
}

const FORMAT_RULES = (personaName) => [
  'When anyone texts in the story, write the messages only like this, one block per chat:',
  '<phone chat="name of the other person, or the group chat title" time="23:14">',
  '💬 Name: message text',
  '</phone>',
  'One message per line, without quotation marks, names spelled as in the character sheets. Characters text the way they talk.',
  `Characters may text ${personaName} first, or each other, when they have a reason to: write the block inside your reply.`,
  `Never write messages from ${personaName}: only the user sends those.`,
  'Only those who take part in a chat know what was written there.',
];

/**
 * What the narrator is told: the messages typed in the window (those of the posts are already in the history) and how to write new ones.
 * → { block, cut: how many window messages did not fit }.
 */
export function buildPhonePrompt(phone, { personaName = '{{user}}', format = true, latest = -1, limit = PHONE_LIMITS.promptMessages, characters = PHONE_LIMITS.promptCharacters } = {}) {
  const all = [...phone.threads.values()].flatMap(thread => thread.entries.filter(entry => entry.source === 'app').map(entry => ({ thread, entry })))
    .sort((left, right) => left.entry.at - right.entry.at);
  const scened = new Set(all.filter(item => item.entry.scene).slice(-2).map(item => item.entry.id));
  const sceneOf = entry => (scened.has(entry.id) ? entry.scene.replace(/\s+/g, ' ').slice(0, PHONE_LIMITS.scenePrompt) : '');
  const kept = [];
  let used = 0;
  for (let index = all.length - 1; index >= 0 && kept.length < limit; index -= 1) {
    const { entry } = all[index];
    const cost = entry.from.length + entry.text.length + 24;
    if (used + cost > characters) break;
    used += cost;
    // the scene is extra: it never pushes the messages themselves out
    kept.unshift(all[index]);
  }
  const parts = [];
  if (kept.length) {
    const groups = new Map();
    for (const item of kept) {
      if (!groups.has(item.thread.key)) groups.set(item.thread.key, { thread: item.thread, lines: [] });
      if (sceneOf(item.entry)) groups.get(item.thread.key).lines.push(`(Off stage, before texting — ${personaName} did not see it: ${sceneOf(item.entry)})`);
      groups.get(item.thread.key).lines.push(`${item.entry.at >= latest && latest >= 0 ? '(just now) ' : ''}${item.entry.time ? `${item.entry.time} ` : ''}${item.entry.from}: ${item.entry.text}`);
    }
    parts.push('Sent by phone, outside the posts. It really happened: take it into account and react where it fits.');
    for (const { thread, lines } of groups.values()) {
      parts.push(`Chat «${thread.title}» (only these know it: ${[personaName, ...thread.members].join(', ')}):\n${lines.join('\n')}`);
    }
  }
  if (format) parts.push(`How to write correspondence:\n${FORMAT_RULES(personaName).join('\n')}`);
  return { block: parts.length ? `[PHONE]\n${parts.join('\n')}\n[/PHONE]` : '', cut: all.length - kept.length };
}

/**
 * The posts of the story for those who write, each marked with who of them was there (the scene journal tells it).
 * `writers`: [{ name, id }]. The newest posts of the chat, and the newest ones any writer was present at.
 * → [{ name, text, witnesses: [names] | null }]; null — nobody knows yet who was on stage then.
 */
export function witnessedPosts(chat, operations, writers, { recent = PHONE_LIMITS.witnessed, own = PHONE_LIMITS.witnessed, characters = 1800 } = {}) {
  const scenes = (operations ?? []).filter(item => item?.type === 'scene.set' && Number.isInteger(item.messageIndex) && Array.isArray(item.payload?.presentIds))
    .map((item, order) => ({ at: item.messageIndex, order, ids: item.payload.presentIds }))
    .sort((left, right) => left.at - right.at || left.order - right.order);
  const lastBefore = index => scenes.findLast(scene => scene.at < index);
  const posts = (chat ?? []).map((message, index) => ({ message, index })).filter(({ message }) => message && !message.is_system && String(message.mes ?? '').trim()).map(({ message, index }) => {
    const around = [lastBefore(index), lastBefore(index + 1)].filter(Boolean);
    const witnesses = around.length ? (writers ?? []).filter(writer => writer.id && around.some(scene => scene.ids.includes(writer.id))).map(writer => writer.name) : null;
    return { index, name: message.name, text: String(message.mes).slice(-characters), witnesses };
  });
  const chosen = new Set([...posts.slice(-recent), ...posts.filter(post => post.witnesses?.length).slice(-own)].map(post => post.index));
  return posts.filter(post => chosen.has(post.index)).map(({ index, ...post }) => post);
}

function storyBlock(posts) {
  if (!posts.length) return '';
  const lines = posts.map(post => {
    const mark = !post.witnesses ? '' : post.witnesses.length ? `[${post.witnesses.join(', ')}: WAS THERE]\n` : '[none of the writers was there]\n';
    return `${mark}${post.name}: ${post.text}`;
  });
  return [
    'THE STORY RIGHT NOW. What a writer was there for, they saw and heard themselves: they speak of it first-hand, from their own memory, never as news that reached them through others. What they were not there for they know only if someone told them.',
    ...lines,
  ].join('\n\n');
}

/** The model's answer to «write first» → { scene, rest: the part with the messages, pass: they decided not to write }. */
export function parseScene(raw) {
  const body = String(raw ?? '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '').replace(/```[a-z]*/gi, '').trim();
  if (/^["'«<\s]*PASS\b/i.test(body)) return { scene: '', rest: '', pass: true };
  const tagged = /<scene\b[^>]*>([\s\S]*?)<\/scene>/i.exec(body);
  let scene = tagged ? tagged[1] : '';
  let rest = tagged ? body.slice(tagged.index + tagged[0].length) : body;
  const first = rest.search(/^[ \t]*💬/m);
  if (!tagged) {
    // without the closing tag the messages start at the first 💬; without that either, nothing can be told apart
    scene = first >= 0 ? rest.slice(0, first) : '';
    rest = first >= 0 ? rest.slice(first) : '';
  }
  if (first >= 0) rest = rest.split('\n').filter(line => line.trim().startsWith('💬')).join('\n');
  return { scene: cleanScene(scene.replace(/<\/?scene\b[^>]*>/gi, '')), rest, pass: false };
}

/** How the one who writes first came to do it, and where the number is from. */
function firstWordRules({ writers, personaName, numbers, auto }) {
  const who = writers.join(', ');
  return [
    `Nobody has written to them: ${who} decides to text first. Before the messages write a short parallel scene in Russian inside <scene>…</scene>: 120–220 words, third person, past tense, in the manner of the story.`,
    `The scene shows where they are and what they are doing, what makes them think of ${personaName} right now, what goes through their head, and how they type (hesitate, erase, begin again — as this person would). It follows from the story and what they remember. ${personaName} is not there: never write what ${personaName} does, thinks or answers.`,
    numbers?.known
      ? `They have texted before: ${who} has ${personaName}'s number. Do not invent how they got it.`
      : `There are no messages between them in this chat yet. If the story or what is known shows that ${who} already has ${personaName}'s number, let the scene say where from. Otherwise the scene must show how they get it right now: from a particular person or source that really has it${numbers?.holders?.length ? ` (${numbers.holders.join(', ')} already text with ${personaName})` : ''} — never out of nowhere. A first message from a number ${personaName} does not know makes clear who is writing, in this person's own way.`,
    auto ? 'If they have no believable reason to write now, or no believable way to the number, output only the word PASS.' : '',
  ].filter(Boolean).join('\n');
}

/**
 * The request that makes the other side of a chat answer.
 * `posts`: [{ name, text }] — the last posts of the story; `sheets`: the cards of the members; `wait`: nobody wrote, they write themselves.
 */
export function buildReplyRequest({ thread, personaName, sheets = '', persona = '', knowledge = '', posts = [], time = '', wait = false, numbers = null, auto = false }) {
  const group = thread.members.length > 1;
  const system = [
    `You are texting in a role-play story. You write the messages of: ${thread.members.join(', ')}. ${personaName} is played by the user: never write for ${personaName}.`,
    'Stay in character: vocabulary, mood, relationship, what this person knows and does not know. Take into account where they are and what they are doing right now.',
    'Write in Russian, the way people really text: short, alive, with their own habits. Inside the messages: no narration, no actions, no quotation marks.',
    group ? 'This is a group chat: only those who have something to say answer; they may talk to each other.' : 'Send one to four messages.',
    wait ? `Output the parallel scene in <scene>…</scene>, then the messages, one per line, in this form:\n💬 Name: text`
      : `Output only the messages, one per line, in this form:\n💬 Name: text`,
  ].join('\n');
  const history = thread.entries.slice(-PHONE_LIMITS.history).map(entry => `${entry.scene ? `(off stage, before this: ${entry.scene.replace(/\s+/g, ' ').slice(0, PHONE_LIMITS.scenePrompt)})\n` : ''}${entry.time ? `${entry.time} ` : ''}${entry.from}: ${entry.text}`).join('\n');
  const user = [
    sheets && `CHARACTERS:\n${sheets}`,
    persona && `ABOUT ${personaName} — for you as the author. This is not what the writers know: of it they know only what they themselves saw, heard or were told in the story (not the name, the nature or the secrets otherwise).\n${persona}`,
    knowledge,
    storyBlock(posts),
    time && `Time in the story: ${time}`,
    `CHAT «${thread.title}»:\n${history || '(empty yet)'}`,
    wait ? firstWordRules({ writers: thread.members, personaName, numbers, auto }) : `Now answer the latest messages of ${personaName}.`,
  ].filter(Boolean).join('\n\n');
  return [{ role: 'system', content: system }, { role: 'user', content: user }];
}

/** The model's answer → [{ from, text }]: only members of the chat; in a talk of two an unsigned line is theirs. */
export function parseReplies(raw, { thread, personaName = '', people = [] } = {}) {
  const alone = thread.members.length === 1 ? thread.members[0] : '';
  const body = String(raw ?? '').replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, '').replace(/<\/?phone\b[^>]*>/gi, '\n').replace(/```[a-z]*/gi, '');
  const out = [];
  for (const rawLine of body.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    const found = LINE.exec(line);
    let from = found ? nameOf(people, found[1].replace(/\*+/g, '')) : '';
    let text = found ? found[2] : '';
    if (from && isPersona(people, personaName, from)) continue;
    if (!from || !thread.members.includes(from)) {
      if (!alone) continue;
      from = alone;
      text = line.replace(/^💬\s*/, '');
    }
    const said = clean(text.replace(/^["«](.*)["»]$/, '$1'), PHONE_LIMITS.text);
    if (said) out.push({ from, text: said });
  }
  return out.slice(0, PHONE_LIMITS.replies);
}
