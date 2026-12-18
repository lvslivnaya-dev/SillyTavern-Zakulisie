/**
 * Готовые пресеты чата для рассказчика (лежат в папке presets/ расширения). Каждый несёт свои регексы Закулисья
 * (телефон, кавычки, пробелы) внутри себя. Подключение и модель в них вырезаны: ставятся только промпты и настройки текста.
 * Чистая логика без DOM и таверны.
 */
export const MODEL_PRESETS = Object.freeze([
  { id: 'flash', name: 'Закулисье Флешка', file: 'zakulisie-flash.json', title: 'Флешка', model: 'Gemini Flash', regexes: 5, hint: 'Для Gemini Flash: ответ до 30 000 токенов, пять регексов Закулисья.' },
  { id: 'deepseek', name: 'Закулисье Дипсик', file: 'zakulisie-deepseek.json', title: 'Дипсик', model: 'DeepSeek', regexes: 6, hint: 'Для DeepSeek: ответ до 24 000 токенов, шесть регексов Закулисья (в том числе про обычные пробелы).' },
]);

export const presetById = id => MODEL_PRESETS.find(item => item.id === id) ?? null;

/** Имя регекса пресета → «разрешён»: таверна берёт регексы пресета только из списка разрешённых. */
export function allowPresetRegex(extensionSettings, apiId, name) {
  if (!extensionSettings || typeof extensionSettings !== 'object') return false;
  if (!extensionSettings.preset_allowed_regex || typeof extensionSettings.preset_allowed_regex !== 'object') extensionSettings.preset_allowed_regex = {};
  const list = Array.isArray(extensionSettings.preset_allowed_regex[apiId]) ? extensionSettings.preset_allowed_regex[apiId] : (extensionSettings.preset_allowed_regex[apiId] = []);
  if (list.includes(name)) return false;
  list.push(name);
  return true;
}

/** Пресет из файла: объект с промптами; иначе понятная ошибка по-русски. */
export function checkPresetFile(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.prompts) || !data.prompts.length) throw new Error('Файл пресета повреждён: в нём нет промптов.');
  return data;
}
