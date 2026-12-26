// Validasi kelengkapan folder video di indo/ dan inggris/.
// node tools/validate.mjs                -> semua video
// node tools/validate.mjs indo/<slug>    -> satu video
// node tools/validate.mjs <slug>         -> slug itu di bahasa mana pun
import { readdir, readFile, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const need = ['scene.js', 'index.html', 'script.txt', 'script.json', 'factsheet.md', 'caption.txt', 'meta.json', 'DONE.md'];
const only = process.argv[2];
const langs = ['indo', 'inggris'];
let dirs = [];
for (const lang of langs) {
  let entries = [];
  try { entries = await readdir(path.join(root, lang), { withFileTypes: true }); } catch { continue; }
  for (const d of entries) {
    if (!d.isDirectory()) continue;
    const rel = `${lang}/${d.name}`;
    if (!only || only === rel || only === d.name) dirs.push(rel);
  }
}
dirs.sort();
let ok = 0, bad = [];
for (const rel of dirs) {
  const dir = path.join(root, rel);
  const missing = [];
  for (const f of need) { try { await access(path.join(dir, f)); } catch { missing.push(f); } }
  let syntax = true;
  await new Promise(r => execFile(process.execPath, ['--check', path.join(dir, 'scene.js')],
    e => { syntax = !e; r(); }));
  let json = true, metaLang = true;
  try { JSON.parse(await readFile(path.join(dir, 'script.json'), 'utf8')); } catch { json = false; }
  try {
    const meta = JSON.parse(await readFile(path.join(dir, 'meta.json'), 'utf8'));
    metaLang = meta.lang === rel.split('/')[0];
  } catch { metaLang = false; }
  if (!missing.length && syntax && json && metaLang) ok++;
  else bad.push(`${rel}: kurang=[${missing}] syntax=${syntax} json=${json} metaLang=${metaLang}`);
}
console.log(`valid ${ok}/${dirs.length}`);
for (const b of bad) console.log(' ', b);
process.exit(bad.length ? 1 : 0);
