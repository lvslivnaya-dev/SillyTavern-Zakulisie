/**
 * One volume for everything Zakulisie adds to a request, in tokens. The blocks take from it in the order of importance:
 * what always goes is counted first, then each next block gets what is left, so only the last ones are ever cut.
 * Pure: no DOM, no SillyTavern.
 */
export const BUDGET_RANGE = Object.freeze([2000, 500000]);
export const BUDGET_DEFAULT = 16000;

export function normalizeBudget(value) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number) || number <= 0) return BUDGET_DEFAULT;
  return Math.max(BUDGET_RANGE[0], Math.min(BUDGET_RANGE[1], number));
}

/**
 * deps: { total, count(text) → tokens, perToken() → characters in a token }.
 * → { total, left(), room() — what is left, in characters, spend(text) → its tokens }
 */
export function createBudget({ total, count, perToken }) {
  const limit = normalizeBudget(total);
  let used = 0;
  const left = () => Math.max(0, limit - used);
  return {
    total: limit,
    left,
    room: () => Math.floor(left() * perToken()),
    spend(text) {
      const tokens = text ? count(text) : 0;
      used += tokens;
      return tokens;
    },
  };
}

/** The volume of someone who had the separate limits (in characters): their sum, so that nothing that fitted before is cut now. */
export function budgetFromOld(settings = {}) {
  const chars = [
    settings.maxPromptCharacters ?? 4000, settings.knowledgePromptCharacters ?? 2000, settings.cardsPromptCharacters ?? 12000,
    settings.scenePromptCharacters ?? 1500, settings.chronicle?.maxPromptCharacters ?? 20000, settings.songLibrary?.maxCharacters ?? 5000,
  ].reduce((sum, value) => sum + (Number(value) || 0), 0);
  const tokens = chars / 3.5 + (Number(settings.encyclopedia?.tokens) || 2500);
  return normalizeBudget(Math.ceil(tokens / 1000) * 1000);
}
