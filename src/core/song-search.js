/**
 * «Найти по названию» (Мир → Песни): the pure part. The artist and the words come from the open lyrics base lrclib.net, so the model
 * never writes lyrics from memory; the model is only asked how the song feels and sounds.
 */
export const SONG_SEARCH = { query: 120, results: 6, lyricsForModel: 2000 };

export const songSearchUrl = query => `https://lrclib.net/api/search?q=${encodeURIComponent(String(query ?? '').trim().slice(0, SONG_SEARCH.query))}`;

/** The answer of lrclib → the choices to show: with words, one per title and artist. */
export function songChoices(rows) {
  const seen = new Set();
  const found = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const title = String(row?.trackName ?? '').trim();
    const artist = String(row?.artistName ?? '').trim();
    const lyrics = String(row?.plainLyrics ?? '').replace(/\r\n/g, '\n').trim();
    if (!title || (!lyrics && !row?.instrumental)) continue;
    const key = `${title}\n${artist}`.toLocaleLowerCase('ru-RU');
    if (seen.has(key)) continue;
    seen.add(key);
    found.push({ title, artist, album: String(row.albumName ?? '').trim(), duration: Math.round(Number(row.duration) || 0), lyrics });
    if (found.length >= SONG_SEARCH.results) break;
  }
  return found;
}

export function songDescriptionPrompt({ title, artist, lyrics } = {}) {
  return [
    'Опиши песню для рассказчика ролевой игры, который её не слышит. Отвечай по-русски.',
    `Название: ${title}`,
    artist ? `Исполнитель: ${artist}` : '',
    lyrics ? `Слова (для понимания настроения, не цитируй их):\n${String(lyrics).slice(0, SONG_SEARCH.lyricsForModel)}` : '',
    '',
    'mood — атмосфера: что это за песня по ощущению, 1–3 предложения.',
    'sound — мелодия и звучание: темп, инструменты, как нарастает, какой голос, 2–4 предложения. Если ты не знаешь, как звучит именно эта запись, оставь sound пустой строкой и не выдумывай.',
    'Ответь только JSON без пояснений: {"mood":"…","sound":"…"}',
  ].filter(line => line !== '').join('\n');
}

/** The model's answer → { mood, sound }; a thinking model may put text (and braces) before the JSON, so the last one that parses wins. */
export function parseSongDescription(raw) {
  const text = String(raw ?? '');
  const end = text.lastIndexOf('}');
  for (let start = text.lastIndexOf('{', end); start >= 0; start = start ? text.lastIndexOf('{', start - 1) : -1) {
    try {
      const data = JSON.parse(text.slice(start, end + 1));
      const mood = typeof data.mood === 'string' ? data.mood.trim() : '';
      const sound = typeof data.sound === 'string' ? data.sound.trim() : '';
      if (mood || sound) return { mood, sound };
    } catch { /* not the whole object yet */ }
  }
  throw new Error('Модель ответила не по форме: атмосферу и звучание не разобрать');
}
