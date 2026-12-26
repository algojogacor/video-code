# DONE: why-cheetah-speed

**Judul:** The fastest animal on land barely touches land
**Durasi:** 37 detik (1110 frame, 30fps), 18 kalimat, 112 kata

## Render

    node shared/render.mjs inggris/why-cheetah-speed

## Isi folder

- `scene.js`: savana di atas treadmill, cheetah tanah liat dirakit sambil berlari, tutul muncul di akhir
- `index.html`: pembuka player bersama
- `script.txt`, `script.json`: naskah, timing kalimat, caption 1-3 kata
- `factsheet.md`: klaim, sumber, batas kalimat, klaim yang dibuang
- `caption.txt`, `meta.json`

## Sudah dicek

- `node --check scene.js` lolos, `script.json` valid, `tools/validate.mjs` lolos.
- Durasi scene = script.json = meta.json = 37.
- Teks script.json sama dengan script.txt; caption tidak tumpang tindih dan menutup 99% durasi.
- Deterministik: 3 waktu (1, 24.2, 33.2) digambar dalam urutan maju dan mundur, hasil piksel identik.
- Audit visual lewat still 324x576 di semua 18 shot, lalu cacat yang terlihat diperbaiki.
- Frame terakhir kembali ke pose, kamera, dan latar frame pertama (tanpa stiker hook).

## Cacat jujur

- Belum pernah dirender penuh atau di 1080x1920. Gerakan dinilai dari still, belum ditonton sebagai video.
- Timing naskah adalah perkiraan sekitar 3 kata/detik. Belum dicocokkan dengan TTS, jadi mungkin perlu digeser.
- Bar AIR / GROUND dihitung dari gait animasi (sekitar 57% udara), bukan data pengukuran.
- "Barely touches land" bersandar pada kalimat Washington State University tanpa angka persen.
- Paper kanal keseimbangan dan ekor dibaca abstraknya saja, bukan teks penuh.
- Ujung ekor sempat keluar tepi kiri frame sekitar detik 20.6.
- Pada shot x-ray, pangkal leher terlihat menembus tengkorak transparan.
- Player mengambil three.js dari unpkg, jadi laptop perlu internet saat render.
