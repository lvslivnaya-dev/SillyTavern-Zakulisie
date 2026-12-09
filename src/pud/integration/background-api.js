/**
 * Фон таверны для визуальных пресетов: какой стоит и как поставить. Родной код таверны (backgrounds.js) отдаёт имя текущего фона;
 * ставится он так же, как это делает команда таверны /bg: нажатием на плитку этого фона в её списке. Своей логики над фонами здесь нет.
 */
let loading = null;

async function backgrounds() {
  loading ??= import('../../../../../../backgrounds.js').catch(() => null);
  return loading;
}

/** Имя файла фона, который сейчас стоит (пусто, если не удалось узнать). */
export async function currentBackground() {
  try {
    const mod = await backgrounds();
    return String(mod?.background_settings?.name ?? '');
  } catch { return ''; }
}

/** Поставить фон по точному имени файла. Бросает понятную ошибку, если такого фона в списке таверны нет. */
export function applyBackground(name) {
  const file = String(name ?? '').trim();
  if (!file) return;
  const tile = [...(globalThis.document?.querySelectorAll?.('.bg_example') ?? [])].find(node => node.getAttribute('bgfile') === file);
  if (!tile) throw new Error(`фона «${file}» в списке таверны нет (его удалили или переименовали)`);
  tile.click();
}

/** Адрес картинки, которая сейчас стоит фоном (свой фон «bg_custom» главнее выбранного из списка). Пусто, если стоит не картинка. */
export function backgroundUrl(doc) {
  const view = doc.defaultView;
  for (const id of ['bg_custom', 'bg1']) {
    const node = doc.getElementById(id);
    if (!node) continue;
    const found = /url\((['"]?)(.*?)\1\)/.exec(view.getComputedStyle(node).backgroundImage ?? '');
    if (found?.[2]) return found[2];
  }
  return '';
}

/**
 * Пиксели фона, уменьшенные до небольшой картинки (для подбора цветов): { data (RGBA), name }.
 * Картинка своя, с того же адреса, поэтому холст не «грязный». Бросает понятную ошибку, если читать нечего.
 */
export async function readBackgroundPixels(doc, size = 96) {
  const url = backgroundUrl(doc);
  if (!url) throw new Error('сейчас стоит не картинка (сплошной цвет или фон не выбран)');
  const image = new doc.defaultView.Image();
  await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('картинку фона не удалось открыть')); image.src = url; });
  const scale = Math.min(1, size / Math.max(image.naturalWidth || 1, image.naturalHeight || 1));
  const canvas = doc.createElement('canvas');
  canvas.width = Math.max(1, Math.round((image.naturalWidth || 1) * scale));
  canvas.height = Math.max(1, Math.round((image.naturalHeight || 1) * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('в браузере нет холста для чтения картинки');
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  let data;
  try { data = context.getImageData(0, 0, canvas.width, canvas.height).data; } catch { throw new Error('браузер не дал прочитать пиксели картинки'); }
  return { data, name: String(await currentBackground()).replace(/\.[a-z0-9]+$/i, '') };
}
