/**
 * Draws Йормуг on a canvas: the drawings of core/ask-creature.js melted into each other, and over them the beat of the wings and the
 * breath, made by bending the drawing (WebGL), so that he moves on every frame of the screen and not only when the drawing changes.
 * Without WebGL the drawings still melt into each other; without pictures or a canvas there is an eye 👁 to press.
 */
import { ANIMS, FRAME, SHEETS, layersAt } from '../core/ask-creature.js';

const FADE_MS = 240; // from one animation into another
const GRID = [28, 20]; // the mesh that is bent

const VERTEX = `
attribute vec2 a;
uniform vec4 cell;      // column, row, columns, rows
uniform vec4 wing;      // middle, inner, outer, bottom
uniform vec4 move;      // flap, its phase, breath, ground line
uniform vec4 gait;      // swing of the legs, its phase, the hips, the ground line
varying vec2 uv;
void main() {
  vec2 p = a;
  float side = a.x - wing.x;
  float w = smoothstep(wing.y, wing.z, abs(side)) * (1.0 - smoothstep(wing.w - 0.16, wing.w, a.y));
  float s = sin(move.y);
  p.y -= move.x * s * w * 1.5;
  p.x -= sign(side) * move.x * (1.0 - s) * 0.45 * w;
  p.y += move.x * 0.32 * sin(move.y - 1.1);
  float high = max(0.0, move.w - p.y);
  p.y -= high * move.z;
  p.x = 0.5 + (p.x - 0.5) * (1.0 - move.z * 0.45 * step(0.0001, high));
  float low = smoothstep(gait.z, gait.w, a.y) * (1.0 - step(gait.w + 0.06, a.y));
  float stride = gait.y + a.x * 24.0;
  p.x += gait.x * sin(stride) * low;
  p.y -= gait.x * 0.8 * max(0.0, cos(stride)) * low;
  uv = (cell.xy + a) / cell.zw;
  gl_Position = vec4(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0);
}`;
const FRAGMENT = `
precision mediump float;
uniform sampler2D picture;
uniform float weight;
varying vec2 uv;
void main() { gl_FragColor = texture2D(picture, uv) * weight; }`;

function glPainter(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: true });
  if (!gl) return null;
  let program; let places; let count; const textures = new Map();
  const setup = () => {
    const build = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      return shader;
    };
    program = gl.createProgram();
    gl.attachShader(program, build(gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, build(gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const points = [];
    const [across, down] = GRID;
    for (let y = 0; y < down; y += 1) {
      for (let x = 0; x < across; x += 1) {
        const l = x / across, r = (x + 1) / across, t = y / down, b = (y + 1) / down;
        points.push(l, t, r, t, l, b, l, b, r, t, r, b);
      }
    }
    count = points.length / 2;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    places = Object.fromEntries(['cell', 'wing', 'move', 'gait', 'weight'].map(name => [name, gl.getUniformLocation(program, name)]));
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE); // the weights add up to 1: two drawings melt without turning see-through
    textures.clear();
  };
  setup();
  const lost = event => event.preventDefault();
  const back = () => { try { setup(); } catch { /* stays empty until the page is loaded again */ } };
  canvas.addEventListener('webglcontextlost', lost);
  canvas.addEventListener('webglcontextrestored', back);
  const textureOf = (sheet, image) => {
    if (!textures.has(sheet)) {
      const texture = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
      for (const [name, value] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, name, value);
      textures.set(sheet, texture);
    }
    return textures.get(sheet);
  };
  return {
    draw(layers, images, motion) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform4fv(places.wing, motion.wing);
      gl.uniform4f(places.move, motion.flap, motion.flapPhase, motion.breathe, motion.ground);
      gl.uniform4f(places.gait, motion.legs, motion.legsPhase, motion.hips, motion.ground);
      for (const { sheet, frame, weight } of layers) {
        const image = images.get(sheet);
        if (!image) continue;
        const [cols, rows] = SHEETS[sheet];
        gl.bindTexture(gl.TEXTURE_2D, textureOf(sheet, image));
        gl.uniform4f(places.cell, frame % cols, Math.floor(frame / cols), cols, rows);
        gl.uniform1f(places.weight, weight);
        gl.drawArrays(gl.TRIANGLES, 0, count);
      }
    },
    destroy() {
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', back);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}

function flatPainter(canvas) {
  const g = canvas.getContext('2d');
  if (!g) return null;
  return {
    draw(layers, images) {
      g.clearRect(0, 0, canvas.width, canvas.height);
      g.globalCompositeOperation = 'lighter';
      for (const { sheet, frame, weight } of layers) {
        const image = images.get(sheet);
        if (!image) continue;
        const [cols, rows] = SHEETS[sheet];
        const w = image.width / cols, h = image.height / rows;
        g.globalAlpha = Math.min(1, weight);
        g.drawImage(image, (frame % cols) * w, Math.floor(frame / cols) * h, w, h, 0, 0, canvas.width, canvas.height);
      }
    },
    destroy() {},
  };
}

function painterFor(canvas) {
  // a page without drawing (tests) has no such classes: asking it for a context only complains
  const view = canvas.ownerDocument.defaultView;
  if (!view?.CanvasRenderingContext2D) return null;
  try { const painter = view.WebGLRenderingContext ? glPainter(canvas) : null; if (painter) return painter; } catch (error) { console.warn('[Kulisy] Йормуг draws without WebGL.', error); }
  // a canvas that gave a WebGL context gives no flat one: a new canvas takes its place
  const fresh = canvas.getContext('2d') ? canvas : canvas.cloneNode();
  if (fresh !== canvas) canvas.replaceWith(fresh);
  return flatPainter(fresh);
}

/**
 * assets — the address of the folder with the drawings. → { node, play(name), name(), done(now), tick(now), destroy() }.
 * `tick` draws the moment; the animation that was before fades away over the new one.
 */
export function createCreature({ assets, calm = () => false }) {
  const node = document.createElement('span');
  node.className = 'ku-eye-art';
  node.style.width = `${FRAME.w}px`;
  node.style.height = `${FRAME.h}px`;
  const canvas = document.createElement('canvas');
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(FRAME.w * ratio);
  canvas.height = Math.round(FRAME.h * ratio);
  node.append(canvas);

  const images = new Map();
  let painter = painterFor(canvas);
  const plain = () => { painter?.destroy(); painter = null; node.classList.add('plain'); node.textContent = '👁'; };
  if (!painter) plain();
  else {
    for (const sheet of Object.keys(SHEETS)) {
      const image = new window.Image();
      image.onload = () => images.set(sheet, image);
      // without the first drawings he is still there to be pressed
      image.onerror = () => { if (sheet === 'hover') plain(); };
      image.src = `${assets}${sheet}.webp`;
    }
  }

  let name = 'hover';
  let since = null; // set by the first tick
  let leaving = null; // { layers, from } — what was on the screen when the animation changed
  let shown = [];
  let before = null;
  const motion = { ...ANIMS.hover.motion, wing: [...ANIMS.hover.motion.wing], flapPhase: 0, breathePhase: 0, breathAmp: 0, breathe: 0, legsPhase: 0 };

  return {
    node,
    name: () => name,
    play(next, { again = false } = {}) {
      if (next === name && !again) return;
      if (shown.length) leaving = { layers: shown, from: null };
      name = next;
      since = null;
    },
    /** Has an animation that does not loop played to its end. */
    done(now) { return since !== null && layersAt(name, now - since).done; },
    tick(now) {
      since ??= now;
      const step = Math.min(0.1, before === null ? 0 : (now - before) / 1000);
      before = now;
      let { layers } = layersAt(name, now - since);
      if (leaving) {
        leaving.from ??= now;
        const k = (now - leaving.from) / FADE_MS;
        if (k >= 1) leaving = null;
        else {
          const mix = Math.max(0, k * k * (3 - 2 * k));
          layers = [...leaving.layers.map(layer => ({ ...layer, weight: layer.weight * (1 - mix) })), ...layers.map(layer => ({ ...layer, weight: layer.weight * mix }))];
        }
      }
      shown = layers.filter(layer => layer.weight > 0.01);
      // the beat and the breath change gently, so one never jumps into another
      const goal = ANIMS[name].motion;
      const ease = Math.min(1, step * 7);
      const still = calm();
      motion.flap += ((still ? 0 : goal.flap) - motion.flap) * ease;
      motion.flapHz += (goal.flapHz - motion.flapHz) * ease;
      motion.breathAmp += ((still ? 0 : goal.breathe) - motion.breathAmp) * ease;
      motion.breatheHz = goal.breatheHz;
      motion.ground = goal.ground;
      motion.legs += ((still ? 0 : goal.legs) - motion.legs) * ease;
      motion.legsHz = goal.legsHz || motion.legsHz;
      motion.hips = goal.hips;
      motion.legsPhase = (motion.legsPhase + step * motion.legsHz * Math.PI * 2) % (Math.PI * 200);
      motion.wing = motion.wing.map((value, at) => value + (goal.wing[at] - value) * ease);
      motion.flapPhase = (motion.flapPhase + step * motion.flapHz * Math.PI * 2) % (Math.PI * 200);
      motion.breathePhase = (motion.breathePhase + step * motion.breatheHz * Math.PI * 2) % (Math.PI * 200);
      motion.breathe = motion.breathAmp * Math.sin(motion.breathePhase);
      painter?.draw(shown, images, motion);
    },
    destroy() { painter?.destroy(); painter = null; node.remove(); },
  };
}
