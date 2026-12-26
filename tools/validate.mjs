// Validasi kelengkapan folder video. node tools/validate.mjs [slug]
import { readdir, readFile, access } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const need = ['scene.js', 'index.html', 'script.txt', 'script.json', 'factsheet.md', 'caption.txt', 'meta.json', 'DONE.md'];
const only = process.argv[2];
const dirs = (await readdir(path.join(root, 'videos'), { withFileTypes: true }))
  .filter(d => d.isDirectory() && (!only || d.name === only)).map(d => d.name).sort();
let ok = 0, bad = [];
for (const slug of dirs) {
  const dir = path.join(root, 'videos', slug);
  const missing = [];
  for (const f of need) { try { await access(path.join(dir, f)); } catch { missing.push(f); } }
  let syntax = true;
  await new Promise(r => execFile(process.execPath, ['--check', path.join(dir, 'scene.js')],
    e => { syntax = !e; r(); }));
  let json = true;
  try { JSON.parse(await readFile(path.join(dir, 'script.json'), 'utf8')); } catch { json = false; }
  if (!missing.length && syntax && json) ok++;
  else bad.push(`${slug}: kurang=[${missing}] syntax=${syntax} json=${json}`);
}
console.log(`valid ${ok}/${dirs.length}`);
for (const b of bad) console.log(' ', b);
process.exit(bad.length ? 1 : 0);
