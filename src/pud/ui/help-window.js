/**
 * Окно «Справочник»: своё окно поверх таверны. Таскается за шапку, меняет размер за уголок, помнит место и размер,
 * закрывается только крестиком: кнопки верхней панели других окон его не трогают, справочник можно держать открытым рядом.
 * Внутри живёт та же страница Кулис, что раньше была вкладкой «Справочник» (через bridge.createPage).
 */
import { report } from '../core/guard.js';
import { createWindow } from './window.js';

/**
 * @param {Document} doc
 * @param {{ settings: any, save: () => void, bridge: any }} deps
 */
export function startHelpWindow(doc, { settings, save, bridge }) {
  if (!bridge?.createPage) return () => {};
  const win = createWindow(doc, {
    id: 'help', title: 'Справочник', icon: 'book', width: 1040, height: Math.round((doc.defaultView?.innerHeight ?? 800) * 0.82),
    store: settings.windows, save,
    // the button of the top bar shows whether the window is open
    onToggle: open => { try { bridge.onHelpToggle?.(open); } catch (error) { report('справочник: кнопка верхней панели', error); } },
  });
  win.element.classList.add('pud-helpwin');
  // A layer of its own above the Studio (which covers the page in its window mode): the help stays visible and usable beside any other window.
  const layer = doc.createElement('div');
  layer.id = 'pud-help-layer';
  doc.body.append(layer);
  layer.append(win.element);
  let page = null;
  const open = () => {
    win.open();
    try {
      if (!page) page = bridge.createPage(win.body, { tab: 'help' }, () => win.isOpen);
      else page.refresh();
    } catch (error) { report('справочник', error); }
  };
  bridge.helpWindow = {
    open,
    close: () => win.close(),
    toggle: () => { if (win.isOpen) win.close(); else open(); },
    get isOpen() { return win.isOpen; },
  };
  return () => {
    try { page?.destroy(); } catch { /* already gone */ }
    page = null;
    win.destroy();
    layer.remove();
    if (bridge) delete bridge.helpWindow;
  };
}
