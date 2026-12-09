/** The search by meaning of «Спросить у энциклопедии»: how close each text of the encyclopedia is to a question. */
import { cosine, embedTexts, onEmbeddingProgress } from './embeddings.js';

const STEP = 32;
const WAIT_MS = 180000; // one portion; the first one may include the download of a browser model

/**
 * → similar(query, texts, label) → Promise<number[]>. The vectors are cached by embedTexts, so only the first question about a world
 * takes long; `progress(text)` says how far it is.
 */
export function embeddingSimilarity(config, progress = () => {}, embed = embedTexts) {
  const patient = work => new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('модель эмбеддингов слишком долго не отвечает')), WAIT_MS);
    work.then(resolve, reject).finally(() => clearTimeout(timer));
  });
  return async function similar(query, texts, label = 'Считаю смысл') {
    if (!texts.length) return [];
    const stop = onEmbeddingProgress(info => { if (info.stage === 'download') progress(`Скачиваю модель смысла: ${info.percent}%`); });
    try {
      const [asked] = await patient(embed(config, [String(query).slice(-1500) || ' '], 'query'));
      const scores = [];
      for (let start = 0; start < texts.length; start += STEP) {
        progress(`${label}: ${start} из ${texts.length} (в первый раз долго, дальше из памяти)`);
        const vectors = await patient(embed(config, texts.slice(start, start + STEP), 'passage'));
        for (const vector of vectors) scores.push(cosine(asked, vector));
      }
      return scores;
    } finally { stop(); }
  };
}
