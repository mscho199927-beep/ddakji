# 시연 영상의 시간표를 만든다. 고른 음성(takes.json)의 낱말이 나오는 때에 화면과 글을 맞춘다.
#   python timeline.py <음성 폴더(say1-a-u3.wav 이 든 곳)> <녹화 폴더(marks.json)> <저장할 폴더>
# 음성은 여러 줄을 한 호흡으로 이어 읽힌 묶음이다. 줄 사이의 쉼 한가운데를 자르고, 화면이 더 필요한 자리에서만 쉼을 늘린다. 빠르기는 바꾸지 않는다.
# 남기는 것: timeline.json(그림), voice.json(줄마다 쓸 소리와 때), answers.json(답마다 주차를 말했는가), ddakji.srt(유튜브 자막)
import glob, json, os, sys
import numpy as np, soundfile as sf
voice, shots, out = sys.argv[1:4]; here = os.path.dirname(os.path.abspath(__file__)); demo = os.path.dirname(here); root = os.path.dirname(os.path.dirname(demo))
os.makedirs(out, exist_ok=True); load = lambda p: json.load(open(p, encoding='utf-8'))
lines, take, marks = load(os.path.join(demo, 'script.json'))['lines'], load(os.path.join(demo, 'takes.json')), load(os.path.join(shots, 'marks.json'))
FIRST = dict(hook='에이아이한테', fact='그래서', title='그래서', home='열면', when='언제', flip='딱지', find='갈', drive='지도', tilt='비싼', send='차', data='추천', outro='약속')      # 줄마다 첫 낱말
W = {}
for t, pick in take.items():
    base = os.path.join(voice, f'say1-{t}-{pick}'); w, sr = sf.read(base + '.wav', dtype='float32'); mine = [l['id'] for l in lines if l['take'] == t]
    n = int(sr * 0.01); e = np.array([np.sqrt(np.mean(w[i:i + n] ** 2)) for i in range(0, len(w) - n, n)]); quiet = e < max(np.percentile(e, 95) * 0.06, 0.003); words = []
    for word, a, b in load(base + '.json')['words']:            # 받아쓰기는 낱말 앞의 쉼까지 낱말로 친다. 마지막 쉼이 끝나는 곳을 낱말의 처음으로 본다
        on, run = a, 0
        for q in range(max(0, int(a * 100) - 3), max(int(a * 100), min(len(quiet), int(b * 100) - 10))):
            run = run + 1 if quiet[q] else 0
            if run >= 8: on = (q + 1) / 100
        words.append((word, on, b))
    heads, i = [], 0
    for k in mine:
        while not words[i][0].startswith(FIRST[k]): i += 1
        heads.append(i); i += 1
    cuts = [max(0, words[0][1] - 0.06)] + [(words[h - 1][2] + words[h][1]) / 2 if words[h][1] - words[h - 1][2] > 0.02 else max(words[h][1] - 0.12, words[h - 1][1] + 0.1) for h in heads[1:]] + [min(len(w) / sr, words[-1][2] + 0.22)]
    for x, k in enumerate(mine): W[k] = dict(a=cuts[x], b=cuts[x + 1], wav=os.path.abspath(base + '.wav'), take=t, words=[(q, s - cuts[x], z - cuts[x]) for q, s, z in words[heads[x]:(heads + [len(words)])[x + 1]]])
def at(k, key, n=0): return [w[1] for w in W[k]['words'] if key in w[0]][n]
sec = lambda k: W[k]['b'] - W[k]['a']
said = lambda k: W[k]['words'][-1][2]                            # 마지막 낱말이 끝나는 때
m = lambda clip, name: next(x[1] for x in marks[clip]['marks'] if x[0] == name)

L, S, P = {'hook': 0.5}, {}, []
def play(t, clip, s): P.append([round(t, 3), clip, round(s, 3)])
# 1. AI는 맛집은 잘 알려 준다. 그 앞에 대도 되는지는 말하지 않는다
L['fact'] = L['hook'] + sec('hook') + 0.45; slap = L['hook'] + at('hook', '한마디도') + 0.1; S['hook'] = dict(start=0, end=L['fact'] + 0.3, z=1)
# 2. 세어 본 것
f0 = L['fact'] - 0.12; g = lambda key, n=0: L['fact'] + at('fact', key, n)
F = dict(count=g('세어') - 0.1, full=g('이천') + 0.55, park=g('주차') - 0.1, ban=g('과태료') + 0.1, zero=g('한번') + 0.12)
# 3. 이름
L['title'] = L['fact'] + sec('fact') + 0.75; n0 = L['title'] - 0.35; drop = L['title'] + at('title', '딱지'); S['fact'] = dict(start=f0, end=n0 + 0.3, z=2, fade=0.28); S['name'] = dict(start=n0, end=drop + 2.3, z=3, fade=0.25)
# 4. 첫 화면: 차가 와서 서고, 때를 바꾸고, 뒤집는다
d0 = drop + 1.55; L['home'] = d0 + 0.75; stamp = L['home'] + at('home', '소방시설') - 0.05; h0 = stamp - m('home', '딱지'); play(d0, 'home', 0); play(h0, 'home', 0); play(stamp + 1.6, 'home', m('home', '딱지') + 1.6)
L['when'] = L['home'] + sec('home') + 0.55; t1 = L['when'] + at('when', '갈지') - 0.1; q1 = m('home', '때'); play(t1 - 0.02, 'home', m('home', '딱지') + 1.6); play(t1, 'home', q1)
t2 = L['when'] + at('when', '여는') + 0.05; q2 = m('home', '토요일'); play(t2, 'home', q2); t3 = L['when'] + said('when') + 0.35; q3 = m('home', '닫기'); play(min(t3, t2 + q3 - q2), 'home', q3 - 0.03); play(t3, 'home', q3)
L['flip'] = t3 + 0.95 - at('flip', '딱지'); t4 = L['flip'] + at('flip', '뒤집') + 0.1; q4 = m('home', '뒤집기'); play(min(t4, t3 + 0.9), 'home', q3 + 0.9); play(t4 - 0.02, 'home', q3 + 0.9); play(t4, 'home', q4)
t5 = L['flip'] + at('flip', '걸어서') + 0.05; q5 = m('home', '주차'); play(t5, 'home', q5); out5 = m('home', '내림'); t6 = t5 + 0.9; play(t6, 'home', out5 - 0.25); e4 = t6 + 1.75; play(e4, 'home', out5 + 1.5)
# 5. 이름으로 찾기
z4 = e4 - 0.55; L['find'] = e4 + 0.1; q6 = m('find', '입력'); t7 = L['find'] + at('find', '있으면') + 0.05; play(e4 + 0.02, 'find', 0); play(t7, 'find', q6); play(t7 + 0.35, 'find', m('find', '치기')); r7 = m('find', '결과'); t8 = L['find'] + said('find') + 0.1; play(t8, 'find', r7)
t9 = t8 + 0.75; play(t9 - 0.02, 'find', r7 + 0.6); play(t9, 'find', m('find', '가게')); s0 = t9 + 0.42; play(s0, 'find', m('find', '가게') + 0.42)
# 6. 지도를 눌러 세워 보기, 입체
play(s0 + 0.01, 'store', 0); a6 = m('store', '도착'); play(s0 + 1.75, 'store', a6); z5 = s0 + 2.15; play(z5, 'store', a6 + 0.4); play(z5 + 0.9, 'store', m('store', '지도'))
L['drive'] = z5 + 0.75 - at('drive', '지도'); t10 = max(z5 + 0.95, L['drive'] + at('drive', '누르면') - 0.05); q10 = m('store', '길가'); play(t10 - 0.02, 'store', m('store', '지도') + 0.05); play(t10, 'store', q10); b10 = m('store', '딱지'); u10 = t10 + (b10 - q10) / 1.12; play(u10, 'store', b10)
t11 = max(u10 + 0.35, L['drive'] + at('drive', '빨간') - 0.15); q11 = m('store', '금지'); play(t11 - 0.02, 'store', b10 + 0.4); play(t11, 'store', q11); b11 = m('store', '딱지 둘'); u11 = t11 + (b11 - q11) / 1.25; play(u11, 'store', b11)
L['tilt'] = max(L['drive'] + sec('drive') + 0.3, u11 + 0.55); t12 = L['tilt'] - 0.02; q12 = m('store', '입체'); play(t12 - 0.02, 'store', b11 + 0.6); play(t12, 'store', q12); e6 = L['tilt'] + said('tilt') + 1.5; play(e6, 'store', min(q12 + (e6 - t12), marks['store']['sec']))
# 7. 보내기: 보내는 화면, 받은 화면
z7 = e6 - 0.55; play(e6 + 0.02, 'send', 0); L['send'] = e6 + 0.1; t13 = L['send'] + at('send', '친구') + 0.1; q13 = m('send', '보내기'); play(t13, 'send', q13); c13 = L['send'] + at('send', '딱지') + 0.05; play(c13, 'send', min(q13 + (c13 - t13), marks['send']['sec']))
play(c13 + 0.01, 'sent', 0.4); a13 = m('sent', '딱지'); play(c13 + 1.5, 'sent', a13); t14 = max(L['send'] + said('send') + 0.25, c13 + 1.75); q14 = m('sent', '뒤집기'); play(t14 - 0.02, 'sent', a13 + 0.2); play(t14, 'sent', q14); q15 = m('sent', '주차'); t15 = t14 + (q15 - q14) / 1.5; play(t15, 'sent', q15); e7 = t15 + 0.75; play(e7, 'sent', q15 + 0.75)
# 8. 자료
play(e7 + 0.02, 'list', 0); L['data'] = e7 + 0.05; t16 = L['data'] + at('data', '금지') - 0.35; q16 = m('list', '찾은 것'); play(t16 - 0.02, 'list', q16 - 0.03); play(t16, 'list', q16)
o0 = L['data'] + sec('data') + 0.4; play(o0 + 0.4, 'list', min(q16 + (o0 + 0.4 - t16), marks['list']['sec'])); L['outro'] = o0 + 0.4; end = L['outro'] + sec('outro') + 2.9
S['demo'] = dict(start=d0, end=o0 + 0.4, z=4, fade=0.3); S['outro'] = dict(start=o0, end=end + 1, z=5, fade=0.35)

on = lambda k, *keys: [round(L[k] + (at(k, x) if isinstance(x, str) else at(k, *x)) - 0.06, 3) for x in keys]
span = lambda a, b, ls: {'from': a, 'to': b, 'lines': ls}
h2, h3 = L['hook'] + at('hook', '근데') - 0.08, L['hook'] + at('hook', '한마디도') - 0.08
say = {
    'h1': span(0, h2, on('hook', '에이아이')), 'h2': span(h2, h3, [h2]), 'h3': span(h3, S['hook']['end'] + 1, [h3]),
    'name': span(n0, drop - 0.06, [L['title']]),
    'home': span(d0, L['home'] + at('home', '여기') - 0.1, on('home', '차가', '가게', '서')), 'fine': span(L['home'] + at('home', '여기') - 0.1, L['when'] - 0.05, on('home', '여기', '팔만')),
    'when': span(L['when'] - 0.05, t3 + 0.35, on('when', '언제', '그때', '찾아')), 'flip': span(t3 + 0.35, L['find'] - 0.1, on('flip', '딱지', '차가', '가요', '걸어서')),
    'find': span(L['find'] - 0.1, z5 + 0.2, on('find', '갈', '이름')), 'drive': span(z5 + 0.2, L['drive'] + at('drive', '빨간') - 0.1, on('drive', '지도', '차가', '서는데')),
    'red': span(L['drive'] + at('drive', '빨간') - 0.1, L['tilt'] - 0.05, on('drive', '빨간', '1분만')), 'tilt': span(L['tilt'] - 0.05, z7 + 0.2, on('tilt', '비싼', '높이')),
    'send': span(z7 + 0.2, L['data'] - 0.05, on('send', '차', '딱지', '보내')), 'data': span(L['data'] - 0.05, o0 + 1, on('data', '추천', '매주', '매주', '금지', '공공', '공공')),
}
T = dict(end=end, slap=slap, drop=drop, fact=F, scenes=S, say=say, outroSay=L['outro'], source=[f0 + 0.3, n0],
    view=[dict(at=0, to='phone'), dict(at=stamp - 1.2, to='card'), dict(at=t1 - 0.75, to='phone'), dict(at=t3 + 0.15, to='card'), dict(at=z4, to='phone'), dict(at=z5, to='map'), dict(at=z7, to='phone'), dict(at=t14 - 0.05, to='low'), dict(at=e7 - 0.5, to='phone')],
    play=P, ring=dict(at=L['data'] + at('data', '젠랭크') - 0.1, end=t16 - 0.1, box=marks['list']['boxes']['원본']), clips={k: round(v['sec'] * 30) for k, v in marks.items()},
    taps=[t1, t2, t3, t4, t7, t9, t10, t11, t12, t13, t14], stick=[stamp, u10, u11, c13 + 1.5], flip=[t4, t14], lots=[t5, t15], runs=[[h0, stamp], [t4 + 0.2, t5], [t10 + 0.25, u10], [t11 + 0.25, u11], [t14 + 0.2, t15]], door=t6 + 0.9, lines=L)
R = lambda o: {k: R(v) for k, v in o.items()} if isinstance(o, dict) else [R(v) for v in o] if isinstance(o, list) else round(o, 3) if isinstance(o, float) else o
bad = [(P[i], P[i + 1]) for i in range(len(P) - 1) if P[i + 1][0] < P[i][0]]; assert not bad, ('때가 거꾸로 간다', bad)
json.dump(R(T), open(os.path.join(out, 'timeline.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(R(dict(lines=[dict(id=l['id'], take=l['take'], at=L[l['id']], a=W[l['id']]['a'], b=W[l['id']]['b'], wav=W[l['id']]['wav']) for l in lines])), open(os.path.join(out, 'voice.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
week = sorted(d for d in os.listdir(os.path.join(root, 'data', 'genrank')) if d[:2] == '20')[-1]
bits = [int(bool(a['park'])) for q in sorted(glob.glob(os.path.join(root, 'data', 'genrank', week, 'q', '*.json'))) for a in load(q)['answers']]
json.dump(bits, open(os.path.join(out, 'answers.json'), 'w'))

# 유튜브에 따로 올리는 자막. 한 줄씩 말하는 때에 맞춘다
tc = lambda s: '%02d:%02d:%02d,%03d' % (s // 3600, s % 3600 // 60, s % 60, round(s % 1 * 1000) % 1000)
SPLIT = dict(hook='근데', fact='주차', home='여기', when='그때', flip='차가', find='이름', drive='빨간', tilt='이렇게', send='딱지', data='금지', outro='딱지'); rows = []
for l in lines:
    k = l['id']; a, b = L[k] + W[k]['words'][0][1], L[k] + said(k)
    if len(l['sub']) == 1: rows.append((a, b + 0.3, l['sub'][0])); continue
    c = L[k] + at(k, SPLIT[k]) - 0.05; rows += [(a, c, l['sub'][0]), (c, b + 0.3, l['sub'][1])]
rows = [(a, min(b, rows[i + 1][0]) if i + 1 < len(rows) else b, x) for i, (a, b, x) in enumerate(rows)]
open(os.path.join(out, 'ddakji.srt'), 'w', encoding='utf-8').write('\n'.join(f'{i}\n{tc(a)} --> {tc(b)}\n{x}\n' for i, (a, b, x) in enumerate(rows, 1)))
print('길이', round(end, 2), '초 / 답', len(bits), '주차', sum(bits)); print({k: round(v, 2) for k, v in L.items()}); print('딱지', round(slap, 2), '이름', round(drop, 2), '보는 꼴', [(round(z['at'], 2), z['to']) for z in T['view']])
