# Factsheet: Piston mobilmu berhenti 100 kali tiap detik

Mesin acuan: Honda K20A, bensin 4-langkah 4 silinder segaris, langkah (stroke) 86 mm, setang 139 mm.
Geometri di `scene.js` memakai perbandingan asli itu (1 unit = 43 mm). Sumber diakses 26 Des 2026.

| # | Klaim di video | Dasar | Sumber |
|---|---|---|---|
| 1 | Piston berhenti total 100 kali tiap detik (di 3.000 RPM) | Hitungan: 3.000 / 60 = 50 putaran/dtk; kecepatan piston nol pada sudut engkol 0° dan 180°, jadi 2 × 50 = 100 | Kecepatan nol di 0° dan 180°: https://en.wikipedia.org/wiki/Mean_piston_speed |
| 2 | Piston naik turun, berhenti di ujung atas dan ujung bawah | Titik mati = posisi piston paling jauh/paling dekat dari poros engkol | https://en.wikipedia.org/wiki/Dead_centre_(engineering) |
| 3 | Di antara dua titik itu sempat ngebut 50 km/jam | Hitungan, lihat di bawah: puncak 50,9 km/jam di 3.000 RPM | Rumus: https://en.wikipedia.org/wiki/Piston_motion_equations · stroke 86 mm: https://en.wikipedia.org/wiki/Honda_K_engine · setang 139 mm: https://au.maxpeedingrods.com/product/4pcs-set-connecting-rod-rods-139mm-fit-for-honda-k20-k20a2-k20z1-k20z3-h-beam.html |
| 4 | Gas terbakar panasnya lebih dari 2.000 °C | Suhu gas terbakar Tb ~ 2.800 K (sekitar 2.500 °C) pada campuran stoikiometrik; narasi sengaja memakai angka lebih rendah | MIT 2.61, Lec. 09 "SI engine combustion": https://web.mit.edu/2.61/www/Lecture%20notes/Lec.%2009%20SI%20engine%20combustion%20I.pdf |
| 5 | Gas panas mendorong piston | Gas panas melakukan kerja pada piston di langkah tenaga, kedua klep tertutup | NASA Glenn: https://www1.grc.nasa.gov/beginners-guide-to-aeronautics/power-stroke |
| 6 | Setang piston mengubah dorongan lurus jadi putaran | Setang + engkol mengubah gerak bolak-balik jadi putaran poros | https://en.wikipedia.org/wiki/Connecting_rod |
| 7 | Dari empat langkah (isap, kompresi, tenaga, buang) cuma satu yang menghasilkan tenaga | Satu siklus 720°; hanya langkah pembakaran yang menghasilkan kerja | https://en.wikipedia.org/wiki/Four-stroke_engine |
| 8 | Tiga langkah sisanya numpang putaran roda gila | Roda gila menyimpan energi saat piston menyala lalu mengembalikannya ke piston | https://en.wikipedia.org/wiki/Flywheel |
| 9 | Empat piston gantian mendorong tiap setengah putaran, urutan 1-3-4-2 | 720° / 4 silinder = 180°; urutan umum mesin 4 segaris 1-3-4-2 | https://en.wikipedia.org/wiki/Firing_order |

## Hitungan klaim 3

v = ω · [ r·sin A + r²·sin A·cos A / √(l² − r²·sin² A) ], r = 43 mm, l = 139 mm, ω = 2π × 50 rad/dtk

- Puncak: 14,1 m/dtk = **50,9 km/jam**, pada A ≈ 74° setelah titik mati atas.
- Tidak peka terhadap panjang setang: l = 130 mm → 51,3 km/jam; l = 155 mm → 50,5 km/jam.
- Spidometer di video dihitung langsung dari rumus ini tiap frame, bukan animasi tangan.

## Batas berlaku

- Angka 100 kali/dtk dan 50 km/jam hanya untuk 3.000 RPM; keterangan "mesin di 3.000 RPM" tampil di layar saat hook.
- "Berhenti" = kecepatan sesaat nol di titik mati, bukan diam selama beberapa waktu.
- "Porosnya nggak pernah (berhenti)" berlaku selama mesin menyala.
- Bobot roda gila tidak diberi angka karena tidak ada sumber yang dicek.
- Di mesin 4 silinder, silinder lain yang sedang menyala ikut membantu tiga langkah itu; kalimat 8 menjelaskan satu silinder, kalimat 9 melengkapinya.
