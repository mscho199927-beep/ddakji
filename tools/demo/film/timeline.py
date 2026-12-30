# 시연 영상의 시간표를 만든다. 고른 음성(takes.json)의 낱말이 나오는 때에 화면과 글을 맞춘다.
#   python timeline.py <음성 폴더(voice-qwen-7/… 이 든 곳)> <녹화 폴더(marks.json)> <저장할 폴더>
# 남기는 것: timeline.json(그림), voice.json(줄마다 쓸 소리와 때), answers.json(답마다 주차를 말했는가), ddakji.srt(유튜브 자막)
import glob, json, os, sys
import numpy as np, soundfile as sf
voice, shots, out = sys.argv[1:4]; here = os.path.dirname(os.path.abspath(__file__)); demo = os.path.dirname(here); root = os.path.dirname(os.path.dirname(demo))
os.makedirs(out, exist_ok=True); load = lambda p: json.load(open(p, encoding='utf-8'))
take, lines, marks = load(os.path.join(demo, 'takes.json')), {l['id']: l for l in load(os.path.join(demo, 'script.json'))['lines']}, load(os.path.join(shots, 'marks.json'))
tempo = take['tempo']; W = {}
for k in lines:
    d = os.path.join(voice, f"voice-{take['engine']}-{take[k]}"); r = next(x for x in load(os.path.join(d, 'check.json')) if x['id'] == k); wav = os.path.join(d, k + '.wav'); w, sr = sf.read(wav, dtype='float32')
    n = int(sr * 0.01); e = np.array([np.sqrt(np.mean(w[i:i + n] ** 2)) for i in range(0, len(w) - n, n)]); quiet = e < max(e.max() * 0.045, 0.004)
    words = []
    for word, a, b in r['words']:                              # 받아쓰기는 낱말 앞의 쉼까지 낱말로 친다. 마지막 쉼이 끝나는 곳을 낱말의 처음으로 본다
        i, j, on = int(a * 100), int(b * 100), a
        run = 0
        for q in range(max(0, i - 3), max(i, min(len(quiet), j - 12))):
            run = run + 1 if quiet[q] else 0
            if run >= 9: on = (q + 1) / 100
        words.append((word, on / tempo, b / tempo))
    W[k] = dict(sec=len(w) / sr / tempo, words=words, wav=os.path.abspath(wav))
def at(k, key, n=0): return [w[1] for w in W[k]['words'] if key in w[0]][n]
sec = lambda k: W[k]['sec']
mark = lambda clip, name: next(m[1] for m in marks[clip]['marks'] if m[0] == name)

L = {'hook': 0.55}; S = {}
slap = L['hook'] + at('hook', '과태료') - 0.14                # 딱지가 먼저 붙고 말이 나온다
S['hook'] = dict(start=0, end=L['hook'] + sec('hook') + 0.75, z=1)
f0 = L['hook'] + sec('hook') + 0.42; L['fact'] = f0 + 0.25; L['zero'] = L['fact'] + sec('fact') + 0.3
S['fact'] = dict(start=f0, end=L['zero'] + sec('zero') + 1.0, z=2, fade=0.28)
F = dict(count=L['fact'] + 0.35, full=L['fact'] + at('fact', '2034') + 0.45, park=L['zero'] + at('zero', '627') - 0.5, ban=L['zero'] + at('zero', '금지'), zero=L['zero'] + at('zero', '0번') + 0.05)
n0 = L['zero'] + sec('zero') + 0.6; L['title'] = n0 + 0.2; drop = L['title'] + at('title', '딱지')
S['name'] = dict(start=n0, end=drop + 2.45, z=3, fade=0.25)
d0 = drop + 1.9; L['region'] = d0 + 0.45; L['answer'] = L['region'] + sec('region') + 0.3; L['legend'] = L['answer'] + sec('answer') + 0.62
L['drive'] = L['legend'] + sec('legend') + 0.3; L['tilt'] = L['drive'] + sec('drive') + 0.35; L['lot'] = L['tilt'] + sec('tilt') + 2.0
tap = dict(seoul=L['region'] + at('region', '고르면') + 0.1, shop=L['answer'] + at('answer', '누르면') - 0.1, curb=L['drive'] + at('drive', '누르면') - 0.05, tilt=L['tilt'] + 0.12, send=L['lot'] + at('lot', '알려') + 0.42)
m = mark; st = lambda a: m('store', a); pk = lambda a: m('pick', a); P = []
def play(t, clip, s): P.append([round(t, 3), clip, round(s, 3)])
s0 = tap['seoul'] - pk('서울'); play(s0, 'pick', 0); hold = pk('가게') - 0.03; play(s0 + hold, 'pick', hold); play(tap['shop'], 'pick', hold); play(tap['shop'] + 0.4, 'pick', hold + 0.4)
t0 = tap['shop'] + 0.42; z1 = L['legend'] - 0.4
play(t0, 'store', 0); play(min(t0 + 2.55, z1), 'store', 2.55); play(z1, 'store', 2.58); play(z1 + 1.0, 'store', 3.6)
g = st('길가'); a = min(tap['curb'], z1 + 1.0 + g - 3.6 - 0.05); play(a, 'store', g - 0.05); play(tap['curb'], 'store', g)
q = st('딱지 둘'); t2 = tap['curb'] + q - g; play(t2, 'store', q)
p3 = st('입체'); play(tap['tilt'], 'store', p3); down = st('대신') - 0.9; z2 = L['lot'] - 0.55; play(z2, 'store', down)
play(z2 + 0.9, 'store', st('대신')); play(tap['send'], 'store', st('보내기'))
arrive = st('주차'); t3 = tap['send'] + arrive - st('보내기'); play(t3, 'store', arrive); out_ = st('내림'); t4 = t3 + (out_ - arrive) / 1.18; play(t4, 'store', out_); end4 = t4 + 1.75; play(end4, 'store', min(out_ + 1.75, marks['store']['sec']))
L['search'] = end4 + 0.15; z3 = end4 - 0.6
f1 = L['search'] + 0.55 - m('find', '치기'); play(max(f1, end4 + 0.18), 'find', max(0, end4 + 0.18 - f1)); play(f1 + marks['find']['sec'], 'find', marks['find']['sec'])
L['data'] = L['search'] + sec('search') + 0.4; w1 = L['data'] - 0.12; play(w1, 'week', 0); play(w1 + marks['week']['sec'], 'week', marks['week']['sec'])
o0 = L['data'] + sec('data') + 0.45; L['outro'] = o0 + 0.35; end = L['outro'] + sec('outro') + 2.6
S['demo'] = dict(start=d0, end=o0 + 0.4, z=4, fade=0.3); S['outro'] = dict(start=o0, end=end + 1, z=5, fade=0.35)

def lines_at(k, *keys): return [round(L[k] + (at(k, x) if isinstance(x, str) else at(k, *x)) - 0.06, 3) for x in keys]
say = {
    'hook': dict(**{'from': 0, 'to': S['hook']['end'] + 1}, lines=lines_at('hook', 'AI')),
    'name': dict(**{'from': n0, 'to': drop - 0.06}, lines=[L['title']]),
    'region': dict(**{'from': d0, 'to': L['answer'] - 0.05}, lines=lines_at('region', '지역', 'AI', '그', ('한', 1))),
    'answer': dict(**{'from': L['answer'] - 0.05, 'to': z1 + 0.25}, lines=lines_at('answer', '가게', '답')),
    'legend': dict(**{'from': z1 + 0.25, 'to': L['drive'] - 0.05}, lines=lines_at('legend', '빨간', '노란')),
    'drive': dict(**{'from': L['drive'] - 0.05, 'to': L['tilt'] - 0.05}, lines=lines_at('drive', '지도', '차가', '그', '딱지')),
    'tilt': dict(**{'from': L['tilt'] - 0.05, 'to': z2 + 0.2}, lines=lines_at('tilt', '입체', '비싼', '높이')),
    'lot': dict(**{'from': z2 + 0.2, 'to': L['lot'] + at('lot', '길') - 0.12}, lines=lines_at('lot', '대신', '알려')),
    'route': dict(**{'from': L['lot'] + at('lot', '길') - 0.12, 'to': t3 + 0.35}, lines=lines_at('lot', '길', '바로')),
    'search': dict(**{'from': L['search'] - 0.1, 'to': L['data'] - 0.1}, lines=lines_at('search', '찾는', '따로', '전국', '이름')),
    'data': dict(**{'from': L['data'] - 0.1, 'to': o0 + 1}, lines=lines_at('data', '추천', '매주', '매주', '금지', '공공', '공공')),
    'park': dict(**{'from': t3 + 0.35, 'to': z3 + 0.3}, lines=[t4 - 1.35, t4 - 1.0]),
}
ring = dict(at=L['lot'] + at('lot', '길') + 0.1, end=t3 - 0.1, box=[16, 772, 358, 56])
R = lambda o: {k: R(v) for k, v in o.items()} if isinstance(o, dict) else [R(v) for v in o] if isinstance(o, list) else round(o, 3) if isinstance(o, float) else o
T = R(dict(end=end, slap=slap, drop=drop, fact=F, scenes=S, say=say, outroSay=L['outro'], zoom=[dict(at=z1 + 0.05, to=1), dict(at=z2 - 0.05, to=0), dict(at=t3 - 0.15, to=1), dict(at=z3, to=0)], play=P, ring=ring, low=[z2 - 0.1, t3 + 0.9], source=[f0 + 0.3, n0],
    clips={k: round(v['sec'] * 30) for k, v in marks.items()}, taps=[tap['seoul'], s0 + pk('중구'), s0 + pk('중식'), tap['shop'], tap['curb'], t2 - (q - st('금지')), tap['tilt'], tap['send']], stick=[tap['curb'] + st('딱지') - g, t2], door=t4 - 0.75, park=t3, lines=L))
json.dump(T, open(os.path.join(out, 'timeline.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(dict(tempo=tempo, lines=[dict(id=k, at=round(L[k], 3), sec=round(sec(k), 3), wav=W[k]['wav']) for k in lines]), open(os.path.join(out, 'voice.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
week = sorted(d for d in os.listdir(os.path.join(root, 'data', 'genrank')) if d[:2] == '20')[-1]
bits = [int(bool(a['park'])) for q in sorted(glob.glob(os.path.join(root, 'data', 'genrank', week, 'q', '*.json'))) for a in load(q)['answers']]
json.dump(bits, open(os.path.join(out, 'answers.json'), 'w'))

# 유튜브에 따로 올리는 자막. 한 줄씩 말하는 때에 맞춘다
tc = lambda s: '%02d:%02d:%02d,%03d' % (s // 3600, s % 3600 // 60, s % 60, round(s % 1 * 1000) % 1000)
SPLIT = {'hook': '과태료', 'fact': '맛집', 'zero': '금지', 'region': '그', 'legend': '노란', 'drive': '그', 'tilt': '비싼', 'lot': '길', 'search': '전국', 'data': '금지'}
rows = []
for k, l in lines.items():
    a, b = L[k], L[k] + sec(k)
    if len(l['sub']) == 1: rows.append((a, b + 0.25, l['sub'][0])); continue
    c = L[k] + at(k, SPLIT[k]) - 0.05; rows += [(a, c, l['sub'][0]), (c, b + 0.25, l['sub'][1])]
rows = [(a, min(b, rows[i + 1][0]) if i + 1 < len(rows) else b, x) for i, (a, b, x) in enumerate(rows)]
open(os.path.join(out, 'ddakji.srt'), 'w', encoding='utf-8').write('\n'.join(f'{i}\n{tc(a)} --> {tc(b)}\n{x}\n' for i, (a, b, x) in enumerate(rows, 1)))
print('길이', round(end, 2), '초 / 답', len(bits), '주차', sum(bits)); print({k: round(v, 2) for k, v in L.items()}); print('딱지', round(slap, 2), '이름', round(drop, 2), '줌', [round(z['at'], 2) for z in T['zoom']])
