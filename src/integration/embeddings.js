/**
 * Text embeddings for the semantic choice of headcanons.
 *
 *  - 'local': transformers.js in the browser (model downloaded once, then cached
 *    by the browser); free, understands Russian, but heavy on weak phones;
 *  - 'api': an embeddings endpoint (OpenAI-compatible /embeddings or Gemini
 *    batchEmbedContents) called from the browser.
 *
 * Vectors are cached in memory and in IndexedDB (per browser), keyed by the
 * model and a hash of the text, so a fact is embedded once.
 */
const TRANSFORMERS_URL = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.min.js';

/**
 * Browser models (q8 files, sizes as on Hugging Face). Each one is read the way
 * its authors embed: e5 wants "query:"/"passage:" and mean pooling, bge-m3 the CLS token.
 * q4 is not offered: for these models its files are bigger than q8, not smaller.
 */
export const LOCAL_MODELS = Object.freeze({
  'Xenova/multilingual-e5-small': { label: 'multilingual-e5-small — 112 МБ, быстрая', size: 112, pooling: 'mean', query: 'query: ', passage: 'passage: ' },
  'Xenova/paraphrase-multilingual-MiniLM-L12-v2': { label: 'paraphrase-multilingual-MiniLM — 112 МБ, для коротких фраз', size: 112, pooling: 'mean' },
  'Xenova/multilingual-e5-base': { label: 'multilingual-e5-base — 265 МБ, точнее (рекомендуется)', size: 265, pooling: 'mean', query: 'query: ', passage: 'passage: ' },
  'Xenova/multilingual-e5-large': { label: 'multilingual-e5-large — 535 МБ, ещё точнее, тяжёлая', size: 535, pooling: 'mean', query: 'query: ', passage: 'passage: ' },
  'Xenova/bge-m3': { label: 'bge-m3 — 543 МБ, лучшая для русского, самая тяжёлая', size: 543, pooling: 'cls' },
});

export const DEFAULT_LOCAL_MODEL = 'Xenova/multilingual-e5-small';

const memory = new Map();
const LOCAL_BATCH = 8;
const LOCAL_TEXT_LIMIT = 1500; // the models read about 512 tokens anyway
const breathe = () => new Promise(resolve => setTimeout(resolve, 0));
const progressListeners = new Set();
const filesProgress = new Map();

/**
 * The download of a local model, for a window that wants to show it: `listener({ stage, percent, loadedMb, totalMb, file })`, stage is 'download' | 'ready'.
 * Returns the function that stops listening. The numbers come from the progress of transformers.js (one record per file, summed here).
 */
export function onEmbeddingProgress(listener) {
  progressListeners.add(listener);
  return () => progressListeners.delete(listener);
}

function reportProgress(data) {
  try {
    if (!data || !progressListeners.size) return;
    if (data.status === 'ready') { for (const listener of progressListeners) listener({ stage: 'ready', percent: 100, loadedMb: 0, totalMb: 0, file: '' }); return; }
    if (!['initiate', 'download', 'progress', 'done'].includes(data.status) || !data.file) return;
    const known = filesProgress.get(data.file) ?? { loaded: 0, total: 0 };
    if (data.status === 'done') known.loaded = known.total || known.loaded;
    if (Number.isFinite(data.total) && data.total > 0) known.total = data.total;
    if (data.status === 'progress' && Number.isFinite(data.loaded)) known.loaded = data.loaded;
    filesProgress.set(data.file, known);
    const loaded = [...filesProgress.values()].reduce((sum, item) => sum + item.loaded, 0);
    const total = [...filesProgress.values()].reduce((sum, item) => sum + item.total, 0);
    const info = { stage: 'download', percent: total ? Math.min(100, Math.round((loaded / total) * 100)) : 0, loadedMb: loaded / 1048576, totalMb: total / 1048576, file: data.file };
    for (const listener of progressListeners) listener(info);
  } catch { /* a window that cannot show it is not a reason to stop the download */ }
}

let extractor = null;
let extractorKey = '';

export function configKey(config) {
  return config.mode === 'local'
    ? `local:${LOCAL_MODELS[config.localModel] ? config.localModel : DEFAULT_LOCAL_MODEL}:q8`
    : `api:${config.format}:${config.url}:${config.model}`;
}

export function cosine(left, right) {
  let dot = 0;
  let a = 0;
  let b = 0;
  for (let index = 0; index < Math.min(left.length, right.length); index += 1) {
    dot += left[index] * right[index];
    a += left[index] * left[index];
    b += right[index] * right[index];
  }
  return a && b ? dot / Math.sqrt(a * b) : 0;
}

function hash(text) {
  let value = 2166136261;
  for (const char of String(text)) value = Math.imul(value ^ char.charCodeAt(0), 16777619);
  return (value >>> 0).toString(36);
}

/** Embed texts; kind is 'query' (the scene) or 'passage' (a headcanon). Cached. */
export async function embedTexts(config, texts, kind = 'passage') {
  const key = configKey(config);
  const result = new Array(texts.length);
  const missing = [];
  for (const [index, text] of texts.entries()) {
    const cacheKey = `${key}|${kind}|${hash(text)}`;
    const cached = memory.get(cacheKey) ?? await idbGet(cacheKey);
    if (cached) { memory.set(cacheKey, cached); result[index] = cached; }
    else missing.push({ index, text, cacheKey });
  }
  // A local model thinks on the page's own device: small batches and a breath between them keep the page answering (an API takes bigger ones).
  const step = config.mode === 'local' ? LOCAL_BATCH : 32;
  for (let start = 0; start < missing.length; start += step) {
    if (start) await breathe();
    const batch = missing.slice(start, start + step);
    const vectors = config.mode === 'local'
      ? await embedLocal(config, batch.map(item => item.text), kind)
      : await embedApi(config, batch.map(item => item.text));
    batch.forEach((item, offset) => {
      const vector = Array.from(vectors[offset] ?? []);
      if (!vector.length) throw new Error('Модель эмбеддингов вернула пустой вектор.');
      memory.set(item.cacheKey, vector);
      idbPut(item.cacheKey, vector);
      result[item.index] = vector;
    });
  }
  return result;
}

/** One local call at a time: two callers at once would stack two heavy runs on top of each other. */
let localQueue = Promise.resolve();
function embedLocal(config, texts, kind) {
  const job = localQueue.then(() => embedLocalNow(config, texts, kind));
  localQueue = job.catch(() => {});
  return job;
}

async function embedLocalNow(config, texts, kind) {
  const model = LOCAL_MODELS[config.localModel] ? config.localModel : DEFAULT_LOCAL_MODEL;
  const key = `${model}:q8`;
  if (!extractor || extractorKey !== key) {
    extractorKey = key;
    filesProgress.clear();
    extractor = (async () => {
      const { pipeline, env } = await import(TRANSFORMERS_URL);
      env.allowLocalModels = false;
      const make = () => pipeline('feature-extraction', model, { dtype: 'q8', progress_callback: reportProgress });
      // The model counts in a worker of its own (env.backends.onnx.wasm.proxy of onnxruntime-web), so the page does not freeze while it thinks.
      // If the worker cannot start here, it counts on the page itself, as before.
      try {
        if (env.backends?.onnx?.wasm) env.backends.onnx.wasm.proxy = true;
        return await make();
      } catch (error) {
        if (!env.backends?.onnx?.wasm?.proxy) throw error;
        env.backends.onnx.wasm.proxy = false;
        return make();
      }
    })();
    extractor.catch(() => { extractor = null; extractorKey = ''; });
  }
  const run = await extractor;
  const prefix = LOCAL_MODELS[model][kind] ?? '';
  const output = await run(texts.map(text => `${prefix}${String(text).slice(0, LOCAL_TEXT_LIMIT)}`), { pooling: LOCAL_MODELS[model].pooling ?? 'mean', normalize: true });
  return output.tolist();
}

async function embedApi(config, texts) {
  if (!config.url || !config.model) throw new Error('Укажите URL и модель эмбеддингов.');
  const base = String(config.url).trim().replace(/\/+$/, '');
  if (config.format === 'gemini') {
    const model = config.model.startsWith('models/') ? config.model : `models/${config.model}`;
    const data = await corsAwareJson(`${base}/${model}:batchEmbedContents?key=${encodeURIComponent(config.key ?? '')}`, {
      requests: texts.map(text => ({ model, content: { parts: [{ text }] } })),
    }, {});
    return (data.embeddings ?? []).map(item => item.values ?? []);
  }
  const data = await corsAwareJson(`${base.replace(/\/embeddings$/, '')}/embeddings`, { model: config.model, input: texts },
    config.key ? { Authorization: `Bearer ${config.key}` } : {});
  return [...(data.data ?? [])].sort((left, right) => (left.index ?? 0) - (right.index ?? 0)).map(item => item.embedding ?? []);
}

/** Direct request; if the browser blocks it (CORS), retry through SillyTavern's CORS proxy when it is enabled. */
async function corsAwareJson(url, body, headers) {
  const init = { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) };
  let response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    if (!(error instanceof TypeError)) throw error;
    try {
      response = await fetch(`/proxy/${url}`, init);
    } catch {
      throw new Error('Провайдер эмбеддингов не принимает запросы из браузера (CORS), а CORS-прокси SillyTavern выключен. Включите enableCorsProxy в config.yaml или выберите локальную модель.');
    }
    if (response.status === 404 || response.status === 403) {
      throw new Error('Провайдер эмбеддингов не принимает запросы из браузера (CORS), а CORS-прокси SillyTavern выключен. Включите enableCorsProxy в config.yaml или выберите локальную модель.');
    }
  }
  const text = await response.text().catch(() => '');
  if (!response.ok) throw new Error(`Эмбеддинги: HTTP ${response.status} ${text.slice(0, 200)}`.trim());
  try { return JSON.parse(text); } catch { throw new Error(`Эмбеддинги: ответ не JSON — ${text.slice(0, 120)}`); }
}

// IndexedDB cache; any failure (private mode, blocked storage) just means no persistent cache.
let dbPromise = null;
function db() {
  if (!globalThis.indexedDB) return Promise.resolve(null);
  dbPromise ??= new Promise(resolve => {
    try {
      const request = indexedDB.open('kulisy-embeddings', 1);
      request.onupgradeneeded = () => request.result.createObjectStore('vectors');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
  return dbPromise;
}

async function idbGet(key) {
  try {
    const database = await db();
    if (!database) return null;
    return await new Promise(resolve => {
      const request = database.transaction('vectors', 'readonly').objectStore('vectors').get(key);
      request.onsuccess = () => resolve(request.result ?? null);
      request.onerror = () => resolve(null);
    });
  } catch { return null; }
}

async function idbPut(key, value) {
  try {
    const database = await db();
    database?.transaction('vectors', 'readwrite').objectStore('vectors').put(value, key);
  } catch { /* no persistent cache */ }
}
