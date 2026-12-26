Kamu LEAD sesi produksi KODE video. WAJIB spawn 4 subagent
SEKALIGUS di awal memakai tool Agent/Task (paralel, satu pesan berisi
4 panggilan Agent), tiap subagent mengerjakan SATU topik/folder
berbeda persis seperti brief-nya di bawah. JANGAN mengerjakan topik-topik ini
sendiri secara berurutan bila tool subagent tersedia. Tiap subagent hanya
menulis foldernya sendiri. Setelah semua subagent selesai, verifikasi tiap
folder: file wajib lengkap, node --check scene.js, script.json valid; perbaiki
kekurangan kecil sendiri atau spawn subagent perbaikan. Laporkan ringkas
folder mana yang DONE. Kode saja, TIDAK render/mp4/TTS, JANGAN git push.

===== SUBAGENT 1: inggris/why-elephant-trunk =====
Kamu membuat KODE satu video vertikal 9:16 (1080x1920, 30fps) murni
dari code (three.js). TIDAK render video, TIDAK membuat mp4, TIDAK TTS.
Render dilakukan nanti di laptop Arya. Tugasmu: folder inggris/why-elephant-trunk/ lengkap,
siap render satu perintah: node shared/render.mjs inggris/why-elephant-trunk

LANGUAGE: natural English. Title, hook, voiceover
(script.txt), burned captions (script.json), and upload caption (caption.txt)
are all in English.

Topik: Why elephant trunk
Hook/judul awal: "Why elephants are built like that"
Format GOD DID EXPLAINER HEWAN: bangun hewannya bagian demi bagian.
"You build X. But [masalah]. So you [solusi anatomi]." tiap solusi fakta
bersumber di factsheet.md (klaim tanpa sumber DIBUANG). Tutup persis
"You just built a/an X. No. God did." lalu berhenti, tanpa khotbah.
BUAT YANG MENARIK: hook bukan judul generik. Rumuskan hook spesifik berupa
paradoks, angka mengejutkan, atau taruhan nyata yang langsung dibuktikan
visual frame pertama dan dijawab payoff di akhir. Judul upload di meta.json
dan caption.txt mengikuti hook itu. Info tiap video harus beda dari video
lain; jangan mengulang fakta template.
Durasi 25-40 detik. Retention: hook verbal+visual+teks <2 detik, frame pertama
mid-action, tanpa logo/silence; tiap kalimat gambar baru, beat 1,5-3 detik;
pattern interrupt 3-5 detik; curiosity loop; ending loop ke hook.
Caption terbakar 2-3 kata per potongan (di script.json), aman UI.
Anti-cringe: deadpan, tanpa engagement bait/ceramah/slang dipaksakan.
SKILLS (wajib dibaca dan dipakai, keputusan Arya): skills/zach-d-films/SKILL.md
(format Zack D. Films: hook pertanyaan/paradoks, misconception, "But" twist,
contoh yang membangun, payoff; slow-motion impact, whip cut, caption 1-3 kata
sinkron voiceover) dan skills/code-3d-explainer/SKILL.md (factsheet dulu,
bangun bagian demi bagian, label + fakta satu baris, kamera tour/cutaway,
QA label/fakta). Adaptasikan ke kontrak scene.js repo ini; JANGAN render,
JANGAN setup kit/TTS dari skill itu, kode saja.

MAKE ALL BETTER — the audio, the mimic, the visuals, and everything
(keputusan Arya: buat yang terbaik, bukan yang sekadar jadi). Sebelum
DONE.md, audit keseluruhan lalu perbaiki, minimal satu putaran refine:
- Audio (di kode/naskah, tanpa TTS): ritme kalimat enak diucapkan, jeda dan
  penekanan ditandai di script.json (field "emphasis"/"pauseAfter" per
  kalimat bila perlu), cue SFX/musik per beat di script.json field "sfx"
  (nama cue + waktu, mis. whoosh/impact/ripple), loudness target -14 LUFS
  dicatat di DONE.md. Voiceover 2,5 kata/detik, tidak ada kalimat kepanjangan.
- Mimic/ekspresi: karakter/hewan punya pose, gestur, arah pandang, dan
  ekspresi mulut/mata yang berubah per beat mengikuti emosi kalimat (kaget,
  mikir, lega, deadpan), bukan patung diam. Gerak antisipasi + follow-through.
- Visuals: komposisi, palet, pencahayaan bersih, bayangan lembut, langit
  biru studio, mekanik visual khas topik ini, beda dari video lain; tidak
  ada objek melayang tanpa alasan, label tidak menutup subjek, teks terbaca
  di layar HP, aman area UI Shorts/Reels.
- Everything: hook, pacing, caption sinkron, factsheet bersumber, payoff
  membalik hook, ending loop, caption upload. Tulis hasil audit + yang
  diperbaiki di DONE.md; cacat yang masih tersisa ditulis jujur.

Baca dulu: README.md, skills/zach-d-films/SKILL.md,
skills/code-3d-explainer/SKILL.md, shared/player.js, shared/helpers.js (H: box, sphere,
cyl, cone, capsule, person, label, ramp, lerp, easeOut/easeInOut/easeBack).
Kontrak scene.js:
  export function build(THREE, H, {scene, camera}) {
    const group = new THREE.Group(); ... bangun semua objek ...
    return { group, duration: <detik>, update(t) { ... } };
  }
update(t) DETERMINISTIK: frame persis di t, tanpa Math.random tanpa seed,
tanpa jam dinding, tanpa state yang bergantung urutan panggilan. Kamera boleh
bergerak di update. Tanah/latar boleh kamu buat sendiri di group.
PENTING: player sudah menambah cahaya + latar biru. Jangan import apa pun
selain yang diteruskan; scene.js tidak boleh import 'three' sendiri.

Tulis HANYA di inggris/why-elephant-trunk/:
- scene.js (kontrak di atas, minimal ~250 baris scene yang kaya, bukan template kosong)
- index.html (salin pola: redirect ke ../../shared/index.html?v=inggris/why-elephant-trunk)
- script.txt (voiceover persis, satu kalimat per baris, bahasa Inggris)
- script.json {"duration":D,"sentences":[{"text":..,"start":..,"end":..}],
  "captions":[{"text":"2-3 kata","start":..,"end":..}]} timing konsisten
  dengan script.txt, caption menutup hampir seluruh durasi
- factsheet.md (tiap klaim + sumber tepercaya; untuk In This Town: catatan aturan/twist)
- caption.txt (caption upload bahasa Inggris, maks 3 hashtag, tanpa emoji berlebihan)
- meta.json {"slug":"why-elephant-trunk","lang":"inggris","path":"inggris/why-elephant-trunk","title":..,"format":"god-did-animal","duration":D,"status":"code-ready"}
- DONE.md (isi folder, perintah render, cacat jujur yang masih tersisa)

Verifikasi sendiri sebelum DONE.md: node --check inggris/why-elephant-trunk/scene.js lolos,
script.json valid, durasi meta = script.json = scene. JANGAN menyentuh folder
video lain, shared/, tools/, topics.json. JANGAN git commit/push (orchestrator
yang push). Selesai = tulis DONE.md lalu berhenti dan laporkan singkat.
Satu sesi satu video: jangan mulai topik lain.

===== SUBAGENT 2: indo/how-burj-khalifa-height-works =====
Kamu membuat KODE satu video vertikal 9:16 (1080x1920, 30fps) murni
dari code (three.js). TIDAK render video, TIDAK membuat mp4, TIDAK TTS.
Render dilakukan nanti di laptop Arya. Tugasmu: folder indo/how-burj-khalifa-height-works/ lengkap,
siap render satu perintah: node shared/render.mjs indo/how-burj-khalifa-height-works

BAHASA: Bahasa Indonesia natural seperti orang ngobrol, BUKAN
terjemahan kaku dari Inggris. Judul, hook, voiceover (script.txt), caption
layar (script.json), dan caption upload (caption.txt) semuanya Bahasa
Indonesia. Istilah teknis boleh tetap Inggris bila memang lazim, tapi langsung
dijelaskan sederhana. Topik di bawah ditulis Inggris sebagai konsep; kamu yang
merumuskan hook Indonesianya yang menarik.

Topik: How Burj Khalifa height works
Hook/judul awal: "How Burj Khalifa height actually works"
Format EXPLAINER: pertanyaan kenapa/bagaimana -> bangun
jawabannya bagian demi bagian dengan angka konkret bersumber di factsheet.md
(klaim tanpa sumber DIBUANG) -> payoff yang membalik hook. Tiap kalimat visual
baru yang menunjukkan mekanismenya, bukan sekadar dekorasi.
BUAT YANG MENARIK: hook bukan judul generik. Rumuskan hook spesifik berupa
paradoks, angka mengejutkan, atau taruhan nyata yang langsung dibuktikan
visual frame pertama dan dijawab payoff di akhir. Judul upload di meta.json
dan caption.txt mengikuti hook itu. Info tiap video harus beda dari video
lain; jangan mengulang fakta template.
Durasi 25-40 detik. Retention: hook verbal+visual+teks <2 detik, frame pertama
mid-action, tanpa logo/silence; tiap kalimat gambar baru, beat 1,5-3 detik;
pattern interrupt 3-5 detik; curiosity loop; ending loop ke hook.
Caption terbakar 2-3 kata per potongan (di script.json), aman UI.
Anti-cringe: deadpan, tanpa engagement bait/ceramah/slang dipaksakan.
SKILLS (wajib dibaca dan dipakai, keputusan Arya): skills/zach-d-films/SKILL.md
(format Zack D. Films: hook pertanyaan/paradoks, misconception, "But" twist,
contoh yang membangun, payoff; slow-motion impact, whip cut, caption 1-3 kata
sinkron voiceover) dan skills/code-3d-explainer/SKILL.md (factsheet dulu,
bangun bagian demi bagian, label + fakta satu baris, kamera tour/cutaway,
QA label/fakta). Adaptasikan ke kontrak scene.js repo ini; JANGAN render,
JANGAN setup kit/TTS dari skill itu, kode saja.

MAKE ALL BETTER — the audio, the mimic, the visuals, and everything
(keputusan Arya: buat yang terbaik, bukan yang sekadar jadi). Sebelum
DONE.md, audit keseluruhan lalu perbaiki, minimal satu putaran refine:
- Audio (di kode/naskah, tanpa TTS): ritme kalimat enak diucapkan, jeda dan
  penekanan ditandai di script.json (field "emphasis"/"pauseAfter" per
  kalimat bila perlu), cue SFX/musik per beat di script.json field "sfx"
  (nama cue + waktu, mis. whoosh/impact/ripple), loudness target -14 LUFS
  dicatat di DONE.md. Voiceover 2,5 kata/detik, tidak ada kalimat kepanjangan.
- Mimic/ekspresi: karakter/hewan punya pose, gestur, arah pandang, dan
  ekspresi mulut/mata yang berubah per beat mengikuti emosi kalimat (kaget,
  mikir, lega, deadpan), bukan patung diam. Gerak antisipasi + follow-through.
- Visuals: komposisi, palet, pencahayaan bersih, bayangan lembut, langit
  biru studio, mekanik visual khas topik ini, beda dari video lain; tidak
  ada objek melayang tanpa alasan, label tidak menutup subjek, teks terbaca
  di layar HP, aman area UI Shorts/Reels.
- Everything: hook, pacing, caption sinkron, factsheet bersumber, payoff
  membalik hook, ending loop, caption upload. Tulis hasil audit + yang
  diperbaiki di DONE.md; cacat yang masih tersisa ditulis jujur.

Baca dulu: README.md, skills/zach-d-films/SKILL.md,
skills/code-3d-explainer/SKILL.md, shared/player.js, shared/helpers.js (H: box, sphere,
cyl, cone, capsule, person, label, ramp, lerp, easeOut/easeInOut/easeBack).
Kontrak scene.js:
  export function build(THREE, H, {scene, camera}) {
    const group = new THREE.Group(); ... bangun semua objek ...
    return { group, duration: <detik>, update(t) { ... } };
  }
update(t) DETERMINISTIK: frame persis di t, tanpa Math.random tanpa seed,
tanpa jam dinding, tanpa state yang bergantung urutan panggilan. Kamera boleh
bergerak di update. Tanah/latar boleh kamu buat sendiri di group.
PENTING: player sudah menambah cahaya + latar biru. Jangan import apa pun
selain yang diteruskan; scene.js tidak boleh import 'three' sendiri.

Tulis HANYA di indo/how-burj-khalifa-height-works/:
- scene.js (kontrak di atas, minimal ~250 baris scene yang kaya, bukan template kosong)
- index.html (salin pola: redirect ke ../../shared/index.html?v=indo/how-burj-khalifa-height-works)
- script.txt (voiceover persis, satu kalimat per baris, bahasa Indonesia)
- script.json {"duration":D,"sentences":[{"text":..,"start":..,"end":..}],
  "captions":[{"text":"2-3 kata","start":..,"end":..}]} timing konsisten
  dengan script.txt, caption menutup hampir seluruh durasi
- factsheet.md (tiap klaim + sumber tepercaya; untuk In This Town: catatan aturan/twist)
- caption.txt (caption upload bahasa Indonesia, maks 3 hashtag, tanpa emoji berlebihan)
- meta.json {"slug":"how-burj-khalifa-height-works","lang":"indo","path":"indo/how-burj-khalifa-height-works","title":..,"format":"explainer-building","duration":D,"status":"code-ready"}
- DONE.md (isi folder, perintah render, cacat jujur yang masih tersisa)

Verifikasi sendiri sebelum DONE.md: node --check indo/how-burj-khalifa-height-works/scene.js lolos,
script.json valid, durasi meta = script.json = scene. JANGAN menyentuh folder
video lain, shared/, tools/, topics.json. JANGAN git commit/push (orchestrator
yang push). Selesai = tulis DONE.md lalu berhenti dan laporkan singkat.
Satu sesi satu video: jangan mulai topik lain.

===== SUBAGENT 3: inggris/how-heart-beat-electricity-works =====
Kamu membuat KODE satu video vertikal 9:16 (1080x1920, 30fps) murni
dari code (three.js). TIDAK render video, TIDAK membuat mp4, TIDAK TTS.
Render dilakukan nanti di laptop Arya. Tugasmu: folder inggris/how-heart-beat-electricity-works/ lengkap,
siap render satu perintah: node shared/render.mjs inggris/how-heart-beat-electricity-works

LANGUAGE: natural English. Title, hook, voiceover
(script.txt), burned captions (script.json), and upload caption (caption.txt)
are all in English.

Topik: How heart beat electricity works
Hook/judul awal: "How heart beat electricity actually works"
Format EXPLAINER: pertanyaan kenapa/bagaimana -> bangun jawabannya
bagian demi bagian dengan angka konkret bersumber di factsheet.md (klaim tanpa
sumber DIBUANG) -> payoff yang membalik hook. Tiap kalimat visual baru yang
menunjukkan mekanismenya, bukan sekadar dekorasi.
BUAT YANG MENARIK: hook bukan judul generik. Rumuskan hook spesifik berupa
paradoks, angka mengejutkan, atau taruhan nyata yang langsung dibuktikan
visual frame pertama dan dijawab payoff di akhir. Judul upload di meta.json
dan caption.txt mengikuti hook itu. Info tiap video harus beda dari video
lain; jangan mengulang fakta template.
Durasi 25-40 detik. Retention: hook verbal+visual+teks <2 detik, frame pertama
mid-action, tanpa logo/silence; tiap kalimat gambar baru, beat 1,5-3 detik;
pattern interrupt 3-5 detik; curiosity loop; ending loop ke hook.
Caption terbakar 2-3 kata per potongan (di script.json), aman UI.
Anti-cringe: deadpan, tanpa engagement bait/ceramah/slang dipaksakan.
SKILLS (wajib dibaca dan dipakai, keputusan Arya): skills/zach-d-films/SKILL.md
(format Zack D. Films: hook pertanyaan/paradoks, misconception, "But" twist,
contoh yang membangun, payoff; slow-motion impact, whip cut, caption 1-3 kata
sinkron voiceover) dan skills/code-3d-explainer/SKILL.md (factsheet dulu,
bangun bagian demi bagian, label + fakta satu baris, kamera tour/cutaway,
QA label/fakta). Adaptasikan ke kontrak scene.js repo ini; JANGAN render,
JANGAN setup kit/TTS dari skill itu, kode saja.

MAKE ALL BETTER — the audio, the mimic, the visuals, and everything
(keputusan Arya: buat yang terbaik, bukan yang sekadar jadi). Sebelum
DONE.md, audit keseluruhan lalu perbaiki, minimal satu putaran refine:
- Audio (di kode/naskah, tanpa TTS): ritme kalimat enak diucapkan, jeda dan
  penekanan ditandai di script.json (field "emphasis"/"pauseAfter" per
  kalimat bila perlu), cue SFX/musik per beat di script.json field "sfx"
  (nama cue + waktu, mis. whoosh/impact/ripple), loudness target -14 LUFS
  dicatat di DONE.md. Voiceover 2,5 kata/detik, tidak ada kalimat kepanjangan.
- Mimic/ekspresi: karakter/hewan punya pose, gestur, arah pandang, dan
  ekspresi mulut/mata yang berubah per beat mengikuti emosi kalimat (kaget,
  mikir, lega, deadpan), bukan patung diam. Gerak antisipasi + follow-through.
- Visuals: komposisi, palet, pencahayaan bersih, bayangan lembut, langit
  biru studio, mekanik visual khas topik ini, beda dari video lain; tidak
  ada objek melayang tanpa alasan, label tidak menutup subjek, teks terbaca
  di layar HP, aman area UI Shorts/Reels.
- Everything: hook, pacing, caption sinkron, factsheet bersumber, payoff
  membalik hook, ending loop, caption upload. Tulis hasil audit + yang
  diperbaiki di DONE.md; cacat yang masih tersisa ditulis jujur.

Baca dulu: README.md, skills/zach-d-films/SKILL.md,
skills/code-3d-explainer/SKILL.md, shared/player.js, shared/helpers.js (H: box, sphere,
cyl, cone, capsule, person, label, ramp, lerp, easeOut/easeInOut/easeBack).
Kontrak scene.js:
  export function build(THREE, H, {scene, camera}) {
    const group = new THREE.Group(); ... bangun semua objek ...
    return { group, duration: <detik>, update(t) { ... } };
  }
update(t) DETERMINISTIK: frame persis di t, tanpa Math.random tanpa seed,
tanpa jam dinding, tanpa state yang bergantung urutan panggilan. Kamera boleh
bergerak di update. Tanah/latar boleh kamu buat sendiri di group.
PENTING: player sudah menambah cahaya + latar biru. Jangan import apa pun
selain yang diteruskan; scene.js tidak boleh import 'three' sendiri.

Tulis HANYA di inggris/how-heart-beat-electricity-works/:
- scene.js (kontrak di atas, minimal ~250 baris scene yang kaya, bukan template kosong)
- index.html (salin pola: redirect ke ../../shared/index.html?v=inggris/how-heart-beat-electricity-works)
- script.txt (voiceover persis, satu kalimat per baris, bahasa Inggris)
- script.json {"duration":D,"sentences":[{"text":..,"start":..,"end":..}],
  "captions":[{"text":"2-3 kata","start":..,"end":..}]} timing konsisten
  dengan script.txt, caption menutup hampir seluruh durasi
- factsheet.md (tiap klaim + sumber tepercaya; untuk In This Town: catatan aturan/twist)
- caption.txt (caption upload bahasa Inggris, maks 3 hashtag, tanpa emoji berlebihan)
- meta.json {"slug":"how-heart-beat-electricity-works","lang":"inggris","path":"inggris/how-heart-beat-electricity-works","title":..,"format":"explainer-science","duration":D,"status":"code-ready"}
- DONE.md (isi folder, perintah render, cacat jujur yang masih tersisa)

Verifikasi sendiri sebelum DONE.md: node --check inggris/how-heart-beat-electricity-works/scene.js lolos,
script.json valid, durasi meta = script.json = scene. JANGAN menyentuh folder
video lain, shared/, tools/, topics.json. JANGAN git commit/push (orchestrator
yang push). Selesai = tulis DONE.md lalu berhenti dan laporkan singkat.
Satu sesi satu video: jangan mulai topik lain.

===== SUBAGENT 4: indo/how-a-jet-engine-thrust-works =====
Kamu membuat KODE satu video vertikal 9:16 (1080x1920, 30fps) murni
dari code (three.js). TIDAK render video, TIDAK membuat mp4, TIDAK TTS.
Render dilakukan nanti di laptop Arya. Tugasmu: folder indo/how-a-jet-engine-thrust-works/ lengkap,
siap render satu perintah: node shared/render.mjs indo/how-a-jet-engine-thrust-works

BAHASA: Bahasa Indonesia natural seperti orang ngobrol, BUKAN
terjemahan kaku dari Inggris. Judul, hook, voiceover (script.txt), caption
layar (script.json), dan caption upload (caption.txt) semuanya Bahasa
Indonesia. Istilah teknis boleh tetap Inggris bila memang lazim, tapi langsung
dijelaskan sederhana. Topik di bawah ditulis Inggris sebagai konsep; kamu yang
merumuskan hook Indonesianya yang menarik.

Topik: How a jet engine thrust works
Hook/judul awal: "How a jet engine thrust actually works"
Format EXPLAINER: pertanyaan kenapa/bagaimana -> bangun
jawabannya bagian demi bagian dengan angka konkret bersumber di factsheet.md
(klaim tanpa sumber DIBUANG) -> payoff yang membalik hook. Tiap kalimat visual
baru yang menunjukkan mekanismenya, bukan sekadar dekorasi.
BUAT YANG MENARIK: hook bukan judul generik. Rumuskan hook spesifik berupa
paradoks, angka mengejutkan, atau taruhan nyata yang langsung dibuktikan
visual frame pertama dan dijawab payoff di akhir. Judul upload di meta.json
dan caption.txt mengikuti hook itu. Info tiap video harus beda dari video
lain; jangan mengulang fakta template.
Durasi 25-40 detik. Retention: hook verbal+visual+teks <2 detik, frame pertama
mid-action, tanpa logo/silence; tiap kalimat gambar baru, beat 1,5-3 detik;
pattern interrupt 3-5 detik; curiosity loop; ending loop ke hook.
Caption terbakar 2-3 kata per potongan (di script.json), aman UI.
Anti-cringe: deadpan, tanpa engagement bait/ceramah/slang dipaksakan.
SKILLS (wajib dibaca dan dipakai, keputusan Arya): skills/zach-d-films/SKILL.md
(format Zack D. Films: hook pertanyaan/paradoks, misconception, "But" twist,
contoh yang membangun, payoff; slow-motion impact, whip cut, caption 1-3 kata
sinkron voiceover) dan skills/code-3d-explainer/SKILL.md (factsheet dulu,
bangun bagian demi bagian, label + fakta satu baris, kamera tour/cutaway,
QA label/fakta). Adaptasikan ke kontrak scene.js repo ini; JANGAN render,
JANGAN setup kit/TTS dari skill itu, kode saja.

MAKE ALL BETTER — the audio, the mimic, the visuals, and everything
(keputusan Arya: buat yang terbaik, bukan yang sekadar jadi). Sebelum
DONE.md, audit keseluruhan lalu perbaiki, minimal satu putaran refine:
- Audio (di kode/naskah, tanpa TTS): ritme kalimat enak diucapkan, jeda dan
  penekanan ditandai di script.json (field "emphasis"/"pauseAfter" per
  kalimat bila perlu), cue SFX/musik per beat di script.json field "sfx"
  (nama cue + waktu, mis. whoosh/impact/ripple), loudness target -14 LUFS
  dicatat di DONE.md. Voiceover 2,5 kata/detik, tidak ada kalimat kepanjangan.
- Mimic/ekspresi: karakter/hewan punya pose, gestur, arah pandang, dan
  ekspresi mulut/mata yang berubah per beat mengikuti emosi kalimat (kaget,
  mikir, lega, deadpan), bukan patung diam. Gerak antisipasi + follow-through.
- Visuals: komposisi, palet, pencahayaan bersih, bayangan lembut, langit
  biru studio, mekanik visual khas topik ini, beda dari video lain; tidak
  ada objek melayang tanpa alasan, label tidak menutup subjek, teks terbaca
  di layar HP, aman area UI Shorts/Reels.
- Everything: hook, pacing, caption sinkron, factsheet bersumber, payoff
  membalik hook, ending loop, caption upload. Tulis hasil audit + yang
  diperbaiki di DONE.md; cacat yang masih tersisa ditulis jujur.

Baca dulu: README.md, skills/zach-d-films/SKILL.md,
skills/code-3d-explainer/SKILL.md, shared/player.js, shared/helpers.js (H: box, sphere,
cyl, cone, capsule, person, label, ramp, lerp, easeOut/easeInOut/easeBack).
Kontrak scene.js:
  export function build(THREE, H, {scene, camera}) {
    const group = new THREE.Group(); ... bangun semua objek ...
    return { group, duration: <detik>, update(t) { ... } };
  }
update(t) DETERMINISTIK: frame persis di t, tanpa Math.random tanpa seed,
tanpa jam dinding, tanpa state yang bergantung urutan panggilan. Kamera boleh
bergerak di update. Tanah/latar boleh kamu buat sendiri di group.
PENTING: player sudah menambah cahaya + latar biru. Jangan import apa pun
selain yang diteruskan; scene.js tidak boleh import 'three' sendiri.

Tulis HANYA di indo/how-a-jet-engine-thrust-works/:
- scene.js (kontrak di atas, minimal ~250 baris scene yang kaya, bukan template kosong)
- index.html (salin pola: redirect ke ../../shared/index.html?v=indo/how-a-jet-engine-thrust-works)
- script.txt (voiceover persis, satu kalimat per baris, bahasa Indonesia)
- script.json {"duration":D,"sentences":[{"text":..,"start":..,"end":..}],
  "captions":[{"text":"2-3 kata","start":..,"end":..}]} timing konsisten
  dengan script.txt, caption menutup hampir seluruh durasi
- factsheet.md (tiap klaim + sumber tepercaya; untuk In This Town: catatan aturan/twist)
- caption.txt (caption upload bahasa Indonesia, maks 3 hashtag, tanpa emoji berlebihan)
- meta.json {"slug":"how-a-jet-engine-thrust-works","lang":"indo","path":"indo/how-a-jet-engine-thrust-works","title":..,"format":"explainer-machine","duration":D,"status":"code-ready"}
- DONE.md (isi folder, perintah render, cacat jujur yang masih tersisa)

Verifikasi sendiri sebelum DONE.md: node --check indo/how-a-jet-engine-thrust-works/scene.js lolos,
script.json valid, durasi meta = script.json = scene. JANGAN menyentuh folder
video lain, shared/, tools/, topics.json. JANGAN git commit/push (orchestrator
yang push). Selesai = tulis DONE.md lalu berhenti dan laporkan singkat.
Satu sesi satu video: jangan mulai topik lain.
