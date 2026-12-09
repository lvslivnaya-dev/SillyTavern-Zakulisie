/**
 * Names across alphabets: «Дмитрий» and «Dmitry» are one name. Transliteration both ways, canonical keys, and whether two names designate the same one.
 * Pure: no DOM, no SillyTavern.
 */
const TRANSLIT_RU_TO_EN = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm',
  н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch',
  ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

// Greedy digraph-first mapping; longer sequences must come first.
const TRANSLIT_EN_TO_RU = [
  ['sch', 'щ'], ['dzh', 'дж'], ['sh', 'ш'], ['ch', 'ч'], ['zh', 'ж'], ['ts', 'ц'], ['kh', 'х'],
  ['th', 'т'], ['ph', 'ф'], ['ya', 'я'], ['yo', 'ё'], ['yu', 'ю'], ['ja', 'я'], ['ju', 'ю'], ['jo', 'ё'],
  ['a', 'а'], ['b', 'б'], ['c', 'к'], ['d', 'д'], ['e', 'е'], ['f', 'ф'], ['g', 'г'], ['h', 'х'],
  ['i', 'и'], ['j', 'дж'], ['k', 'к'], ['l', 'л'], ['m', 'м'], ['n', 'н'], ['o', 'о'], ['p', 'п'],
  ['q', 'к'], ['r', 'р'], ['s', 'с'], ['t', 'т'], ['u', 'у'], ['v', 'в'], ['w', 'в'], ['x', 'кс'],
  ['y', 'й'], ['z', 'з'],
];

function normalize(value) { return String(value ?? '').normalize('NFKC').toLocaleLowerCase('ru-RU').replace(/ё/g, 'е').trim(); }

/** Latin form of a Cyrillic name: Леон -> leon. */
export function transliterate(value) {
  const normalized = String(value ?? '').toLocaleLowerCase('ru-RU');
  let result = '';
  for (const char of normalized) result += TRANSLIT_RU_TO_EN[char] ?? char;
  return result.replace(/[^a-z0-9]/g, '');
}

// Ambiguous Latin letter readings: each letter may map to several Russian
// letters depending on the original spelling, so every Cyrillic variant is generated.
const AMBIGUOUS_EN = {
  c: ['к', 'с'],
  j: ['дж', 'й'],
  w: ['в'],
  x: ['кс', 'к'],
  y: ['й', 'и'],
};

/** All Cyrillic back-forms of a Latin string, including ambiguous readings. */
export function backTransliterateAll(value) {
  const source = String(value ?? '').toLocaleLowerCase('ru-RU');
  let results = [''];
  let index = 0;
  while (index < source.length) {
    // TRANSLIT_EN_TO_RU is ordered longest-first, so the first match wins and
    // its own length drives the advance.
    const expansions = [];
    for (const [sequence, replacement] of TRANSLIT_EN_TO_RU) {
      if (source.startsWith(sequence, index)) {
        for (const variant of AMBIGUOUS_EN[sequence] ?? [replacement]) {
          expansions.push({ variant, length: sequence.length });
        }
        break;
      }
    }
    if (!expansions.length) {
      const char = source[index];
      expansions.push({ variant: /[а-я0-9]/.test(char) ? char : '', length: 1 });
    }
    const next = [];
    for (const prefix of results) {
      for (const { variant } of expansions) next.push(prefix + variant);
    }
    results = next.slice(0, 64);
    index += expansions[0].length;
  }
  return [...new Set(results.map(result => result.replace(/[^а-я0-9]/g, '')).filter(Boolean))];
}

/**
 * Canonical key set for cross-alphabet matching. Includes:
 * - the normalized name itself and its Latin transliteration;
 * - Cyrillic back-forms with round-trips (Blanco -> бланко -> blanko);
 * - stem keys with trimmed endings (Yuri/Yuriy, Celeste/Селеста differ only
 *   in the final letters, so the stem "selest"/"dmitr" matches both).
 */
export function canonKeys(value) {
  const normalized = normalize(value);
  if (!normalized) return new Set();
  const keys = new Set([normalized]);
  const direct = transliterate(normalized);
  if (direct) keys.add(direct);
  for (const form of backTransliterateAll(normalized)) {
    keys.add(form);
    const roundTrip = transliterate(form);
    if (roundTrip) keys.add(roundTrip);
  }
  // Stem keys: drop the variable ending (both Cyrillic and Latin forms).
  if (normalized.length >= 5) {
    const stemLength = Math.max(3, normalized.length - 2);
    const cyrillicStem = normalized.slice(0, stemLength);
    keys.add(cyrillicStem);
    const latinStem = transliterate(cyrillicStem);
    if (latinStem) keys.add(latinStem);
  }
  if (direct && direct.length >= 5) {
    const latinStem = direct.slice(0, Math.max(3, direct.length - 2));
    keys.add(latinStem);
    for (const form of backTransliterateAll(latinStem)) keys.add(form);
  }
  return keys;
}

/** Cyrillic back-form of a Latin name (first variant). */
export function backTransliterate(value) {
  return backTransliterateAll(value)[0] ?? '';
}

/**
 * Do two canonical key sets designate the same name? Exact intersection plus
 * prefix matching: "dmitri" (Dmitry stem) starts with "dmitr" (Дмитрий stem),
 * so spelling-convention differences in endings do not split one character.
 */
export function keysIntersect(setA, setB) {
  for (const a of setA) {
    if (setB.has(a)) return true;
  }
  for (const a of setA) {
    if (a.length < 3) continue;
    for (const b of setB) {
      if (b.length < 3) continue;
      // Prefix matching tolerates single-letter ending conventions (Yuri/Yuriy,
      // selest/seleste) but must not merge longer extensions (Леон/Леонардо).
      if (Math.abs(a.length - b.length) > 1) continue;
      if (a.startsWith(b) || b.startsWith(a)) return true;
    }
  }
  return false;
}

/** Convenience wrapper: do two raw name strings match across alphabets? */
export function namesMatch(a, b) {
  return keysIntersect(canonKeys(a), canonKeys(b));
}
