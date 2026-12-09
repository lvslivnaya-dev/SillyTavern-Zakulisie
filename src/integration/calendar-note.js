/**
 * A calendar of a world sent through the inbox (tools/zk.mjs → `<мир>/Календарь/<название>.md`), and the birthday and gender of a
 * questionnaire read by the calendar of its world.
 *
 * The note: front matter `тип: календарь`, then the calendar itself as JSON in a ```json block, in the shape of core/calendar-system.js
 * (name, era?, startWeekday, weekdays, months, seasons, leap?, holidays?). Without an `id` the calendar gets one made from its name,
 * so the same calendar sent again is the same calendar.
 *
 * Pure: no DOM, no SillyTavern.
 */
import { READY_SYSTEMS, normalizeSystem } from '../core/calendar-system.js';
import { readFrontMatter } from './location-import.js';
import { hashText } from './character-import.js';

export const CALENDAR_TYPE = 'календарь';

const norm = value => String(value ?? '').toLocaleLowerCase('ru').replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();

export const isCalendarNote = text => norm(readFrontMatter(text).data['тип']) === CALENDAR_TYPE;

/** The note → { system, problems }: system is null when the calendar is not whole. */
export function readCalendarNote(text) {
  const { body } = readFrontMatter(text);
  const block = /```(?:json)?\s*\n([\s\S]*?)\n```/i.exec(String(body ?? ''));
  if (!block) return { system: null, problems: ['нет блока ```json с самим календарём'] };
  let raw;
  try { raw = JSON.parse(block[1]); } catch (error) { return { system: null, problems: [`JSON календаря не читается: ${error.message}`] }; }
  const name = String(raw?.name ?? '').trim();
  const system = normalizeSystem({ ...raw, id: String(raw?.id ?? '').trim() || `own-${hashText(norm(name))}` });
  if (!system) return { system: null, problems: ['календарь неполный: нужны name, не меньше двух weekdays и хотя бы один месяц в months'] };
  if (READY_SYSTEMS.some(item => item.id === system.id)) return { system: null, problems: ['id готового календаря занят: дайте свой'] };
  return { system, problems: [] };
}

/** A few words about a calendar, for a change that waits for the person's word. */
export function calendarSummary(system) {
  if (!system) return '';
  const months = system.months.map(month => `${month.name} (${month.days})`).join(', ');
  return [`«${system.name}»${system.era ? `, годы ${system.era}` : ''}`, `недели: ${system.weekdays.map(day => day.name).join(', ')}`, `месяцы: ${months}`,
    system.holidays?.length ? `праздники: ${system.holidays.map(item => item.title).join(', ')}` : ''].filter(Boolean).join('\n');
}

const EARTH_OF = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const EARTH_NAMES = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];

/** 'MM-DD' → «21 марта» / «21 Пробуждения» by this calendar (null: the earthly one); '' stays ''. */
export function birthdayWords(value, system = null) {
  const match = /^(\d{2})-(\d{2})$/.exec(String(value ?? ''));
  if (!match) return '';
  const month = system ? system.months[Number(match[1]) - 1] : null;
  return `${Number(match[2])} ${system ? month?.of || month?.name || `месяца ${Number(match[1])}` : EARTH_OF[Number(match[1]) - 1]}`;
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export const sameCalendar = same;

/** «ж», «жен», «женский», «female», «f» → 'female'; the same for men; anything else → ''. */
export function genderOf(value) {
  const word = norm([].concat(value ?? [])[0]);
  if (/^(ж|жен|женский|женщина|female|f|woman)\.?$/.test(word)) return 'female';
  if (/^(м|муж|мужской|мужчина|male|m|man)\.?$/.test(word)) return 'male';
  return '';
}

/**
 * A birthday as written in a note («21.03», «21 марта», «03-21», «5 Тающих льдов») → 'MM-DD' of this calendar (null: the earthly one),
 * or '' when it is not a day of it. «03-21» is month first, as the cards keep it; «21.03» and «21 марта» are day first.
 */
export function readBirthday(value, system = null) {
  const text = norm([].concat(value ?? [])[0]).replace(/^["']|["']$/g, '');
  if (!text) return '';
  const months = system ? system.months : null;
  const count = months ? months.length : 12;
  const length = month => (months ? months[month - 1]?.days : [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]) ?? 0;
  const day = (month, date) => (month >= 1 && month <= count && date >= 1 && date <= length(month) ? `${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}` : '');
  let match = /^(\d{1,2})-(\d{1,2})$/.exec(text);
  if (match) return day(Number(match[1]), Number(match[2]));
  match = /^(\d{1,2})[./](\d{1,2})$/.exec(text);
  if (match) return day(Number(match[2]), Number(match[1]));
  match = /^(\d{1,2})\s+(.+)$/.exec(text);
  if (!match) return '';
  const word = match[2];
  const names = months
    ? months.map(month => [month.of, month.name].filter(Boolean).map(norm))
    : EARTH_OF.map((of, index) => [of, EARTH_NAMES[index]]);
  const at = names.findIndex(forms => forms.includes(word));
  return at < 0 ? '' : day(at + 1, Number(match[1]));
}
