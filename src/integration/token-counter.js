/**
 * How many tokens a text takes for the model chosen in the tavern.
 *
 * The tavern's tokenizer answers only through its server, so it is asked in the background: count() answers at once
 * (the exact number if this text was already measured, else an estimate) and `onUpdate` is called once the real numbers
 * have arrived. The estimate learns too: after the first measured texts it uses the symbols per token of this model.
 *
 * deps: { tokenizer() → async (text) => number, or null when the tavern has none; model() → which tokenizer answers
 *         (numbers of different models are not mixed); onUpdate() }
 */
export const DEFAULT_PER_TOKEN = 3.5;
const LEARN_FROM = 400; // shorter texts say too little about the symbols per token
// one plan of a big encyclopedia counts about a thousand texts: a smaller memory forgot them and measured all of them again each time
const KEPT = 8000;

export function createTokenCounter({ tokenizer, model = () => '', onUpdate = () => {} }) {
  const exact = new Map();
  const asked = new Set();
  const learnt = new Map(); // model → { chars, tokens }
  let waiting = 0;
  let fresh = false;
  let quiet = false;

  const which = () => { try { return String(model() ?? ''); } catch { return ''; } };
  const perToken = (name = which()) => {
    const seen = learnt.get(name);
    return seen?.tokens ? seen.chars / seen.tokens : DEFAULT_PER_TOKEN;
  };
  const estimate = text => Math.ceil(String(text ?? '').length / perToken());

  function settle() {
    waiting -= 1;
    if (waiting || !fresh) return;
    fresh = false;
    // what is counted while the numbers are being shown is not asked again from there: no endless rounds
    quiet = true;
    try { onUpdate(); } catch (error) { console.warn('[Zakulisie] The new token numbers could not be shown.', error); }
    finally { quiet = false; }
  }

  function measure(name, text, key) {
    let ask = null;
    try { ask = tokenizer(); } catch { ask = null; }
    if (!ask) return;
    asked.add(key);
    waiting += 1;
    Promise.resolve()
      .then(() => ask(text))
      .then(result => {
        const tokens = Number(result);
        if (!Number.isFinite(tokens) || tokens <= 0) return;
        exact.set(key, Math.round(tokens));
        if (exact.size > KEPT) exact.delete(exact.keys().next().value);
        if (text.length >= LEARN_FROM) {
          const seen = learnt.get(name) ?? { chars: 0, tokens: 0 };
          learnt.set(name, { chars: seen.chars + text.length, tokens: seen.tokens + tokens });
        }
        fresh = true;
      })
      .catch(error => console.warn('[Zakulisie] The tokenizer of the tavern did not answer.', error))
      .finally(() => { asked.delete(key); settle(); });
  }

  function count(value) {
    const text = String(value ?? '');
    if (!text) return 0;
    const name = which();
    const key = `${name}\n${text}`;
    const known = exact.get(key);
    if (known !== undefined) return known;
    if (!quiet && !asked.has(key)) measure(name, text, key);
    return estimate(text);
  }

  return { count, estimate, perToken };
}
