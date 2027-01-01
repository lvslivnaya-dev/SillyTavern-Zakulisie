/**
 * «Женский календарь» of the persona, by the days of the story: the cycle, the acts marked by hand, a hidden roll for conception and
 * for an infection, and what of it the user sees and the narrator hears.
 *
 * cycle = { on, send, risk, start, length, period,
 *           acts: [{ id, day, partner, safe }],
 *           pregnancy: { actId, day, due, shown } | null,
 *           postpartum: { day } | null,            the six weeks after a birth: the cycle waits
 *           children: [{ id, name, sex, born, father, weeks }],   see cycle-life.js
 *           infections: [{ id, actId, kind, day, shown }],
 *           test: { day, positive } | null }
 *   start — the story day of the first day of some period; due — the day the next period would have started;
 *   risk  — the chance of an infection from an unprotected act, in percent; shown — opened by a test.
 *
 * A game, not medicine. Pure: no DOM, no SillyTavern; the dice come from `random`.
 */

import { MAX_CHILDREN, POSTPARTUM_DAYS, TERM_DAYS, childrenPrompt, describeChildren, dueDay, normalizeChildren, postpartumLines, pregnancyCourse, pregnancySeen, pregnancyStage } from './cycle-life.js';

export const CYCLE_LIMITS = Object.freeze({ length: [21, 40], period: [2, 8], risk: [0, 100], acts: 40, partner: 60 });

/** The chance to conceive by the days left until the ovulation (0 = its day, negative = after it); other days are all but safe. */
const FERTILITY = Object.freeze({ 5: 0.1, 4: 0.16, 3: 0.14, 2: 0.27, 1: 0.31, 0: 0.33, '-1': 0.08 });
const FERTILITY_ELSE = 0.01;
/** A pregnancy shows by itself this many days after the period that did not come; a test sees it this many days after conception. */
export const DELAY_SHOWS = 7;
export const TEST_FROM = 12;
export const ANALYSIS_FROM = 3;

/** shows — the days after which the signs appear by themselves. */
export const INFECTIONS = Object.freeze({
  chlamydia: { ru: 'хламидиоз', en: 'chlamydia', shows: 14 },
  gonorrhea: { ru: 'гонорея', en: 'gonorrhea', shows: 5 },
  trichomoniasis: { ru: 'трихомониаз', en: 'trichomoniasis', shows: 10 },
  herpes: { ru: 'генитальный герпес', en: 'genital herpes', shows: 6 },
  hpv: { ru: 'ВПЧ', en: 'HPV', shows: 60 },
  syphilis: { ru: 'сифилис', en: 'syphilis', shows: 21 },
});

export const PHASES = Object.freeze({
  period: { ru: 'Месячные', en: 'menstruation (an ordinary monthly thing she is used to and manages herself; not an illness)' },
  calm: { ru: 'Спокойные дни', en: 'follicular phase (energy returns)' },
  fertile: { ru: 'Фертильные дни', en: 'fertile window (libido tends to rise)' },
  ovulation: { ru: 'Овуляция', en: 'ovulation (most fertile; some feel a dull ache on one side)' },
  late: { ru: 'Вторая половина цикла', en: 'luteal phase' },
  pms: { ru: 'ПМС', en: 'premenstrual days (irritability, tender breasts, cravings possible)' },
});

/** What can be seen from outside. */
export const SIGNS = Object.freeze({
  pale: { ru: 'бледная', en: 'looks pale' },
  tired: { ru: 'вялая, устала', en: 'is sluggish and tired' },
  belly: { ru: 'держится за живот', en: 'keeps a hand on the stomach' },
  appetite: { ru: 'плохо ест', en: 'eats very little' },
  cravings: { ru: 'тянет на странную еду', en: 'craves odd food or sweets' },
  nausea: { ru: 'тошнит', en: 'looks nauseous, turns away from smells' },
  irritable: { ru: 'раздражительна', en: 'is irritable and easily upset' },
  tearful: { ru: 'глаза на мокром месте', en: 'is close to tears over small things' },
  headache: { ru: 'болит голова', en: 'rubs the temples, light and noise bother' },
  dizzy: { ru: 'кружится голова', en: 'gets dizzy standing up, steadies on things' },
  tender: { ru: 'бережёт грудь', en: 'winces when the chest is touched' },
  fever: { ru: 'знобит, жар', en: 'is feverish, shivers' },
  back: { ru: 'болит спина', en: 'presses a hand to the lower back, shifts to find a comfortable position' },
  swollen: { ru: 'отекают ноги', en: 'has swollen feet and ankles' },
  breath: { ru: 'одышка', en: 'gets short of breath from stairs or a quick walk' },
});
/** Which signs come by themselves, by what is already seen (nothing hidden here: the window shows them). */
const PHASE_SIGNS = Object.freeze({ period: ['pale', 'belly', 'tired'], pms: ['irritable', 'cravings'], postpartum: ['tired', 'pale'], sick: ['fever'] });

/** The cycle stands still: a pregnancy that shows or a period that is late, or the weeks after a birth. */
const waiting = (cycle, today) => pregnancyKnown(cycle, today) || Boolean(cycle.pregnancy && today >= cycle.pregnancy.due) || postpartumNow(cycle, today);
const postpartumNow = (cycle, today) => Boolean(cycle.postpartum) && today >= cycle.postpartum.day && today < cycle.postpartum.day + POSTPARTUM_DAYS;

function cleanSigns(raw) {
  const list = value => [...new Set((Array.isArray(value) ? value : []).filter(id => Object.hasOwn(SIGNS, id)))];
  return { add: list(raw?.add), mute: list(raw?.mute), custom: String(raw?.custom ?? '').replace(/\s+/g, ' ').trim().slice(0, 200) };
}

/** The signs that come by themselves today. */
export function autoSigns(raw, today) {
  const cycle = normalizeCycle(raw);
  if (!cycle.on || !(today > 0)) return [];
  const out = [];
  if (pregnancyKnown(cycle, today)) out.push(...pregnancyStage(weeks(cycle.pregnancy, today)).signs);
  else if (postpartumNow(cycle, today)) out.push(...PHASE_SIGNS.postpartum);
  else if (!(cycle.pregnancy && today >= cycle.pregnancy.due)) {
    const number = cycleDay(cycle, today);
    const phase = phaseOf(cycle, number);
    // bleeding is felt most in its first two days
    if (phase === 'period') out.push(...(number <= 2 ? PHASE_SIGNS.period : ['tired']));
    else out.push(...(PHASE_SIGNS[phase] ?? []));
  }
  if (cycle.infections.some(item => infectionKnown(item, today))) out.push(...PHASE_SIGNS.sick);
  return [...new Set(out)];
}

/** The signs in force today: the automatic ones without the muted, and the ones switched on by hand. */
export function signsToday(raw, today) {
  const cycle = normalizeCycle(raw);
  return [...new Set([...autoSigns(cycle, today).filter(id => !cycle.signs.mute.includes(id)), ...cycle.signs.add])];
}

/** Russian words of what shows today, for the «Состояние» tab: the phase and the signs (nothing hidden). [] when the journal is off. */
export function cycleSignList(raw, today) {
  const view = describeCycle(raw, today);
  if (!view.on || !view.phase) return [];
  return [view.label, ...view.signs.filter(sign => sign.on).map(sign => sign.ru), ...(view.signText ? [view.signText] : [])];
}

/** The last day of the bleeding or of the premenstrual days that go on today: { phase, lastDay } or null (other days, a pregnancy, the journal off). */
export function phaseEnd(raw, today) {
  const cycle = normalizeCycle(raw);
  if (!cycle.on || !(today > 0) || waiting(cycle, today)) return null;
  const phase = phaseOf(cycle, cycleDay(cycle, today));
  if (phase !== 'period' && phase !== 'pms') return null;
  let last = today;
  while (last - today < 14 && phaseOf(cycle, cycleDay(cycle, last + 1)) === phase) last += 1;
  return { phase, lastDay: last };
}

/** The coming stretches by story days: [{ phase, from, to }] (nothing while a delay or a known pregnancy stops the count). */
export function cycleAhead(raw, today, count = 6) {
  const cycle = normalizeCycle(raw);
  if (!cycle.on || !(today > 0) || waiting(cycle, today)) return [];
  const kindOf = number => { const phase = phaseOf(cycle, number); return phase === 'ovulation' ? 'fertile' : phase; };
  const out = [];
  for (let day = today; day < today + cycle.length * 2 && out.length < count * 2; day += 1) {
    const number = cycleDay(cycle, day);
    for (const phase of [kindOf(number), ...(phaseOf(cycle, number) === 'ovulation' ? ['ovulation'] : [])]) {
      if (!['period', 'fertile', 'ovulation', 'pms'].includes(phase)) continue;
      const last = out.findLast(item => item.phase === phase);
      if (last && last.to === day - 1) last.to = day; else out.push({ phase, from: day, to: day });
    }
  }
  return out.sort((a, b) => a.from - b.from).slice(0, count);
}

const within = (value, [low, high], fallback) => {
  const number = Math.round(Number(value));
  return Number.isFinite(number) ? Math.min(high, Math.max(low, number)) : fallback;
};
const day = value => (Number.isFinite(Number(value)) ? Math.round(Number(value)) : 0);

export function normalizeCycle(raw) {
  const length = within(raw?.length, CYCLE_LIMITS.length, 28);
  return {
    on: Boolean(raw?.on),
    send: raw?.send !== false,
    risk: within(raw?.risk ?? 5, CYCLE_LIMITS.risk, 5),
    start: day(raw?.start),
    length,
    period: within(raw?.period ?? 5, CYCLE_LIMITS.period, 5),
    acts: (Array.isArray(raw?.acts) ? raw.acts : []).filter(act => act?.id).map(act => ({ id: String(act.id), day: day(act.day), partner: String(act.partner ?? '').slice(0, CYCLE_LIMITS.partner), safe: Boolean(act.safe) })).slice(-CYCLE_LIMITS.acts),
    pregnancy: raw?.pregnancy ? { actId: String(raw.pregnancy.actId ?? ''), day: day(raw.pregnancy.day), due: day(raw.pregnancy.due), shown: Boolean(raw.pregnancy.shown), knownBy: [...new Set((Array.isArray(raw.pregnancy.knownBy) ? raw.pregnancy.knownBy : []).map(item => String(item ?? '').replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean))].slice(0, 40) } : null,
    infections: (Array.isArray(raw?.infections) ? raw.infections : []).filter(item => item?.id && Object.hasOwn(INFECTIONS, item.kind)).map(item => ({ id: String(item.id), actId: String(item.actId ?? ''), kind: item.kind, day: day(item.day), shown: Boolean(item.shown) })),
    test: raw?.test ? { day: day(raw.test.day), positive: Boolean(raw.test.positive) } : null,
    postpartum: raw?.postpartum ? { day: day(raw.postpartum.day) } : null,
    children: normalizeChildren(raw?.children),
    signs: cleanSigns(raw?.signs),
  };
}

const modulo = (value, by) => ((value % by) + by) % by;
/** The day of the cycle, from 1. */
export const cycleDay = (cycle, today) => modulo(today - cycle.start, cycle.length) + 1;
const ovulationDay = cycle => cycle.length - 14;

export function phaseOf(cycle, number) {
  const ovulation = ovulationDay(cycle);
  if (number <= cycle.period) return 'period';
  if (number === ovulation) return 'ovulation';
  if (number >= ovulation - 5 && number <= ovulation + 1) return 'fertile';
  if (number > cycle.length - 5) return 'pms';
  return number < ovulation ? 'calm' : 'late';
}

export function conceptionChance(cycle, today) {
  return FERTILITY[ovulationDay(cycle) - cycleDay(cycle, today)] ?? FERTILITY_ELSE;
}

export const pregnancyKnown = (cycle, today) => Boolean(cycle.pregnancy) && (cycle.pregnancy.shown || today >= cycle.pregnancy.due + DELAY_SHOWS);
export const infectionKnown = (item, today) => item.shown || today >= item.day + INFECTIONS[item.kind].shows;
/** Weeks counted the usual way: two weeks have already passed at conception. */
const weeks = (pregnancy, today) => Math.max(2, Math.floor((today - pregnancy.day) / 7) + 2);

/**
 * One action of the user. → { cycle, message }.
 *   ops: on | off | send {send} | risk {value} | day {value} | length {value} | period {value} | start-period |
 *        act {safe, partner} | remove-act {id} | test | analysis | cure {id} | end-pregnancy |
 *        birth {name, sex} | child-add {name, sex, years} | child-remove {id}
 */
export function applyCycle(raw, op, { today = 0, random = Math.random, id = () => `act-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6)}` } = {}) {
  const cycle = normalizeCycle(raw);
  const done = (message = '') => ({ cycle, message });
  if (op.op === 'off') { cycle.on = false; return done(); }
  if (op.op === 'send') { cycle.send = Boolean(op.send); return done(); }
  if (op.op === 'risk') { cycle.risk = within(op.value, CYCLE_LIMITS.risk, cycle.risk); return done(); }
  if (op.op === 'length') { cycle.length = within(op.value, CYCLE_LIMITS.length, cycle.length); return done(); }
  if (op.op === 'period') { cycle.period = within(op.value, CYCLE_LIMITS.period, cycle.period); return done(); }
  // who besides her knows about the pregnancy (names): a press adds or takes away
  if (op.op === 'knows') {
    const who = String(op.value ?? '').replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!who || !cycle.pregnancy) return done();
    const list = cycle.pregnancy.knownBy;
    cycle.pregnancy.knownBy = list.includes(who) ? list.filter(item => item !== who) : [...list, who].slice(0, 40);
    return done();
  }
  // everyone named at once (the people on the scene): added to those who know, nobody is taken away
  if (op.op === 'knows-many') {
    if (!cycle.pregnancy) return done();
    const names = String(op.value ?? '').split('\n').map(item => item.replace(/\s+/g, ' ').trim().slice(0, 60)).filter(Boolean);
    cycle.pregnancy.knownBy = [...new Set([...cycle.pregnancy.knownBy, ...names])].slice(0, 40);
    return done();
  }
  if (op.op === 'sign-text') { cycle.signs.custom = cleanSigns({ custom: op.value }).custom; return done(); }
  if (op.op === 'sign') {
    const id = String(op.id ?? '');
    if (!Object.hasOwn(SIGNS, id)) return done();
    const on = signsToday(cycle, today).includes(id);
    cycle.signs.add = cycle.signs.add.filter(item => item !== id);
    cycle.signs.mute = cycle.signs.mute.filter(item => item !== id);
    if (on) { if (autoSigns(cycle, today).includes(id)) cycle.signs.mute.push(id); } else if (!autoSigns(cycle, today).includes(id)) cycle.signs.add.push(id);
    return done();
  }
  if (!(today > 0)) throw new Error('Сначала задайте день истории: шторка → «Сцена» → «Время сцены».');
  switch (op.op) {
    case 'on':
      // a calendar switched on for the first time starts somewhere in the cycle, like in life
      if (!cycle.start) cycle.start = today - Math.floor(random() * cycle.length);
      cycle.on = true;
      return done();
    // «🎲 Всё и погода»: a random day of the cycle, and the calendar is on
    case 'random': cycle.start = today - Math.floor(random() * cycle.length); cycle.on = true; cycle.postpartum = null; return done();
    case 'day': cycle.start = today - (within(op.value, [1, cycle.length], 1) - 1); cycle.postpartum = null; return done();
    case 'start-period': cycle.start = today; cycle.postpartum = null; return done();
    case 'start-on': {
      const when = Math.round(Number(op.value));
      if (!Number.isFinite(when) || when > today) throw new Error('Отметить начало можно на сегодня или на прошедший день.');
      cycle.start = when;
      return done('Записано: месячные начались в этот день.');
    }
    case 'act': {
      const act = { id: id(), day: today, partner: String(op.partner ?? '').trim().slice(0, CYCLE_LIMITS.partner), safe: Boolean(op.safe) };
      cycle.acts = [...cycle.acts, act].slice(-CYCLE_LIMITS.acts);
      if (!act.safe) {
        if (!cycle.pregnancy && random() < conceptionChance(cycle, today)) cycle.pregnancy = { actId: act.id, day: today, due: today + cycle.length - cycleDay(cycle, today) + 1, shown: false };
        if (random() * 100 < cycle.risk) {
          const kinds = Object.keys(INFECTIONS).filter(kind => !cycle.infections.some(item => item.kind === kind));
          if (kinds.length) cycle.infections.push({ id: `${act.id}-i`, actId: act.id, kind: kinds[Math.min(kinds.length - 1, Math.floor(random() * kinds.length))], day: today, shown: false });
        }
      }
      return done(act.safe ? 'Записано: с защитой.' : 'Записано: без защиты. Кубик брошен тайно.');
    }
    case 'remove-act':
      // a mark made by mistake takes back what its roll gave
      cycle.acts = cycle.acts.filter(act => act.id !== op.id);
      if (cycle.pregnancy?.actId === op.id) cycle.pregnancy = null;
      cycle.infections = cycle.infections.filter(item => item.actId !== op.id);
      return done();
    case 'test': {
      const positive = Boolean(cycle.pregnancy) && today - cycle.pregnancy.day >= TEST_FROM;
      if (positive) cycle.pregnancy.shown = true;
      cycle.test = { day: today, positive };
      if (positive) return done('Тест: две полоски.');
      // the hint depends only on the days since the last unprotected act, never on the hidden roll
      const last = cycle.acts.filter(act => !act.safe).reduce((best, act) => Math.max(best, act.day), -Infinity);
      const passed = today - last;
      return done(Number.isFinite(last) && passed < TEST_FROM ? `Тест отрицательный. С последнего акта без защиты прошло ${passed} дн.: тест видит с ${TEST_FROM}-го дня, раньше он может ещё не видеть.` : 'Тест отрицательный.');
    }
    case 'analysis': {
      const found = cycle.infections.filter(item => today - item.day >= ANALYSIS_FROM);
      found.forEach(item => { item.shown = true; });
      return done(found.length ? `Анализы: ${found.map(item => INFECTIONS[item.kind].ru).join(', ')}.` : 'Анализы чистые. Свежее заражение (младше 3 дней) они ещё не видят.');
    }
    case 'cure': cycle.infections = cycle.infections.filter(item => item.id !== op.id); return done();
    case 'birth': {
      if (!cycle.pregnancy) throw new Error('Роды возможны, только пока идёт беременность.');
      const sex = op.sex === 'boy' || op.sex === 'girl' ? op.sex : '';
      const name = String(op.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || (sex === 'boy' ? 'Малыш' : sex === 'girl' ? 'Малышка' : 'Малыш');
      const father = cycle.acts.find(act => act.id === cycle.pregnancy.actId)?.partner ?? '';
      const child = { id: id().replace('act-', 'kid-'), name, sex, born: today, father, weeks: weeks(cycle.pregnancy, today) };
      cycle.children = normalizeChildren([...cycle.children, child]);
      cycle.pregnancy = null; cycle.test = null;
      cycle.postpartum = { day: today };
      // the first period comes back after the weeks of healing
      cycle.start = today + POSTPARTUM_DAYS;
      return done(`Родился(ась): ${name}. Шесть недель после родов цикл стоит.`);
    }
    case 'child-add': {
      if (cycle.children.length >= MAX_CHILDREN) throw new Error(`Детей в календаре не больше ${MAX_CHILDREN}.`);
      const sex = op.sex === 'boy' || op.sex === 'girl' ? op.sex : '';
      const years = Math.max(0, Math.min(17, Number(op.years) || 0));
      const name = String(op.name ?? '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Малыш';
      cycle.children = normalizeChildren([...cycle.children, { id: id().replace('act-', 'kid-'), name, sex, born: today - Math.round(years * 365), father: '', weeks: 0 }]);
      return done(`Записано: ${name}.`);
    }
    case 'child-remove': cycle.children = cycle.children.filter(child => child.id !== op.id); return done();
    case 'end-pregnancy': cycle.pregnancy = null; cycle.test = null; cycle.start = today; return done('Беременность завершена, цикл считается заново с сегодняшнего дня.');
    default: return done();
  }
}

/** What the window shows: nothing that is still hidden. */
export function describeCycle(raw, today) {
  const cycle = normalizeCycle(raw);
  const base = { on: cycle.on, send: cycle.send, risk: cycle.risk, length: cycle.length, period: cycle.period, today };
  if (!cycle.on || !(today > 0)) return base;
  const number = cycleDay(cycle, today);
  const known = pregnancyKnown(cycle, today);
  // days past the period that did not come: visible, its reason is not
  const delay = cycle.pregnancy && !known && today >= cycle.pregnancy.due ? today - cycle.pregnancy.due + 1 : 0;
  const after = postpartumNow(cycle, today) ? Math.floor((today - cycle.postpartum.day) / 7) + 1 : 0;
  const phase = phaseOf(cycle, number);
  return {
    ...base,
    day: number,
    phase,
    signs: (() => { const now = signsToday(cycle, today); return Object.entries(SIGNS).map(([id, sign]) => ({ id, ru: sign.ru, on: now.includes(id) })); })(),
    signText: cycle.signs.custom,
    label: known ? `Беременность, ${weeks(cycle.pregnancy, today)}-я неделя` : after ? `После родов, ${after}-я неделя` : delay ? `Задержка: ${delay} дн.` : PHASES[phase].ru,
    delay,
    pregnant: known,
    postpartum: after > 0,
    stopped: known || delay > 0 || after > 0,
    dueIn: known ? Math.max(0, dueDay(cycle.pregnancy.day) - today) : 0,
    course: known ? { days: today - cycle.pregnancy.day, week: weeks(cycle.pregnancy, today), list: pregnancyCourse(today - cycle.pregnancy.day), knownBy: cycle.pregnancy.knownBy } : null,
    children: describeChildren(cycle.children, today),
    cells: Array.from({ length: cycle.length }, (_, index) => ({ day: index + 1, phase: phaseOf(cycle, index + 1), today: index + 1 === number })),
    infections: cycle.infections.filter(item => infectionKnown(item, today)).map(item => ({ id: item.id, name: INFECTIONS[item.kind].ru })),
    acts: [...cycle.acts].reverse().slice(0, 8).map(act => ({ id: act.id, ago: today - act.day, partner: act.partner, safe: act.safe })),
    test: cycle.test ? { ago: today - cycle.test.day, positive: cycle.test.positive } : null,
  };
}

/** A preview of the prompt for the user's eyes: the line of the hidden results is left out (no trace that there is one). */
export const withoutHidden = text => String(text ?? '').replace(/\n?^hidden \(nobody in the story knows yet.*$/m, '');

/** The block for the narrator: all of it, the hidden too, marked as what nobody in the story knows yet. */
export function cyclePrompt(raw, today, name, yearDays) {
  const cycle = normalizeCycle(raw);
  if (!cycle.send || !(today > 0)) return '';
  // the children go to the narrator even when the journal of the cycle itself is off
  const kids = childrenPrompt(cycle.children, today, name, yearDays);
  if (!cycle.on) return kids;
  const lines = [`[Body of ${name} — facts of the story. Let them show naturally when they matter; do not recite them.]`];
  const hidden = [];
  if (cycle.pregnancy && today >= cycle.pregnancy.day) {
    if (pregnancyKnown(cycle, today)) {
      const week = weeks(cycle.pregnancy, today);
      const stage = pregnancyStage(week);
      const left = dueDay(cycle.pregnancy.day) - today;
      const seen = pregnancySeen(today - cycle.pregnancy.day);
      const told = cycle.pregnancy.knownBy;
      const who = told.length ? `${name} knows it, and so do ${told.join(', ')}; nobody else knows: the rest may notice signs and wonder, but must not speak or act as if they were sure until ${name} or one of those who know tells them` : `${name} knows it; nobody else does yet: others may notice signs and wonder, but must not speak or act as if they were sure until ${name} tells them`;
      lines.push(`pregnant, week ${week}; ${who}${stage.body ? `; ${stage.body}` : ''}${seen ? `; what others can notice now: ${seen}` : ''}${week >= 30 ? `; the birth is expected ${left > 0 ? `in about ${left} day(s)` : 'any day now'}` : ''}`);
    }
    else {
      const early = pregnancySeen(today - cycle.pregnancy.day);
      hidden.push(`pregnant: conceived ${today - cycle.pregnancy.day} day(s) ago${today >= cycle.pregnancy.due ? ', the period is late' : ''}${early ? `; faint early signs that are easy to explain otherwise: ${early}` : ''}`);
    }
  } else if (postpartumNow(cycle, today)) {
    lines.push(...postpartumLines(cycle.postpartum, today, name));
  } else {
    const number = cycleDay(cycle, today);
    lines.push(`cycle day ${number} of ${cycle.length}: ${PHASES[phaseOf(cycle, number)].en}`);
  }
  for (const item of cycle.infections.filter(entry => today >= entry.day)) {
    if (infectionKnown(item, today)) lines.push(`infection: ${INFECTIONS[item.kind].en}; the signs show`);
    else hidden.push(`infected with ${INFECTIONS[item.kind].en}, no clear signs yet`);
  }
  const signs = [...signsToday(cycle, today).map(id => SIGNS[id].en), ...(cycle.signs.custom ? [cycle.signs.custom] : [])];
  if (signs.length) lines.push(`visible signs today: ${name} ${signs.join(', ')}. These are small everyday things, not an event (a high fever excepted): one passing detail at most, and many replies need none. A close and attentive character may notice once and answer briefly and practically, without alarm or pity; what has already been noticed is not brought up again. Never make it the subject of the reply, and do not name the cause for them`);
  if (hidden.length) lines.push(`hidden (nobody in the story knows yet, ${name} included; never state or confirm it, at most a faint sign that is easy to explain otherwise): ${hidden.join('; ')}`);
  return [lines.join('\n'), kids].filter(Boolean).join('\n\n');
}
