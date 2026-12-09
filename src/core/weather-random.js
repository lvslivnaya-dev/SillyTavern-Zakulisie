/**
 * The weather without a model: days made by chance (four stretches each, the temperature moving through the day and the weather
 * turning), warnings about weather that is really bad, and short «what changes» lines for the drawer. Pure: no DOM, no SillyTavern.
 */
import { WEATHER_KINDS } from './weather.js';

export const RANDOM_DAYS_MAX = 31;
const STARTS = Object.freeze(['00:00', '07:00', '13:00', '19:00']);
/** What each weather can turn into later the same day. */
const TURNS = Object.freeze({
  clear: ['cloudy', 'wind'], cloudy: ['rain', 'clear', 'fog'], rain: ['cloudy', 'storm'], storm: ['rain', 'cloudy'],
  snow: ['cloudy', 'wind'], fog: ['cloudy', 'clear'], wind: ['cloudy', 'rain', 'clear'], heat: ['storm', 'clear'],
});
const WORDS = Object.freeze({
  clear: ['ни облачка', 'солнечно', 'ясное небо'],
  cloudy: ['небо затянуто', 'серо и тихо', 'низкие тучи'],
  rain: ['моросит', 'идёт дождь', 'льёт, лужи по щиколотку'],
  storm: ['гроза с ливнем', 'гремит, льёт как из ведра'],
  snow: ['идёт снег', 'крупные хлопья', 'мелкий колючий снег'],
  fog: ['плотный туман', 'дымка, дальше десяти шагов не видно'],
  wind: ['порывистый ветер', 'ветер треплет вывески'],
  heat: ['духота', 'асфальт плавится'],
});
const SEVERE = Object.freeze({ storm: 'ураганный ветер и ливень', snow: 'метель, видимость почти нулевая', wind: 'шквалистый ветер, летит мусор', rain: 'ливень стеной, улицы топит' });
const NO_CLIMATE = Object.freeze({ min: 9, max: 19, kinds: { clear: 4, cloudy: 4, rain: 3, wind: 1, fog: 0.5, storm: 0.5 } });

function weighted(kinds, rng) {
  const entries = Object.entries(kinds);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let at = rng() * total;
  for (const [kind, weight] of entries) { at -= weight; if (at < 0) return kind; }
  return entries.at(-1)[0];
}
const oneOf = (list, rng) => list[Math.min(list.length - 1, Math.floor(rng() * list.length))];

/** A kind that agrees with the temperature and the hour (no snow in the warm, no heat in the cool, fog in the morning or at night). */
function fitting(kind, temp, index) {
  if (kind === 'snow' && temp > 2) return 'rain';
  if (kind === 'rain' && temp <= -2) return 'snow';
  if (kind === 'heat' && temp < 27) return 'clear';
  if (kind === 'fog' && index > 1) return 'cloudy';
  return kind;
}

/**
 * `months`: one climate month per day ({ min, max, kinds }, or null when nothing is known). → [{ parts }] for paintDays:
 * night, morning, day and evening, each with its own temperature; the weather turns at least once a day.
 */
export function randomDays({ months = [], rng = Math.random } = {}) {
  let yesterday = '';
  return months.slice(0, RANDOM_DAYS_MAX).map(month => {
    const info = month ?? NO_CLIMATE;
    const low = info.min;
    const span = Math.max(4, info.max - info.min);
    const shift = Math.round(rng() * 6) - 3;
    const base = [low, low + span * 0.35, low + span, low + span * 0.65].map(value => Math.round(value + shift));
    let kind = yesterday && rng() < 0.4 ? yesterday : weighted(info.kinds, rng);
    const kinds = base.map((temp, index) => {
      if (index && rng() < 0.45) kind = oneOf(TURNS[kind], rng);
      return fitting(kind, temp, index);
    });
    if (new Set(kinds).size === 1) {
      const other = TURNS[kinds[2]].map(item => fitting(item, base[2], 2)).find(item => item !== kinds[2]) ?? (kinds[2] === 'cloudy' ? 'clear' : 'cloudy');
      kinds[2] = other;
    }
    yesterday = kinds[2];
    const severe = rng() < 0.12;
    return {
      parts: STARTS.map((from, index) => {
        const now = kinds[index];
        const temp = base[index] - (now === 'rain' || now === 'storm' ? 2 : 0);
        const night = index === 0 || index === 3;
        const text = severe && SEVERE[now] ? SEVERE[now] : now === 'clear' && night ? 'ясно, темно и тихо' : oneOf(WORDS[now], rng);
        return { from, kind: now, temp: Math.max(-60, Math.min(60, temp)), text };
      }),
    };
  });
}

const ALERTS = Object.freeze([
  { id: 'hurricane', title: 'Ураганный ветер', advice: 'Оставайтесь дома и не подходите к окнам.', en: 'hurricane-force wind', enAdvice: 'stay indoors, away from windows', when: item => /ураган|тайфун|шквал/i.test(item.text) },
  { id: 'blizzard', title: 'Метель', advice: 'Лучше остаться дома: дороги заметает, видимость плохая.', en: 'blizzard', enAdvice: 'stay home, roads are snowed in and visibility is poor', when: item => item.kind === 'snow' && (/метел|метель|буран|пурга/i.test(item.text) || (item.temp != null && item.temp <= -12)) },
  { id: 'storm', title: 'Сильная гроза', advice: 'Лучше остаться дома; не стойте под деревьями и у воды.', en: 'severe thunderstorm', enAdvice: 'better stay indoors, keep away from trees and water', when: item => item.kind === 'storm' },
  { id: 'flood', title: 'Очень сильный ливень', advice: 'Не выходите без нужды: улицы может затопить.', en: 'torrential rain', enAdvice: 'do not go out without need, streets may flood', when: item => item.kind === 'rain' && /стеной|потоп|топит|наводнен/i.test(item.text) },
  { id: 'heat', title: 'Опасная жара', advice: 'Не выходите в полдень, пейте воду.', en: 'dangerous heat', enAdvice: 'avoid going out at midday, drink water', when: item => item.temp != null && (item.temp >= 35 || (item.kind === 'heat' && item.temp >= 33)) },
  { id: 'frost', title: 'Сильный мороз', advice: 'Оставайтесь в тепле; на улице легко обморозиться.', en: 'severe frost', enAdvice: 'stay warm indoors, frostbite comes quickly outside', when: item => item.temp != null && item.temp <= -20 },
]);

/**
 * Warnings for the days ahead: days = [{ when: 'today' | 'tomorrow', stretches: [{ at, kind, temp, text }] }].
 * One warning of a kind per day, from the hour it first holds.
 */
export function weatherAlerts(days = []) {
  const out = [];
  for (const { when, stretches } of days) {
    const seen = new Set();
    for (const item of stretches ?? []) {
      for (const rule of ALERTS) {
        if (seen.has(rule.id) || !rule.when({ ...item, text: item.text ?? '' })) continue;
        // a storm that is already called a hurricane is one warning, not two
        if (rule.id === 'storm' && seen.has('hurricane')) continue;
        seen.add(rule.id);
        out.push({ id: rule.id, when, at: item.at ?? '00:00', title: rule.title, advice: rule.advice, en: rule.en, enAdvice: rule.enAdvice });
      }
    }
  }
  return out;
}

const degrees = value => `${value > 0 ? '+' : ''}${value}°`;

/** «С 13:00 дождь, +12°», «Завтра холоднее на 6°»: what is going to change. */
export function weatherChanges(today = [], tomorrow = []) {
  const lines = [];
  for (let index = 1; index < today.length; index += 1) {
    const item = today[index];
    if (item.kind === today[index - 1].kind || !WEATHER_KINDS[item.kind]) continue;
    lines.push(`С ${item.at} ${WEATHER_KINDS[item.kind].label.toLowerCase()}${item.temp == null ? '' : `, ${degrees(item.temp)}`}`);
  }
  const middle = list => list.filter(item => item.at <= '13:00').at(-1) ?? list[0];
  const now = middle(today);
  const next = middle(tomorrow);
  if (now && next) {
    const diff = now.temp != null && next.temp != null ? next.temp - now.temp : 0;
    if (Math.abs(diff) >= 4) lines.push(`Завтра ${diff > 0 ? 'теплее' : 'холоднее'} на ${Math.abs(diff)}°`);
    if (next.kind !== now.kind && WEATHER_KINDS[next.kind]) lines.push(`Завтра ${WEATHER_KINDS[next.kind].label.toLowerCase()}`);
  }
  return lines;
}
