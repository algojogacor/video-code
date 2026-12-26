# video-code

Kode video vertikal 9:16 (1080x1920, 30fps) yang dibuat murni dari code
(three.js). Repo ini hanya berisi KODE — tidak ada render di sini.
Render dilakukan nanti di laptop Arya, satu perintah per video.

## Struktur

- `shared/` — engine bersama: player, helpers primitif kartun, render.mjs.
- `videos/<slug>/` — satu folder per video:
  - `scene.js` — scene deterministik: `export function build(THREE, H)` ->
    `{ duration, update(t) }`. `update(tDetik)` menggambar frame persis di t.
    Tanpa Math.random tanpa seed, tanpa jam dinding.
  - `index.html` — membuka video ini di browser (player bersama).
  - `script.txt` — naskah voiceover, satu kalimat per baris.
  - `script.json` — timing kalimat + caption 2-3 kata per potongan.
  - `factsheet.md` — tiap klaim fakta + sumbernya (explainer).
  - `caption.txt` — caption upload.
  - `meta.json` — judul, format, durasi, status.
  - `DONE.md` — laporan selesai + cacat jujur.
- `topics.json` — antrean topik (mayoritas explainer: hewan, bangunan
  terkenal, tubuh manusia, mesin, bumi/antariksa; sebagian In This Town).
- `tools/` — supervisor produksi + validator.

## Render di laptop (nanti)

```bash
cd video-code
npm install            # playwright + three (lihat package.json)
node shared/render.mjs videos/<slug>            # -> videos/<slug>/<slug>.mp4 (tanpa audio)
node shared/render.mjs videos/<slug> --audio    # + TTS Kokoro bila kit tersedia, loudnorm -14 LUFS
node tools/validate.mjs                         # cek kelengkapan semua folder
```

Render memakai Playwright Chromium headless, viewport 1080x1920, memanggil
`window.__seek(t)` tiap frame 30fps, screenshot CDP, pipe ke ffmpeg libx264.
Di laptop Arya pakai profil Chrome persisten + GPU RTX (lihat catatan render
di workspace Muse); GL=swiftshader hanya fallback.

## Aturan isi

- Hook verbal+visual+teks layar <2 detik, frame pertama mid-action.
- Tiap kalimat gambar baru, beat 1,5-3 detik, pattern interrupt 3-5 detik.
- Caption terbakar 2-3 kata, putih stroke hitam, aman UI, tidak menutup wajah.
- Explainer hewan format God Did: bangun bagian demi bagian, tutup persis
  "You just built a/an X. No. God did." lalu berhenti.
- Anti-cringe: deadpan, tanpa engagement bait, tanpa ceramah moral.
- Fakta wajib bersumber di factsheet.md; klaim tanpa sumber dibuang.
