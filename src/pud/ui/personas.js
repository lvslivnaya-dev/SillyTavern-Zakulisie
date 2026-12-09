/**
 * Персоны живут в «Энциклопедии миров». Своего окна у них нет: здесь только прячется родная шторка Persona Management
 * и всё, что её открывает (меню, команды), уводится к персонам энциклопедии. Саму шторку (бэкап, позиция описания и прочее,
 * что есть только у таверны) можно открыть нарочно: openNative.
 */
export const NATIVE_PERSONA_DRAWER = 'persona-management-button';

/**
 * @param {Document} doc
 * @param {{ bridge?: any, shared?: any }} deps  bridge.openWorldPersonas(); bridge.personaWindow.native получает открыватель шторки
 */
export function startPersonas(doc, { bridge = null, shared = {} } = {}) {
  const native = doc.getElementById(NATIVE_PERSONA_DRAWER);
  if (!native) return () => {};
  const view = doc.defaultView;
  const undo = [];
  const icon = native.querySelector('.drawer-icon');
  // without Закулисья to lead to, the tavern's own panel stays as it was
  if (!bridge?.openWorldPersonas) return () => {};

  native.classList.add('pud-replaced');
  undo.push(() => native.classList.remove('pud-replaced'));

  // asked for on purpose: the tavern's own panel is shown until it is closed again
  let asked = false;
  const openNative = () => {
    asked = true;
    native.classList.remove('pud-replaced');
    if (!icon?.classList.contains('openIcon')) native.querySelector('.drawer-toggle')?.click();
  };
  shared.personas = { openNative };
  undo.push(() => { delete shared.personas; });
  if (bridge.personaWindow) {
    bridge.personaWindow.native = openNative;
    undo.push(() => { bridge.personaWindow.native = null; });
  }

  if (icon) {
    let wasOpen = icon.classList.contains('openIcon');
    const observer = new view.MutationObserver(() => {
      const open = icon.classList.contains('openIcon');
      if (open === wasOpen) return;
      wasOpen = open;
      if (!open) {
        if (asked) { asked = false; native.classList.add('pud-replaced'); }
        return;
      }
      if (asked) return;
      icon.classList.replace('openIcon', 'closedIcon');
      native.querySelector('.drawer-content')?.classList.replace('openDrawer', 'closedDrawer');
      wasOpen = false;
      bridge.openWorldPersonas();
    });
    observer.observe(icon, { attributes: true, attributeFilter: ['class'] });
    undo.push(() => observer.disconnect());
  }

  return () => { for (const fn of undo.reverse()) fn(); };
}
