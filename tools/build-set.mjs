#!/usr/bin/env node
/**
 * Builds the set of notes for Obsidian («Закулисье-набор»): the templates of every card of the encyclopedia (made from the code, so a template
 * has exactly the sections the card has), the questionnaire of a character and of a persona, the skills and the prompt for an AI, and the
 * guide ЧИТАЙ-МЕНЯ. Sources are in set/.
 *
 *   node tools/build-set.mjs                          → assets/Закулисье-набор.md (one file, the generic set)
 *   node tools/build-set.mjs --install <папка>        → the same files laid out in a vault folder (generic paths)
 *   node tools/build-set.mjs --install <папка> --profile anya --skills <папка скиллов>
 *                                                     → a vault with her folders; skills go to the skills folder
 */
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSetFiles, serializeSet, PROFILES } from '../src/integration/vault-set.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = name => { const at = args.indexOf(name); return at >= 0 ? args[at + 1] : ''; };
const profileName = flag('--profile') || 'generic';
// a personal profile lives in tools/profile.<имя>.local.json (git does not take it): the paths of the vault, which are nobody else's business
const localFile = join(root, 'tools', `profile.${profileName}.local.json`);
const profile = PROFILES[profileName] ?? (existsSync(localFile) ? JSON.parse(readFileSync(localFile, 'utf8')) : null);
if (!profile) { console.error(`Unknown profile: ${profileName}`); process.exit(1); }

const read = path => readFileSync(join(root, 'set', path), 'utf8');
const sources = {
  guide: read('ЧИТАЙ-МЕНЯ.md'),
  character: read('templates/Анкета персонажа.md'),
  persona: read('templates/Анкета персоны.md'),
  skills: Object.fromEntries(readdirSync(join(root, 'set', 'skills')).filter(name => existsSync(join(root, 'set', 'skills', name, 'SKILL.md'))).map(name => [name, read(`skills/${name}/SKILL.md`)])),
  chatPrompt: read('Один промт для чата.md'),
  // what a skill reads beside its SKILL.md (the skeleton of a world)
  skillFiles: Object.fromEntries(readdirSync(join(root, 'set', 'skills')).filter(name => existsSync(join(root, 'set', 'skills', name, 'SKILL.md')))
    .flatMap(name => readdirSync(join(root, 'set', 'skills', name)).filter(file => file.endsWith('.md') && file !== 'SKILL.md').map(file => [`${name}/${file}`, read(`skills/${name}/${file}`)]))),
};

const files = buildSetFiles(sources, profile);
const install = flag('--install');
if (install) {
  const skillsDir = flag('--skills');
  let written = 0;
  for (const file of files) {
    let target = join(install, file.path);
    if (file.skill && profile.skillsOutside) {
      if (!skillsDir) continue;
      target = join(skillsDir, file.path.slice(`${profile.skills}/`.length));
    }
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.text, 'utf8');
    written += 1;
  }
  console.log(`Written: ${written} files`);
} else {
  const out = join(root, 'assets', 'Закулисье-набор.md');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, serializeSet(files), 'utf8');
  console.log(`Written: ${out} (${files.length} files)`);
}
