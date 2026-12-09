/**
 * Регексы таверны для кнопок над чатом. Читаю их из списка расширения Regex на странице, а переключаю его собственной
 * галочкой: включение, сохранение и перерисовка чата идут родной дорогой таверны.
 */
export const REGEX_CONTAINER_ID = 'regex_container';

/** Списки расширения Regex в том порядке, в каком показываю их во вкладке. */
export const REGEX_LISTS = Object.freeze([
  { scope: 'preset', title: 'Этого пресета', list: 'saved_preset_scripts', allow: 'regex_preset_toggle' },
  { scope: 'character', title: 'Этого персонажа', list: 'saved_scoped_scripts', allow: 'regex_scoped_toggle' },
  { scope: 'global', title: 'Общие', list: 'saved_regex_scripts', allow: '' },
]);

/** @returns {{ id: string, name: string, enabled: boolean, scope: string, allowed: boolean }[]} */
export function readRegexes(doc) {
  return REGEX_LISTS.flatMap(({ scope, list, allow }) => {
    // набор пресета или персонажа действует, только пока он разрешён в таверне
    const allowed = allow ? doc.getElementById(allow)?.checked !== false : true;
    return [...(doc.getElementById(list)?.children ?? [])].flatMap(item => {
      const box = item.querySelector('input.disable_regex');
      if (!item.id || !box) return [];
      const name = item.querySelector('.regex_script_name')?.textContent.trim() || item.id;
      return [{ id: item.id, name, enabled: !box.checked, scope, allowed }];
    });
  });
}

/** Переключает регекс его родной галочкой. false — если такого регекса на странице нет. */
export function toggleRegex(doc, id) {
  const item = REGEX_LISTS.flatMap(({ list }) => [...(doc.getElementById(list)?.children ?? [])]).find(element => element.id === id);
  const box = item?.querySelector('input.disable_regex');
  if (!box) return false;
  box.checked = !box.checked; // отмечено = выключен
  box.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
  return true;
}
