/**
 * What the plan of a house and a drawn map share: reading the cards, replacing a phrase, and the list of phrases of the cards that
 * disagree with the plan; saving the plan of a house with its words.
 */
import { button, element } from '../helpers.js';
import { makeEntrySection, updateEntry } from '../../core/worlds.js';
import { PLAN_TITLE, describePlan, shortRoom } from '../../core/house-plan.js';

export const textOf = entry => entry.sections.filter(section => section.title !== PLAN_TITLE && section.when !== 'secret' && section.when !== 'never').map(section => section.text).filter(Boolean).join(' ');

/** What the cards say about the rooms of a plan, for its words (a secret is left out). */
export function aboutRooms(data, plan) {
  const out = {};
  for (const room of (plan?.floors ?? []).flatMap(floor => floor.rooms)) {
    const entry = data.entries.find(item => item.id === room.entryId);
    const section = entry?.sections.find(item => item.text.trim() && item.title !== PLAN_TITLE && item.when !== 'secret' && item.when !== 'never');
    if (section) out[entry.id] = section.text;
  }
  return out;
}

/** The card with the plan and its words. null as a plan takes both away. */
export function savePlan(data, entryId, plan) {
  const entry = data.entries.find(item => item.id === entryId);
  const text = plan ? describePlan(plan, entry.name, aboutRooms(data, plan)) : '';
  const old = entry.sections.find(section => section.title === PLAN_TITLE);
  const others = entry.sections.filter(section => section.title !== PLAN_TITLE);
  const section = text ? [old ? { ...old, text } : makeEntrySection({ kind: 'text', title: PLAN_TITLE, text, when: 'scene' })] : [];
  return updateEntry(data, entryId, { plan, sections: [...others, ...section] });
}

/** The corrected phrase goes into the card in place of the old one; null: the card no longer has those words. */
export function fixPhrase(data, entryId, quote, fix) {
  const entry = data.entries.find(item => item.id === entryId);
  const section = entry?.sections.find(item => item.title !== PLAN_TITLE && item.text.includes(quote));
  if (!section) return null;
  return updateEntry(data, entryId, { sections: entry.sections.map(item => (item === section ? { ...item, text: item.text.replace(quote, () => fix) } : item)) });
}

/**
 * The phrases that disagree with the plan, each with «Переписать фразу» and «Оставить».
 * owner: { id, name }; rewrite(item) replaces the phrase in its card and says whether it was still there.
 */
export function issueList(owner, { ctx, state, act, rewrite }) {
  const issues = state.planIssues?.house === owner.id ? state.planIssues.items : [];
  const drop = item => { state.planIssues = { house: owner.id, items: issues.filter(other => other !== item) }; };
  return element('div', { className: 'ke-plan-issues' }, issues.map(item => element('div', { className: 'ke-plan-issue' }, [
    element('strong', { text: shortRoom(item.name, owner.name) }),
    element('span', { text: item.problem }),
    element('span', { className: 'muted ku-small', text: `Было: ${item.quote}` }),
    ...(item.fix ? [element('span', { className: 'ku-small', text: `Станет: ${item.fix}` })] : []),
    element('div', { className: 'ku-row' }, [
      ...(item.fix ? [act('Переписать фразу', () => {
        state.planNote = rewrite(item) ? 'Фраза переписана.' : 'Этих слов в карточке уже нет.';
        drop(item); ctx.render();
      }, 'Заменить эту фразу в карточке')] : []),
      act('Оставить', () => { drop(item); ctx.render(); }, 'Карточку не менять: например, лучше передвинуть на плане'),
    ]),
  ])));
}

/** A button that waits while the model works. */
export const actions = ({ attempt, state }) => (label, run, title, { primary = false, disabled = false } = {}) => Object.assign(button(label, `btn small${primary ? ' primary' : ''}`, () => attempt(async () => run()), title), { disabled: disabled || Boolean(state.planBusy) });
