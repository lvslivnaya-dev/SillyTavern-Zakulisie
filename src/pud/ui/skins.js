/**
 * Вкладка «Стили оформления»: готовые наборы (палитра + вид окон и чата). Нажала на стиль, и он сразу включился.
 * Стиль ставит атрибут data-pud-skin на body (форма живёт в style/pud.css) и свою палитру через вкладку палитры.
 * Для визуальных пресетов отдаёт shared.visual.skin = { get, set }.
 */
import { SKINS, normalizeSkin, skinById } from '../core/skins.js';
import { report } from '../core/guard.js';
import { paletteById } from '../core/palettes.js';

// the little picture on a card: the colours of the style's own palette, the roundness and the line of its frames
const LOOK = { poster: ['0', 'solid'], deco: ['2px', 'solid'], stitch: ['10px', 'dashed'], note: ['3px', 'solid'], cloud: ['14px', 'none'], neon: ['8px', 'solid'], film: ['0', 'solid'], frost: ['12px', 'solid'] };
const previewStyle = skin => {
  const p = paletteById(skin.palette);
  const [radius, line] = LOOK[skin.id] ?? ['8px', 'solid'];
  return `--sk-bg:${p.bg};--sk-card:${p.card};--sk-acc:${p.accent};--sk-ink:${p.ink};--sk-line:${p.line};--sk-r:${radius};--sk-bs:${line}`;
};

const escapeHtml = text => String(text ?? '').replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);

export const SKIN_ATTRIBUTE = 'data-pud-skin';

/** Ставит (или снимает) стиль на body. */
export function applySkinAttribute(doc, id) {
  const skin = normalizeSkin(id);
  if (skin) doc.body.setAttribute(SKIN_ATTRIBUTE, skin);
  else doc.body.removeAttribute(SKIN_ATTRIBUTE);
  return skin;
}

/**
 * @param {Document} doc
 * @param {{ settings: any, save: () => void, shared?: any }} deps
 */
export function startSkins(doc, { settings, save, shared = {} }) {
  settings.skin = normalizeSkin(settings.skin);
  applySkinAttribute(doc, settings.skin);
  const undo = [() => doc.body.removeAttribute(SKIN_ATTRIBUTE)];

  const choose = id => {
    settings.skin = applySkinAttribute(doc, id);
    const skin = skinById(settings.skin);
    // у стиля своя палитра: цвета и форма меняются вместе
    if (skin) {
      try { shared.visual?.palette?.set?.({ id: skin.palette }); } catch (error) { report('стиль: палитра', error); }
    }
    save();
    presetApi.redraw?.();
  };

  // For the visual presets: what is on now and how to put a style on.
  const presetApi = {
    get: () => ({ id: settings.skin }),
    set: ({ id } = {}) => choose(id),
  };
  shared.visual = { ...(shared.visual ?? {}), skin: presetApi };
  undo.push(() => { if (shared.visual?.skin === presetApi) delete shared.visual.skin; });

  const tab = shared.hub?.addTab?.('skins', 'Стили оформления', 'wand');
  if (tab) {
    undo.push(() => tab.remove());
    const card = (skin, current) => `<button type="button" class="pud-skin pud-skin-${escapeHtml(skin.id)}${skin.id === current ? ' on' : ''}" data-skin="${escapeHtml(skin.id)}" role="radio" aria-checked="${skin.id === current}" style="${escapeHtml(previewStyle(skin))}">
        <span class="pud-skin-view" aria-hidden="true"><span class="pud-skin-post"></span><span class="pud-skin-win"><i></i><i></i></span></span>
        <b>${escapeHtml(skin.title)}</b><span class="pud-skin-mood">${escapeHtml(skin.mood)}</span>
        <small>${escapeHtml(skin.hint)}</small>
      </button>`;
    const render = () => {
      tab.pane.innerHTML = `
        <h3>Стили оформления</h3>
        <p class="pud-hint">Готовый вид целиком: цвета, рамки окон Закулисья, сообщения в чате, кнопки. Нажми на стиль, и он сразу включится. Палитру и узор можно потом поправить отдельно, а стиль с палитрой и фоном сохраняется в «Визуальных пресетах».</p>
        <div class="pud-skins" role="radiogroup" aria-label="Стиль оформления">
          <button type="button" class="pud-skin${settings.skin === '' ? ' on' : ''}" data-skin="" role="radio" aria-checked="${settings.skin === ''}">
            <span class="pud-skin-view pud-skin-plain" aria-hidden="true"><span class="pud-skin-post"></span><span class="pud-skin-win"><i></i><i></i></span></span>
            <b>Пудреница</b><span class="pud-skin-mood">как было</span>
            <small>Обычный вид: круглые окна, уголки у сообщений, лапки</small>
          </button>
          ${SKINS.map(skin => card(skin, settings.skin)).join('')}
        </div>`;
    };
    presetApi.redraw = render;
    tab.pane.addEventListener('click', event => {
      const button = event.target.closest?.('[data-skin]');
      if (!button) return;
      try { choose(button.dataset.skin); } catch (error) { report('стили оформления', error); }
    });
    render();
  }
  return () => { for (const run of undo.reverse()) { try { run(); } catch (error) { report('стили оформления: откат', error); } } };
}
