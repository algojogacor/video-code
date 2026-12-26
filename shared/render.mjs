// Render satu video: node shared/render.mjs indo/<slug> [--audio]
//                    node shared/render.mjs inggris/<slug> [--audio]
// Playwright Chromium headless 1080x1920, seek(t) tiap frame 30fps,
// screenshot CDP -> pipe ffmpeg libx264. Audio opsional via kit Kokoro bila ada.
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rel = process.argv[2]?.replace(/\/$/, '');
if (!rel || !/^(indo|inggris|videos)\/[a-z0-9-]+$/.test(rel)) {
  console.error('pakai: node shared/render.mjs indo/<slug> | inggris/<slug> [--audio]'); process.exit(1);
}
const slug = rel.split('/')[1];
const wantAudio = process.argv.includes('--audio');
const out = path.join(root, rel, `${slug}.mp4`);
const FPS = 30;

const mime = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.txt': 'text/plain' };
const server = createServer(async (req, res) => {
  try {
    const p = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!p.startsWith(root)) throw 0;
    const data = await readFile(p);
    res.writeHead(200, { 'content-type': mime[path.extname(p)] || 'application/octet-stream' });
    res.end(data);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;

const browser = await chromium.launch({
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport: { width: 540, height: 960 }, deviceScaleFactor: 2 });
await page.goto(`http://127.0.0.1:${port}/shared/index.html?v=${encodeURIComponent(rel)}&render=1`);
await page.waitForFunction(() => window.__ready === true, null, { timeout: 60000 });
const duration = await page.evaluate(() => window.__duration);
const frames = Math.ceil(duration * FPS);
console.log(`${rel}: ${duration.toFixed(2)}s, ${frames} frame`);

const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium',
  '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
const cdp = await page.context().newCDPSession(page);
for (let i = 0; i < frames; i++) {
  await page.evaluate((t) => window.__seek(t), i / FPS);
  const { data } = await cdp.send('Page.captureScreenshot', { format: 'png', optimizeForSpeed: true });
  if (!ff.stdin.write(Buffer.from(data, 'base64'))) await new Promise(r => ff.stdin.once('drain', r));
  if (i % 150 === 0) console.log(`frame ${i}/${frames}`);
}
ff.stdin.end();
await new Promise((res, rej) => ff.on('close', c => c === 0 ? res() : rej(new Error('ffmpeg ' + c))));
await browser.close(); server.close();
console.log('selesai:', out, (await stat(out)).size, 'byte');
if (wantAudio) console.log('audio: pakai kit Kokoro dari script.txt lalu mux + loudnorm -14 LUFS (lihat README kit).');
