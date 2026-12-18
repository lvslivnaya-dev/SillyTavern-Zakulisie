/**
 * «Кто где» отдельным запросом. Основной анализ делает много всего сразу и иногда путает расстановку; здесь модель
 * получает ТОЛЬКО эту задачу: прошлую расстановку, список героев и текст нового ответа. Ничего не пишет в события,
 * хронику, отношения — только две расстановки (positions / offstage), и те применяются вместо тех, что дал основной анализ.
 */
import { peopleLines } from '../core/turn-extras.js';
import { parseModelObject } from './analyzer.js';

const SYSTEM = `You track ONE thing in a roleplay: who stands where. You get the cast, where everybody stood after the previous reply, and the new text.
Return ONLY JSON: {"positions":[{"entityId":"ID","text":"..."}],"offstage":[{"entityId":"ID","text":"..."}]}
- positions: EVERY character physically in the scene at the END of the new text, the user persona included. One short Russian line each: where exactly they are, their posture, whom they touch or hold, what is in their hands («на диване слева от Рана, голова у него на плече, в руках стакан»).
- Where the text says nothing new about a person, KEEP their previous line word for word; change only what the text shows or plainly implies. Whoever was far away (upstairs, across the room, at the door) stays there until the text walks them over: never put someone next to another person, in their arms or at their ear without a move in the text. An object in somebody's hands stays the same object until the text changes it.
- Never write food, drink, dishes or a meal into a line unless the text itself is eating at that very moment.
- offstage: cast members who are NOT in the scene and whom the story gives something to do (left during it, mentioned as elsewhere, expected): one short Russian line — where, busy with what. At most 6. Keep their previous line if nothing changed. Invent nothing dramatic.
- Use only the IDs from the cast. Nobody appears in both lists. An empty list is a normal answer.`;

const clip = (text, max) => {
  const value = String(text ?? '').trim();
  return value.length > max ? `…${value.slice(value.length - max)}` : value;
};

/** Prompt messages: { cast: [{ id, name, persona? }], before: [{ entityId, text }], offstageBefore: […], text }. */
export function buildWherePrompt({ cast = [], before = [], offstageBefore = [], text = '' }, { maxCharacters = 9000 } = {}) {
  const name = id => cast.find(person => person.id === id)?.name ?? id;
  const roster = cast.map(person => `${person.id} = ${person.name}${person.persona ? ' (user persona)' : ''}`).join('\n');
  const lines = list => (list.length ? list.map(line => `- ${line.entityId} (${name(line.entityId)}): ${line.text}`).join('\n') : '(nothing recorded)');
  return [
    { role: 'system', content: SYSTEM },
    { role: 'user', content: [
      `CAST:\n${roster}`,
      `WHERE EVERYBODY STOOD AFTER THE PREVIOUS REPLY:\n${lines(before)}`,
      `OFF STAGE BEFORE:\n${lines(offstageBefore)}`,
      `NEW TEXT (the player's posts and the reply):\n${clip(text, maxCharacters)}`,
    ].join('\n\n') },
  ];
}

/** → { positions, offstage }; only known IDs, nobody in both lists (the stage wins), at most the usual limits. */
export function parseWhere(raw, knownIds) {
  const data = parseModelObject(raw);
  const known = new Set(knownIds);
  const only = list => peopleLines(list).filter(line => known.has(line.entityId));
  const positions = only(data.positions);
  const here = new Set(positions.map(line => line.entityId));
  const offstage = only(data.offstage).filter(line => !here.has(line.entityId)).slice(0, 6);
  return { positions, offstage };
}

/** The request itself. `context` must have generateRaw (routed to the model of its own). Throws on a broken answer. */
export async function askWhere(context, input) {
  const raw = await context.generateRaw({ prompt: buildWherePrompt(input), trimNames: false });
  const result = parseWhere(raw, input.cast.map(person => person.id));
  if (!result.positions.length && !result.offstage.length) throw new Error('Модель «Кто где» не вернула ни одной строки.');
  return result;
}
