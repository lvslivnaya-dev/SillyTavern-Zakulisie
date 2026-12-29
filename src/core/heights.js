/**
 * Who is taller: the height of a character read from the text of the cards (or set by hand), the comparison of those in the scene and
 * the one line that tells the model about it, so that the taller one does not come out shorter.
 *
 * Pure: no DOM, no SillyTavern. Heights are whole centimetres.
 */

/** What may be typed by hand (a fairy and a giant fit); what is read from a text is held to a human-like range, so «hair 90 cm» is not taken. */
export const HEIGHT_LIMITS = Object.freeze({ min: 20, max: 1000, readMin: 80, readMax: 600 });

const WORD = '(?<![а-яёa-z])(?:рост(?:а|ом|у|е)?|height)(?![а-яёa-z])';
/** A line of the questionnaire that is about height: «- Рост, телосложение…: 175 см». */
const HEADING = new RegExp(`^[\\s\\-–—•*#>_]*${WORD}`, 'iu');
const ANYWHERE = new RegExp(WORD, 'iu');
/** «175 см», «1,75 м», «5'9"». */
const MEASURE = /(?<![\d.,])(?:(\d{2,3})(?:\s*[-–—]\s*\d{2,3})?\s*(?:см|cm|sm|сантиметр[а-яё]*|centimet(?:er|re)s?)(?![а-яёa-z])|([12][.,]\d{1,2})\s*(?:м|m|метр[а-яё]*|met(?:er|re)s?)(?![а-яёa-z])|([3-8])\s*(?:['′’]|ft\.?|feet|foot)\s*(1[01]|\d)(?![\d])\s*(?:["″”]|''|in\.?|inches)?)/iu;
/** «156 cm tall», «ростом 175», «рост: около 180». */
const SAID = [
  /(?<![a-z])(?:stands(?:\s+tall)?|tall)\s+at\s+(?:about\s+|around\s+)?(\d{3})\s*(?:cm|см)/iu,
  /(?<![\d.,])(\d{3})\s*-?\s*(?:см|cm|centimet(?:er|re)s?)?\s*(?:tall(?![a-z])|in height|ростом|роста)/iu,
  /(?<![а-яёa-z])(?:рост(?:а|ом)?|height)\s*(?:[:—–=-]\s*)?(?:(?:около|примерно|где-то|about|around|over|under|~|≈)\s*)?(\d{3})(?![\d])/iu,
  // cards written without the word «рост»: the paragraph simply opens with the measure («175 cm, lean and wiry…», «About 175 см, худой…»)
  /^[\s\-–—•*>_]*(?:(?:около|примерно|где-то|about|around|approximately|nearly|~|≈)\s*)?(\d{3})\s*(?:cm|см)(?![а-яёa-z])/iu,
  // «not very tall, 165 cm», «невысокий, 165 см»
  /(?<![а-яёa-z])(?:tall|short|small|petite|высок[а-яё]*|низк[а-яё]*|невысок[а-яё]*|маленьк[а-яё]*)[,:\s]+(?:(?:about|around|approximately|около|примерно)\s+)?(\d{3})\s*(?:cm|см)(?![а-яёa-z])/iu,
];

const fits = cm => (cm >= HEIGHT_LIMITS.readMin && cm <= HEIGHT_LIMITS.readMax ? cm : 0);

/** A length of something else than the whole body: «волосы до пояса, 90 см», «wings of 2 m». */
const NOT_THE_BODY = /(?:hair|braid|tail|wing|bust|waist|hips|волос|кос[аыу]|хвост|крыл|груд|тали|бёдр)[^,.;]{0,30}$/i;

function measureIn(text) {
  for (const found of text.matchAll(new RegExp(MEASURE.source, 'giu'))) {
    if (NOT_THE_BODY.test(text.slice(0, found.index))) continue;
    const [, centimetres, metres, feet, inches] = found;
    const cm = fits(centimetres ? Number(centimetres) : metres ? Math.round(Number(metres.replace(',', '.')) * 100) : Math.round((Number(feet) * 12 + Number(inches)) * 2.54));
    if (cm) return cm;
  }
  return 0;
}

function saidIn(line) {
  for (const pattern of SAID) {
    const found = pattern.exec(line);
    const cm = found ? fits(Number(found[1])) : 0;
    if (cm) return cm;
  }
  return 0;
}

/** «one hundred and fifty-six centimeters», «nearly two meters», «около двух метров»: the words the models like, turned into digits. */
const ONES = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const SPELT = new RegExp(`(?<![a-z])(one|two) hundred(?: and)?(?:[\\s-]+(?:(${TENS.join('|')})(?:[\\s-]+(${ONES.slice(0, 9).join('|')}))?|(${[...ONES].reverse().join('|')})))?(?=[\\s-]+(?:centimet|cm))`, 'giu');

function inDigits(text) {
  const word = value => (value ? value.toLowerCase() : '');
  return text
    .replace(SPELT, (all, hundreds, tens, unit, small) => String((word(hundreds) === 'two' ? 200 : 100)
      + (tens ? (TENS.indexOf(word(tens)) + 2) * 10 : 0) + (unit ? ONES.indexOf(word(unit)) + 1 : 0) + (small ? ONES.indexOf(word(small)) + 1 : 0)))
    .replace(/(?<![a-z])two and a half (?=met(?:er|re))/giu, '2.5 ').replace(/(?<![a-z])two (?=met(?:er|re))/giu, '2.0 ')
    .replace(/(?<![а-яё])двух (?=метр)/giu, '2,0 ').replace(/(?<![а-яё])два (?=метра)/giu, '2,0 ');
}

/** The height written in a text, in centimetres; 0 when no number (digits or the usual words) says it. */
export function parseHeight(text) {
  const lines = inDigits(String(text ?? '')).split(/\n+/);
  // 1) the line about height itself; 2) a plain statement «156 cm tall»; 3) a sentence that speaks of height and gives a measure
  for (const line of lines) {
    const heading = HEADING.exec(line);
    if (!heading) continue;
    const cm = measureIn(line.slice(heading[0].length)) || saidIn(line);
    if (cm) return cm;
  }
  for (const line of lines) {
    const cm = saidIn(line);
    if (cm) return cm;
  }
  for (const line of lines) {
    for (const sentence of line.split(/(?<=[.!?;])\s+/)) {
      const word = ANYWHERE.exec(sentence);
      const cm = word ? measureIn(sentence.slice(word.index)) : 0;
      if (cm) return cm;
    }
  }
  return 0;
}

/** A height typed by hand: whole centimetres, or 0 for «не задан». */
export function cleanHeight(value) {
  const cm = Math.round(Number(String(value ?? '').replace(',', '.')));
  return Number.isFinite(cm) && cm >= HEIGHT_LIMITS.min && cm <= HEIGHT_LIMITS.max ? cm : 0;
}

/** The sections of a card that tell how its owner looks (the relationships speak of other people, the biography of other years). */
const LOOKS_TITLE = /внешност|базов|публич|appearance|looks|visual|basic|public/i;

/** The text of a card where the height of its owner may be read, «Внешность» first. */
export function heightText(card) {
  const sections = (card?.sections ?? []).filter(section => !section.off && (section.kind === 'visual' || section.kind === 'basic' || (section.kind !== 'relationships' && LOOKS_TITLE.test(section.title ?? ''))));
  sections.sort((left, right) => Number(right.kind === 'visual') - Number(left.kind === 'visual'));
  return sections.map(section => section.text ?? '').filter(Boolean).join('\n');
}

/**
 * The height of one character: set by hand, else the first of the texts that says it.
 * → { cm, manual } (cm 0 = unknown).
 */
export function heightOf(manual, texts = []) {
  const own = cleanHeight(manual);
  if (own) return { cm: own, manual: true };
  for (const text of texts) {
    const cm = parseHeight(text);
    if (cm) return { cm, manual: false };
  }
  return { cm: 0, manual: false };
}

/** The tallest first; those of unknown height at the end, in their own order. */
export function rankHeights(people) {
  return [...people].sort((left, right) => (right.cm || 0) - (left.cm || 0));
}

/** The line for the model: «Ran 183 cm > Mikey 162 cm»; '' when fewer than two heights are known. */
export function heightLine(people) {
  const known = rankHeights(people.filter(person => person.cm > 0));
  if (known.length < 2) return '';
  const chain = known.map((person, index) => `${index ? (known[index - 1].cm === person.cm ? '= ' : '> ') : ''}${person.name} ${person.cm} cm`).join(' ');
  return `height (tallest first; keep these differences true: who looks up at whom, who has to bend down): ${chain}`;
}
