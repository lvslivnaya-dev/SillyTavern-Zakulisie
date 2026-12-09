// A tiny driver of a headless Chrome over the DevTools protocol (no dependencies): open the demo tavern, run steps, mark places with arrows, save pictures.
// node tools/help-shots/shot.mjs <steps.mjs>   (демо-таверна на 8123: node server.js --configPath <копия config.yaml с port 8123> --dataRoot <пустая папка> --browserLaunchEnabled false)
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const here = `${tmpdir().replace(/\\/g, '/')}/zakulisie-shots/`;
const PORT = 9333;
const chrome = spawn('C:/Program Files/Google/Chrome/Application/chrome.exe', ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${here}chrome-profile`, '--window-size=1600,1000', '--hide-scrollbars', '--no-first-run', 'about:blank'], { stdio: 'ignore' });

let socket;
let id = 0;
const waiting = new Map();
const log = [];
const send = (method, params = {}) => new Promise((resolve, reject) => { id += 1; waiting.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });

try {
  let target;
  for (let i = 0; i < 100 && !target; i += 1) { await sleep(200); try { target = (await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json()).find(item => item.type === 'page'); } catch { /* not up yet */ } }
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.id) { const entry = waiting.get(message.id); waiting.delete(message.id); if (message.error) entry.reject(new Error(message.error.message)); else entry.resolve(message.result); return; }
    if (message.method === 'Runtime.exceptionThrown') log.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
  };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 1000, deviceScaleFactor: 1, mobile: false });

  const run = async code => {
    const result = await send('Runtime.evaluate', { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  const shot = async (file, clip) => {
    mkdirSync(`${here}shots`, { recursive: true });
    const data = await send('Page.captureScreenshot', { format: 'png', ...(clip ? { clip: { ...clip, scale: 1 } } : {}) });
    writeFileSync(`${here}shots/${file}.png`, Buffer.from(data.data, 'base64'));
  };
  const click = async target => {
    const point = Array.isArray(target) ? target : await run('const n = document.querySelector(' + JSON.stringify(target) + '); if (!n) return null; const r = n.getBoundingClientRect(); return r.width ? [r.x + r.width / 2, r.y + r.height / 2] : null;');
    if (!point) throw new Error('nothing to click: ' + target);
    const [x, y] = point;
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
    await sleep(1200);
  };
  const open = async url => { await send('Page.navigate', { url }); await sleep(1500); };
  const steps = await import(pathToFileURL(process.argv[2]).href);
  await steps.default({ run, shot, open, click, sleep, send, log });
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  if (log.length) console.log('page errors:', log.slice(0, 5));
  try { await send('Browser.close'); } catch { chrome.kill(); }
  process.exit();
}
