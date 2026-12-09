import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { CARD_ID, startComposer } from '../src/pud/ui/composer.js';

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

test('полароид персоны и телефон-пузырёк: ставятся, откат всё возвращает', async () => {
  const { window } = new JSDOM(`<!doctype html><body><div id="send_form"><div id="nonQRFormItems">
    <div id="leftSendForm"></div><textarea id="send_textarea"></textarea></div></div></body>`, { pretendToBeVisual: true });
  const { document } = window;
  const api = { ready: async () => {}, current: () => 'me.png', imageUrl: avatar => `User Avatars/${avatar}` };
  let opened = 0;
  const undo = startComposer(document, { context: { name1: 'Судзу' }, bridge: { openWorldPersonas: () => { opened += 1; } }, api });
  document.getElementById('leftSendForm').insertAdjacentHTML('beforeend', '<div id="ku-phone-button" class="fa-solid fa-mobile-screen interactable"></div>');
  await wait(20);

  const card = document.getElementById(CARD_ID);
  assert.equal(card.hidden, false);
  assert.equal(card.querySelector('img').getAttribute('src'), 'User Avatars/me.png');
  assert.equal(card.textContent, 'Судзу');
  card.click();
  assert.equal(opened, 1, 'нажатие ведёт к персонам энциклопедии');
  const phone = document.getElementById('ku-phone-button');
  assert.equal(phone.parentElement.id, 'send_form');
  assert.equal(phone.querySelectorAll('i').length, 3);

  undo();
  assert.equal(document.getElementById(CARD_ID), null);
  assert.equal(phone.parentElement.id, 'leftSendForm');
  assert.ok(phone.classList.contains('fa-mobile-screen'));
});
