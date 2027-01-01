/**
 * «Интим» and the body of a character: age, height and weight typed on the card, and the block about the intimate side
 * of the grown characters who are in the scene (the text kept on the card plus the fetishes of the chat).
 *
 * The free text lives where it always did, in the card's sections of kind «nsfw»; the card editor does not show them any more,
 * the window «Интим» does. A character with no card keeps it in the chat: state.ui.intimNotes[entityId] = { text, off }.
 *
 * Pure: no DOM, no SillyTavern.
 */
import { cleanHeight } from './heights.js';

export const ADULT_AGE = 18;

const whole = (value, max) => {
  const number = Math.round(Number(String(value ?? '').replace(',', '.')));
  return Number.isFinite(number) && number >= 1 && number <= max ? number : 0;
};

/** Years, 0 = not given (an immortal may be very old). */
export const cleanAge = value => whole(value, 100000);
/** Kilograms, 0 = not given. */
export const cleanWeight = value => whole(value, 2000);

/** { age?, ageSecret?, height?, weight? } of a card from loose fields; only what is given. */
export function bodyFields(raw) {
  const age = cleanAge(raw?.age);
  const height = cleanHeight(raw?.height);
  const weight = cleanWeight(raw?.weight);
  return {
    ...(age ? { age } : {}),
    ...(age && raw?.ageSecret === true ? { ageSecret: true } : {}),
    ...(height ? { height } : {}),
    ...(weight ? { weight } : {}),
  };
}

/** «age 27, height 183 cm, weight 70 kg» for the model; a locked age is told as private, without the number. */
export function bodyLine(card) {
  const { age, ageSecret, height, weight } = bodyFields(card);
  return [
    age ? (ageSecret ? 'age: private (nobody knows it; never state or guess it)' : `age ${age}`) : '',
    height ? `height ${height} cm` : '',
    weight ? `weight ${weight} kg` : '',
  ].filter(Boolean).join(', ');
}

/** A character whose card says they are not grown: nothing intimate is kept open or sent for them. */
export function isMinor(card) {
  const age = cleanAge(card?.age);
  return age > 0 && age < ADULT_AGE;
}

/** The ready orientations; her own ones are kept as { name, text }. */
export const ORIENTATIONS = [
  { id: 'hetero', name: 'гетеро', model: 'heterosexual: attracted only to the opposite sex' },
  { id: 'bi', name: 'би', model: 'bisexual: attracted to men and women alike' },
  { id: 'gay', name: 'гей', model: 'gay: attracted only to men' },
  { id: 'bi-men', name: 'би с уклоном в парней', model: 'bisexual, leaning towards men' },
  { id: 'bi-women', name: 'би с уклоном в девушек', model: 'bisexual, leaning towards women' },
  { id: 'lesbian', name: 'лесбиянка', model: 'lesbian: attracted only to women' },
  { id: 'asexual', name: 'асексуал', model: 'asexual: does not feel sexual attraction to anyone; may still value emotional and romantic closeness, and does not read desire into touch' },
];

/** { id } of a ready one, { name, text } of her own, or null. Her own is copied, so deleting the template changes nobody. */
export function cleanOrientation(raw) {
  if (ORIENTATIONS.some(item => item.id === raw?.id)) return { id: raw.id };
  const name = String(raw?.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return name ? { name, text: String(raw?.text ?? '').trim().slice(0, 2000) } : null;
}

/** «orientation: …» for the model, '' when not chosen. */
export function orientationLine(raw) {
  const chosen = cleanOrientation(raw);
  if (!chosen) return '';
  const ready = ORIENTATIONS.find(item => item.id === chosen.id);
  return `orientation: ${ready ? ready.model : [chosen.name, chosen.text].filter(Boolean).join(' — ')}`;
}

export const orientationOf = (state, entityId, card) => cleanOrientation(card ? card.orientation : state?.ui?.intimNotes?.[entityId]?.orientation);

/**
 * The fields of the intimate page, one item each. group «always»: shapes the character outside bed too;
 * «jealousy» and «solo» (alone with themselves): told in any scene;
 * «scene»: goes to the model only while the scene is intimate. options: [id, shown to her, told to the model].
 */
export const INTIM_FIELDS = [
  { id: 'desire', group: 'always', label: 'Тяга', model: 'sex drive', hint: 'как часто и сильно хочет', options: [
    ['low', 'редко', 'rarely in the mood, warms up slowly'], ['even', 'ровно', 'an even, ordinary drive'], ['high', 'часто', 'often in the mood'], ['insatiable', 'ненасытно', 'almost always up for it']] },
  { id: 'turnon', group: 'always', label: 'Что заводит', model: 'what arouses', hint: '', multi: true, options: [
    ['look', 'взгляд и внешность', 'looks'], ['touch', 'прикосновения', 'touch'], ['scent', 'запах', 'scent'], ['voice', 'голос и слова', 'voice and words'], ['trust', 'близость и доверие', 'closeness and trust'], ['rivalry', 'спор и соперничество', 'arguing and rivalry'], ['jealousy', 'ревность', 'jealousy'], ['power', 'власть и контроль', 'power and control'], ['risk', 'риск быть замеченным', 'the risk of being noticed']] },
  { id: 'interest', group: 'always', label: 'Как проявляет интерес', model: 'how interest shows', hint: '', multi: true, options: [
    ['say', 'говорит прямо', 'says it outright'], ['flirt', 'флиртует и дразнит', 'flirts and teases'], ['casual', 'касается как бы случайно', 'finds accidental touches'], ['care', 'заботится делом', 'takes care of them by deeds'], ['watch', 'смотрит и ждёт', 'watches and waits'], ['pick', 'задирает и спорит', 'picks fights'], ['hide', 'делает вид, что всё равно', 'pretends not to care']] },
  { id: 'restraint', group: 'always', label: 'Когда хочет, а нельзя', model: 'wanting when it cannot happen', hint: '', multi: true, options: [
    ['calm', 'держится спокойно', 'keeps composed'], ['leave', 'уходит или отвлекается', 'leaves or finds a distraction'], ['snap', 'раздражается и цепляется', 'gets irritable and picks at things'], ['quiet', 'становится тише и внимательнее', 'grows quiet and attentive'], ['alone', 'ищет повод остаться наедине', 'looks for a way to get them alone'], ['hint', 'изводит намёками', 'torments with hints']] },
  { id: 'jealousy', group: 'jealousy', label: 'Ревность: насколько', model: 'jealousy, how strong', hint: 'кого и когда ревнует сильнее', options: [
    ['none', 'почти не ревнует', 'hardly ever jealous, trusts easily'], ['slight', 'чуть-чуть', 'a little, passes quickly'], ['normal', 'в меру', 'an ordinary amount, when there is a real reason'], ['strong', 'сильно', 'strongly jealous'], ['own', 'собственник', 'possessive: what is theirs is not shared'],
  ] },
  { id: 'jealousyWhat', group: 'jealousy', label: 'Ревность: что задевает', model: 'jealousy, what sets it off', hint: '', multi: true, options: [
    ['flirt', 'чужой флирт', 'someone flirting with the partner'], ['touch', 'чужие прикосновения', 'others touching the partner'], ['time', 'время не со мной', 'time given to others instead'], ['praise', 'восхищение другими', 'the partner admiring someone else'], ['ex', 'бывшие', 'former lovers'], ['secret', 'секреты и недомолвки', 'secrets and half-answers'], ['friends', 'близкая дружба', 'a close friendship of the partner'],
  ] },
  { id: 'jealousyShow', group: 'jealousy', label: 'Ревность: как проявляет', model: 'jealousy, how it shows', hint: '', multi: true, options: [
    ['hide', 'молчит и копит', 'says nothing and stores it up'], ['sting', 'язвит и подкалывает', 'stings with sarcasm and jabs'], ['cold', 'холодеет и отстраняется', 'turns cold and distant'], ['mark', 'метит своё', 'stakes a claim: touches and holds the partner in front of others'], ['say', 'говорит прямо', 'says it outright'], ['ask', 'допытывается', 'questions the partner closely'], ['rival', 'осаживает соперника', 'steps in and puts the rival in their place'], ['effort', 'старается быть лучше', 'tries harder to be the better choice'], ['back', 'заставляет ревновать в ответ', 'makes the partner jealous in return'], ['bed', 'вымещает в постели', 'takes it out in bed'],
  ] },
  { id: 'jealousyCalm', group: 'jealousy', label: 'Ревность: что успокаивает', model: 'jealousy, what calms it', hint: '', multi: true, options: [
    ['words', 'прямые заверения', 'plain reassurance'], ['touch', 'близость и ласка', 'closeness and touch'], ['talk', 'честный разговор', 'an honest talk'], ['time', 'время наедине с собой', 'time alone to cool off'], ['attention', 'всё внимание себе', 'the partner\'s undivided attention'], ['nothing', 'не успокаивается, помнит долго', 'does not let it go and remembers for long'],
  ] },
  { id: 'soloOften', group: 'solo', label: 'Наедине: как часто', model: 'self-pleasure, how often', hint: 'как часто', options: [
    ['never', 'почти никогда', 'almost never'], ['seldom', 'изредка, когда припрёт', 'seldom, only when it gets unbearable'], ['weekly', 'пару раз в неделю', 'a couple of times a week'], ['daily', 'почти каждый день', 'nearly every day'], ['more', 'чаще, чем признается', 'more often than they would admit']] },
  { id: 'soloWhen', group: 'solo', label: 'Наедине: что подталкивает', model: 'self-pleasure, what brings it on', hint: '', multi: true, options: [
    ['night', 'перед сном', 'before sleep'], ['stress', 'снять напряжение или злость', 'to let off tension or anger'], ['bored', 'от скуки', 'out of boredom'], ['after', 'после встречи с тем, кого хочет', 'after being near the one they want'], ['denied', 'когда долго нельзя', 'after going without for long'], ['morning', 'по утрам', 'in the mornings']] },
  { id: 'soloFeel', group: 'solo', label: 'Наедине: как относится', model: 'self-pleasure, attitude', hint: '', options: [
    ['easy', 'спокойно, дело житейское', 'matter-of-fact about it'], ['ashamed', 'стыдится', 'ashamed of it'], ['secret', 'скрывает', 'keeps it strictly to themselves'], ['tease', 'может и поддразнить этим', 'may tease a partner about it']] },
  { id: 'initiative', group: 'scene', label: 'Инициатива', model: 'initiative', hint: 'при каких условиях это меняется', options: [
    ['first', 'берёт первым', 'makes the first move and leads'], ['sign', 'ждёт знака', 'waits for a sign before moving'], ['taken', 'любит, когда берут', 'likes to be taken and led'], ['mood', 'по настроению', 'leads or follows by mood']] },
  { id: 'foreplay', group: 'scene', label: 'Прелюдия', model: 'foreplay', hint: 'что в ней любит', options: [
    ['none', 'почти без', 'barely any'], ['short', 'немного', 'brief'], ['long', 'долго и со вкусом', 'long and unhurried'], ['beg', 'изводит до просьб', 'drawn out until the partner begs']] },
  { id: 'pace', group: 'scene', label: 'Темп и напор', model: 'pace', hint: '', multi: true, options: [
    ['slow', 'медленно', 'slow'], ['tender', 'нежно', 'tender'], ['hard', 'напористо', 'forceful'], ['rough', 'жёстко', 'rough'], ['playful', 'игриво', 'playful'], ['shift', 'меняется по ходу', 'changes as it goes']] },
  { id: 'giving', group: 'scene', label: 'Что делает сам и чего ждёт', model: 'giving and taking', hint: '', multi: true, options: [
    ['gives', 'больше даёт', 'mostly gives'], ['takes', 'любит получать', 'likes to receive'], ['equal', 'поровну', 'gives and takes equally'], ['guides', 'направляет', 'guides the partner'], ['follows', 'подстраивается', 'adjusts to the partner']] },
  { id: 'talk', group: 'scene', label: 'Разговоры и звуки', model: 'voice in bed', hint: '', multi: true, options: [
    ['silent', 'молча', 'near silent'], ['soft', 'тихие звуки', 'soft sounds'], ['loud', 'громко', 'loud'], ['sweet', 'говорит нежности', 'says tender things'], ['dirty', 'говорит пошлости', 'talks dirty'], ['order', 'командует', 'gives orders'], ['chat', 'шутит и болтает', 'jokes and chats']] },
  { id: 'limits', group: 'scene', label: 'Границы', model: 'hard limits', hint: 'чего не сделает ни за что', options: [] },
  { id: 'after', group: 'scene', label: 'После', model: 'afterwards', hint: '', multi: true, options: [
    ['hold', 'обнимает и не отпускает', 'holds on'], ['talk', 'разговаривает', 'talks'], ['care', 'заботится', 'looks after the partner'], ['sleep', 'засыпает', 'falls asleep'], ['aside', 'молча отстраняется', 'draws quietly apart'], ['go', 'встаёт и уходит', 'gets up and leaves']] },
];

const line = value => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, 600);
const lines = raw => [...new Set((Array.isArray(raw) ? raw : []).map(line).filter(Boolean))];

/** { fieldId: { on: [optionId], own, extra? } } with only what is filled in; undefined when nothing is. extra: her permanent variants, copied by their words. */
export function cleanIntim(raw) {
  const result = {};
  for (const field of INTIM_FIELDS) {
    const value = raw?.[field.id];
    const known = field.options.map(([id]) => id);
    const chosen = [...new Set(Array.isArray(value?.on) ? value.on : [])].filter(id => known.includes(id));
    const on = field.multi ? chosen : chosen.slice(-1);
    const own = String(value?.own ?? '').trim().slice(0, 600);
    const words = lines(value?.extra);
    const extra = field.multi ? words : words.slice(-1);
    if (on.length || own || extra.length) result[field.id] = { on, own, ...(extra.length ? { extra } : {}) };
  }
  return Object.keys(result).length ? result : undefined;
}

export const intimFieldsOf = (state, entityId, card) => cleanIntim(card ? card.intim : state?.ui?.intimNotes?.[entityId]?.fields) ?? {};

/** The filled fields as lines for the model; the «scene» ones only while the scene is intimate. */
export function fieldLines(fields, { scene = false, picks = {} } = {}) {
  return INTIM_FIELDS.filter(field => (fields?.[field.id] || picks[field.id]?.length) && (scene || field.group !== 'scene')).map(field => {
    const { on = [], own = '', extra = [] } = fields?.[field.id] ?? {};
    const chosen = [...field.options.filter(([id]) => on.includes(id)).map(option => option[2]), ...extra, ...(picks[field.id] ?? [])].join(', ');
    return `${field.model}: ${[chosen, own.replace(/\s+/g, ' ')].filter(Boolean).join(' — ')}`;
  }).join('\n');
}

/** The variants typed in this chat that one hero has picked: { fieldId: [words] }. A variant taken off the chat's list is gone for everyone. */
export function chatPicks(state, entityId) {
  const result = {};
  for (const field of INTIM_FIELDS) {
    const list = lines(state?.ui?.intimOwn?.[field.id]);
    const picked = lines(state?.ui?.intimPicks?.[entityId]?.[field.id]).filter(item => list.includes(item));
    if (picked.length) result[field.id] = picked;
  }
  return result;
}

/**
 * One press on the field of a hero. value: what the card keeps { on, own, extra }, picks: the chat's variants he has,
 * list: the chat's variants. action 'toggle' (kind 'option' | 'extra' | 'chat'), 'add' (words typed by hand), 'drop' (kind 'chat' | 'own').
 * A field with one answer keeps only the last one. → { value, picks, list }, nothing is changed in place.
 */
export function applyChoice(field, { value, picks = [], list = [] }, { action = 'toggle', kind = 'option', text }, templates = []) {
  let next = { on: [...(value?.on ?? [])], own: value?.own ?? '', extra: [...(value?.extra ?? [])] };
  let mine = [...picks];
  let all = [...list];
  let item = kind === 'option' && action !== 'add' ? String(text ?? '') : line(text);
  let where = kind;
  if (action === 'drop') {
    if (kind === 'own') next.own = '';
    else { all = all.filter(entry => entry !== item); mine = mine.filter(entry => entry !== item); }
    return { value: next, picks: mine, list: all };
  }
  if (action === 'add') {
    if (!item) return { value: next, picks: mine, list: all };
    const same = word => word.toLocaleLowerCase('ru-RU') === item.toLocaleLowerCase('ru-RU');
    const ready = field.options.find(([, name]) => same(name));
    const template = templates.find(same);
    if (ready) [where, item] = ['option', ready[0]];
    else if (template) [where, item] = ['extra', template];
    else {
      where = 'chat';
      const known = all.find(same);
      if (known) item = known; else all.push(item);
    }
  }
  const group = where === 'option' ? next.on : where === 'extra' ? next.extra : mine;
  const has = group.includes(item);
  if (has && action !== 'add') group.splice(group.indexOf(item), 1);
  else if (!has) {
    if (!field.multi) { next = { on: [], own: '', extra: [] }; mine = []; }
    (where === 'option' ? next.on : where === 'extra' ? next.extra : mine).push(item);
  }
  return { value: next, picks: mine, list: all };
}

/** «Кто ведёт» of this chat: '' = they decide themselves, 'user' = her character, otherwise a hero's id. */
export function leadLine(state) {
  const lead = String(state?.ui?.intimLead ?? '');
  if (!lead) return '';
  if (lead === 'user') return "who leads in this chat: {{user}}'s character leads; the others follow and do not take over. Never act for {{user}}.";
  const name = state?.entities?.[lead]?.name;
  return name ? `who leads in this chat: ${name} takes the initiative, whatever their sheet says about it.` : '';
}

/** The sections of a card that hold the intimate side. */
export const intimSections = card => (card?.sections ?? []).filter(section => section.kind === 'nsfw');

/** What is written about the intimate side of one character and is not switched off. */
export function intimText(state, entityId, card) {
  if (card) {
    return intimSections(card).filter(section => !section.off && section.when !== 'never')
      .map(section => String(section.text ?? '').trim()).filter(Boolean).join('\n');
  }
  const note = state?.ui?.intimNotes?.[entityId];
  return note && !note.off ? String(note.text ?? '').trim() : '';
}

export const INTIM_RULE = [
  'intimate side rules (for adult characters only; if the story shows someone is under 18, ignore their entry entirely):',
  '- These are live drives, not background notes. When the scene offers a trigger (a body part, a gesture, a smell, a tone, a situation that matches), it shows in this reply and changes what the character does or says. One detail at a time; when the scene offers several triggers at once, several may show, each in passing. Not the one the recent replies already used; it colours the reply without taking it over.',
  '- Never stall on looking: when it does take hold, the character does something that fits them and the moment — tries to distract themself and fails, lets a dirty thought through, finds a pretext to touch, provokes, says something double-edged, leaves to cool down, or at last makes a real move. Vary it.',
  '- Orientation is a fact about who can attract the character: never contradict it and never announce it.',
  '- A hard «no» is a wall. Hidden tastes show only as involuntary tells. Do not list or explain these entries.',
].join('\n');

/** The same entries once the scene IS intimate: the scene rules and the stage line rule; this only says what the entries are for. */
export const INTIM_SCENE_RULE = [
  'intimate side rules (the scene is intimate now: the direction of the scene comes first and overrides any hint to hold back; for adult characters only; if the story shows someone is under 18, ignore their entry entirely):',
  '- These entries are what each character wants, likes, hides and refuses: let them steer what the character does and how they react, and keep every character different.',
  '- Orientation is a fact about who can attract the character: never contradict it and never announce it.',
  '- Do not rush: one step of the scene per reply, never the whole scene up to the finish at once; foreplay lasts as long as the entries say.',
  '- Who moves first follows the «initiative» of each one and any «who leads» line; a character who waits does not suddenly take over.',
  '- A hard «no» is a wall even now. Hidden tastes show only as involuntary tells until the scene itself brings them out. Do not list or explain these entries.',
].join('\n');

/** The block: people = [{ name, text }], lines = the fetish lines of the chat; scene = the scene is intimate (its own rule leads). '' when there is nothing to say. */
export const SOLO_RULE = '- «self-pleasure» entries: show the act itself only when that character is alone and there is a reason for it in the story. Otherwise it may at most be hinted by a small trace (a long shower, leaving early, a rough voice), rarely, not in every reply.';

export const JEALOUSY_RULE = '- «jealousy» entries are part of the character in every kind of scene: when something that sets it off happens in the story, it shows in this reply the way the entry says, at the strength it says. Do not invent rivals or causes just to use it, and do not let it take over the whole scene.';

export function intimBlock(people, lines = [], { scene = false } = {}) {
  const sheets = (people ?? []).filter(person => person.text).map(person => `## ${person.name}\n${person.text}`);
  if (!sheets.length && !lines.length) return '';
  return `[INTIMATE SIDE]\n${[...sheets, ...lines, scene ? INTIM_SCENE_RULE : INTIM_RULE, ...(sheets.some(sheet => sheet.includes('self-pleasure')) ? [SOLO_RULE] : []), ...(sheets.some(sheet => sheet.includes('jealousy, ')) ? [JEALOUSY_RULE] : [])].join('\n')}\n[/INTIMATE SIDE]`;
}
