/**
 * Routes the extension's own model requests to a cheaper "auxiliary" model:
 *  - 'profile': a SillyTavern Connection Manager profile — the request goes
 *    through the SillyTavern server and the key stays in its secrets;
 *  - 'custom': an OpenAI-compatible endpoint (URL + key + model), also sent
 *    through the SillyTavern server, so browser CORS does not apply.
 * Callers keep using context.generateRaw: routedContext() swaps only that method.
 */
import { logEvent } from './diagnostics.js';

export const AUX_PURPOSES = Object.freeze({
  analysis: 'Анализ ответов и истории',
  discovery: 'Поиск персонажей',
  generation: 'Генерация факторов, целей и хедканонов',
  cardgen: 'Написание разделов карточек',
  ask: 'Сиеста (вопросы к энциклопедии)',
});

/** The purposes that may have a model of their own, and where its settings lie. */
export const OWN_MODELS = Object.freeze({ translation: 'translate', ask: 'askModel', where: 'whereModel', deepen: 'deepModel' });

/** The own model of a purpose when one is chosen (a profile or an address), else null. */
export function ownModelFor(settings, purpose) {
  const own = settings?.[OWN_MODELS[purpose]];
  return own?.mode === 'profile' || own?.mode === 'custom' ? own : null;
}

export function auxEnabledFor(settings, purpose) {
  const aux = settings?.aux ?? {};
  // a model of its own goes before the auxiliary one, whatever the auxiliary mode is
  if (ownModelFor(settings, purpose)) return true;
  if (purpose === 'translation') return false; // not chosen: the chat's own model, never the auxiliary one
  if (purpose === 'ask' && settings?.askModel?.mode === 'main') return false;
  if (purpose === 'deepen') return settings?.deepModel?.mode !== 'main' && auxEnabledFor(settings, 'cardgen'); // not chosen: as the writing of cards
  if (purpose === 'where') return false; // «Кто где»: only a model of its own, or the chat's own (main); never the shared auxiliary one
  return (aux.mode === 'profile' || aux.mode === 'custom') && aux.purposes?.[purpose] !== false;
}

/** The SillyTavern context with generateRaw routed for this purpose (or untouched when aux is off). */
export function routedContext(context, settings, purpose) {
  if (!auxEnabledFor(settings, purpose)) return context;
  return new Proxy(context, {
    get(target, property) {
      if (property === 'generateRaw') return options => routedGenerate(target, settings, options, purpose);
      return Reflect.get(target, property);
    },
  });
}

function toMessages(prompt) {
  return Array.isArray(prompt) ? prompt.map(({ role, content }) => ({ role, content: String(content ?? '') })) : [{ role: 'user', content: String(prompt ?? '') }];
}

/**
 * The rules are put at the head of the first user message instead of a message of their own. Some cheap models and proxies ignore the
 * system role: the model then does not know the task and answers the text itself (echoes the JSON, «Принял текст, что с ним сделать?»).
 * The same words in the user message work everywhere.
 */
export function foldSystem(messages) {
  const rules = messages.filter(message => message.role === 'system').map(message => message.content.trim()).filter(Boolean);
  const rest = messages.filter(message => message.role !== 'system');
  if (!rules.length) return messages;
  const head = rules.join('\n\n');
  const first = rest.findIndex(message => message.role === 'user');
  if (first < 0) return [{ role: 'user', content: head }, ...rest];
  return rest.map((message, index) => (index === first ? { ...message, content: `${head}\n\n---\n\n${message.content}` } : message));
}

async function routedGenerate(context, settings, options, purpose) {
  // the fallback to the chat's model stays as for the rest
  const own = ownModelFor(settings, purpose);
  const aux = own ? { ...settings.aux, ...own } : settings.aux;
  try {
    return await auxGenerate(context, aux, foldSystem(toMessages(options.prompt)));
  } catch (error) {
    if (!aux.fallbackToMain) throw error;
    logEvent('warn', `Вспомогательный API не ответил (${AUX_PURPOSES[purpose] ?? (purpose === 'deepen' ? 'Углубить характер' : purpose)}) — запрос ушёл в основной API`, error);
    return context.generateRaw(options);
  }
}

export async function auxGenerate(context, aux, messages) {
  const maxTokens = Math.max(256, Math.min(32000, Number(aux.maxTokens) || 4096));
  if (aux.mode === 'profile') {
    const service = context.ConnectionManagerRequestService;
    if (!service) throw new Error('В этой версии SillyTavern нет профилей подключений.');
    if (!aux.profileId) throw new Error('Выберите профиль подключения для вспомогательного API.');
    const result = await sendByProfile(service, aux.profileId, messages, maxTokens);
    const content = typeof result === 'string' ? result : result?.content;
    if (typeof content !== 'string' || !content.trim()) throw new Error('Профиль подключения вернул пустой ответ: возможно, все токены ушли на размышления модели. Поднимите лимит ответа или выберите модель без размышлений.');
    return content;
  }
  if (!aux.url || !aux.model) throw new Error('Укажите URL и модель вспомогательного API.');
  // Sent through SillyTavern's own "Custom (OpenAI-compatible)" backend: the request
  // leaves from the server, so browser CORS never applies. The key travels as a header
  // of this request only and is not written to SillyTavern's secrets.
  const send = async quiet => {
    const data = await serverRequest(context, '/api/backends/chat-completions/generate', {
      ...customSource(aux),
      model: aux.model,
      messages,
      max_tokens: maxTokens,
      temperature: 0.3,
      stream: false,
      // Merged by SillyTavern into the request to the provider.
      ...(quiet ? { custom_include_body: JSON.stringify({ reasoning: { enabled: false } }) } : {}),
    });
    if (data?.error) throw new Error(`Вспомогательный API: ${data.error.message ?? 'ошибка провайдера'}`);
    return data;
  };
  const quiet = aux.noThinking !== false && isOpenRouter(aux.url);
  let data;
  try { data = await send(quiet); }
  catch (error) {
    // Some models refuse to answer without thinking: they say so, and are asked the usual way.
    if (!quiet || !/reasoning|thinking/i.test(error.message)) throw error;
    data = await send(false);
  }
  const choice = data?.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    if (choice?.finish_reason === 'length') throw new Error('Вспомогательный API вернул ответ без текста: модель потратила все токены ответа на размышления. Выключите размышления («Настройки → Модели и API → Вспомогательный API») или выберите другую модель.');
    if (typeof content !== 'string') throw new Error('Вспомогательный API вернул ответ без текста.');
  }
  return content;
}

/** The one address where «без размышлений» is asked in a known way. */
export function isOpenRouter(url) {
  try { return /(^|\.)openrouter\.ai$/i.test(new URL(url).hostname); }
  catch { return false; }
}

/** A request through a connection profile; the provider's own words are put into the error. */
export async function sendByProfile(service, profileId, messages, maxTokens) {
  try { return await service.sendRequest(profileId, messages, maxTokens); }
  catch (error) {
    const reason = error?.cause?.message;
    if (!reason) throw error;
    throw new Error(`Профиль подключения не ответил: ${reason}`, { cause: error });
  }
}

/** Model IDs of an OpenAI-compatible endpoint, listed through the SillyTavern server. */
export async function fetchAuxModels(context, url, key) {
  if (!url) throw new Error('Сначала укажите URL.');
  const data = await serverRequest(context, '/api/backends/chat-completions/status', customSource({ url, key }));
  if (data?.error) throw new Error(data.message || 'Провайдер не отдал список моделей. Проверьте URL и ключ.');
  const list = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  return [...new Set(list.map(item => String(item?.id ?? item ?? '')).filter(Boolean))].sort();
}

function customSource(aux) {
  return {
    chat_completion_source: 'custom',
    custom_url: baseUrl(aux.url),
    // YAML is a superset of JSON; SillyTavern merges these headers over its own Authorization.
    ...(aux.key ? { custom_include_headers: JSON.stringify({ Authorization: `Bearer ${aux.key}` }) } : {}),
  };
}

async function serverRequest(context, path, body) {
  let response;
  try {
    response = await fetch(path, { method: 'POST', headers: context.getRequestHeaders(), body: JSON.stringify(body) });
  } catch (error) {
    throw new Error(`Нет связи с сервером SillyTavern: ${error?.message ?? error}`);
  }
  const text = await safeText(response);
  if (!response.ok) throw new Error(`Вспомогательный API: HTTP ${response.status} ${text.slice(0, 200)}`.trim());
  try { return JSON.parse(text); }
  catch { throw new Error(`Вспомогательный API вернул не JSON: ${text.slice(0, 120)}`); }
}

/** Connection Manager profiles usable for requests, as [{ id, name }]. */
export function listAuxProfiles(context) {
  try {
    return (context.ConnectionManagerRequestService?.getSupportedProfiles?.() ?? [])
      .map(profile => ({ id: profile.id, name: profile.name || profile.id }));
  } catch {
    return [];
  }
}

function baseUrl(url) {
  return String(url).trim().replace(/\/+$/, '').replace(/\/(chat\/completions|models)$/, '');
}

async function safeText(response) {
  try { return await response.text(); } catch { return ''; }
}
