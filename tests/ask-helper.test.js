import test from 'node:test';
import assert from 'node:assert/strict';
import { HELP_TASKS, askHelper, gapLines } from '../src/core/ask-helper.js';

const card = (name, kind, sections) => ({ name, aliases: [], kind, world: 'Йорлуг', brief: '', sections: sections.map(title => ({ title, text: 'Текст про ' + name, secret: false })), text: 'Текст про ' + name });
const types = [
  { label: 'Раса', group: 'Народы и расы', when: 'Биологический вид.', notHere: 'Культура — «Народ».', sections: ['Физиология', 'Наследование'] },
  { label: 'Ресурс', group: 'Предметы', when: 'Сырьё и товар.', notHere: '', sections: ['Свойства'] },
];
const sources = { worlds: ['Йорлуг'], cards: [card('Эльфы', 'Раса', ['Физиология'])] };

test('the helper is told where things are written, what exists and what a record lacks', async () => {
  assert.equal(gapLines(sources.cards, [0], types), 'Эльфы (Раса): Наследование');
  const asked = [];
  const generate = async messages => { asked.push(messages); return 'Предметы → Ресурс.'; };
  const out = await askHelper({ task: 'place', sources, types, question: 'светящиеся камни', generate });
  assert.equal(out.answer, 'Предметы → Ресурс.');
  assert.match(asked[0][0].content, /Скажи, куда это записать/);
  assert.match(asked[0][1].content, /Народы и расы → Раса: Биологический вид[\s\S]*Предметы → Ресурс[\s\S]*1\. Эльфы[\s\S]*Просьба: светящиеся камни/);
  await askHelper({ task: 'empty', sources, types, question: '', generate });
  assert.match(asked[1][1].content, /<подкатегории>[\s\S]*Предметы → Ресурс: 0[\s\S]*<пустые_разделы>\nЭльфы/);
  await assert.rejects(askHelper({ task: 'place', sources, types, question: '', generate }), /с чем помочь/);
  assert.equal(new Set(HELP_TASKS.map(item => item.id)).size, HELP_TASKS.length);
});
