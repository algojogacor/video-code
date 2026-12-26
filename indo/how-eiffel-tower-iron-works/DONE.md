# DONE: how-eiffel-tower-iron-works (indo)

Hook: Menara Eiffel kalau dilelehkan cuma setebal 6 cm. Payoff: yang bikin kuat susunannya, sisanya udara. Frame terakhir menyambung ke frame pertama.

## Render

    node shared/render.mjs indo/how-eiffel-tower-iron-works

Durasi 38,4 detik, 1152 frame, 30 fps. Butuh internet: `shared/index.html` memuat three.js dari unpkg.

## Isi folder

- `scene.js`: 14 shot, semua prosedural
- `index.html`: redirect ke player bersama
- `script.txt`, `script.json`: 12 kalimat, timing, caption
- `factsheet.md`: sumber dan hitungan tiap klaim
- `caption.txt`, `meta.json`

## Sudah dicek

- `node --check` dan `tools/validate.mjs` lolos; durasi scene, script.json, dan meta sama
- Frame diam dari semua shot dilihat satu per satu; 4 di antaranya di resolusi penuh
- Tujuh titik waktu dipanggil dengan dua urutan berbeda: gambarnya identik

## Belum dicek dan cacat yang tersisa

- Video utuh belum pernah dirender, jadi kelancaran gerak baru dinilai dari frame diam.
- Render bisa lama. `shared/render.mjs` memaksa SwiftShader (CPU); di VM ini satu frame penuh sekitar 10 detik. Di laptop sebaiknya pakai jalur GPU.
- Timing kalimat masih perkiraan dari jumlah suku kata (4-7 suku kata/detik), belum dicocokkan dengan audio. Yang paling rapat kalimat 1 dan 9.
- Caption "miring," masih tampil sekitar 0,15 detik setelah gambar pindah ke segitiga.
- Label "BESI COR" dan "BESI ADUK" sempat menimpa kepala palu, tapi tetap terbaca.
- Lempeng besi yang tumbang keluar dari sisi kanan layar.
- Sisi bawah lempeng besi terlihat gelap saat baru diangkat.
- Menara dan tungkunya disederhanakan, bukan model ukur.
