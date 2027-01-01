import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><body></body>');
globalThis.window = dom.window; globalThis.document = dom.window.document; globalThis.Node = dom.window.Node;

const { createSongsPages } = await import('../src/ui/pages/songs.js');
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

test('found by the title: the artist and the words from the base, the description from the model, then saved', async () => {
  const calls = [];
  let view;
  const pages = createSongsPages({
    headerTools: {}, snapshot: {}, setStatus() {}, act: async () => {},
    render: () => { view = pages.renderSongs(); },
    facade: { invoke: async (name, payload) => {
      calls.push([name, payload]);
      if (name === 'onSongSearch') return [{ title: 'Песня', artist: 'Группа', album: '', duration: 61, lyrics: 'раз\nдва' }];
      if (name === 'onSongDescribe') return { mood: 'Грусть.', sound: 'Гитара.' };
      return { id: 's1' };
    } },
  });
  view = pages.renderSongs();
  const press = text => [...view.querySelectorAll('button')].find(node => node.textContent.includes(text)).click();
  press('Добавить песню');
  const input = view.querySelector('[aria-label="Найти песню по названию"]');
  input.value = 'песня'; input.dispatchEvent(new dom.window.Event('input'));
  press('Найти по названию'); await tick();
  press('Песня — Группа (1:01)'); await tick();
  assert.equal(view.querySelector('[aria-label="Мелодия и звучание"]').value, 'Гитара.');
  press('Сохранить песню'); await tick();
  const saved = calls.find(([name]) => name === 'onSongAdd')[1];
  assert.deepEqual([saved.title, saved.artist, saved.lyrics, saved.mood], ['Песня', 'Группа', 'раз\nдва', 'Грусть.']);
});
