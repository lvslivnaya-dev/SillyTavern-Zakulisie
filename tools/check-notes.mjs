#!/usr/bin/env node
/**
 * Checks notes before they are loaded into «Закулисье»: what would not become a card, what has no «кратко», links to cards that are not there,
 * fields and sections the card does not have. Only problems are printed (cheap for an AI that has just written the notes).
 *
 *   node tools/check-notes.mjs <файл.md | папка> [...]              check these files / every note in these folders
 *   node tools/check-notes.mjs <файлы> --base <папка мира>          links may lead to any note in this folder (a checked file counts itself)
 *
 * Exit code: 0 — no errors (warnings may be), 1 — there are errors.
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { checkNotes } from '../src/integration/notes-check.js';

try { process.stdout.setDefaultEncoding?.('utf8'); } catch { /* the console keeps its own */ }
const args = process.argv.slice(2);
const baseAt = args.indexOf('--base');
const base = baseAt >= 0 ? args.splice(baseAt, 2)[1] : '';
const SKIP_DIRS = new Set(['.obsidian', '.git', '.trash', 'node_modules']);

function walk(path, out = []) {
  if (!existsSync(path)) { console.error(`Нет такого пути: ${path}`); process.exit(2); }
  const info = statSync(path);
  if (info.isFile()) { if (/\.(md|markdown)$/i.test(path)) out.push(path); return out; }
  for (const name of readdirSync(path)) if (!SKIP_DIRS.has(name)) walk(join(path, name), out);
  return out;
}

if (!args.length) { console.error('Использование: node tools/check-notes.mjs <файл.md | папка> [...] [--base <папка мира>]'); process.exit(2); }
const paths = args.flatMap(arg => walk(resolve(arg)));
const files = paths.map(path => ({ path, text: readFileSync(path, 'utf8') }));
const known = base ? walk(resolve(base)).map(path => path.split(/[\\/]/).pop().replace(/\.(md|markdown)$/i, '')) : [];
const { problems, cards, byType } = checkNotes(files, { known });
const errors = problems.filter(item => item.level === 'error');
for (const item of problems) console.log(`${item.level === 'error' ? 'ОШИБКА' : 'замечание'}  ${item.path}\n    ${item.text}`);
const types = Object.entries(byType).map(([type, count]) => `${type}: ${count}`).join(', ');
console.log(`\nЗаметок: ${files.length}, карточек: ${cards}${types ? ` (${types})` : ''}. Ошибок: ${errors.length}, замечаний: ${problems.length - errors.length}.`);
process.exit(errors.length ? 1 : 0);
