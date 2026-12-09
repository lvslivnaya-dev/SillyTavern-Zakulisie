import test from 'node:test';
import assert from 'node:assert/strict';
import { SETTINGS_MENU, SETTINGS_PAGES, TOP_BAR_BUTTONS, linkGroups } from '../src/ui/pages/help-links.js';
import { NAV_TABS, WINDOWS } from '../src/ui/layout.js';
import { parseGoTarget } from '../src/core/rich-text.js';

const cards = [
  { card: { id: 'a', title: 'Карточка А' }, category: { id: 'start', title: 'С чего начать' } },
  { card: { id: 'b', title: 'Карточка Б' }, category: { id: 'scene', title: 'Сцена' } },
  { card: { id: 'c', title: 'Карточка В' }, category: { id: 'start', title: 'С чего начать' } },
];

test('the list of places follows the top bar: a button first, under it its own tabs, nothing scattered', () => {
  const groups = linkGroups(cards);
  const labels = new Map(NAV_TABS.map(([id, label]) => [id, label]));
  for (const window of WINDOWS.filter(item => !item.hidden && item.id !== 'help')) {
    const group = groups.find(item => item.label === window.title);
    assert.ok(group, `a group for the button «${window.title}»`);
    assert.deepEqual(group.options[0], { value: `window:${window.id}`, label: window.title, level: 0 }, 'the button comes first');
    const tabs = group.options.slice(1);
    if (window.tabs.length > 1) assert.deepEqual(tabs.map(option => option.value), window.tabs.map(tab => `tab:${tab}`), 'its tabs, in the order of the window');
    else assert.equal(tabs.length, 0, 'a window of one tab has nothing under it');
    assert.ok(tabs.every(option => option.level === 1 && option.label === labels.get(option.value.slice(4))));
  }
  // the buttons that open windows of their own stand among the buttons of the top bar, one line each
  for (const button of TOP_BAR_BUTTONS) {
    const group = groups.find(item => item.label === button.title);
    assert.deepEqual(group.options, [{ value: `window:${button.id}`, label: button.title, level: 0 }]);
  }
  assert.deepEqual(TOP_BAR_BUTTONS.map(button => button.title), ['Расширения', 'Библиотека персон', 'Нарраторы']);
  const order = groups.map(group => group.label);
  assert.equal(order[0], 'Настройки Закулисья', 'the settings stand first, like the button «Закулисье» at the left of the bar');
  assert.ok(order.indexOf('Расширения') < order.indexOf('Библиотека персон') && order.indexOf('Библиотека персон') < order.indexOf('Сцена') && order.indexOf('Медиа') < order.indexOf('Нарраторы'), 'then «Расширения», «Персоны», the windows of the Studio, «Нарраторы»');
  // the hidden window and the help window are not in the top-bar part
  assert.ok(!groups.some(group => group.label === 'Локации'));
  // every tab of the extension is reachable from exactly one button
  const tabValues = groups.flatMap(group => group.options.map(option => option.value)).filter(value => value.startsWith('tab:'));
  assert.equal(new Set(tabValues).size, tabValues.length, 'no tab is offered twice');
});

test('the settings window of the mask button: its buttons, the tabs inside them, the parts of «Модули»; the help cards stay by their sections', () => {
  const groups = linkGroups(cards);
  const settings = groups.find(group => group.label.startsWith('Настройки Закулисья'));
  assert.equal(settings.options[0].value, 'hub:pud');
  const titles = settings.options.filter(option => option.level === 0).slice(1).map(option => option.label);
  assert.deepEqual(titles, SETTINGS_MENU.map(item => item.title), 'the buttons in the order of the menu of the settings');
  const under = title => {
    const at = settings.options.findIndex(option => option.level === 0 && option.label === title);
    const rest = settings.options.slice(at + 1);
    return rest.slice(0, rest.findIndex(option => option.level === 0) < 0 ? rest.length : rest.findIndex(option => option.level === 0)).map(option => option.label);
  };
  assert.deepEqual(under('Диагностика и проверки'), ['История', 'Диагностика', 'Проверка ответов']);
  assert.deepEqual(under('Помощники'), ['Ассистенты', 'Кнопки пресета', 'Промпты', 'Повторы', 'Имена']);
  assert.deepEqual(under('Модули'), ['Автоматика', 'Отношения', 'Знания и сцена', 'Хроника и сжатие', 'Суфлёр', 'Энциклопедия миров'], 'the parts of the page «Модули» stand under it');
  assert.deepEqual(under('Данные'), [], 'a page of its own has nothing under it');
  // the help: a group for each section, in the order the cards came
  const help = groups.filter(group => group.label.startsWith('Справочник:'));
  assert.deepEqual(help.map(group => [group.label, group.options.map(option => option.label)]), [
    ['Справочник: С чего начать', ['Карточка А', 'Карточка В']], ['Справочник: Сцена', ['Карточка Б']],
  ]);
});

test('every place of the list is a link the text understands, and every settings page it names is known', () => {
  const values = linkGroups(cards).flatMap(group => group.options.map(option => option.value));
  for (const value of values) assert.ok(parseGoTarget(`go:${value}`), value);
  for (const value of values.filter(item => item.startsWith('hub:'))) assert.ok(SETTINGS_PAGES.has(value.slice(4)), value);
});
