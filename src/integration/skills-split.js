/** «Разложить моделью»: one request to the helper model for one text of skills. */
import { divideSkills, parseSplit, skillUnits, splitPrompt } from '../core/skills-split.js';
import { requestStructured } from './analyzer.js';

export async function splitSkills(context, { name, text }) {
  const units = skillUnits(text);
  const daily = await requestStructured(context, { prompt: splitPrompt(name, units), trimNames: false, busyLabel: 'раскладываю навыки…' }, parseSplit);
  return divideSkills(units, daily);
}
