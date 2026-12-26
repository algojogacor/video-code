# DONE: in-this-town-everyone-has-an-antenna-except-me (indo)

Durasi 37,8 detik, 1134 frame, 30fps, 16 kalimat, 16 adegan. Status: code-ready, belum dirender.

## Isi folder
- `scene.js`: semua adegan, karakter, kota, hujan, dan petir dari primitive
- `index.html`: buka di browser lewat player bersama
- `script.txt`, `script.json`: voiceover, timing kalimat, caption 1-3 kata
- `factsheet.md`, `caption.txt`, `meta.json`

## Render
```bash
node shared/render.mjs indo/in-this-town-everyone-has-an-antenna-except-me
```

## Sudah dicek
- `node --check scene.js` lolos, JSON valid, durasi meta = script.json = scene (37,8).
- Three.js 0.160.0: 1134 frame dijalankan tanpa error dan tanpa NaN.
- Determinisme: transform, warna, cahaya, dan kamera 1134 frame dibandingkan urut lawan acak, 0 beda.
- Caption ada di setiap frame.
- Audit visual lewat still 540x960 dari semua 16 adegan, lalu yang jelek diperbaiki.

## Cacat jujur
- Belum pernah ditonton sebagai video bergerak. Yang diaudit hanya still, jadi ritme gerak perlu dilihat sekali di laptop.
- `render.mjs` sendiri tidak dijalankan. Still diambil dengan harness terpisah (resolusi setengah, tanpa antialias, shadow map lebih kecil).
- Timing kalimat adalah perkiraan dari jumlah suku kata, belum dicocokkan dengan TTS. Kalau suaranya beda, `S` di `scene.js` dan `script.json` harus diubah bersamaan; gerak di dalam tiap adegan memakai detik tetap dan mungkin perlu disetel ulang.
- Beberapa caption menutupi kaki atau badan bawah karakter (wajah tidak tertutup di still yang dicek).
- Adegan panik: narator di tengah sesekali tertutup warga yang lari di depannya.
- Adegan bakso: tangan tukang bakso tertutup mangkuk, jadi mangkuk agak terlihat melayang.
- Player memuat three.js dari unpkg, jadi laptop harus online saat render. Di VM ini unpkg diblokir.
