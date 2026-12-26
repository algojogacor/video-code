#!/usr/bin/env python3
"""Supervisor produksi KODE video (tanpa render).

Keputusan Arya 26 Des 2026 malam: habiskan limit Claude (Opus, effort high)
sampai 100%, buat kode video saja, target 100 -> 200 -> sebanyak-banyaknya
(1000 pun boleh), mayoritas explainer, subagent/sesi beda-beda topik
concurrent, hasil folder per video di repo video-code, render nanti di laptop.

Cara kerja: jaga N sesi tmux Claude Code Opus High hidup. Satu sesi satu
video, topik berikutnya diambil round-robin antar format supaya concurrent
selalu beda topik. Sesi selesai (DONE.md + file wajib lengkap) -> langsung
diganti topik berikutnya. Berhenti meluncurkan sesi baru hanya bila pane
menunjukkan limit habis (state paused_limit) atau antrean habis.
Idempotent, aman dijalankan tiap 2 menit via systemd timer / cron.
"""
import fcntl, json, os, subprocess, time

BASE = os.path.expanduser('~/workspace/video-code')
CLAUDE = os.path.expanduser('~/workspace/tools/claude-code/node_modules/.bin/claude')
CONCURRENT = int(os.environ.get('VC_CONCURRENT', '6'))
EFFORT = os.environ.get('VC_EFFORT', 'high')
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
    return order

def complete(slug):
    d = f'{BASE}/videos/{slug}'
    return all(os.path.exists(f'{d}/{f}') and os.path.getsize(f'{d}/{f}') > 20
               for f in NEED)

def sessions():
    out = sh('tmux', 'list-sessions', '-F', '#{session_name}').stdout
    return [s for s in out.splitlines() if s.startswith('vc-')]

def pane(s):
    return sh('tmux', 'capture-pane', '-t', s, '-p', '-S', '-30').stdout

LIMIT_WORDS = ('usage limit', 'limit reached', 'out of usage', 'resets at',
               'hit your limit', 'rate limit')

def prompt(t):
    slug, fmt, title, hook = t['slug'], t['format'], t['title'], t['hook']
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
    return f'''Kamu membuat KODE satu video vertikal 9:16 (1080x1920, 30fps) murni
dari code (three.js). TIDAK render video, TIDAK membuat mp4, TIDAK TTS.
Render dilakukan nanti di laptop Arya. Tugasmu: folder videos/{slug}/ lengkap,
siap render satu perintah: node shared/render.mjs videos/{slug}

Topik: {title}
Hook/judul: "{hook}"
{body}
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
  export function build(THREE, H, {{scene, camera}}) {{
    const group = new THREE.Group(); ... bangun semua objek ...
    return {{ group, duration: <detik>, update(t) {{ ... }} }};
  }}
update(t) DETERMINISTIK: frame persis di t, tanpa Math.random tanpa seed,
tanpa jam dinding, tanpa state yang bergantung urutan panggilan. Kamera boleh
bergerak di update. Tanah/latar boleh kamu buat sendiri di group.
PENTING: player sudah menambah cahaya + latar biru. Jangan import apa pun
selain yang diteruskan; scene.js tidak boleh import 'three' sendiri.

Tulis HANYA di videos/{slug}/:
- scene.js (kontrak di atas, minimal ~250 baris scene yang kaya, bukan template kosong)
- index.html (salin pola: redirect ke ../../shared/index.html?v={slug})
- script.txt (voiceover persis, satu kalimat per baris, bahasa Inggris)
- script.json {{"duration":D,"sentences":[{{"text":..,"start":..,"end":..}}],
  "captions":[{{"text":"2-3 kata","start":..,"end":..}}]}} timing konsisten
  dengan script.txt, caption menutup hampir seluruh durasi
- factsheet.md (tiap klaim + sumber tepercaya; untuk In This Town: catatan aturan/twist)
- caption.txt (caption upload, maks 3 hashtag, tanpa emoji berlebihan)
- meta.json {{"slug":"{slug}","title":..,"format":"{fmt}","duration":D,"status":"code-ready"}}
- DONE.md (isi folder, perintah render, cacat jujur yang masih tersisa)

Verifikasi sendiri sebelum DONE.md: node --check videos/{slug}/scene.js lolos,
script.json valid, durasi meta = script.json = scene. JANGAN menyentuh folder
video lain, shared/, tools/, topics.json. JANGAN git commit/push (orchestrator
yang push). Selesai = tulis DONE.md lalu berhenti dan laporkan singkat.
Satu sesi satu video: jangan mulai topik lain.'''

def launch(t, state):
    slug = t['slug']
    os.makedirs(f'{BASE}/videos/{slug}', exist_ok=True)
    os.makedirs(f'{BASE}/prompts', exist_ok=True)
    pf = f'{BASE}/prompts/{slug}.md'
    open(pf, 'w').write(prompt(t))
    cmd = (f"CLAUDE_STREAM_FIRST_BYTE_TIMEOUT_MS=900000 API_TIMEOUT_MS=1800000 "
           f"{CLAUDE} --model opus --effort {EFFORT} --name vc-{slug} "
           f"--permission-mode auto \"$(cat prompts/{slug}.md)\"")
    r = sh('tmux', 'new-session', '-d', '-s', f'vc-{slug}', '-c', BASE, cmd)
    if r.returncode == 0:
        sh('tmux', 'pipe-pane', '-t', f'vc-{slug}', '-o',
           f'cat >> {BASE}/logs/{slug}-pane.log')
        state.setdefault('launched', {})[slug] = time.time()
        log(f'launch vc-{slug} ({t["format"]})')
        return True
    log(f'launch vc-{slug} GAGAL {r.stderr.strip()[:160]}')
    return False

def main():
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
    done = [t['slug'] for t in order if complete(t['slug'])]
    act = sessions()
    act_slugs = [s[3:] for s in act]

    # Deteksi limit habis dari pane sesi aktif
    limit_hit = []
    for s in act:
        p = pane(s).lower()
        if any(w in p for w in LIMIT_WORDS):
            limit_hit.append(s)
    if limit_hit and len(limit_hit) >= max(1, len(act) // 2):
        state['paused_limit'] = {'at': wib(), 'sessions': limit_hit}
        log(f'LIMIT terdeteksi di {limit_hit}; tidak meluncurkan sesi baru')
        json.dump(state, open(STATE_F, 'w'), indent=1)
        print(json.dumps({'done': len(done), 'active': act_slugs,
                          'paused_limit': True}))
        return
    state.pop('paused_limit', None)

    # Sesi mati tapi belum lengkap & sudah >20 menit sejak launch: boleh relaunch
    launched = state.get('launched', {})
    todo = []
    for t in order:
        slug = t['slug']
        if slug in done or slug in act_slugs:
            continue
        last = launched.get(slug, 0)
        if last and time.time() - last < 1200:
            continue  # baru diluncurkan, mungkin tmux belum terbaca / baru mati
        todo.append(t)

    slots = CONCURRENT - len(act)
    started = []
    for t in todo[:max(0, slots)]:
        if launch(t, state):
            started.append(t['slug'])
            time.sleep(20)  # stagger anti API-error saat launch bersamaan
    state['done_count'] = len(done)
    state['active'] = act_slugs + started
    state['updated'] = wib()
    json.dump(state, open(STATE_F, 'w'), indent=1)
    log(f'done={len(done)}/{len(order)} aktif={act_slugs + started}')
    print(json.dumps({'done': len(done), 'total': len(order),
                      'active': act_slugs + started, 'started': started}))

if __name__ == '__main__':
    main()
