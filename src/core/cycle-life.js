/**
 * What comes after a conception in «Женский календарь»: the weeks of a pregnancy (what shows, what she feels), the weeks after the
 * birth, and the children (their age by the days of the story and what a child of that age can and cannot do).
 * Pure: no DOM, no SillyTavern.
 *
 * child = { id, name, sex: 'girl' | 'boy' | '', born, father, weeks }   born — the story day; weeks — the weeks of the pregnancy at birth
 */

/** From the conception to the birth, in days (38 weeks; the usual 40 are counted from the last period). */
export const TERM_DAYS = 266;
/** The weeks after the birth when the body heals and the cycle does not come back yet. */
export const POSTPARTUM_DAYS = 42;
export const MAX_CHILDREN = 8;
export const YEAR_DAYS = 365;

/**
 * What the pregnancy looks like by its week (counted the usual way): the signs that come by themselves (ids of SIGNS in cycle.js),
 * what others can see, and the trimester.
 */
export function pregnancyStage(week) {
  if (week <= 5) return { trimester: 1, signs: [], body: '' };
  if (week <= 13) return { trimester: 1, signs: ['nausea', 'tired', 'tender', 'cravings'], body: 'nothing shows on the body yet; mornings are hard, smells turn her stomach' };
  if (week <= 19) return { trimester: 2, signs: ['cravings'], body: 'the sickness has eased and the energy is back; a small round belly shows only under close-fitting clothes' };
  if (week <= 27) return { trimester: 2, signs: ['back'], body: 'the belly is clearly visible; she feels the baby move (flutters, then kicks)' };
  if (week <= 36) return { trimester: 3, signs: ['back', 'swollen', 'breath', 'tired'], body: 'a large belly; she is heavy, short of breath on stairs, her feet swell, sleep is poor; the baby kicks and hiccups' };
  if (week <= 40) return { trimester: 3, signs: ['back', 'swollen', 'breath', 'tired'], body: 'very heavy, the birth is near; practice contractions are possible, she is nesting and restless' };
  return { trimester: 3, signs: ['back', 'swollen', 'breath', 'tired'], body: 'the term has passed; she is exhausted with waiting, the birth can start any day' };
}

/**
 * The course of a pregnancy by the days since the conception: what she feels (ru, for the user's eyes) and what others can notice
 * (seenRu for the window, seen for the narrator). A line holds from its day until the next one.
 */
export const COURSE = Object.freeze([
  { from: 7, ru: 'может слегка потягивать низ живота, возможны капли крови', seenRu: '', seen: '' },
  { from: 14, ru: 'месячные не пришли, грудь болит, тянет спать', seenRu: 'чаще зевает, бережёт грудь', seen: 'yawns more than usual and protects her chest' },
  { from: 28, ru: 'по утрам может тошнить, резкие запахи противны', seenRu: 'бледнеет и морщится от запахов', seen: 'looks queasy in the mornings and turns away from strong smells' },
  { from: 42, ru: 'тошнота сильнее, странная тяга к еде, слёзы без повода', seenRu: 'капризна в еде, настроение скачет', seen: 'fussy about food, tears over small things, mood swings' },
  { from: 70, ru: 'тошнота стихает, к вечеру сильная усталость', seenRu: 'устаёт к вечеру, лицо чуть круглее', seen: 'tired by evening, the face a little rounder' },
  { from: 98, ru: 'силы вернулись, живот слегка округлился', seenRu: 'в облегающей одежде виден небольшой живот', seen: 'a small round belly shows in close-fitting clothes' },
  { from: 126, ru: 'первые шевеления, будто бабочки внутри', seenRu: 'живот заметен, рука сама тянется к нему', seen: 'a visible belly; a hand goes to it when the baby moves' },
  { from: 154, ru: 'ребёнок толкается, ноет спина', seenRu: 'видно, что беременна, потирает поясницу', seen: 'clearly pregnant, rubs the lower back' },
  { from: 182, ru: 'ходить тяжелее, изжога, сон плохой', seenRu: 'тяжёлая походка, долго устраивается сидя', seen: 'a heavy belly and walk, takes long to settle in a seat, heartburn' },
  { from: 210, ru: 'одышка, отекают ноги, ребёнок икает', seenRu: 'одышка на лестнице, отёки на щиколотках', seen: 'short of breath on stairs, swollen ankles' },
  { from: 238, ru: 'тренировочные схватки, хочется «вить гнездо»', seenRu: 'суетится дома, замирает, держась за живот', seen: 'nesting and restless, stops with a hand on the belly during practice contractions' },
  { from: 259, ru: 'роды могут начаться в любой день', seenRu: 'измотана ожиданием', seen: 'worn out by waiting, the birth can start any day' },
]);

/** The week of a pregnancy by the days since the conception (counted the usual way). */
export const weekOfDays = days => Math.max(2, Math.floor(days / 7) + 2);

/** The course for the window: every line with its day and week, the one that holds now marked. */
export function pregnancyCourse(days) {
  const d = Math.max(0, Math.floor(Number(days) || 0));
  const nowIndex = COURSE.reduce((best, item, index) => (d >= item.from ? index : best), -1);
  return COURSE.map((item, index) => ({ from: item.from, week: weekOfDays(item.from), ru: item.ru, seenRu: item.seenRu, done: d >= item.from, now: index === nowIndex }));
}

/** What others can notice today (en, for the narrator): the last line that has come, or ''. */
export function pregnancySeen(days) {
  const d = Math.max(0, Math.floor(Number(days) || 0));
  return [...COURSE].reverse().find(item => d >= item.from && item.seen)?.seen ?? '';
}

/** The birth day of a pregnancy that began on `conceived`. */
export const dueDay = conceived => conceived + TERM_DAYS;

/** The stages of a child: up to `days` of age. ru — for the list in the drawer, en — for the narrator. */
const STAGES = Object.freeze([
  { days: 28, ru: 'новорождённый', en: 'a newborn: sleeps most of the day, wakes to feed every two or three hours, cries to ask for everything, cannot hold its head up, does not smile yet' },
  { days: 90, ru: 'младенец', en: 'a small infant: follows faces and light, first real smiles and cooing, begins to hold its head up, fussy in the evenings' },
  { days: 180, ru: 'грудничок', en: 'an infant: laughs, rolls over, grabs and mouths everything, knows familiar people, babbles' },
  { days: 270, ru: 'грудничок', en: 'a baby: sits up, starts solid food, babbles syllables, shy of strangers, about to crawl' },
  { days: 365, ru: 'малыш', en: 'a baby: crawls, pulls itself up, plays peekaboo, understands "no", first words come near its first birthday' },
  { days: 548, ru: 'малыш', en: 'a toddler: first steps, a handful of words, points at things, puts everything in its mouth, must be watched constantly' },
  { days: 730, ru: 'малыш', en: 'a toddler: walks and runs, 20–50 words, two-word phrases, says "no" and "mine", tantrums' },
  { days: 1095, ru: 'малыш', en: 'a small child: speaks in short sentences, toilet training, imaginative play, runs and climbs, a strong will' },
  { days: 1825, ru: 'дошкольник', en: 'a young child: speaks fluently, asks "why" all day, plays with other children, afraid of the dark, rich fantasies' },
  { days: 2555, ru: 'дошкольник', en: 'a child before school: learns letters, draws, wants to help, cannot keep a secret well' },
  { days: 4380, ru: 'школьник', en: 'a school child: reads, has friends, cares about rules and fairness, curious about everything' },
  { days: 6570, ru: 'подросток', en: 'a teenager: wants independence, moody, friends matter more than family, tests the limits' },
  { days: Infinity, ru: 'взрослый', en: 'grown up' },
]);

const plural = (number, [one, few, many]) => {
  const last = number % 10;
  const tail = number % 100;
  if (tail >= 11 && tail <= 14) return many;
  return last === 1 ? one : last >= 2 && last <= 4 ? few : many;
};

/** The age by the days of the story: { days, text } (text — «5 мес.», «2 года»). */
export function childAge(born, today, yearDays = YEAR_DAYS) {
  const days = Math.max(0, today - born);
  let text;
  if (days < 14) text = `${days} ${plural(days, ['день', 'дня', 'дней'])}`;
  else if (days < 90) text = `${Math.floor(days / 7)} нед.`;
  else if (days < yearDays * 2) text = `${Math.floor(days / 30)} мес.`;
  else { const years = Math.floor(days / yearDays); text = `${years} ${plural(years, ['год', 'года', 'лет'])}`; }
  return { days, text };
}

/** The same age in English, for the narrator. */
const ageEn = (days, yearDays) => (days < 14 ? `${days} day(s)` : days < 90 ? `${Math.floor(days / 7)} weeks` : days < yearDays * 2 ? `${Math.floor(days / 30)} months` : `${Math.floor(days / yearDays)} years`);

export const childStage = days => STAGES.find(stage => days < stage.days) ?? STAGES.at(-1);

const SEX = Object.freeze({ girl: 'девочка', boy: 'мальчик' });
export const childSexRu = sex => SEX[sex] ?? '';

export function normalizeChildren(raw) {
  return (Array.isArray(raw) ? raw : []).filter(child => child?.id).slice(-MAX_CHILDREN).map(child => ({
    id: String(child.id),
    name: String(child.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Малыш',
    sex: Object.hasOwn(SEX, child.sex) ? child.sex : '',
    born: Math.round(Number(child.born)) || 0,
    father: String(child.father ?? '').slice(0, 60),
    weeks: Math.round(Number(child.weeks)) || 0,
  }));
}

/** What the window shows of the children: [{ id, name, sex, age, stage }]. */
export function describeChildren(children, today) {
  return normalizeChildren(children).filter(child => today >= child.born).map(child => {
    const age = childAge(child.born, today);
    return { id: child.id, name: child.name, sex: childSexRu(child.sex), age: age.text, stage: childStage(age.days).ru, father: child.father };
  });
}

/** The lines for the narrator about the weeks after the birth ([] after the sixth). */
export function postpartumLines(postpartum, today, name) {
  if (!postpartum || today < postpartum.day || today >= postpartum.day + POSTPARTUM_DAYS) return [];
  const week = Math.floor((today - postpartum.day) / 7) + 1;
  return [`postpartum, week ${week} after the birth: ${name} is tired, sleep is broken by the baby, the body is still healing and bleeds for some weeks; the usual cycle has not returned yet`];
}

/** The block of the children for the narrator ('' without children). */
export function childrenPrompt(children, today, parent, yearDays = YEAR_DAYS) {
  const list = normalizeChildren(children).filter(child => today >= child.born);
  if (!list.length) return '';
  const lines = [`[Children of ${parent} — facts of the story. They are real: a baby cannot speak, walk or be left alone; always account for who is looking after the child while ${parent} is busy or away; never make a child act older than its age; bring a child into a scene only when it matters, do not recite this list.]`];
  for (const child of list) {
    const age = childAge(child.born, today, yearDays);
    const stage = childStage(age.days);
    if (stage.ru === 'взрослый') { lines.push(`- ${child.name}${child.sex ? ` (${child.sex})` : ''}: grown up`); continue; }
    const early = child.weeks && child.weeks < 37 ? `, born early at week ${child.weeks}` : '';
    lines.push(`- ${child.name}${child.sex ? ` (${child.sex})` : ''}, ${ageEn(age.days, yearDays)} old${early}${child.father ? `, father: ${child.father}` : ''}; ${stage.en}`);
  }
  return lines.join('\n');
}
