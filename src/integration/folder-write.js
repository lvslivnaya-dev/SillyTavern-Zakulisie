/**
 * Writing files into a folder the person picks (the browser's folder picker, Chrome and Edge), and handing a text over as a file where it
 * cannot. Nothing is overwritten: a file that is already there is left as it is and counted.
 */

export const canWriteFolder = (scope = globalThis) => typeof scope.showDirectoryPicker === 'function';

/**
 * files: [{ path: 'a/b/c.md', text }] → { folder, written, skipped: [path] }. `picker` is showDirectoryPicker (the tests give their own).
 * Every path is checked: no «..», no drive, no leading slash.
 */
export async function writeFilesToFolder(files, { picker = globalThis.showDirectoryPicker?.bind(globalThis) } = {}) {
  if (typeof picker !== 'function') throw new Error('Этот браузер не умеет записывать в папку. Скачайте файл и разложите его сами.');
  const root = await picker({ mode: 'readwrite' });
  let written = 0;
  const skipped = [];
  for (const file of files) {
    const parts = String(file.path ?? '').replace(/\\/g, '/').split('/').filter(Boolean);
    if (!parts.length || parts.includes('..') || /^[A-Za-z]:$/.test(parts[0])) { skipped.push(String(file.path)); continue; }
    const name = parts.pop();
    let dir = root;
    for (const part of parts) dir = await dir.getDirectoryHandle(part, { create: true });
    let exists = true;
    try { await dir.getFileHandle(name); } catch { exists = false; }
    if (exists) { skipped.push(file.path); continue; }
    const handle = await dir.getFileHandle(name, { create: true });
    const stream = await handle.createWritable();
    await stream.write(file.text);
    await stream.close();
    written += 1;
  }
  return { folder: root.name ?? '', written, skipped };
}

/** A text as a downloaded file (for a browser without the folder picker, and for sending one file to a friend). */
export function downloadText(doc, name, text) {
  const url = doc.defaultView.URL.createObjectURL(new doc.defaultView.Blob([text], { type: 'text/markdown;charset=utf-8' }));
  const link = doc.createElement('a');
  link.href = url;
  link.download = name;
  doc.body.append(link);
  link.click();
  link.remove();
  doc.defaultView.setTimeout(() => doc.defaultView.URL.revokeObjectURL(url), 10_000);
}
