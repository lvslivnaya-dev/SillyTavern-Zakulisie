/**
 * «?» beside a new fetish: how to word it so the model does not soften it. The text goes to the model as typed,
 * after «likes:», «dislikes:» or «HARD NO» (core/tastes.js, tasteLines). textContent only.
 */
const HINT = [
  ['Что писать', 'Только саму вещь, действие или ситуацию. Насколько сильно и как именно, выбирается в списке «Вид»: «обожает», «без ума», «быстро возбуждается», «терпеть не может».', 'длинные ухоженные волосы'],
  ['Реакцию не прописывайте', 'С прописанной реакцией герой застрянет, а без неё модель каждый раз выбирает по характеру и сцене.'],
  ['Кто делает', 'Пишите «когда партнёр…», а не «когда за запястья». Или выберите «кто кому».', 'когда партнёр держит за запястья'],
  ['Жёсткое «нет»', 'Только то, чего не будет никогда: он остановит или уйдёт.', 'удары по лицу'],
  ['Что смягчает', '«Немного», «иногда», «может», «слегка», «не против»: модель так и сыграет, вполсилы.'],
  ['«Скрывает» и «ещё не открыл»', 'Нарочно играются тихо: скрытое видно только по случайным жестам, неоткрытое — по удивлению. Нужно открыто — выбирайте «знает о себе».'],
  ['Одна карточка — одно', 'Не складывайте несколько вещей через запятую.'],
];

function node(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text != null) element.textContent = String(text);
  return element;
}

/** ui: where «open» is kept, so a repaint does not close it. → { mark, panel } */
export function tasteHint(ui) {
  const panel = node('div', 'ku-hint');
  for (const [title, text, example] of HINT) {
    const part = node('div');
    part.append(node('b', null, title), node('div', null, text));
    if (example) part.append(node('div', 'ku-hint-example', `Например: ${example}`));
    panel.append(part);
  }
  const mark = node('button', 'ku-hint-mark', '?');
  mark.type = 'button';
  mark.title = 'Как писать фетиш';
  mark.setAttribute('aria-label', mark.title);
  const show = () => { panel.hidden = !ui.hint; mark.setAttribute('aria-expanded', String(Boolean(ui.hint))); };
  mark.addEventListener('click', () => { ui.hint = !ui.hint; show(); });
  show();
  return { mark, panel };
}
