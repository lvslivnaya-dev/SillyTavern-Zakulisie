/**
 * Картинка Сиесты в углу окна: одна фигурка на занятие, мелкая жизнь на месте (дыхание, качается росток, идёт пар,
 * у стола шевелится перо), а смена картинки — бумажный комок: она скручивается в него, комок катится на новое место и
 * раскручивается уже в другой позе.
 * Только вид: что показывать и когда — решает ui/peek.js, а выбор картинок лежит в core/siesta-state.js.
 */
import { STATE_FRAMES, spriteSize, stageSize } from '../core/siesta-state.js';

const BASE = new URL('../../../assets/siesta-states/', import.meta.url);
const urlOf = name => new URL(`${name}.webp`, BASE).href;
let statesPromise = null;
/** Размеры картинок, ростки и точки пара: читается один раз. */
export const loadStates = () => (statesPromise ??= fetch(new URL('states.json', BASE)).then(r => r.json()).catch(() => ({})));
/** Адреса всех картинок: чтобы подгрузить заранее и не ждать при первой смене. */
export const stateUrls = manifest => Object.keys(manifest ?? {}).flatMap(name => [urlOf(name), ...(manifest[name].sprout ? [urlOf(`${name}-sprout`)] : [])]);

/** Бумажный комок: рваный кружок с гранями и складками. */
const BALL_SVG = `<svg viewBox="0 0 100 100" aria-hidden="true">
  <path d="M50 6 68 12 86 26 94 46 90 68 76 86 54 94 32 90 14 76 6 54 10 32 24 14Z" fill="#f3ead7"/>
  <path d="M50 6 68 12 58 44 38 36Z" fill="#fbf5e6"/>
  <path d="M68 12 86 26 94 46 58 44Z" fill="#eee3c8"/>
  <path d="M94 46 90 68 76 86 56 62 58 44Z" fill="#d9cba9"/>
  <path d="M76 86 54 94 32 90 44 64 56 62Z" fill="#e6d9bb"/>
  <path d="M32 90 14 76 6 54 36 52 44 64Z" fill="#cfbf9b"/>
  <path d="M6 54 10 32 24 14 38 36 36 52Z" fill="#f5edd9"/>
  <path d="M38 36 58 44 56 62 44 64 36 52Z" fill="#f9f2e0"/>
  <path d="M50 6 58 44 56 62 54 94M38 36 10 32M58 44 94 46M44 64 14 76M56 62 90 68" fill="none" stroke="#b9a982" stroke-width="1.6" stroke-linejoin="round"/>
  <path d="M50 6 68 12 86 26 94 46 90 68 76 86 54 94 32 90 14 76 6 54 10 32 24 14Z" fill="none" stroke="#a8966a" stroke-width="2.6" stroke-linejoin="round"/>
</svg>`;

const TIME = { shrink: 360, roll: 440, unfold: 460 };

/**
 * @param {Document} doc
 * @param {HTMLElement} stage рамка в углу: в ней фигурки и комок
 * @param {Record<string, any>} manifest states.json
 * @param {{ sizeK?: number, corner?: 'left' | 'right' }} opts
 */
export function createSiestaView(doc, stage, manifest, opts = {}) {
  const view = doc.defaultView;
  let sizeK = opts.sizeK ?? 1;
  let corner = opts.corner ?? 'right';
  let cur = null;
  let curName = '';
  let busy = false;
  let pending = '';
  let alive = true;
  const reduced = () => Boolean(view.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);

  const frameEntry = name => manifest[(STATE_FRAMES[name] ?? [name])[0]];
  const sizeOf = name => { const entry = frameEntry(name); return entry ? spriteSize(entry, sizeK) : { w: 0, h: 0, k: 0 }; };

  function applyStage() {
    const s = stageSize(manifest, sizeK);
    stage.style.width = `${s.w}px`;
    stage.style.height = `${s.h}px`;
    stage.dataset.corner = corner;
  }

  /** Фигурка занятия: тело (дышит), кадры, росток и пар. */
  function buildFig(name) {
    const frames = STATE_FRAMES[name] ?? [name];
    const first = manifest[frames[0]];
    const { w, h, k } = sizeOf(name);
    const fig = doc.createElement('div');
    fig.className = 'pud-peek-fig';
    fig.dataset.state = name;
    fig.style.width = `${w}px`;
    fig.style.height = `${h}px`;
    const body = doc.createElement('div');
    body.className = 'pud-peek-body';
    frames.forEach((frame, index) => {
      const img = doc.createElement('img');
      img.className = 'pud-peek-frame';
      img.src = urlOf(frame);
      img.alt = index ? '' : 'Сиеста';
      img.draggable = false;
      if (frames.length > 1) img.dataset.frame = String(index);
      body.append(img);
    });
    const sprout = first?.sprout;
    if (sprout) {
      const leaf = doc.createElement('img');
      leaf.className = 'pud-peek-sprout';
      leaf.src = urlOf(`${frames[0]}-sprout`);
      leaf.alt = '';
      leaf.draggable = false;
      Object.assign(leaf.style, {
        left: `${sprout.x * k}px`, top: `${sprout.y * k}px`, width: `${sprout.w * k}px`, height: `${sprout.h * k}px`,
        transformOrigin: `${sprout.px * k}px ${sprout.py * k}px`, animationDelay: `-${(Math.random() * 3).toFixed(2)}s`,
      });
      body.append(leaf);
    }
    for (const spot of first?.steam ?? []) {
      const steam = doc.createElement('span');
      steam.className = 'pud-peek-steam';
      steam.style.left = `${spot.x * w}px`;
      steam.style.top = `${spot.y * h}px`;
      steam.innerHTML = '<i></i><i></i><i></i>';
      body.append(steam);
    }
    fig.append(body);
    return fig;
  }

  /** Середина фигурки внутри рамки (откуда катится комок). */
  function centerOf(name) {
    const s = stageSize(manifest, sizeK);
    const { w, h } = sizeOf(name);
    return { x: corner === 'right' ? s.w - w / 2 : w / 2, y: s.h - h / 2 };
  }

  const run = (el, frames, options) => {
    if (typeof el.animate !== 'function') return Promise.resolve();
    const anim = el.animate(frames, { fill: 'forwards', ...options });
    return anim.finished.catch(() => {});
  };

  /** Без анимации (первый показ, смена размера, «уменьшить движение»): просто заменить. */
  function place(name) {
    const fig = buildFig(name);
    stage.append(fig);
    cur?.remove();
    cur = fig;
    curName = name;
  }

  async function swap(name) {
    if (!alive || !manifest[(STATE_FRAMES[name] ?? [name])[0]]) return;
    if (!cur || reduced() || typeof stage.animate !== 'function') { place(name); return; }
    busy = true;
    const from = cur;
    const fromName = curName;
    const to = buildFig(name);
    to.style.opacity = '0';
    stage.append(to);
    cur = to;
    curName = name;
    const a = centerOf(fromName);
    const b = centerOf(name);
    const size = Math.round(Math.min(84, Math.max(52, sizeOf(fromName).h * 0.26)));
    const ball = doc.createElement('div');
    ball.className = 'pud-peek-ball';
    ball.style.width = `${size}px`;
    ball.style.height = `${size}px`;
    ball.style.left = `${a.x - size / 2}px`;
    ball.style.top = `${a.y - size / 2}px`;
    ball.style.opacity = '0';
    ball.innerHTML = BALL_SVG;
    stage.append(ball);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const spin = Math.random() < 0.5 ? 1 : -1;
    const hop = Math.min(110, 46 + Math.abs(dx) * 0.25 + Math.abs(dy) * 0.2);
    try {
      // 1) она скручивается: уменьшается, вертится и превращается в комок
      const shrink = run(from, [
        { transform: 'scale(1) rotate(0deg)', opacity: 1, offset: 0 },
        { transform: `scale(.55) rotate(${spin * 150}deg)`, opacity: 1, offset: 0.55 },
        { transform: `scale(.12) rotate(${spin * 320}deg)`, opacity: 0, offset: 1 },
      ], { duration: TIME.shrink, easing: 'cubic-bezier(.55,.05,.75,.4)' });
      const grow = run(ball, [
        { opacity: 0, transform: 'translate(0,0) scale(.2) rotate(0deg)' },
        { opacity: 1, transform: `translate(0,0) scale(1) rotate(${spin * 200}deg)` },
      ], { duration: TIME.shrink, easing: 'ease-out' });
      await Promise.all([shrink, grow]);
      from.remove();
      // 2) комок катится к новому месту, подпрыгивая
      await run(ball, [
        { transform: `translate(0,0) rotate(${spin * 200}deg) scale(1)`, offset: 0 },
        { transform: `translate(${dx * 0.3}px,${dy * 0.3 - hop}px) rotate(${spin * 460}deg) scale(1.06,.94)`, offset: 0.35 },
        { transform: `translate(${dx * 0.62}px,${dy * 0.62 - hop * 0.25}px) rotate(${spin * 720}deg) scale(.96,1.04)`, offset: 0.68 },
        { transform: `translate(${dx}px,${dy}px) rotate(${spin * 920}deg) scale(1.14,.86)`, offset: 0.88 },
        { transform: `translate(${dx}px,${dy}px) rotate(${spin * 940}deg) scale(1)`, offset: 1 },
      ], { duration: TIME.roll, easing: 'ease-in-out' });
      // 3) комок раскручивается в новую позу
      to.style.opacity = '';
      const open = run(to, [
        { opacity: 0, transform: `scale(.14) rotate(${-spin * 260}deg)`, offset: 0 },
        { opacity: 1, transform: `scale(1.07) rotate(${spin * 7}deg)`, offset: 0.7 },
        { opacity: 1, transform: 'scale(1) rotate(0deg)', offset: 1 },
      ], { duration: TIME.unfold, easing: 'cubic-bezier(.2,.8,.3,1)' });
      const away = run(ball, [
        { opacity: 1, transform: `translate(${dx}px,${dy}px) rotate(${spin * 940}deg) scale(1)` },
        { opacity: 0, transform: `translate(${dx}px,${dy}px) rotate(${spin * 1080}deg) scale(1.6)` },
      ], { duration: TIME.unfold * 0.55, easing: 'ease-out' });
      await Promise.all([open, away]);
      to.getAnimations?.().forEach(anim => anim.cancel());
    } finally {
      ball.remove();
      from.remove();
      to.style.opacity = '';
      busy = false;
    }
  }

  async function show(name) {
    if (!alive || !name || name === curName && !pending) return;
    if (busy) { pending = name; return; }
    pending = '';
    await swap(name);
    if (pending && pending !== curName) { const next = pending; pending = ''; await show(next); }
    else pending = '';
  }

  /** Ткнули: подпрыгивает и пускает сердечко. */
  function poke() {
    if (!cur || busy || typeof cur.animate !== 'function' || reduced()) return;
    cur.animate([
      { transform: 'scale(1,1)' }, { transform: 'scale(1.05,.93)' }, { transform: 'scale(.97,1.05) translateY(-4px)' }, { transform: 'scale(1,1)' },
    ], { duration: 460, easing: 'ease-out' });
    const { w, h } = sizeOf(curName);
    const heart = doc.createElement('span');
    heart.className = 'pud-peek-heart';
    heart.textContent = '💜';
    heart.style.left = `${corner === 'right' ? stageSize(manifest, sizeK).w - w * (0.3 + Math.random() * 0.4) : w * (0.3 + Math.random() * 0.4)}px`;
    heart.style.bottom = `${h * 0.78}px`;
    stage.append(heart);
    run(heart, [{ transform: 'translateY(0) scale(.7)', opacity: 0 }, { opacity: 1, offset: 0.25 }, { transform: 'translateY(-46px) scale(1.15)', opacity: 0 }], { duration: 1100, easing: 'ease-out' }).then(() => heart.remove());
  }

  applyStage();
  return {
    show,
    poke,
    get name() { return curName; },
    get busy() { return busy; },
    /** Размер фигурки (по умолчанию — той, что на экране): для облачка. */
    sizeOf: name => sizeOf(name || curName),
    /** Размер или угол поменялись: рамка и фигурка пересчитываются на месте. */
    relayout(next = {}) {
      sizeK = next.sizeK ?? sizeK;
      corner = next.corner ?? corner;
      applyStage();
      if (curName && !busy) place(curName);
    },
    destroy() { alive = false; cur?.remove(); stage.querySelectorAll('.pud-peek-ball, .pud-peek-heart').forEach(node => node.remove()); },
  };
}
