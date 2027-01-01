import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSongDescription, songChoices, songDescriptionPrompt, songSearchUrl } from '../src/core/song-search.js';

test('the choices: only songs with words, one per title and artist', () => {
  const row = { trackName: 'Песня', artistName: 'Группа', albumName: 'Альбом', duration: 61.4, plainLyrics: 'раз\r\nдва' };
  const found = songChoices([row, { ...row, albumName: 'Другой' }, { trackName: 'Пустая', plainLyrics: null }, null]);
  assert.deepEqual(found, [{ title: 'Песня', artist: 'Группа', album: 'Альбом', duration: 61, lyrics: 'раз\nдва' }]);
  assert.deepEqual(songChoices({ message: 'error' }), []);
  assert.match(songSearchUrl(' a & b '), /\?q=a%20%26%20b$/);
});

test('the description: the JSON after the thoughts is taken, anything else is an error', () => {
  assert.deepEqual(parseSongDescription('Думаю {так}…\n```json\n{"mood":"Грусть.","sound":""}\n```'), { mood: 'Грусть.', sound: '' });
  assert.throws(() => parseSongDescription('не знаю'), /не по форме/);
  assert.match(songDescriptionPrompt({ title: 'Песня', artist: 'Группа' }), /Исполнитель: Группа/);
});
