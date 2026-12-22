"""Builds src/timeline.json (beat start frames, VO lengths, word-timed caption chunks) and ../starmap-demo.srt
from public/vo/*.mp3 and the ElevenLabs character alignment saved next to each clip."""
import json, re, subprocess, os
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
FPS = 30; LEAD = 0.25; ENDCARD = 7.0; START = 0.4
HOLD = dict(b01_hook=0.7, b02_turn=0.9, b03_contrast=0.9, b04_map=0.3, b05_heal=1.3, b06_why=0.3, b07_questions=0.5,
            b08_live89=0.6, b09_rovo=0.6, b10_rescue=0.3, b11_create=2.6, b12_trigger=0.8, b13_activity=0.6,
            b14_normal=0.5, b15_arch=0.5, b16_insight=1.0, b17_eval=3.0, b18_limit=0.8, b19_close=0.4)
beats = json.load(open(f'{ROOT}/public/vo/beats.json'))
def dur(p): return float(subprocess.run(['ffprobe','-v','error','-show_entries','format=duration','-of','csv=p=0',p],capture_output=True,text=True).stdout)
def words(align):
    ch, st, en = align['characters'], align['character_start_times_seconds'], align['character_end_times_seconds']
    out, cur, intag = [], None, False
    for c, s, e in zip(ch, st, en):
        if c == '[': intag = True; continue
        if intag:
            if c == ']': intag = False
            continue
        if c.isspace():
            if cur: out.append(cur); cur = None
            continue
        if cur is None: cur = {'w': c, 's': s, 'e': e}
        else: cur['w'] += c; cur['e'] = e
    if cur: out.append(cur)
    return out
def chunks(ws):
    res, cur = [], []
    for w in ws:
        cur.append(w)
        text = ' '.join(x['w'] for x in cur)
        if re.search(r'[.?!:]$', w['w']) or len(cur) >= 7 or len(text) > 40 or (re.search(r',$', w['w']) and len(cur) >= 3):
            res.append(cur); cur = []
    if cur: res.append(cur)
    # never leave one word on its own: fold it into the chunk before
    out = []
    for c in res:
        if out and len(c) == 1: out[-1] = out[-1] + c
        else: out.append(c)
    return out
t = START; tl = []; srt = []
for b in beats:
    p = f"{ROOT}/public/vo/{b['id']}.mp3"; d = dur(p)
    al = json.load(open(f"{ROOT}/public/vo/{b['id']}.align.json"))
    vo_at = t + LEAD
    cs = chunks(words(al)); caps = []
    for i, c in enumerate(cs):
        s = vo_at + c[0]['s']; e = vo_at + (cs[i+1][0]['s'] if i + 1 < len(cs) else c[-1]['e'] + 0.35)
        caps.append({'text': ' '.join(x['w'] for x in c), 'from': round(s * FPS), 'to': round(e * FPS)})
        srt.append((s, e, ' '.join(x['w'] for x in c)))
    end = vo_at + d + HOLD.get(b['id'], 0.5)
    tl.append({'id': b['id'], 'from': round(t * FPS), 'dur': round((end - t) * FPS), 'vo': round(vo_at * FPS), 'voDur': round(d * FPS), 'caps': caps,
               'words': [{'w': x['w'], 'f': round((vo_at + x['s']) * FPS)} for x in words(al)]})
    t = end
total = t + ENDCARD
json.dump({'fps': FPS, 'total': round(total * FPS), 'endcard': round(t * FPS), 'beats': tl}, open(f'{ROOT}/src/timeline.json', 'w'), indent=1)
def ts(x):
    h = int(x // 3600); m = int(x % 3600 // 60); s = x % 60
    return f"{h:02d}:{m:02d}:{int(s):02d},{int(round((s - int(s)) * 1000)):03d}"
with open(f'{os.path.dirname(ROOT)}/starmap-demo.srt', 'w') as f:
    for i, (s, e, x) in enumerate(srt, 1): f.write(f"{i}\n{ts(s)} --> {ts(e)}\n{x}\n\n")
print('total', round(total, 2), 's'); [print(b['id'], round(b['from']/FPS,1), round(b['dur']/FPS,1)) for b in tl]
