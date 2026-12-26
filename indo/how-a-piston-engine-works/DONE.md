# DONE: Piston mobilmu berhenti 100 kali tiap detik

Status: code-ready, 36,4 detik, 10 kalimat. Belum dirender, belum ada suara.

## Render

```bash
node shared/render.mjs indo/how-a-piston-engine-works
```

## Alur

Hook: piston berhenti 100× tiap detik (3.000 RPM) → mobilnya kok mulus? → wajib berhenti tiap balik arah
→ sempat 50 km/jam di antaranya → didorong gas terbakar → setang mengubah lurus jadi putar
→ dari 4 langkah cuma 1 bertenaga → sisanya numpang roda gila → 4 piston gantian
→ payoff: piston memang berhenti terus, porosnya yang nggak pernah. Kamera, sudut engkol, dan teks akhir kembali ke frame pertama.

## Isi folder

- `scene.js`: mesin potongan melintang, mobil, roda gila, mesin 4 silinder; semua gerak dari satu sudut engkol + rumus engkol-setang asli
- `index.html`: buka di browser lewat server lokal
- `script.txt`, `script.json`: naskah, timing, caption maks 3 kata tanpa celah
- `factsheet.md`: tiap klaim + sumber + hitungan
- `caption.txt`, `meta.json`

## Sudah dicek

- `node --check scene.js` lolos; `node tools/validate.mjs indo/how-a-piston-engine-works` valid
- Durasi scene = script.json = meta.json = 36,4; isi script.txt sama dengan script.json
- Determinisme: 156 titik waktu diputar maju lalu mundur, keadaan scene identik, tanpa NaN
- Audit frame diam dari semua beat (resolusi rendah, three.js 0.160.0, SwiftShader)

## Cacat jujur

- Timing kalimat adalah perkiraan (sekitar 6 suku kata/detik), belum dicocokkan dengan suara asli. Kalau TTS lebih lambat, `script.json` dan batas beat (`TH`, `CAM`, angka waktu di `update`) di `scene.js` harus digeser bersama.
- `render.mjs --audio` menyebut kit Kokoro; setahu saya Kokoro tidak punya suara Indonesia, jadi kemungkinan perlu TTS lain.
- Belum pernah dilihat sebagai video bergerak atau pada 1080x1920 penuh; yang diaudit hanya frame diam.
- Gerak di layar jauh lebih lambat dari 3.000 RPM, dan laju slow motion-nya beda tiap beat. Tidak ada tulisan "gerak lambat".
- Penyederhanaan mesin: pipi engkol depan dihilangkan di mesin utama, bentuk nok hanya perkiraan (gerak klep dihitung terpisah), klep tegak, tanpa oli, rantai, dan injektor. Mesin 4 silinder tanpa blok, klep, dan butiran gas.
- Mesin di mobil sengaja menyembul dari kap yang terbuka supaya kelihatan; bukan ukuran asli.
- Rambu STOP pertama sengaja ditahan sampai ~0,5 detik supaya terbaca, jadi di 0,1-0,35 detik pistonnya sudah bergerak selagi rambunya masih ada.
- Teks hook dan spidometer menutupi sebagian nok dan kepala silinder.
- `shared/index.html` memuat three.js dari unpkg, jadi laptop harus online saat render.
