# video-code

Kode video vertikal 9:16 (1080x1920, 30fps) yang dibuat murni dari code
(three.js). Repo ini hanya berisi KODE — tidak ada render di sini.
Render dilakukan nanti di laptop Arya, satu perintah per video.

## Struktur: dua folder besar bahasa di root

Bahasa dibedakan sejak awal di root repo (keputusan Arya 26 Des 2026):

- `indo/<slug>/` — video Bahasa Indonesia: judul, hook, voiceover, caption
  layar, dan caption upload semuanya Bahasa Indonesia natural.
- `inggris/<slug>/` — video English: title, hook, voiceover, burned
  captions, dan upload caption semuanya English.
- `shared/` — engine bersama: player, helpers primitif kartun, render.mjs.
- `topics.json` — antrean topik, tiap topik punya field `lang`
  (`indo`/`inggris`) bergantian mengikuti urutan antrean, jadi produksi
  concurrent selalu campuran bahasa dan beda topik, bukan terjemahan
  duplikat. Mayoritas explainer: hewan, bangunan terkenal, tubuh manusia,
  mesin, bumi/antariksa; sebagian In This Town.
- `skills/` — skill yang wajib dibaca tiap sesi: `zach-d-films` (format
  Zack D. Films) dan `code-3d-explainer` (factsheet + bangun bagian demi
  bagian + QA). Diadaptasikan ke kontrak `scene.js`, tanpa render/TTS.
- `tools/` — supervisor produksi + validator.
- `prompts/` — prompt per sesi yang diluncurkan supervisor
  (`indo-<slug>.md` / `inggris-<slug>.md`).

Tiap video satu folder sendiri di dalam folder bahasanya:

- `scene.js` — scene deterministik: `export function build(THREE, H, {scene, camera})`
  -> `{ group, duration, update(t) }`. `update(tDetik)` menggambar frame
  persis di t. Tanpa Math.random tanpa seed, tanpa jam dinding.
- `index.html` — membuka video ini di browser (player bersama,
  `../../shared/index.html?v=<bahasa>/<slug>`).
- `script.txt` — naskah voiceover sesuai bahasa foldernya, satu kalimat
  per baris.
- `script.json` — timing kalimat + caption 2-3 kata per potongan.
- `factsheet.md` — tiap klaim fakta + sumbernya (explainer).
- `caption.txt` — caption upload sesuai bahasa foldernya.
- `meta.json` — slug, lang, path, judul, format, durasi, status.
- `DONE.md` — laporan selesai + cacat jujur.

## Render di laptop (nanti)

```bash
cd video-code
npm install            # playwright + three (lihat package.json)
node shared/render.mjs indo/<slug>              # -> indo/<slug>/<slug>.mp4
node shared/render.mjs inggris/<slug> --audio   # + TTS bila kit tersedia
node tools/validate.mjs                         # cek semua folder indo+inggris
node tools/validate.mjs indo/<slug>             # cek satu video
```

Render memakai Playwright Chromium headless, viewport 1080x1920, memanggil
`window.__seek(t)` tiap frame 30fps, screenshot CDP, pipe ke ffmpeg libx264.
Di laptop Arya pakai profil Chrome persisten + GPU RTX (lihat catatan render
di workspace Muse); GL=swiftshader hanya fallback.

## Aturan isi

- Buat yang menarik: hook spesifik berupa paradoks, angka mengejutkan, atau
  taruhan nyata, bukan judul generik. Hook langsung dibuktikan visual frame
  pertama dan dijawab payoff di akhir. Info tiap video beda-beda.
- Bahasa mengikuti folder root-nya. Indonesia natural seperti ngobrol,
  bukan terjemahan kaku; English natural. Tidak campur bahasa dalam satu
  video kecuali istilah teknis yang lazim dan langsung dijelaskan.
- Hook verbal+visual+teks layar <2 detik, frame pertama mid-action.
- Tiap kalimat gambar baru, beat 1,5-3 detik, pattern interrupt 3-5 detik.
- Caption terbakar 2-3 kata, putih stroke hitam, aman UI, tidak menutup wajah.
- Explainer hewan format God Did: bangun bagian demi bagian.
  Inggris tutup persis "You just built a/an X. No. God did."
  Indonesia tutup persis "Kamu baru saja membuat X. Bukan. Tuhan yang
  membuatnya." Lalu berhenti, tanpa khotbah.
- In This Town: Inggris "In this town, ... except me", Indonesia
  "Di kota ini, ... kecuali aku", twist akhir membalik aturan.
- Anti-cringe: deadpan, tanpa engagement bait, tanpa ceramah moral.
- Fakta wajib bersumber di factsheet.md; klaim tanpa sumber dibuang.
- Sesekali Claude mikir topik sendiri: sesi ideasi (tiap topik ke-7)
  memikirkan 5 sudut alternatif dan memilih yang paling menarik dalam
  format/bahasa yang sama, dicatat di factsheet + meta (`topic_origin`).
- Make all better — the audio, the mimic, the visuals, and everything:
  sebelum DONE, audit + minimal satu putaran refine audio (ritme, jeda,
  penekanan, cue SFX di script.json), mimic/ekspresi per beat, visual,
  caption, pacing, dan payoff. Hasil audit ditulis di DONE.md.

## Fallback penyimpanan (tanpa approval)
Keputusan Arya 26 Des 2026 22.55 WIB: kalau push GitHub tidak memungkinkan
atau butuh kartu approval, JANGAN minta Arya allow apa pun (ia tidur).
Kode tetap di VM `~/workspace/video-code` dan supervisor otomatis
mencadangkannya ke forfh `~/video-code-backup/` via
`tools/backup-forfh.sh` (ssh/rsync BatchMode, tanpa approval) tiap jumlah
video selesai berubah atau tiap 30 menit. Push GitHub hanya bila bisa
tanpa approval; bila gagal, lewati dan coba lagi di cek berikutnya.
