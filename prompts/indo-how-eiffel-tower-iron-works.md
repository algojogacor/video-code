Kamu membuat KODE satu video vertikal 9:16 (1080x1920, 30fps) murni
dari code (three.js). TIDAK render video, TIDAK membuat mp4, TIDAK TTS.
Render dilakukan nanti di laptop Arya. Tugasmu: folder indo/how-eiffel-tower-iron-works/ lengkap,
siap render satu perintah: node shared/render.mjs indo/how-eiffel-tower-iron-works

BAHASA: Bahasa Indonesia natural seperti orang ngobrol, BUKAN
terjemahan kaku dari Inggris. Judul, hook, voiceover (script.txt), caption
layar (script.json), dan caption upload (caption.txt) semuanya Bahasa
Indonesia. Istilah teknis boleh tetap Inggris bila memang lazim, tapi langsung
dijelaskan sederhana. Topik di bawah ditulis Inggris sebagai konsep; kamu yang
merumuskan hook Indonesianya yang menarik.

Topik: How Eiffel Tower iron works
Hook/judul awal: "How Eiffel Tower iron actually works"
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
Make visuals look better: audit keseluruhan scene sebelum selesai, perbaiki
yang jelek. Karakter/bangunan prosedural dari primitive, langit biru studio,
pencahayaan bersih, bayangan lembut. Beda dari video lain: komposisi, palet,
dan mekanik visual khas topik ini.

Baca dulu: README.md, shared/player.js, shared/helpers.js (H: box, sphere,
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

Tulis HANYA di indo/how-eiffel-tower-iron-works/:
- scene.js (kontrak di atas, minimal ~250 baris scene yang kaya, bukan template kosong)
- index.html (salin pola: redirect ke ../../shared/index.html?v=indo/how-eiffel-tower-iron-works)
- script.txt (voiceover persis, satu kalimat per baris, bahasa Indonesia)
- script.json {"duration":D,"sentences":[{"text":..,"start":..,"end":..}],
  "captions":[{"text":"2-3 kata","start":..,"end":..}]} timing konsisten
  dengan script.txt, caption menutup hampir seluruh durasi
- factsheet.md (tiap klaim + sumber tepercaya; untuk In This Town: catatan aturan/twist)
- caption.txt (caption upload bahasa Indonesia, maks 3 hashtag, tanpa emoji berlebihan)
- meta.json {"slug":"how-eiffel-tower-iron-works","lang":"indo","path":"indo/how-eiffel-tower-iron-works","title":..,"format":"explainer-building","duration":D,"status":"code-ready"}
- DONE.md (isi folder, perintah render, cacat jujur yang masih tersisa)

Verifikasi sendiri sebelum DONE.md: node --check indo/how-eiffel-tower-iron-works/scene.js lolos,
script.json valid, durasi meta = script.json = scene. JANGAN menyentuh folder
video lain, shared/, tools/, topics.json. JANGAN git commit/push (orchestrator
yang push). Selesai = tulis DONE.md lalu berhenti dan laporkan singkat.
Satu sesi satu video: jangan mulai topik lain.