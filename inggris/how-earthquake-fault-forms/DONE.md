# DONE: how-earthquake-fault-forms

Status: code-ready. 36,0 detik, 1080 frame @30fps. Tidak ada mp4, tidak ada TTS.

## Render
```bash
node shared/render.mjs inggris/how-earthquake-fault-forms
```

## Isi folder
- scene.js: 5 set (padang berpagar yang bisa bergeser, granit di mesin tekan, peta California, kuku vs lempeng, retakan vs 747), 12 kalimat, 13 shot
- script.txt / script.json: 12 kalimat, caption maksimal 3 kata, tanpa celah
- factsheet.md: tiap kalimat + sumber + daftar penyederhanaan
- caption.txt, meta.json, index.html

## Alur
Hook: "This quake didn't make the fault. The fault made the quake." Frame 0 = pagar sedang patah.
Payoff: sesar terkunci lagi dan sudah menimbun gempa berikutnya. Frame terakhir = pagar
melengkung maksimal di posisi kamera frame 0, jadi loop-nya langsung patah lagi.

## Sudah dicek
- node --check lolos; tools/validate.mjs lolos untuk folder ini
- durasi meta = script.json = scene = 36; awal kalimat di scene.js = script.json; teks caption = script.txt
- Deterministik: 12 titik waktu dirender maju lalu mundur, hash gambar identik
- Sekitar 40 frame diam diperiksa visual (three 0.160, swiftshader, kebanyakan setengah resolusi; 1 frame di 1080x1920)

## Cacat jujur
- Belum pernah ditonton sebagai video bergerak; yang dicek hanya frame diam. render.mjs belum dijalankan.
- Timing kalimat adalah perkiraan suku kata (104 kata / 36 detik, agak cepat). Setelah TTS ada,
  cocokkan: ubah S dan DURATION di scene.js bersama script.json dan meta.json.
- Frame pertama lambat di CPU (9-60 detik di VM, kompilasi shader). Batas tunggu 60 detik di render.mjs
  bisa kena bila memakai swiftshader di mesin yang sibuk.
- Bayangan matahari dari player hanya mencakup sekitar 9 unit dari pusat, jadi objek jauh di shot 747 tanpa bayangan.
- Ujung sayap kanan 747 menyentuh tepi frame. Debu bergaya bola kartun, bukan asap halus.
- Lengkungan tanah sangat dilebihkan (ada label "bend exaggerated"). Peta California disederhanakan.
- Tiga sumber (makalah granit Lockner, ulasan retak mikro, FAQ USGS 46 mm/tahun) hanya terbaca lewat
  kutipan hasil pencarian karena situsnya menolak akses otomatis; ditandai "excerpt" di factsheet.
