/** Профили подключений таверны, пригодные для запросов к модели: [{ id, name }]. (Описание внешности по картинке живёт в src/integration/vision.js.) */
export function listProfiles(context) {
  try {
    return (context.ConnectionManagerRequestService?.getSupportedProfiles?.() ?? []).map(profile => ({ id: profile.id, name: profile.name || profile.id }));
  } catch { return []; }
}
