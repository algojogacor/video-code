#!/usr/bin/env python3
"""Supervisor produksi KODE video (tanpa render).

Keputusan Arya 26 Des 2026 malam: habiskan limit Claude (Opus, effort high)
sampai 100%, buat kode video saja, target 100 -> 200 -> sebanyak-banyaknya
(1000 pun boleh), mayoritas explainer, subagent/sesi beda-beda topik
concurrent, hasil folder per video di repo video-code, render nanti di laptop.

Bahasa dibedakan sejak root repo (update Arya 26 Des 22.51 WIB):
  indo/<slug>/     -> script, caption layar, caption upload Bahasa Indonesia
  inggris/<slug>/  -> script, caption layar, caption upload English
Antrean bergantian indo/inggris dalam urutan round-robin format, jadi sesi
concurrent selalu campuran bahasa dan beda topik, bukan terjemahan duplikat.

Cara kerja: jaga N sesi tmux Claude Code Opus High hidup. Satu sesi satu
video. Sesi selesai (DONE.md + file wajib lengkap) -> langsung diganti topik
berikutnya. Berhenti meluncurkan sesi baru hanya bila pane menunjukkan limit
habis (state paused_limit) atau antrean habis.
Idempotent, aman dijalankan tiap 2 menit via systemd timer / cron.
"""
import fcntl, json, os, shutil, subprocess, time

BASE = '/home/hatch/workspace/video-code'
CLAUDE = '/home/hatch/workspace/tools/claude-code/node_modules/.bin/claude'
CONCURRENT = int(os.environ.get('VC_CONCURRENT', '12'))
BATCH = int(os.environ.get('VC_BATCH', '4'))  # subagent beda topik per sesi
EFFORT = os.environ.get('VC_EFFORT', 'high')
LANGS = ('indo', 'inggris')
NEED = ['scene.js', 'index.html', 'script.txt', 'script.json',
        'factsheet.md', 'caption.txt', 'meta.json', 'DONE.md']
STATE_F = f'{BASE}/logs/state.json'

def wib():
    return time.strftime('%Y-%m-%d %H:%M:%S WIB', time.gmtime(time.time() + 7 * 3600))

def log(msg):
    line = f'{wib()} {msg}'
    print(line, flush=True)
    os.makedirs(f'{BASE}/logs', exist_ok=True)
    with open(f'{BASE}/logs/supervisor.log', 'a') as f:
        f.write(line + '\n')

def sh(*a, timeout=60):
    try:
        return subprocess.run(a, capture_output=True, text=True, timeout=timeout)
    except Exception as e:
        class R: stdout = ''; stderr = str(e); returncode = 1
        return R()

def lang_of(t):
    return t.get('lang') if t.get('lang') in LANGS else 'inggris'

def key(t):
    """Kunci unik video: '<bahasa>/<slug>', sama dengan path foldernya."""
    return f"{lang_of(t)}/{t['slug']}"

def queue():
    topics = json.load(open(f'{BASE}/topics.json'))
    by_fmt = {}
    for t in topics:
        by_fmt.setdefault(t['format'], []).append(t)
    order, i = [], 0
    fmts = list(by_fmt)
    while len(order) < len(topics):
        for f in fmts:
            if i < len(by_fmt[f]):
                order.append(by_fmt[f][i])
        i += 1
    # Bahasa bergantian mengikuti urutan antrean (topics.json sudah memuat
    # lang yang sama; ini jaring pengaman bila ada topik baru tanpa lang).
    for pos, t in enumerate(order):
        if t.get('lang') not in LANGS:
            t['lang'] = 'inggris' if pos % 2 == 0 else 'indo'
    return order

def _complete_dir(d):
    return all(os.path.exists(f'{d}/{f}') and os.path.getsize(f'{d}/{f}') > 20
               for f in NEED)

def complete(t):
    d = f'{BASE}/{key(t)}'
    if _complete_dir(d):
        return True
    # Migrasi legacy: sesi lama menulis ke videos/<slug>/. Bila sudah lengkap
    # di sana, pindahkan ke folder bahasanya supaya root tetap bersih.
    legacy = f"{BASE}/videos/{t['slug']}"
    if _complete_dir(legacy) and not os.path.exists(d):
        os.makedirs(os.path.dirname(d), exist_ok=True)
        shutil.move(legacy, d)
        log(f'migrasi legacy videos/{t["slug"]} -> {key(t)}')
        return True
    return False

def sessions():
    out = sh('tmux', 'list-sessions', '-F', '#{session_name}').stdout
    return [s for s in out.splitlines() if s.startswith('vc-')]

def pane(s):
    return sh('tmux', 'capture-pane', '-t', s, '-p', '-S', '-30').stdout

LIMIT_WORDS = ('usage limit', 'limit reached', 'out of usage', 'resets at',
               'hit your limit', 'rate limit')

def prompt(t):
    slug, fmt, title, hook = t['slug'], t['format'], t['title'], t['hook']
    lang = lang_of(t)
    folder = key(t)
    if lang == 'indo':
        lang_rule = '''BAHASA: Bahasa Indonesia natural seperti orang ngobrol, BUKAN
terjemahan kaku dari Inggris. Judul, hook, voiceover (script.txt), caption
layar (script.json), dan caption upload (caption.txt) semuanya Bahasa
Indonesia. Istilah teknis boleh tetap Inggris bila memang lazim, tapi langsung
dijelaskan sederhana. Topik di bawah ditulis Inggris sebagai konsep; kamu yang
merumuskan hook Indonesianya yang menarik.'''
        if fmt == 'god-did-animal':
            body = '''Format GOD DID EXPLAINER HEWAN: bangun hewannya bagian demi bagian.
"Kamu membuat X. Tapi [masalah]. Jadi kamu [solusi anatomi]." tiap solusi
fakta bersumber di factsheet.md (klaim tanpa sumber DIBUANG). Tutup persis
"Kamu baru saja membuat X. Bukan. Tuhan yang membuatnya." lalu berhenti,
tanpa khotbah.'''
        elif fmt == 'in-this-town':
            body = '''Format IN THIS TOWN versi Indonesia: satu aturan absurd datar
"Di kota ini, ... kecuali aku", roll call warga yang hidup dengan aturan itu,
narator adalah pengecualian underdog, masalah, twist akhir membalik aturan
dan kota berubah. Deadpan.'''
        else:
            body = '''Format EXPLAINER: pertanyaan kenapa/bagaimana -> bangun
jawabannya bagian demi bagian dengan angka konkret bersumber di factsheet.md
(klaim tanpa sumber DIBUANG) -> payoff yang membalik hook. Tiap kalimat visual
baru yang menunjukkan mekanismenya, bukan sekadar dekorasi.'''
        script_lang = 'bahasa Indonesia'
    else:
        lang_rule = '''LANGUAGE: natural English. Title, hook, voiceover
(script.txt), burned captions (script.json), and upload caption (caption.txt)
are all in English.'''
        if fmt == 'god-did-animal':
            body = '''Format GOD DID EXPLAINER HEWAN: bangun hewannya bagian demi bagian.
"You build X. But [masalah]. So you [solusi anatomi]." tiap solusi fakta
bersumber di factsheet.md (klaim tanpa sumber DIBUANG). Tutup persis
"You just built a/an X. No. God did." lalu berhenti, tanpa khotbah.'''
        elif fmt == 'in-this-town':
            body = '''Format IN THIS TOWN: satu aturan absurd datar, roll call warga yang
hidup dengan aturan itu, narator "except me" adalah pengecualian underdog,
masalah, twist akhir membalik aturan dan kota berubah. Deadpan.'''
        else:
            body = '''Format EXPLAINER: pertanyaan kenapa/bagaimana -> bangun jawabannya
bagian demi bagian dengan angka konkret bersumber di factsheet.md (klaim tanpa
sumber DIBUANG) -> payoff yang membalik hook. Tiap kalimat visual baru yang
menunjukkan mekanismenya, bukan sekadar dekorasi.'''
        script_lang = 'bahasa Inggris'
    # Sesekali (keputusan Arya 26 Des 22.54 WIB) Claude disuruh mikir sendiri
    # topik/sudut apa yang menarik, bukan hanya mengeksekusi antrean.
    ideasi = ''
    try:
        if int(t.get('n', 0)) % 7 == 0:
            ideasi = '''
SESI IDEASI TOPIK (sesekali, keputusan Arya): sebelum membangun, pikirkan
sendiri 5 sudut/topik alternatif yang LEBIH menarik dari topik antrean di
bawah, dalam format dan bahasa yang sama (hewan, bangunan terkenal, tubuh,
mesin, bumi/antariksa, atau apa pun yang paradoksnya kuat). Nilai tiap ide:
hook <2 detik, visual yang bisa dibangun prosedural, fakta bersumber, payoff
yang membalik hook, dan belum pernah dibuat video lain. Pilih yang terbaik;
boleh mengganti sudut/topik antrean bila jelas lebih menarik. Catat 5 ide,
yang dipilih, dan alasannya di factsheet.md + meta.json
("topic_origin":"claude-ideated" atau "queue"). Jangan memilih topik yang
faktanya tidak bisa kamu sumberkan.
'''
    except Exception:
        ideasi = ''
    return f'''Kamu membuat KODE satu video vertikal 9:16 (1080x1920, 30fps) murni
dari code (three.js). TIDAK render video, TIDAK membuat mp4, TIDAK TTS.
Render dilakukan nanti di laptop Arya. Tugasmu: folder {folder}/ lengkap,
siap render satu perintah: node shared/render.mjs {folder}

{lang_rule}

Topik: {title}
Hook/judul awal: "{hook}"
{ideasi}{body}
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
  export function build(THREE, H, {{scene, camera}}) {{
    const group = new THREE.Group(); ... bangun semua objek ...
    return {{ group, duration: <detik>, update(t) {{ ... }} }};
  }}
update(t) DETERMINISTIK: frame persis di t, tanpa Math.random tanpa seed,
tanpa jam dinding, tanpa state yang bergantung urutan panggilan. Kamera boleh
bergerak di update. Tanah/latar boleh kamu buat sendiri di group.
PENTING: player sudah menambah cahaya + latar biru. Jangan import apa pun
selain yang diteruskan; scene.js tidak boleh import 'three' sendiri.

Tulis HANYA di {folder}/:
- scene.js (kontrak di atas, minimal ~250 baris scene yang kaya, bukan template kosong)
- index.html (salin pola: redirect ke ../../shared/index.html?v={folder})
- script.txt (voiceover persis, satu kalimat per baris, {script_lang})
- script.json {{"duration":D,"sentences":[{{"text":..,"start":..,"end":..}}],
  "captions":[{{"text":"2-3 kata","start":..,"end":..}}]}} timing konsisten
  dengan script.txt, caption menutup hampir seluruh durasi
- factsheet.md (tiap klaim + sumber tepercaya; untuk In This Town: catatan aturan/twist)
- caption.txt (caption upload {script_lang}, maks 3 hashtag, tanpa emoji berlebihan)
- meta.json {{"slug":"{slug}","lang":"{lang}","path":"{folder}","title":..,"format":"{fmt}","duration":D,"status":"code-ready"}}
- DONE.md (isi folder, perintah render, cacat jujur yang masih tersisa)

Verifikasi sendiri sebelum DONE.md: node --check {folder}/scene.js lolos,
script.json valid, durasi meta = script.json = scene. JANGAN menyentuh folder
video lain, shared/, tools/, topics.json. JANGAN git commit/push (orchestrator
yang push). Selesai = tulis DONE.md lalu berhenti dan laporkan singkat.
Satu sesi satu video: jangan mulai topik lain.'''

def prompt_batch(topics):
    """Satu sesi lead men-spawn BATCH subagent paralel, tiap subagent satu
    topik/folder berbeda (percepatan Arya 26 Des 23.36 WIB)."""
    parts = []
    for i, t in enumerate(topics, 1):
        parts.append(f"===== SUBAGENT {i}: {key(t)} =====\n{prompt(t)}")
    joined = "\n\n".join(parts)
    return f"""Kamu LEAD sesi produksi KODE video. WAJIB spawn {len(topics)} subagent
SEKALIGUS di awal memakai tool Agent/Task (paralel, satu pesan berisi
{len(topics)} panggilan Agent), tiap subagent mengerjakan SATU topik/folder
berbeda persis seperti brief-nya di bawah. JANGAN mengerjakan topik-topik ini
sendiri secara berurutan bila tool subagent tersedia. Tiap subagent hanya
menulis foldernya sendiri. Setelah semua subagent selesai, verifikasi tiap
folder: file wajib lengkap, node --check scene.js, script.json valid; perbaiki
kekurangan kecil sendiri atau spawn subagent perbaikan. Laporkan ringkas
folder mana yang DONE. Kode saja, TIDAK render/mp4/TTS, JANGAN git push.

{joined}
"""

def launch_batch(topics, state):
    first = topics[0]
    sess = f"vc-{lang_of(first)}-{first['slug']}"
    for t in topics:
        os.makedirs(f'{BASE}/{key(t)}', exist_ok=True)
    os.makedirs(f'{BASE}/prompts', exist_ok=True)
    pf_name = f"batch-{lang_of(first)}-{first['slug']}.md"
    open(f'{BASE}/prompts/{pf_name}', 'w').write(prompt_batch(topics))
    cmd = (f"CLAUDE_STREAM_FIRST_BYTE_TIMEOUT_MS=900000 API_TIMEOUT_MS=1800000 "
           f"{CLAUDE} --model opus --effort {EFFORT} --name {sess} "
           f"--permission-mode auto \"$(cat prompts/{pf_name})\"")
    r = sh('tmux', 'new-session', '-d', '-s', sess, '-c', BASE, cmd)
    if r.returncode == 0:
        sh('tmux', 'pipe-pane', '-t', sess, '-o',
           f"cat >> {BASE}/logs/{lang_of(first)}-{first['slug']}-pane.log")
        for t in topics:
            state.setdefault('launched', {})[key(t)] = time.time()
        state.setdefault('assignments', {})[sess] = [key(t) for t in topics]
        log(f'launch-batch {sess} subagent={len(topics)} -> {[key(t) for t in topics]}')
        return True
    log(f'launch-batch {sess} GAGAL {r.stderr.strip()[:160]}')
    return False


def launch(t, state):
    k = key(t)
    sess = f"vc-{lang_of(t)}-{t['slug']}"
    os.makedirs(f'{BASE}/{k}', exist_ok=True)
    os.makedirs(f'{BASE}/prompts', exist_ok=True)
    pf_name = f"{lang_of(t)}-{t['slug']}.md"
    pf = f'{BASE}/prompts/{pf_name}'
    open(pf, 'w').write(prompt(t))
    cmd = (f"CLAUDE_STREAM_FIRST_BYTE_TIMEOUT_MS=900000 API_TIMEOUT_MS=1800000 "
           f"{CLAUDE} --model opus --effort {EFFORT} --name {sess} "
           f"--permission-mode auto \"$(cat prompts/{pf_name})\"")
    r = sh('tmux', 'new-session', '-d', '-s', sess, '-c', BASE, cmd)
    if r.returncode == 0:
        sh('tmux', 'pipe-pane', '-t', sess, '-o',
           f"cat >> {BASE}/logs/{lang_of(t)}-{t['slug']}-pane.log")
        state.setdefault('launched', {})[k] = time.time()
        log(f'launch {sess} ({t["format"]}, {lang_of(t)}) -> {k}/')
        return True
    log(f'launch {sess} GAGAL {r.stderr.strip()[:160]}')
    return False

def maybe_backup(state, done_count):
    """Fallback otomatis tanpa approval (Arya 26 Des 22.55 WIB): push GitHub
    yang tidak memungkinkan / butuh kartu approval TIDAK boleh membuat Arya
    harus allow apa pun. Kode aman di VM ini dan dicadangkan ke forfh
    ~/video-code-backup/ via tools/backup-forfh.sh (ssh/rsync, BatchMode).
    Jalan bila jumlah selesai berubah atau tiap 30 menit. Gagal = catat saja,
    produksi tidak berhenti."""
    now = time.time()
    if (state.get('backup_done_count') == done_count
            and now - state.get('backup_at', 0) < 1800):
        return
    r = sh('bash', f'{BASE}/tools/backup-forfh.sh', timeout=240)
    state['backup_at'] = now
    state['backup_done_count'] = done_count
    state['backup_ok'] = (r.returncode == 0)
    log(f"backup forfh {'OK' if r.returncode == 0 else 'GAGAL, kode tetap di VM'}"
        f' (done={done_count})')

def main():
    for lang in LANGS:
        os.makedirs(f'{BASE}/{lang}', exist_ok=True)
    os.makedirs(f'{BASE}/logs', exist_ok=True)
    lock = open(f'{BASE}/logs/.supervisor.lock', 'w')
    try:
        fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    except BlockingIOError:
        return
    state = {}
    if os.path.exists(STATE_F):
        try: state = json.load(open(STATE_F))
        except Exception: state = {}
    order = queue()
    slug_to_key = {t['slug']: key(t) for t in order}
    done = [key(t) for t in order if complete(t)]
    act = sessions()
    # Nama sesi baru vc-<bahasa>-<slug>; sesi legacy vc-<slug> dipetakan ke
    # kunci bahasanya supaya topik yang sama tidak diluncurkan dua kali.
    assignments = state.get('assignments', {})
    # Sesi yang semua topiknya sudah lengkap: bunuh, bebaskan slot.
    # (Bug lama: sesi selesai idle tetap dihitung aktif, slot tidak pernah bebas.)
    still_act = []
    for s in act:
        name = s[3:]
        matched = None
        for lang in LANGS:
            if name.startswith(lang + '-'):
                matched = f'{lang}/{name[len(lang) + 1:]}'
                break
        my_keys = assignments.get(s) or [matched or slug_to_key.get(name, name)]
        if my_keys and all(k in done for k in my_keys):
            sh('tmux', 'kill-session', '-t', s)
            assignments.pop(s, None)
            log(f'sesi selesai dibebaskan {s} ({my_keys})')
        else:
            still_act.append(s)
    act = still_act
    state['assignments'] = assignments
    act_keys = []
    for s in act:
        name = s[3:]
        matched = None
        for lang in LANGS:
            if name.startswith(lang + '-'):
                matched = f'{lang}/{name[len(lang) + 1:]}'
                break
        act_keys.extend(assignments.get(s) or [matched or slug_to_key.get(name, name)])

    # Deteksi limit habis dari pane sesi aktif
    limit_hit = []
    for s in act:
        p = pane(s).lower()
        if any(w in p for w in LIMIT_WORDS):
            limit_hit.append(s)
    if limit_hit and len(limit_hit) >= max(1, len(act) // 2):
        state['paused_limit'] = {'at': wib(), 'sessions': limit_hit}
        log(f'LIMIT terdeteksi di {limit_hit}; tidak meluncurkan sesi baru')
        maybe_backup(state, len(done))
        json.dump(state, open(STATE_F, 'w'), indent=1)
        print(json.dumps({'done': len(done), 'active': act_keys,
                          'paused_limit': True}))
        return
    state.pop('paused_limit', None)

    # Sesi mati tapi belum lengkap & sudah >20 menit sejak launch: boleh relaunch
    launched_raw = state.get('launched', {})
    launched = {}
    for k, v in launched_raw.items():
        launched[k if '/' in k else slug_to_key.get(k, k)] = v
    todo = []
    for t in order:
        k = key(t)
        if k in done or k in act_keys:
            continue
        last = launched.get(k, 0)
        if last and time.time() - last < 600:
            continue  # baru diluncurkan, mungkin tmux belum terbaca / baru mati
        todo.append(t)

    slots = CONCURRENT - len(act)
    started = []
    want = todo[:max(0, slots) * BATCH]
    for i in range(0, len(want), BATCH):
        chunk = want[i:i + BATCH]
        if launch_batch(chunk, state):
            started.extend(key(t) for t in chunk)
            time.sleep(5)  # stagger ringan anti API-error
    maybe_backup(state, len(done))
    state['done_count'] = len(done)
    state['active'] = act_keys + started
    state['updated'] = wib()
    json.dump(state, open(STATE_F, 'w'), indent=1)
    log(f'done={len(done)}/{len(order)} aktif={act_keys + started}')
    print(json.dumps({'done': len(done), 'total': len(order),
                      'active': act_keys + started, 'started': started}))

if __name__ == '__main__':
    main()
