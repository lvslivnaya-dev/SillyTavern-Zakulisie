/**
 * The scene chronicler: time, place, clothes and things of one reply.
 *
 * It rides in the same analyzer request as relationships and knowledge (or in the
 * chronicler's separate request) and reports, for one reply:
 *   clock      — story time at its end (24 h), skipped days, a stated date, flashback;
 *   place      — the listed location card the scene ends in, or a new place;
 *                permanent features shown for the first time, temporary changes;
 *   outfits    — full outfit of whoever visibly changed or was first described;
 *   conditions — temporary physical states (wet, bruised) and the ones that ended;
 *   items      — story-relevant objects that appear, change hands, move or are gone.
 *
 * The model only proposes. Everything is resolved here, and whatever the user locked
 * (a place, an outfit, an item) is never touched.
 *
 * Order matters and is kept by applyAnalysisResult: place → clock → scene (who came
 * in) → the rest, so "three days later Rindo walks in" lets Rindo change clothes.
 */
import { parseLedger } from '../core/ledger.js';
import { inventedPartOf } from './world-prompt.js';
import { peopleLines, thoughtLines } from '../core/turn-extras.js';
import { quoteInText } from './scene-presence.js';
import { SCENE_MODES, heatFromReply, stageOf, stageStepProposal, WEATHER_KINDS, WEATHER_KIND_IDS, formatTime, parseTime, presentIds, uniqueId } from '../core/index.js';
import { mentionedEntities } from './headcanon-retrieval.js';
import { effectiveLocation, findInLibrary, linkPayloads, linkedCards } from './location-links.js';
import { findItemInLibrary, itemFromLibrary, linkedItems } from './item-links.js';
import { cardLabel, composeOutfit, lastingCards, weatherLine, wornCards } from '../core/index.js';

/** Characters the reply concerns: on stage before it, plus everyone it mentions (same rule as the knowledge chronicler). */
function chronicleCast(state, text) {
  return new Set([...presentIds(state), ...mentionedEntities(state, text)]);
}

export const WORLD_CHRONICLE_LIMITS = Object.freeze({
  locations: 30, items: 30, outfits: 8, conditions: 8, vitals: 8, features: 8, gone: 8, traits: 4, notes: 4, slips: 4, text: 300, feature: 400, name: 120, outfit: 500,
  /** A time this much earlier than the last one is a small correction, not the next day. */
  backwardsTolerance: 60,
});

const IMPORTANCE = new Set(['normal', 'important', 'key']);
export const SLIP_KINDS = new Set(['outfit', 'item', 'time', 'place', 'looks', 'world', 'persona']);
const FEATURE_KIND = new Set(['name', 'scar', 'tattoo', 'piercing', 'hair', 'eyes', 'body', 'other']);

function clip(value, max) {
  return String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

function same(left, right) {
  return clip(left, 1000).toLocaleLowerCase('ru-RU').replace(/ё/g, 'е') === clip(right, 1000).toLocaleLowerCase('ru-RU').replace(/ё/g, 'е');
}

const PART_RU = { morning: 'утро', day: 'день', evening: 'вечер', night: 'ночь' };

/** Location cards worth showing: the current one, its surroundings, then the most recent others. */
function candidateLocations(state) {
  const locations = state.world?.locations ?? [];
  const currentId = state.knowledge?.scene?.locationId ?? '';
  const current = locations.find(location => location.id === currentId);
  const near = new Set();
  if (current) {
    near.add(current.id);
    let parent = current;
    const visited = new Set();
    while (parent?.parentId && !visited.has(parent.parentId)) {
      visited.add(parent.parentId);
      near.add(parent.parentId);
      parent = locations.find(location => location.id === parent.parentId);
    }
    for (const location of locations) if (location.parentId === current.id) near.add(location.id);
  }
  const rest = [...locations].reverse().filter(location => !near.has(location.id));
  return [...locations.filter(location => near.has(location.id)), ...rest].slice(0, WORLD_CHRONICLE_LIMITS.locations);
}

/**
 * Items worth showing: owned by the reply's cast, lying around (no owner), and key items.
 * Switched-off and long-unmentioned ones (`skip`) are left out; if the reply brings one
 * back by name, it is found by its name and switched on again.
 */
function candidateItems(state, cast, skip = null) {
  return (state.world?.items ?? [])
    .filter(item => !item.off && !skip?.has(item.id))
    .filter(item => (item.ownerId && cast.has(item.ownerId)) || !item.ownerId || item.importance === 'key')
    .slice(-WORLD_CHRONICLE_LIMITS.items);
}

const PLACES_ROOM = 5000;

/** The known places that are not cards of the chat yet: each house with a few words about it, then the names of what is inside. */
function knownPlaceLines(places, taken) {
  const free = places.filter(place => !taken.some(name => same(name, place.name)));
  if (!free.length) return '';
  const names = new Map(places.map(place => [place.id, place.name]));
  const lines = free.filter(place => !place.parentId).map(place => `- ${place.name}${place.about ? ` — ${clip(place.about, 160)}` : ''}`);
  const inside = new Map();
  for (const place of free) if (place.parentId) inside.set(place.parentId, [...(inside.get(place.parentId) ?? []), place.name]);
  for (const [parentId, list] of inside) lines.push(`- inside «${names.get(parentId)}»: ${list.join('; ')}`);
  const head = 'Known places of this world that have no card yet. When the scene is in one of them (also when the posts or the current card call it by other words, such as whose home it is), return place.new with its EXACT name from this list and locationId null. A house whose rooms are listed has only these rooms: never make up another one («спальня на втором этаже»). Work out whose room it is (who sleeps or lives there, who brought whom) and take that room; if it stays unclear, take the house itself. A current card with a made-up room name is replaced the same way:';
  return `${head}\n${lines.join('\n').slice(0, PLACES_ROOM)}\n`;
}

/** The known place meant by this name: by its name, else by another name that only one place has. */
function findKnownPlace(places, name) {
  const byName = places.find(place => same(place.name, name));
  if (byName) return byName;
  const others = places.filter(place => place.aliases.some(alias => same(alias, name)));
  return others.length === 1 ? others[0] : null;
}

/**
 * The SCENE STATE block of the analyzer's user prompt. `library`: places of library
 * cards read from there; `wardrobe`: the cards people wear and the saved looks.
 */
export function buildWorldBlock(state, text, library = null, wardrobe = null, skipItemIds = null, weather = null, places = [], rules = '', ledger = '', minds = '') {
  const name = id => state.entities?.[id]?.name ?? id;
  const tag = id => `${name(id)} (${id})`;
  const clock = state.world?.clock ?? { label: '', day: 0, time: '', part: '' };
  const cast = chronicleCast(state, text);
  const currentId = state.knowledge?.scene?.locationId ?? '';
  const lines = [
    'SCENE STATE TRACKING',
    ...(state.world?.clock?.mode === 'intim' || state.world?.intimacy ? [`Intimacy stage before this reply: ${state.world.intimacy ? `${state.world.intimacy.stage}${state.world.intimacy.lock ? ' [LOCKED by the user: do not report a stage]' : ''}` : 'not started'}.`] : []),
    ...(state.world?.heat ? [`Scene heat before this reply: ${state.world.heat.value}/100${state.world.heat.why ? ` (${state.world.heat.why})` : ''}${state.world.heat.lock ? ' [LOCKED by the user: do not report heat]' : ''}.`] : []),
    `Story time before this reply: ${[
      clock.day ? `day ${clock.day}` : 'day unknown',
      clock.time || 'time unknown',
      clock.part ? PART_RU[clock.part] : '',
      clock.label ? `"${clock.label}"` : '',
      clock.flashback ? 'NOW IN A FLASHBACK' : '',
    ].filter(Boolean).join(', ')}.`,
  ];
  // The weather outdoors (and so how warmly people must be dressed), as the story stands before this reply.
  const weatherText = weather && !clock.flashback ? weatherLine(weather) : '';
  if (weatherText) lines.push(`Outdoor ${weatherText}.`);
  const locations = candidateLocations(state);
  if (locations.length) {
    lines.push('Location cards (ID: name | inside | features | current changes):');
    for (const card of locations) {
      const location = effectiveLocation(card, library);
      const parent = location.parentId ? (state.world.locations.find(item => item.id === location.parentId)?.name ?? '') : '';
      lines.push(`- ${location.id}: ${location.name}${location.id === currentId ? ' [CURRENT]' : ''}${location.locked ? ' [LOCKED]' : ''}`
        + ` | ${parent || '—'} | ${location.traits.slice(0, 8).join('; ') || '—'} | ${location.notes.slice(0, 6).join('; ') || '—'}`);
    }
  } else {
    lines.push('No location cards yet.');
  }
  const wardrobeCards = wardrobe;
  const outfits = [...cast].filter(id => state.entities?.[id]).map(id => {
    const entry = state.world?.wardrobe?.[id];
    const conditions = (entry?.conditions ?? []).map(condition => `${condition.id}: ${condition.text}${condition.days && condition.sinceDay ? ` (until story day ${condition.sinceDay + condition.days - 1})` : ''}`).join('; ');
    const away = entry?.awayDays ? ` | away ${entry.awayDays} day(s): may have changed` : '';
    const cards = wardrobeCards ? wornCards(wardrobeCards, entry?.cardIds).map(card => `${card.id}: ${cardLabel(card)}`).join('; ') : '';
    const looks = (entry?.features ?? []).map(feature => `${feature.id}: ${feature.text}${feature.locked ? ' [LOCKED]' : ''}`).join('; ');
    const noticed = (entry?.makeovers ?? []).map(item => item.text).join('; ');
    return `- ${tag(id)}${entry?.locked ? ' [LOCKED]' : ''}: ${entry?.outfit || '(outfit unknown)'}${cards ? ` | wardrobe cards on: ${cards}` : ''}${looks ? ` | lasting looks: ${looks}` : ''}${noticed ? ` | noticed changes of look: ${noticed}` : ''}${conditions ? ` | conditions: ${conditions}` : ''}${away}`;
  });
  if (outfits.length) lines.push('Outfits of the characters of this reply:', ...outfits);
  const looks = (wardrobeCards?.looks ?? []).slice(0, 30);
  if (looks.length) lines.push(`Saved looks (ID: name): ${looks.map(look => `${look.id}: ${look.name}`).join('; ')}`);
  // What each character owns (library character card → closet): the AI picks a change of clothes from it.
  const closets = [...cast].filter(id => state.entities?.[id] && wardrobeCards?.closets?.[id]).map(id => {
    const closet = wardrobeCards.closets[id];
    const owned = (closet.lookIds ?? []).map(lookId => (wardrobeCards.looks ?? []).find(look => look.id === lookId)).filter(Boolean).map(look => `${look.id}: ${look.name}`);
    const pieces = wornCards(wardrobeCards, closet.cardIds).slice(0, 40).map(card => `${card.id}: ${cardLabel(card)}`);
    return owned.length || pieces.length ? `- ${tag(id)}: looks [${owned.join('; ') || '—'}] | pieces [${pieces.join('; ') || '—'}]` : '';
  }).filter(Boolean);
  if (closets.length) lines.push('Closets (what each of them owns: when one of them changes clothes, choose from their closet first):', ...closets);
  const items = candidateItems(state, cast, skipItemIds ? new Set(skipItemIds) : null);
  if (items.length) {
    lines.push('Tracked items (ID: name | holder | where | importance):');
    for (const item of items) {
      lines.push(`- ${item.id}: ${item.name}${item.locked ? ' [LOCKED]' : ''}${item.secret ? ' [SECRET]' : ''} | ${item.ownerId ? name(item.ownerId) : 'nobody'} | ${item.place || '—'} | ${item.importance}`);
    }
  }
  const quests = (state.world?.quests ?? []).filter(quest => quest.status === 'active').slice(0, 8);
  if (quests.length) {
    lines.push('Quests in play (ID: title | step ID: step [done]):');
    for (const quest of quests) {
      lines.push(`- ${quest.id}: ${quest.name}${quest.text ? ` — ${quest.text}` : ''} | ${(quest.steps ?? []).map(step => `${step.id}: ${step.text}${step.done ? ' [done]' : ''}`).join('; ') || 'no steps'}`);
    }
  }
  const known = knownPlaceLines(places, (state.world?.locations ?? []).map(card => effectiveLocation(card, library).name));
  const world = rules ? `World rules (a reply that goes against them is a slip of kind "world"):\n${rules}\n` : '';
  // who the characters are, so that their thoughts come from their nature and not from the scene alone
  const mindText = minds ? `WHO THEY ARE (for "thoughts" only; from their sheets, never quoted, never retold):\n${minds.slice(0, 24000)}\n` : '';
  return `\n${lines.join('\n').slice(0, 9000)}\n${known}${world}${ledger ? `${ledger}\n` : ''}${mindText}END SCENE STATE TRACKING\n`;
}

/** Instructions appended to the analyzer's system prompt. */
/**
 * Whether the words of an outfit still describe the piece of a card: its garment word (the first of the name or of the
 * description) and two more of its words. A chronicler sometimes retells a worn piece in its own words and lists it as taken off.
 */
export function stillDescribed(card, words) {
  const stems = text => String(text ?? '').toLocaleLowerCase('ru-RU').replaceAll('ё', 'е').match(/[а-яa-z]{4,}/g)?.map(word => word.slice(0, 5)) ?? [];
  const said = new Set(stems(words));
  const heads = [stems(card?.name)[0], stems(card?.description)[0]].filter(Boolean);
  const head = heads.find(stem => said.has(stem));
  if (!head) return false;
  const rest = new Set(stems(`${card?.name ?? ''} ${card?.description ?? ''}`));
  rest.delete(head);
  return [...rest].filter(stem => said.has(stem)).length >= 2;
}

export const WORLD_INSTRUCTIONS = ` Also return "world": {"clock":{"time":"HH:MM","elapsedMinutes":0,"advanceDays":0,"label":"","flashback":false,"mode":"calm"},"weather":{"kind":"clear|cloudy|rain|storm|snow|fog|wind|heat","tempC":null,"text":""},"heat":{"level":0,"why":""},"intimacy":{"stage":"spark|touch|kiss|undress|act|after","why":""},"place":{"locationId":"listed ID or null","new":{"name":"short place","parentId":"listed ID or null","traits":["feature"]},"addTraits":[],"addNotes":[],"removeNotes":[]},"outfits":[{"entityId":"a","outfit":"full current outfit","cardIds":["listed wardrobe card IDs still worn"],"takenOffCardIds":["worn card IDs the reply shows taken off"],"lookId":"listed look ID or null"}],"conditions":[{"entityId":"a","text":"short state","days":1}],"conditionsGone":[{"entityId":"a","conditionId":"listed ID"}],"lookShifts":[{"entityId":"a","now":"how they look now, Russian","was":"how they usually looked, Russian","knownBy":["ids of those who already knew or saw it before this reply"]}],"features":[{"entityId":"a","text":"lasting look, Russian","kind":"scar"}],"featuresChanged":[{"entityId":"a","featureId":"listed ID","text":"the full new text"}],"featuresGone":[{"entityId":"a","featureId":"listed ID"}],"items":[{"itemId":"listed ID, omit for a new item","name":"short name","ownerId":"a or null","place":"where exactly","importance":"normal","secret":false}],"itemsGone":["listed ID"],"slips":[{"kind":"outfit","entityId":"a","quote":"words from the reply","note":"short Russian: what contradicts what"}],"positions":[{"entityId":"a","text":"Russian: where and how they are"}],"offstage":[{"entityId":"d","text":"Russian: where, busy with what, in what mood"}],"thoughts":[{"entityId":"a","text":"Russian, first person: what is on their mind"}],"quests":{"new":[{"name":"short Russian title","text":"one Russian sentence","steps":["step"]}],"steps":[{"questId":"listed ID","stepId":"listed step ID"}],"ended":[{"questId":"listed ID","status":"done","note":"short Russian"}]}}.
SCENE STATE RULES:
- clock.time: story time at the END of this reply, 24-hour HH:MM. Always give it. Story time NEVER stands still: take the listed previous time and add what the reply narrates (a short exchange or a few actions = 5-15 minutes, a meal, a walk or a long talk = 30-60, a journey or a night = hours); use cues too (dawn, lunch, "after midnight"). Never repeat the previous time unchanged unless the reply is a single instant. elapsedMinutes: ONLY when the text itself states how much time passed since the previous moment ("спустя два часа" = 120, "через полчаса" = 30, "час спустя" = 60, "минут через десять" = 10); the stated amount is exact and wins over any estimate of yours, and time must then be the previous time plus it; 0 or omitted when the text states no amount. advanceDays: whole days this reply skips ("three days later" = 3; crossing midnight into the next day = 1); 0 otherwise. label: weekday or date ONLY if the text states it. flashback: true only while the reply narrates the past, false when it returns to the present. mode: what the scene is at the END of this reply — "fight" when a physical fight or battle is under way or breaking out, "intim" when sexual intimacy is under way or clearly starting (undressing each other, heavy petting, sex), otherwise "calm". Always give it.
- weather: the weather OUTDOORS at the END of this reply. Weather lives through the day, it is not frozen: when the reply states or shows it (rain on the window, snow, a hot sun, someone shivering from cold, wet hair from rain), give that; when it says nothing but time has passed since the listed Outdoor weather (hours, a new part of the day, a new day), move it the way this world would: in a realistic world change it gradually and plausibly for the season, climate and hour (cold dawn warming by noon, clouds gathering before rain, a storm clearing, cooler evening, a front passing; temperature drifts a few degrees, never jumps); in a fantastic world with wild weather (like One Piece islands) abrupt changes are fine when the world is like that. Never repeat the same weather for a whole day when hours have passed. kind is one of the listed words; tempC a number only if stated or obvious, otherwise null; text a few Russian words about how it looks («моросит, лужи»). Omit "weather" when the reply says nothing about it, and during a flashback.
- heat: how charged the WHOLE scene is at the END of this reply, 0..100 (0 calm; 20 a little tension; 40 pressure building; 60 high, on the edge; 80+ at the limit: a fight, a threat, a breaking point, the peak of arousal). Judge it against the listed previous heat and the story: it rises with what the reply shows (an argument, danger, a threat, escalating desire) and falls ONLY for a reason on page (a pause, a retreat, an apology, relief, time passing, the scene moving to something calm), never just by itself; a single beat rarely drops it by more than 20. why: a few Russian words. Omit "heat" when nothing changed, and during a flashback.
- intimacy: ONLY while the scene is intimate (clock.mode intim). stage is where the intimate scene stands at the END of this reply: spark (looks, a charged pause, a first hint), touch (touching, clothes on), kiss (kissing and embraces), undress (clothes coming off, caresses), act (the act itself), after (the quiet afterwards). Judge only by what the reply SHOWS has happened, never by what is about to. It is a proposal the user confirms, one stage at a time: when the reply stays within the listed stage, repeat that stage or omit "intimacy". Never for a flashback.
- place.locationId: the listed card where the scene is at the END of the reply. A place that is not listed goes to "new" (a few Russian words; parentId when it is inside a listed place) with locationId null. addTraits: permanent physical features shown for the first time (layout, furniture, smell) — not people, not weather. addNotes: temporary changes of the place (a broken window, lit candles); removeNotes: exact listed note text that is no longer true. Omit "place" when the place is unclear.
- outfits: ONLY when clothing visibly changes or is described for the first time: the FULL current outfit in Russian, not the difference. Never for [LOCKED]. Someone off stage keeps their clothes. cardIds: of the listed "wardrobe cards on" and of the pieces in the character's closet, the ones worn AFTER the change (omit when none are listed). A listed worn card STAYS on until its ID is in takenOffCardIds: put it there only when the reply shows that piece taken off, lost, torn away or replaced by another one in the same place. A first or partial description that merely does not mention a piece, or a coat over it, is NOT taking it off. lookId: a listed saved look (one from the character's closet when it has one) they put on as a whole ("надел форму Тосвы"), else null. A character with a closet changes into its looks and pieces when they fit the story AND the weather; only when nothing in it fits, describe the outfit in words and leave cardIds out.
- weather and clothes: when an \"Outdoor weather\" line is listed, choose clothes from a closet (or describe a new outfit in words) that suit it and the place: warm layers, a coat, a hat and boots in frost or snow, light clothes in heat, something waterproof in rain; never a T-shirt in the cold or a coat in the heat unless the reply shows why. Clothes the reply itself describes are the truth: record them as they are, never correct them for the weather. Indoors, ordinary indoor clothes are fine.
- conditions: temporary states shown on page: physical (wet, soaked by rain, sunburnt, a cold or fever, bloodied, bruise on the cheek, messy hair, drunk), injuries, illnesses and strong emotions (panic, crying, rage, a heavy mood); days = how many story days it plausibly lasts counting today (a bruise 5, a cold 4, a sunburn 3, soaked by rain 1, a mood 1; always give a number, the story calendar turns it into an end date). A listed condition is not added again; when the reply shows it lasting longer or ending sooner, say so with conditionsGone and a new one. conditionsGone: a listed condition the reply shows ending (washed, dried, healed).
- lookShifts: ONLY a NOTICEABLE departure from how this character is usually seen by the people around them — a shy girl who always wore oversized clothes now in a dress and heels; a new haircut or colour; a whole new style; glasses gone; a heavy makeover. NOT an ordinary change of clothes, not a coat, not a uniform or a dress code of the scene, not a mood. Needs a "usual look" fixed by the story, the card or earlier outfits; with none, leave it out. now/was: short Russian phrases. knownBy: listed character IDs who already know about the change or saw it before this reply (they were there, were told, helped with it); never the people who see it for the first time here. Persona included. It is only a proposal the user confirms: when in doubt, leave it out. Never for a flashback.
- features: LASTING looks that appear in the story or are revealed for the first time and stay. A tattoo or scar that the reply shows or reveals on a character, the persona included, MUST be listed here at that moment, even when others only find it (a photo, a video, a story) — a scar, a tattoo, a piercing, dyed or cut hair, coloured lenses, a crooked nose after a break; kind: name|scar|tattoo|piercing|hair|eyes|body|other. Russian, where and what ("шрам через левую бровь"). Not clothes, not make-up, not a passing state (that is a condition), not what the character card already says unless it changed. kind "name": the character takes a new first name or surname for good (marriage, adoption, a name changed in the papers or given back) — text is ONLY the new full name; never a nickname, a pet name or a cover name for one occasion. When a listed condition leaves a lasting mark (the cut healed into a scar), add the feature and put the condition into conditionsGone. featuresChanged: a listed lasting look that changes or gets a new detail (the hair dyed again, we learn where the scar is from) — the FULL new text, the old detail kept when still true. Never for [LOCKED]. featuresGone: only when it is truly gone (a tattoo removed).
- items: only story-relevant objects that appear, change hands, are hidden or moved — a weapon, a letter, a gift, keys, money in an envelope. Not furniture, not food or drink used at once, not a cigarette, a napkin, a cup or anything else used once and forgotten, not clothing. When in doubt, leave it out. ownerId: who has it now (null = lying somewhere, then "place" says where). importance: "key" plot-critical, "important" meaningful, "normal" otherwise. secret: true when its holder hides it from the others. Never for [LOCKED]. itemsGone: used up, destroyed or lost for good.
- slips: continuity errors of THIS reply against the listed state, shown on page with no in-story reason — kind "outfit" (wears something other than the listed outfit without changing; never for "may have changed"), "item" (uses or shows an item they do not have, or one listed as gone), "time" (contradicts the listed time without a skip), "place" (acts as if elsewhere), "looks" (describes someone against their listed lasting looks — the old hair colour, no scar where one is listed), "world" (ONLY when "World rules" are listed: the reply brings in a thing, notion or deed that cannot exist in this world, or goes against what is always true there; never for what the rules do not cover; the note names the rule), "persona" (ONLY when a user persona is given: the narrator\'s reply itself writes words, thoughts, feelings, decisions or deliberate actions of the persona that the player\'s posts did not state; entityId is the persona; repeating what the player wrote, others touching or looking at the persona and the persona merely being mentioned are NOT it; the note says in Russian what was written for them). quote: the exact words, at most 120 characters. A slip is never written into outfits/items. An empty array is the normal answer; never guess.
- quests: only what the reply SHOWS. new: a task or goal that the characters have clearly taken up or been given in this reply (an agreement, an assignment, a search that starts) and that is not already in the listed quests; a mood, a wish or an idle plan is not a quest. steps: a listed step that the reply shows as DONE. ended: a listed quest whose WHOLE goal the reply shows as finished (done), or that is definitely lost, abandoned or made impossible (failed). A step toward the goal, a lead, an attempt, a partial result, a good start or one more piece of the plan is NOT the end: the quest stays open until the final outcome it names has actually happened, and when it lists steps that are not [done] it cannot be done at all. For done put in \"note\" the exact fact of the reply that proves the goal itself is achieved; no such fact, no ended. All of this is only a proposal for the user to confirm: when in doubt, leave it out. Never for a flashback.
- positions: for EVERY character physically in the scene at the END of the reply, persona included: one short Russian line — where exactly they are, their posture, whom they touch or hold, what is in their hands («на диване слева от Рана, голова у него на плече, в руках стакан»). Only what the text shows or plainly implies. Never write food, drink, dishes or a meal into a line unless the reply itself is eating at that very moment (a meal from earlier replies is over: do not carry the table, the bowls or the cups on).
- offstage: registered characters who are NOT in the scene but whom the story gives something to do — they left during it, are mentioned as being elsewhere, are expected, or plausibly went on with their business: one short Russian line — where, busy with what, in what mood («на сделке в порту до восьми, раздражён»). Keep it consistent with the story, invent nothing dramatic; at most 6.
- thoughts: for EVERY character physically in the scene at the END of the reply EXCEPT the user persona (nobody who is away from the scene gets a thought): what is going through their head at that moment — one to three sentences in Russian, first person. It is THEIR mind, not a summary of the scene: read their sheet under WHO THEY ARE (if they have one) and their past lines, and think the way this person thinks — their temper, values, fears, wants, prejudices, sense of humour, what they hide and from whom, how they see the others (with their bias, not a fair view). Use their words and manner of speaking: a rude person thinks rudely, a cold one drily, a shy one in circles, a cynic mocks; slang, swearing and pet names only if they are theirs. Their tastes and urges are part of who they are: when someone in the scene fits their type or touches a desire, weakness or fear written in their sheet, the thought may go there, but not every time: only when it is true to this moment, and never the same thought twice in a row (if it was already thought, let it move on or change). Thoughts are the one place where a person is honest: they may be franker, ruder, softer, more desperate or more desirous than anything the character says or does aloud, and may contradict their outward behaviour (the proud one admits fear, the cold one softens, the polite one sneers, the one who flirts as a joke means it). Do not mirror the words and actions of the reply. Two characters in the same moment must not think alike. It may be about the scene or about their own matters — a memory, a worry, a plan, something petty or funny — but it follows from who they are, what they know and how things stand. Do not make food, a meal or the table a thought unless the reply is about eating right now; never repeat or carry on a meal from earlier replies. Never anything they could not know, never the persona\'s thoughts, no new events invented, do not retell the reply, no neutral narrator voice (\"Он думает, что…\").
Empty arrays and omitted parts are correct and frequent.`;

const ID = value => (typeof value === 'string' && value.trim() ? value.trim().slice(0, 200) : null);
const TEXTS = (value, max, itemMax = WORLD_CHRONICLE_LIMITS.text) => (Array.isArray(value)
  ? [...new Set(value.map(item => clip(item, itemMax)).filter(Boolean))].slice(0, max) : []);
const OBJECT = value => (value && typeof value === 'object' && !Array.isArray(value) ? value : null);

/** Strict, tolerant parse of the "world" object: bad items are dropped, a missing part is empty. */
export function parseWorld(value) {
  const source = OBJECT(value) ?? {};
  const rawClock = OBJECT(source.clock);
  let clock = null;
  if (rawClock) {
    const minutes = parseTime(rawClock.time);
    const days = Math.round(Number(rawClock.advanceDays));
    const elapsed = Math.round(Number(rawClock.elapsedMinutes));
    clock = {
      ...(minutes != null ? { time: formatTime(minutes) } : {}),
      ...(Number.isFinite(elapsed) && elapsed > 0 ? { elapsedMinutes: Math.min(elapsed, 4320) } : {}),
      ...(Number.isFinite(days) && days > 0 ? { advanceDays: Math.min(days, 3650) } : {}),
      ...(clip(rawClock.label, 120) ? { label: clip(rawClock.label, 120) } : {}),
      ...(typeof rawClock.flashback === 'boolean' ? { flashback: rawClock.flashback } : {}),
      ...(SCENE_MODES.includes(rawClock.mode) ? { mode: rawClock.mode } : {}),
    };
    if (!Object.keys(clock).length) clock = null;
  }
  const rawHeat = OBJECT(source.heat);
  const heatLevelNumber = Number(rawHeat?.level);
  const heat = rawHeat && Number.isFinite(heatLevelNumber) ? { level: Math.max(0, Math.min(100, Math.round(heatLevelNumber))), why: clip(rawHeat.why, 160) } : null;
  const rawStage = OBJECT(source.intimacy);
  const intimacy = rawStage && stageOf(rawStage.stage) ? { stage: rawStage.stage, why: clip(rawStage.why, 160) } : null;
  const rawWeather = OBJECT(source.weather);
  const tempC = rawWeather && rawWeather.tempC != null && rawWeather.tempC !== '' ? Math.round(Number(rawWeather.tempC)) : null;
  const weather = rawWeather && WEATHER_KIND_IDS.includes(rawWeather.kind)
    ? { kind: rawWeather.kind, temp: Number.isFinite(tempC) && Math.abs(tempC) <= 60 ? tempC : null, text: clip(rawWeather.text, 120) } : null;
  const rawPlace = OBJECT(source.place);
  let place = null;
  if (rawPlace) {
    const rawNew = OBJECT(rawPlace.new);
    place = {
      locationId: ID(rawPlace.locationId),
      new: rawNew && clip(rawNew.name, WORLD_CHRONICLE_LIMITS.name)
        ? { name: clip(rawNew.name, WORLD_CHRONICLE_LIMITS.name), parentId: ID(rawNew.parentId), traits: TEXTS(rawNew.traits, WORLD_CHRONICLE_LIMITS.traits * 2) }
        : null,
      addTraits: TEXTS(rawPlace.addTraits, WORLD_CHRONICLE_LIMITS.traits),
      addNotes: TEXTS(rawPlace.addNotes, WORLD_CHRONICLE_LIMITS.notes),
      removeNotes: TEXTS(rawPlace.removeNotes, WORLD_CHRONICLE_LIMITS.notes),
    };
    if (!place.locationId && !place.new) place = null;
  }
  const list = (key, max) => (Array.isArray(source[key]) ? source[key] : []).filter(OBJECT).slice(0, max);
  const outfits = list('outfits', WORLD_CHRONICLE_LIMITS.outfits)
    .filter(item => ID(item.entityId) && (clip(item.outfit, WORLD_CHRONICLE_LIMITS.outfit) || ID(item.lookId) || [item.cardIds, item.takenOffCardIds].some(ids => Array.isArray(ids) && ids.some(ID))))
    .map(item => ({
      entityId: ID(item.entityId),
      outfit: clip(item.outfit, WORLD_CHRONICLE_LIMITS.outfit),
      ...(Array.isArray(item.cardIds) ? { cardIds: item.cardIds.map(ID).filter(Boolean).slice(0, 40) } : {}),
      ...(ID(item.lookId) ? { lookId: ID(item.lookId) } : {}),
      ...(Array.isArray(item.takenOffCardIds) ? { takenOffCardIds: item.takenOffCardIds.map(ID).filter(Boolean).slice(0, 40) } : {}),
    }));
  const conditions = list('conditions', WORLD_CHRONICLE_LIMITS.conditions)
    .filter(item => ID(item.entityId) && clip(item.text, WORLD_CHRONICLE_LIMITS.text))
    .map(item => {
      const days = Math.round(Number(item.days));
      return { entityId: ID(item.entityId), text: clip(item.text, WORLD_CHRONICLE_LIMITS.text), ...(Number.isFinite(days) && days > 0 ? { days: Math.min(days, 3650) } : {}) };
    });
  const lookShifts = list('lookShifts', 3)
    .filter(item => ID(item.entityId) && clip(item.now, 300))
    .map(item => ({ entityId: ID(item.entityId), now: clip(item.now, 300), was: clip(item.was, 300), knownBy: Array.isArray(item.knownBy) ? item.knownBy.map(ID).filter(Boolean).slice(0, 40) : [] }));
  const conditionsGone = list('conditionsGone', WORLD_CHRONICLE_LIMITS.gone)
    .filter(item => ID(item.entityId) && ID(item.conditionId))
    .map(item => ({ entityId: ID(item.entityId), conditionId: ID(item.conditionId) }));
  const features = list('features', WORLD_CHRONICLE_LIMITS.features)
    .filter(item => ID(item.entityId) && clip(item.text, WORLD_CHRONICLE_LIMITS.feature))
    .map(item => ({ entityId: ID(item.entityId), text: clip(item.text, WORLD_CHRONICLE_LIMITS.feature), kind: FEATURE_KIND.has(item.kind) ? item.kind : 'other' }));
  const featuresChanged = list('featuresChanged', WORLD_CHRONICLE_LIMITS.features)
    .filter(item => ID(item.entityId) && ID(item.featureId) && clip(item.text, WORLD_CHRONICLE_LIMITS.feature))
    .map(item => ({ entityId: ID(item.entityId), featureId: ID(item.featureId), text: clip(item.text, WORLD_CHRONICLE_LIMITS.feature) }));
  const featuresGone = list('featuresGone', WORLD_CHRONICLE_LIMITS.gone)
    .filter(item => ID(item.entityId) && ID(item.featureId))
    .map(item => ({ entityId: ID(item.entityId), featureId: ID(item.featureId) }));
  const items = list('items', WORLD_CHRONICLE_LIMITS.items)
    .filter(item => ID(item.itemId) || clip(item.name, WORLD_CHRONICLE_LIMITS.name))
    .map(item => ({
      ...(ID(item.itemId) ? { itemId: ID(item.itemId) } : {}),
      ...(clip(item.name, WORLD_CHRONICLE_LIMITS.name) ? { name: clip(item.name, WORLD_CHRONICLE_LIMITS.name) } : {}),
      // null = nobody holds it now; undefined = the holder did not change.
      ...(Object.hasOwn(item, 'ownerId') ? { ownerId: ID(item.ownerId) } : {}),
      ...(item.place != null ? { place: clip(item.place, WORLD_CHRONICLE_LIMITS.text) } : {}),
      ...(IMPORTANCE.has(item.importance) ? { importance: item.importance } : {}),
      ...(typeof item.secret === 'boolean' ? { secret: item.secret } : {}),
    }));
  const itemsGone = (Array.isArray(source.itemsGone) ? source.itemsGone : []).map(ID).filter(Boolean).slice(0, WORLD_CHRONICLE_LIMITS.gone);
  const slips = list('slips', WORLD_CHRONICLE_LIMITS.slips)
    .filter(item => SLIP_KINDS.has(item.kind) && clip(item.quote, 160))
    .map(item => ({ kind: item.kind, ...(ID(item.entityId) ? { entityId: ID(item.entityId) } : {}), quote: clip(item.quote, 160), note: clip(item.note, 200) }));
  const rawQuests = OBJECT(source.quests) ?? {};
  const quests = {
    new: (Array.isArray(rawQuests.new) ? rawQuests.new : []).filter(OBJECT).slice(0, 2)
      .filter(item => clip(item.name, 120))
      .map(item => ({ name: clip(item.name, 120), text: clip(item.text, 400), steps: TEXTS(item.steps, 8, 200) })),
    steps: (Array.isArray(rawQuests.steps) ? rawQuests.steps : []).filter(OBJECT).slice(0, 6)
      .filter(item => ID(item.questId) && ID(item.stepId)).map(item => ({ questId: ID(item.questId), stepId: ID(item.stepId) })),
    ended: (Array.isArray(rawQuests.ended) ? rawQuests.ended : []).filter(OBJECT).slice(0, 3)
      .filter(item => ID(item.questId) && (item.status === 'done' || item.status === 'failed'))
      .map(item => ({ questId: ID(item.questId), status: item.status, note: clip(item.note, 300) })),
  };
  const positions = peopleLines(source.positions);
  const offstage = peopleLines(source.offstage);
  const thoughts = thoughtLines(source.thoughts);
  // agreements, consequences, rumours, first times, bodies (core/ledger.js)
  const ledger = parseLedger(source);
  return {
    ...(ledger ? { ledger } : {}), clock, weather, heat, intimacy, place, outfits, conditions, conditionsGone, lookShifts, features, featuresChanged, featuresGone, items, itemsGone, slips, quests, ...(positions.length ? { positions } : {}), ...(offstage.length ? { offstage } : {}), ...(thoughts.length ? { thoughts } : {}) };
}

/**
 * Step 1: the place. Returns the location card ID the scene ends in, or undefined
 * when the chronicler said nothing about the place. A "new" place whose name matches
 * an existing card reuses that card instead of making a twin.
 */
export function materializePlace(world, api) {
  const place = world?.place;
  if (!place) return undefined;
  const locations = () => api.state().world?.locations ?? [];
  if (place.locationId && locations().some(location => location.id === place.locationId)) return place.locationId;
  if (!place.new) return undefined;
  const twin = locations().find(location => same(location.name, place.new.name));
  if (twin) return twin.id;
  // A place from the library that this chat has not switched on yet: switch it on
  // (with the places it sits in) instead of making a twin. Part of this reply, so a swipe undoes it.
  const known = api.library ? findInLibrary(api.library, place.new.name) : null;
  if (known) {
    const payloads = linkPayloads(api.state(), api.library, [known.id]);
    for (const payload of payloads) api.add('location.add', payload, `Место из библиотеки: ${payload.item.name}`);
    return linkedCards(api.state()).get(known.id)?.id;
  }
  // A place of the encyclopedia gets the name of its record (so the record counts as the place of the scene), inside what holds it.
  const places = api.places ?? [];
  const record = findKnownPlace(places, place.new.name);
  const cardNamed = name => locations().find(location => same(location.name, name));
  const make = (name, traits, parentId) => {
    const id = uniqueId('location');
    api.add('location.add', { item: { id, name, traits, ...(parentId ? { parentId } : {}) } }, `Новое место: ${name}`);
    return id;
  };
  const listed = place.new.parentId && locations().some(location => location.id === place.new.parentId) ? place.new.parentId : '';
  if (!record) {
    // a room made up inside a house whose rooms the encyclopedia lists: the house is taken, no card for the invention
    // the house may be named in brackets: «Спальня на втором этаже (Пентхаус Бонтен)»
    const bracket = /\(([^()]+)\)\s*$/.exec(place.new.name)?.[1];
    const house = (bracket ? findKnownPlace(places, bracket) : null) ?? inventedPartOf(place.new.name, places);
    if (house && places.some(item => item.parentId === house.id)) return cardNamed(house.name)?.id ?? make(house.name, [], '');
    return make(place.new.name, place.new.traits, listed);
  }
  const there = cardNamed(record.name);
  if (there) return there.id;
  const holder = places.find(item => item.id === record.parentId);
  const holderId = holder ? cardNamed(holder.name)?.id ?? make(holder.name, [], '') : listed;
  return make(record.name, place.new.traits, holderId);
}

/**
 * Step 2: the clock. Time never runs backwards: an earlier time than the last one
 * (beyond a small correction) means midnight was crossed. In a flashback the present
 * clock stands still; only the flag changes.
 */
export function materializeClock(world, api) {
  const proposed = world?.clock;
  if (!proposed) return;
  const clock = api.state().world?.clock ?? { label: '', day: 0, time: '', part: '' };
  if (proposed.flashback === true) {
    if (!clock.flashback) api.add('clock.set', { flashback: true }, 'Флешбек');
    return;
  }
  const payload = {};
  if (proposed.flashback === false && clock.flashback) payload.flashback = false;
  if (proposed.mode && proposed.mode !== (clock.mode ?? 'calm')) payload.mode = proposed.mode;
  let days = proposed.advanceDays ?? 0;
  const now = parseTime(clock.time);
  let next = proposed.time != null ? parseTime(proposed.time) : null;
  // the text itself said how long it took: the previous time plus that, whatever the model estimated
  if (proposed.elapsedMinutes && now != null && !clock.flashback) {
    const total = now + proposed.elapsedMinutes;
    next = total % 1440;
    proposed.time = formatTime(next);
    days = Math.max(days, Math.floor(total / 1440));
  }
  if (!days && now != null && next != null && next < now - WORLD_CHRONICLE_LIMITS.backwardsTolerance) days = 1;
  if (proposed.label && proposed.label !== clock.label) payload.label = proposed.label;
  if (next != null && (proposed.time !== clock.time || days)) payload.time = proposed.time;
  if (!clock.day && (next != null || days || payload.label)) payload.day = 1 + days;
  else if (days) payload.advanceDays = days;
  if (!Object.keys(payload).length) return;
  const modeText = { calm: 'сцена спокойная', fight: 'бой', intim: 'близость' }[payload.mode] ?? '';
  const when = [payload.advanceDays ? `+${payload.advanceDays} дн.` : '', payload.time ?? '', payload.label ?? '', modeText].filter(Boolean).join(', ');
  api.add('clock.set', payload, `Время: ${when || (payload.flashback === false ? 'конец флешбека' : 'уточнено')}`);
}

/**
 * The weather the reply shows. Locked weather is the user's; flashbacks say nothing about now;
 * the same weather again (same day, same kind, nothing new) is not recorded twice.
 */
export function materializeWeather(world, api) {
  const proposed = world?.weather;
  if (!proposed) return;
  const state = api.state();
  const clock = state.world?.clock ?? {};
  const current = state.world?.weather;
  if (current?.lock || clock.flashback) return;
  const day = clock.day || 0;
  // Days painted by hand are the user's word, like a lock: the reply's own weather does not rewrite them.
  if (day && (state.ui?.weatherPlan?.scenarios ?? []).some(item => item.manual && day >= item.startDay && day < item.startDay + item.days)) return;
  if (current && (current.day === day || !day) && current.kind === proposed.kind
    && (proposed.temp == null || proposed.temp === current.temp) && (!proposed.text || proposed.text === current.text)) return;
  const keepTemp = current && current.day === day && current.kind === proposed.kind ? current.temp : null;
  api.add('weather.set', { kind: proposed.kind, temp: proposed.temp ?? keepTemp, text: proposed.text }, `Погода: ${WEATHER_KINDS[proposed.kind].label.toLowerCase()}${proposed.text ? `, ${proposed.text}` : ''}`);
}

/** The heat of the scene the reply shows (core/heat.js): limited drops, a locked heat is the user's. */
export function materializeHeat(world, api) {
  const state = api.state();
  const change = heatFromReply(state.world?.heat, world?.heat, { flashback: Boolean(state.world?.clock?.flashback), daysSkipped: Number(world?.clock?.advanceDays) || 0 });
  if (!change) return;
  api.add('heat.set', { value: change.value, why: change.why }, `Накал: ${change.value}${change.why ? `, ${change.why}` : ''}`);
}

/**
 * Where the intimate scene stands after the reply, as a proposal for the plaque (nothing is written here):
 * [{ id, kind: 'stage', from, to, why }] or []. One step forward at most; see core/intimacy-stage.js.
 */
export function stageProposals(world, api) {
  const state = api.state();
  const hint = stageStepProposal(state.world?.intimacy, world?.intimacy, { flashback: Boolean(state.world?.clock?.flashback), intimate: state.world?.clock?.mode === 'intim' || Boolean(state.world?.intimacy) });
  return hint ? [{ id: `stage:${hint.to}`, kind: 'stage', ...hint }] : [];
}

/**
 * A change of look the reply shows, as a proposal for the plaque (nothing is written here):
 * [{ id, kind: 'makeover', entityId, text, was, knownBy[] }]. One already listed (same words) is dropped; a locked character and a flashback propose nothing.
 */
export function lookProposals(world, api) {
  const state = api.state();
  if (state.world?.clock?.flashback) return [];
  const hints = [];
  for (const item of world?.lookShifts ?? []) {
    const entityId = api.resolveId(item.entityId);
    const entry = entityId ? state.world?.wardrobe?.[entityId] : null;
    if (!entityId || !state.entities?.[entityId] || entry?.locked) continue;
    if ((entry?.makeovers ?? []).some(have => same(have.text, item.now))) continue;
    const knownBy = [...new Set((item.knownBy ?? []).map(api.resolveId).filter(Boolean))];
    hints.push({ id: `makeover:${entityId}:${item.now.toLocaleLowerCase('ru-RU').replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40)}`, kind: 'makeover', entityId, text: item.now, was: item.was, knownBy });
  }
  return hints;
}

/**
 * Who has now seen a listed change of look: the people on stage with its owner, once a reply has passed with them there
 * (the narrator was told to show their reaction). Written as a plain update; nothing for a flashback.
 */
export function makeoverWitnesses(api) {
  const state = api.state();
  if (state.world?.clock?.flashback) return;
  const present = presentIds(state);
  for (const [entityId, entry] of Object.entries(state.world?.wardrobe ?? {})) {
    if (!present.includes(entityId)) continue;
    for (const makeover of entry.makeovers ?? []) {
      const newcomers = present.filter(id => !(makeover.knownBy ?? []).includes(id));
      if (newcomers.length) api.add('makeover.update', { entityId, makeoverId: makeover.id, changes: { addKnown: newcomers } }, `${state.entities?.[entityId]?.name ?? entityId}: перемену облика увидели`);
    }
  }
}

/**
 * What the reply shows about quests, as proposals for the plaque under it (nothing is written here):
 * { id, kind: 'new', name, text, steps } | { id, kind: 'step', questId, stepId, questName, stepText }
 * | { id, kind: 'end', questId, status, note, questName }. Unknown or closed quests, steps already done
 * and a quest that already exists by name are dropped; a flashback proposes nothing.
 */
export function questProposals(world, api) {
  const proposed = world?.quests;
  const state = api.state();
  if (!proposed || state.world?.clock?.flashback) return [];
  const quests = state.world?.quests ?? [];
  const active = id => quests.find(quest => quest.id === id && quest.status === 'active');
  const lower = value => String(value ?? '').toLocaleLowerCase('ru-RU');
  const hints = [];
  for (const item of proposed.new ?? []) {
    if (quests.some(quest => lower(quest.name) === lower(item.name))) continue;
    hints.push({ id: `new:${lower(item.name)}`, kind: 'new', name: item.name, text: item.text, steps: item.steps });
  }
  for (const item of proposed.steps ?? []) {
    const quest = active(item.questId);
    const step = quest?.steps?.find(candidate => candidate.id === item.stepId);
    if (!quest || !step || step.done) continue;
    hints.push({ id: `step:${quest.id}:${step.id}`, kind: 'step', questId: quest.id, stepId: step.id, questName: quest.name, stepText: step.text });
  }
  for (const item of proposed.ended ?? []) {
    const quest = active(item.questId);
    if (!quest || hints.some(hint => hint.kind === 'end' && hint.questId === quest.id)) continue;
    if (item.status === 'done') {
      // Done only for a quest that is really finished: no step left open in its own list (the author's definition of «done»),
      // and a fact of the reply behind it. A step toward the goal is not the goal.
      const pending = (quest.steps ?? []).filter(step => !step.done && !(proposed.steps ?? []).some(done => done.questId === quest.id && done.stepId === step.id));
      if (pending.length || !String(item.note ?? '').trim()) continue;
    }
    hints.push({ id: `end:${quest.id}`, kind: 'end', questId: quest.id, status: item.status, note: item.note, questName: quest.name });
  }
  return hints;
}

/** Step 4: features of the place, outfits, conditions, items. Locked entries are skipped. */
export function materializeWorldRest(world, api, locationId) {
  if (!world) return;
  const { add, resolveId } = api;
  const state = () => api.state();
  const nameOf = id => state().entities?.[id]?.name ?? id;

  // Place features: only for an existing, unlocked card.
  const place = world.place;
  const location = locationId ? (state().world?.locations ?? []).find(item => item.id === locationId) : null;
  if (place && location && !location.locked) {
    const traits = [...location.traits, ...place.addTraits.filter(text => !location.traits.some(trait => same(trait, text)))];
    const notes = [
      ...location.notes.filter(note => !place.removeNotes.some(text => same(text, note))),
      ...place.addNotes.filter(text => !location.notes.some(note => same(note, text))),
    ];
    const changes = {};
    if (traits.length !== location.traits.length) changes.traits = traits;
    if (JSON.stringify(notes) !== JSON.stringify(location.notes)) changes.notes = notes;
    if (Object.keys(changes).length) add('location.update', { locationId: location.id, changes }, `Место изменилось: ${location.name}`);
  }

  for (const item of world.outfits) {
    const entityId = resolveId(item.entityId);
    if (!entityId) continue;
    const entry = state().world?.wardrobe?.[entityId];
    if (entry?.locked) continue;
    // Wardrobe cards: a saved look put on whole, or the worn cards that stay on.
    const look = item.lookId && api.wardrobe ? api.wardrobe.looks.find(candidate => candidate.id === item.lookId) : null;
    const known = new Set((api.wardrobe?.cards ?? []).map(card => card.id));
    // Worn pieces may stay on; pieces of the character's closet may be put on.
    const mine = new Set([...(entry?.cardIds ?? []), ...(api.wardrobe?.closets?.[entityId]?.cardIds ?? [])]);
    const cardIds = look ? look.cardIds : (item.cardIds ?? []).filter(id => known.has(id) && mine.has(id));
    // A change of clothes takes nothing off the skin: the tattoos and the manicure stay.
    const worn = entry?.cardIds ?? [];
    const skin = api.wardrobe ? lastingCards(api.wardrobe, worn) : [];
    // A worn piece comes off only when the reply is said to take it off (or a whole look replaces it): a description
    // that merely says nothing about it is no reason.
    // Nor is it, when the new words of the outfit still describe that very piece.
    const off = new Set(look ? [] : (item.takenOffCardIds ?? []).filter(id => worn.includes(id) && !skin.includes(id)
      && !stillDescribed(api.wardrobe?.cards.find(card => card.id === id), item.outfit)));
    const kept = look ? [...new Set([...cardIds, ...skin])] : [...new Set([...worn.filter(id => !off.has(id)), ...cardIds.filter(id => !off.has(id))])];
    const words = item.outfit || (look ? composeOutfit(api.wardrobe, look.cardIds) : '');
    if (!words && !cardIds.length && !off.size) continue;
    // what stays on and the words leave out is named after them, so the narrator keeps seeing it
    const said = words.toLocaleLowerCase('ru-RU');
    const silent = look || !api.wardrobe ? [] : kept.filter(id => !cardIds.includes(id) && !skin.includes(id))
      .filter(id => !said.includes(composeOutfit(api.wardrobe, [id]).toLocaleLowerCase('ru-RU')));
    const outfit = words ? [words, silent.length ? composeOutfit(api.wardrobe, silent) : ''].filter(Boolean).join('; ')
      : api.wardrobe ? composeOutfit(api.wardrobe, kept) : '';
    const changed = kept.length !== worn.length || kept.some(id => !worn.includes(id));
    if (!look && !changed && (!outfit || same(entry?.outfit ?? '', outfit.slice(0, WORLD_CHRONICLE_LIMITS.outfit)))) continue;
    const gone = worn.filter(id => !kept.includes(id));
    add('wardrobe.set', { entityId, outfit, ...(look || kept.length || worn.length ? { cardIds: kept } : {}) },
      `${nameOf(entityId)} одет(а): ${look ? look.name : outfit || 'ничего из карточек'}${gone.length && api.wardrobe ? ` · снято: ${composeOutfit(api.wardrobe, gone)}` : ''}`);
  }

  for (const item of world.conditionsGone) {
    const entityId = resolveId(item.entityId);
    const entry = entityId ? state().world?.wardrobe?.[entityId] : null;
    const condition = entry?.conditions?.find(candidate => candidate.id === item.conditionId);
    if (!condition || entry.locked) continue;
    add('condition.remove', { entityId, conditionId: condition.id }, `${nameOf(entityId)}: прошло «${condition.text}»`);
  }
  for (const item of world.conditions) {
    const entityId = resolveId(item.entityId);
    if (!entityId) continue;
    const entry = state().world?.wardrobe?.[entityId];
    if (entry?.locked || (entry?.conditions ?? []).some(condition => same(condition.text, item.text))) continue;
    add('condition.add', { entityId, item: { id: uniqueId('condition'), text: item.text, ...(item.days ? { days: item.days } : {}) } },
      `${nameOf(entityId)}: ${item.text}`);
  }

  // Lasting looks: new ones (never a twin of a listed one), changed, gone. Locked ones stay.
  for (const item of world.features ?? []) {
    const entityId = resolveId(item.entityId);
    if (!entityId || !state().entities?.[entityId]) continue;
    const have = state().world?.wardrobe?.[entityId]?.features ?? [];
    if (have.some(feature => same(feature.text, item.text))) continue;
    add('feature.add', { entityId, item: { id: uniqueId('feature'), text: item.text, kind: item.kind } }, `${nameOf(entityId)}: ${item.text}`);
  }
  for (const item of world.featuresChanged ?? []) {
    const entityId = resolveId(item.entityId);
    const feature = state().world?.wardrobe?.[entityId]?.features?.find(candidate => candidate.id === item.featureId);
    if (!feature || feature.locked || same(feature.text, item.text)) continue;
    add('feature.update', { entityId, featureId: feature.id, changes: { text: item.text } }, `${nameOf(entityId)}: ${item.text}`);
  }
  for (const item of world.featuresGone ?? []) {
    const entityId = resolveId(item.entityId);
    const feature = state().world?.wardrobe?.[entityId]?.features?.find(candidate => candidate.id === item.featureId);
    if (!feature || feature.locked) continue;
    add('feature.remove', { entityId, featureId: feature.id }, `${nameOf(entityId)}: больше нет — ${feature.text}`);
  }

  const items = () => state().world?.items ?? [];
  for (const proposed of world.items) {
    const ownerId = proposed.ownerId === undefined ? undefined : (proposed.ownerId ? resolveId(proposed.ownerId) : null);
    // A listed ID first. Else by name: the one with the same holder, or the only one so named
    // (a letter handed over is the same letter). Two same-named things elsewhere = a new one.
    let existing = proposed.itemId ? items().find(item => item.id === proposed.itemId) : null;
    if (!existing && proposed.name) {
      const named = items().filter(item => same(item.name, proposed.name));
      existing = named.find(item => ownerId !== undefined && (item.ownerId ?? null) === ownerId) ?? (named.length === 1 ? named[0] : null);
    }
    // A thing from the library (by its name or another name): the chat's copy of it,
    // or — not switched on here yet — switch it on as part of this reply.
    const shelved = !existing && proposed.name && api.library ? findItemInLibrary(api.library, proposed.name) : null;
    if (shelved) {
      existing = linkedItems(state()).get(shelved.id) ?? null;
      if (!existing) {
        const base = itemFromLibrary(state(), shelved);
        const holder = ownerId !== undefined ? ownerId : (base.ownerId ?? null);
        add('item.add', {
          item: {
            ...base,
            ...(holder ? { ownerId: holder } : { ownerId: '' }),
            ...(proposed.place ? { place: proposed.place } : {}),
            ...(proposed.importance ? { importance: proposed.importance } : {}),
            ...(proposed.secret ? { secret: true } : {}),
          },
        }, `Вещь из библиотеки: ${shelved.name}${holder ? ` (у ${nameOf(holder)})` : ''}`);
        continue;
      }
    }
    if (existing) {
      if (existing.locked) continue;
      const changes = {};
      if (proposed.name && !same(proposed.name, existing.name) && !existing.libraryId) changes.name = proposed.name;
      if (ownerId !== undefined && (existing.ownerId ?? null) !== ownerId) changes.ownerId = ownerId ?? '';
      if (proposed.place != null && !same(proposed.place, existing.place ?? '')) changes.place = proposed.place;
      if (proposed.importance && proposed.importance !== existing.importance) changes.importance = proposed.importance;
      if (proposed.secret != null && proposed.secret !== Boolean(existing.secret)) changes.secret = proposed.secret;
      // Switched off, but the story brought it back: on again.
      if (existing.off) changes.off = false;
      if (existing.shade) changes.shade = false;
      if (!Object.keys(changes).length) continue;
      const holder = changes.ownerId !== undefined ? ` → ${changes.ownerId ? nameOf(changes.ownerId) : 'ни у кого'}` : '';
      add('item.update', { itemId: existing.id, changes }, `Предмет: ${existing.name}${holder}`);
      continue;
    }
    if (!proposed.name) continue;
    add('item.add', {
      item: {
        id: uniqueId('item'), name: proposed.name,
        ...(ownerId ? { ownerId } : {}),
        ...(proposed.place ? { place: proposed.place } : {}),
        importance: proposed.importance ?? 'normal',
        ...(proposed.secret ? { secret: true } : {}),
      },
    }, `Новый предмет: ${proposed.name}${ownerId ? ` (у ${nameOf(ownerId)})` : ''}`);
  }
  for (const itemId of world.itemsGone) {
    const item = items().find(candidate => candidate.id === itemId);
    if (!item || item.locked) continue;
    add('item.remove', { itemId: item.id }, `Предмета больше нет: ${item.name}`);
  }
}

/** Scene change without the knowledge chronicler (it is switched off): only the place card. */
export function materializeSceneLocation(api, locationId) {
  const scene = api.state().knowledge?.scene ?? {};
  if (!locationId || scene.locationId === locationId) return;
  api.add('scene.set', { presentIds: presentIds(api.state()), locationId }, 'Сцена: смена места');
}

/**
 * Slips worth showing: the character exists (for outfit and item slips), and an
 * outfit slip is dropped when the character may have changed (away for days) or this
 * very reply recorded a new outfit for them. `before`: the state before this reply's
 * scene operations. Not journaled: like leaks, they describe this text.
 */
export function confirmSlips(world, api, before) {
  const slips = [];
  const seen = new Set();
  for (const slip of world?.slips ?? []) {
    const entityId = slip.entityId ? api.resolveId(slip.entityId) : null;
    if ((slip.kind === 'outfit' || slip.kind === 'item' || slip.kind === 'looks') && !entityId) continue;
    // Written for the persona: only words that stand in the narrator's reply itself, not in her own posts.
    if (slip.kind === 'persona') {
      const persona = api.state().ui?.personaId || '';
      if (!persona || !quoteInText(slip.quote, api.reply ?? '') || seen.has(`persona|${slip.quote}`)) continue;
      seen.add(`persona|${slip.quote}`);
      slips.push({ kind: 'persona', entityId: persona, quote: slip.quote, ...(slip.note ? { note: slip.note } : {}) });
      continue;
    }
    // Looks against nothing recorded is a guess, not a slip.
    if (slip.kind === 'looks' && !(before.world?.wardrobe?.[entityId]?.features ?? []).length) continue;
    if (slip.kind === 'outfit') {
      const was = before.world?.wardrobe?.[entityId];
      const now = api.state().world?.wardrobe?.[entityId];
      if (!was?.outfit || was.awayDays || (now?.outfit ?? '') !== was.outfit) continue;
    }
    const key = `${slip.kind}|${entityId ?? ''}|${slip.quote}`;
    if (seen.has(key)) continue;
    seen.add(key);
    slips.push({ kind: slip.kind, ...(entityId ? { entityId } : {}), quote: slip.quote, ...(slip.note ? { note: slip.note } : {}) });
  }
  return slips;
}
