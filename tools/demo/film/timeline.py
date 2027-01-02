# 시연 영상의 시간표를 만든다. 고른 음성(takes.json)의 낱말이 나오는 때에 화면과 글을 맞춘다.
#   python timeline.py <음성 폴더(say1-a-u3.wav 이 든 곳)> <녹화 폴더(marks.json)> <저장할 폴더>
# 음성은 여러 줄을 한 호흡으로 이어 읽힌 묶음이다. 줄 사이의 쉼 한가운데를 자르고, 화면이 더 필요한 자리에서만 쉼을 늘린다. 빠르기는 바꾸지 않는다.
# 남기는 것: timeline.json(그림), voice.json(줄마다 쓸 소리와 때), answers.json(답마다 주차를 말했는가), ddakji.srt(유튜브 자막)
import glob, json, os, re, sys
import numpy as np, soundfile as sf
voice, shots, out = sys.argv[1:4]; here = os.path.dirname(os.path.abspath(__file__)); demo = os.path.dirname(here); root = os.path.dirname(os.path.dirname(demo))
os.makedirs(out, exist_ok=True); load = lambda p: json.load(open(p, encoding='utf-8'))
lines, take, marks = load(os.path.join(demo, 'script.json'))['lines'], load(os.path.join(demo, 'takes.json')), load(os.path.join(shots, 'marks.json'))
FIRST = dict(hook='에이아이한테', fact='그래서', bill='말', title='그래서', home='열면', early='원래', over='넘겨', send='그래서', got='친구는', find='갈', drive='지도', stand='휴대폰', data='추천', outro='약속')      # 줄마다 첫 낱말
W = {}
for t, pick in take.items():
    base = os.path.join(voice, pick); w, sr = sf.read(base + '.wav', dtype='float32'); mine = [l['id'] for l in lines if l['take'] == t]
    n = int(sr * 0.01); e = np.array([np.sqrt(np.mean(w[i:i + n] ** 2)) for i in range(0, len(w) - n, n)]); quiet = e < max(np.percentile(e, 95) * 0.06, 0.003); words = []
    for word, a, b in load(base + '.json')['words']:            # 받아쓰기는 낱말 앞의 쉼까지 낱말로 친다. 마지막 쉼이 끝나는 곳을 낱말의 처음으로 본다
        on, run = a, 0
        for q in range(max(0, int(a * 100) - 3), max(int(a * 100), min(len(quiet), int(b * 100) - 10))):
            run = run + 1 if quiet[q] else 0
            if run >= 8: on = (q + 1) / 100
        if not words: on = float(np.argmin(quiet)) / 100                  # 묶음의 첫 낱말은 처음 소리가 나는 곳부터다. '휴대폰'의 '대'처럼 낱말 안에서 잠깐 조용한 곳에 속지 않는다
        words.append((word, on, b))
    heads, i = [], 0
    for k in mine:
        while not words[i][0].startswith(FIRST[k]): i += 1
        heads.append(i); i += 1
    cuts = [max(0, words[heads[0]][1] - 0.06)] + [(words[h - 1][2] + words[h][1]) / 2 if words[h][1] - words[h - 1][2] > 0.02 else max(words[h][1] - 0.12, words[h - 1][1] + 0.1) for h in heads[1:]] + [min(len(w) / sr, words[-1][2] + 0.22)]
    for x, k in enumerate(mine): W[k] = dict(a=cuts[x], b=cuts[x + 1], wav=os.path.abspath(base + '.wav'), take=t, words=[(q, s - cuts[x], z - cuts[x]) for q, s, z in words[heads[x]:(heads + [len(words)])[x + 1]]])
def at(k, key, n=0):                                               # 그 말이 시작되는 때. 받아쓰기의 띄어쓰기는 그때그때 달라서 붙여 놓고 찾는다
    text, when = '', []
    for w, a, _ in W[k]['words']: c = re.sub(r'[^0-9A-Za-z가-힣]', '', w); text += c; when += [a] * len(c)
    return when[[i.start() for i in re.finditer(key, text)][n]]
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
# 3. 말하지 않은 딱지 값: 딱지가 하나씩 붙으며 1억이 넘어간다
L['bill'] = L['fact'] + sec('fact') + 0.55; b0 = L['bill'] - 0.2; B = dict(start=L['bill'] + 0.15, full=L['bill'] + at('bill', '일억') + 0.75, week=L['bill'] + at('bill', '이번') - 0.06)
# 4. 이름
L['title'] = L['bill'] + sec('bill') + 0.7; n0 = L['title'] - 0.35; drop = L['title'] + at('title', '딱지'); S['fact'] = dict(start=f0, end=b0 + 0.3, z=2, fade=0.28); S['bill'] = dict(start=b0, end=n0 + 0.3, z=3, fade=0.25); S['name'] = dict(start=n0, end=drop + 2.3, z=4, fade=0.25)
# 5. 첫 화면: 차가 와서 서고 딱지가 붙는다. [딱지 넘기기]를 누르면 넘어가며 제목과 값이 바뀌고 차가 댈 곳으로 간다
d0 = drop + 1.55; L['home'] = d0 + 0.75; stamp = L['home'] + at('home', '소방시설') - 0.05; h0 = stamp - m('home', '도착'); play(d0, 'home', 0); play(h0, 'home', 0); e3 = L['home'] + sec('home') + 0.25; play(e3, 'home', m('home', '누름') - 0.8)
L['early'] = e3 + 0.1; L['over'] = L['early'] + sec('early') + 0.3; k1 = L['over'] + at('over', '보면') + 0.05; q1, q2 = m('home', '누름'), m('home', '넘어감'); k2 = k1 + q2 - q1; play(k1 - 0.4, 'home', q1 - 0.4); play(k1, 'home', q1); play(k2, 'home', q2)
t5 = max(k2 + 2.0, L['over'] + at('over', '주차장') - 0.1); q5 = m('home', '주차'); play(k2 + 0.62, 'home', q2 + 0.62); play(t5, 'home', q5); out5 = m('home', '내림'); t6 = t5 + 0.8; play(t6, 'home', out5 - 0.25); e4 = max(t6 + 1.5, L['over'] + sec('over') + 0.2); play(e4, 'home', out5 + e4 - t6 - 0.25)
# 6. 보내기: 보내는 화면, 받은 친구의 화면
z5 = e4 - 0.55; L['send'] = e4 + 0.05; t7 = L['send'] + at('send', '보내') - 0.05; qs, q7 = m('send', '손댐'), m('send', '보내기'); rip = t7 + 0.5; ts = rip - (q7 - qs); play(e4 + 0.02, 'send', 0); play(ts, 'send', qs); L['got'] = L['send'] + sec('send') + 0.35; c7 = L['got'] - 0.3; play(c7, 'send', min(q7 + c7 - rip, marks['send']['sec']))      # rip: 딱지가 뜯기는 때
k3 = L['got'] + at('got', '넘기기만') + 0.1; a7, q8, q9 = m('sent', '딱지'), m('sent', '누름'), m('sent', '넘어감'); play(c7 + 0.01, 'sent', a7 + 0.5); play(k3 - 0.4, 'sent', q8 - 0.4); play(k3, 'sent', q8); k4 = k3 + q9 - q8; play(k4, 'sent', q9); play(k4 + 0.62, 'sent', q9 + 0.62)
t8a = max(k4 + 1.9, L['got'] + at('got', '어디다') + 0.1); play(t8a, 'sent', m('sent', '주차')); e5 = max(t8a + 1.3, L['got'] + sec('got') + 0.3); play(e5, 'sent', min(m('sent', '주차') + e5 - t8a, marks['sent']['sec']))
# 7. 이름으로 찾기
L['find'] = e5 + 0.05; q6 = m('find', '입력'); t8 = L['find'] + at('find', '있으면') + 0.05; play(e5 + 0.02, 'find', 0); play(t8, 'find', q6); play(t8 + 0.35, 'find', m('find', '치기')); r7 = m('find', '결과'); t9 = L['find'] + said('find') + 0.1; play(t9, 'find', r7)
t10 = t9 + 0.7; play(t10 - 0.02, 'find', r7 + 0.6); play(t10, 'find', m('find', '가게')); s0 = t10 + 0.42; play(s0, 'find', m('find', '가게') + 0.42)
# 8. 지도를 눌러 세워 보기
play(s0 + 0.01, 'store', 0); a6 = m('store', '도착'); play(s0 + 1.55, 'store', a6); z6 = s0 + 1.95; play(z6, 'store', a6 + 0.4); play(z6 + 0.9, 'store', m('store', '지도'))
L['drive'] = z6 + 0.7 - at('drive', '지도'); t11 = max(z6 + 0.95, L['drive'] + at('drive', '누르면') - 0.05); q10 = m('store', '길가'); play(t11 - 0.02, 'store', m('store', '지도') + 0.05); play(t11, 'store', q10); b10 = m('store', '딱지'); u10 = t11 + (b10 - q10) / 1.12; play(u10, 'store', b10)
t12 = max(u10 + 0.35, L['drive'] + at('drive', '빨간') - 0.15); q11 = m('store', '금지'); play(t12 - 0.02, 'store', b10 + 0.4); play(t12, 'store', q11); b11 = m('store', '딱지 둘'); u11 = t12 + (b11 - q11) / 1.25; play(u11, 'store', b11)
# 9. 휴대폰을 세우면 골목이 일어선다. 누워 있던 휴대폰 그림도 같은 빠르기로 선다
e6 = max(L['drive'] + sec('drive') + 0.1, u11 + 0.6); q12, q13 = m('store', '입체'), m('store', '세우기'); z8 = e6 - 0.1; L['stand'] = e6 + 0.3; play(e6, 'store', b11 + 0.6); play(e6 + 0.02, 'store', q12); u12 = L['stand'] + at('stand', '세우면') + 0.05; play(u12 - 0.02, 'store', q13 - 0.03); play(u12, 'store', q13); e7 = max(u12 + 2.9, L['stand'] + sec('stand') + 0.6); play(e7, 'store', min(q13 + e7 - u12, marks['store']['sec']))
# 10. 자료
play(e7 + 0.02, 'list', 0); L['data'] = e7 + 0.05; t16 = L['data'] + at('data', '금지') - 0.35; q16 = m('list', '찾은 것'); play(t16 - 0.02, 'list', q16 - 0.03); play(t16, 'list', q16)
o0 = L['data'] + sec('data') + 0.4; play(o0 + 0.4, 'list', min(q16 + (o0 + 0.4 - t16), marks['list']['sec'])); L['outro'] = o0 + 0.4; end = L['outro'] + sec('outro') + 2.9
S['demo'] = dict(start=d0, end=o0 + 0.4, z=5, fade=0.3); S['outro'] = dict(start=o0, end=end + 1, z=6, fade=0.35)

on = lambda k, *keys: [round(L[k] + (at(k, x) if isinstance(x, str) else at(k, *x)) - 0.06, 3) for x in keys]
span = lambda a, b, ls: {'from': a, 'to': b, 'lines': ls}
h2, h3 = L['hook'] + at('hook', '근데') - 0.08, L['hook'] + at('hook', '한마디도') - 0.08
say = {
    'h1': span(0, h2, on('hook', '에이아이')), 'h2': span(h2, h3, [h2]), 'h3': span(h3, S['hook']['end'] + 1, [h3]),
    'name': span(n0, drop - 0.06, [L['title']]),
    'home': span(d0, L['home'] + at('home', '여기') - 0.1, on('home', '차가', '가게', '서')), 'fine': span(L['home'] + at('home', '여기') - 0.1, L['early'] - 0.05, on('home', '여기', '최대')),
    'early': span(L['early'] - 0.05, L['early'] + at('early', '이건') - 0.1, on('early', '원래', '(붙|붓)고')), 'pre': span(L['early'] + at('early', '이건') - 0.1, L['over'] - 0.05, on('early', '이건', '전날', '받아')),
    'over': span(L['over'] - 0.05, z5 + 0.2, on('over', '넘겨', '(팔|8)만', '(삼천|3840)', '주차장')),
    'send': span(z5 + 0.2, L['send'] + at('send', '거기') - 0.1, on('send', '그래서', '미리', '보내')), 'nag': span(L['send'] + at('send', '거기') - 0.1, c7, on('send', '거기', '잔소리')),
    'got': span(c7, L['got'] + at('got', '그럼') - 0.1, on('got', '친구', '넘기기')), 'where': span(L['got'] + at('got', '그럼') - 0.1, L['find'] - 0.1, on('got', '그럼', '되는지')),
    'find': span(L['find'] - 0.1, z6 + 0.2, on('find', '갈', '이름')), 'drive': span(z6 + 0.2, L['drive'] + at('drive', '빨간') - 0.1, on('drive', '지도', '차가', '서는데')),
    'red': span(L['drive'] + at('drive', '빨간') - 0.1, z8 + 0.1, on('drive', '빨간', '(1|일)분만')), 'stand': span(z8 + 0.1, L['data'] - 0.05, on('stand', '휴대폰', '골목')),
    'data': span(L['data'] - 0.05, o0 + 1, on('data', '추천', '매주', '매주', '금지', '공공', '공공')),
}
facts = load(os.path.join(root, 'data', 'genrank', sorted(d for d in os.listdir(os.path.join(root, 'data', 'genrank')) if d[:2] == '20')[-1], 'facts.json'))
ticks, k = [], 0                                                  # 딱지가 붙는 소리: 붙는 빠르기가 가장 빠른 가운데가 촘촘하게
while k < 26: u = (k + 0.5) / 26; ticks.append(B['start'] + (B['full'] - B['start']) * ((u / 4) ** (1 / 3) if u < 0.5 else 1 - ((1 - u) / 4) ** (1 / 3))); k += 1
T = dict(end=end, bill_ticks=ticks, slap=slap, drop=drop, fact=F, bill=dict(B, sum=facts['bill']['most'], places=facts['near']), scenes=S, say=say, outroSay=L['outro'], source=[f0 + 0.3, b0 + 0.1, n0], swap=c7,
    view=[dict(at=0, to='big'), dict(at=stamp - 1.2, to='card'), dict(at=L['early'] + at('early', '이건') - 0.3, to='big'), dict(at=z5, to='phone'), dict(at=e5 - 0.45, to='big'), dict(at=z6, to='map'), dict(at=z8, to='phone'), dict(at=e7 - 0.5, to='big')],
    play=P, ring=dict(at=L['data'] + at('data', '젠랭크') - 0.1, end=t16 - 0.1, box=marks['list']['boxes']['원본']), clips={k: round(v['sec'] * 30) for k, v in marks.items()},
    slaps=[], flips=[k2, k4], stand=dict(lay=z8 + 0.05, up=u12, over=u12 + 1.5),
    pulls=[[ts + 0.16, ts + m('send', '다 당김') - qs, rip]], taps=[k1, ts, k3, t8, t10, t11, t12, e6 + 0.02], stick=[stamp, u10, u11], lots=[t5, t8a], runs=[[h0, stamp], [k2 + 0.6, t5], [k4 + 0.6, t8a], [t11 + 0.25, u10], [t12 + 0.25, u11]], door=t6 + 0.9, lines=L)
R = lambda o: {k: R(v) for k, v in o.items()} if isinstance(o, dict) else [R(v) for v in o] if isinstance(o, list) else round(o, 3) if isinstance(o, float) else o
bad = [(P[i], P[i + 1]) for i in range(len(P) - 1) if P[i + 1][0] < P[i][0]]; assert not bad, ('때가 거꾸로 간다', bad)
json.dump(R(T), open(os.path.join(out, 'timeline.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(R(dict(lines=[dict(id=l['id'], take=l['take'], at=L[l['id']], a=W[l['id']]['a'], b=W[l['id']]['b'], wav=W[l['id']]['wav']) for l in lines])), open(os.path.join(out, 'voice.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
week = sorted(d for d in os.listdir(os.path.join(root, 'data', 'genrank')) if d[:2] == '20')[-1]
bits = [int(bool(a['park'])) for q in sorted(glob.glob(os.path.join(root, 'data', 'genrank', week, 'q', '*.json'))) for a in load(q)['answers']]
json.dump(bits, open(os.path.join(out, 'answers.json'), 'w'))

# 유튜브에 따로 올리는 자막. 한 줄씩 말하는 때에 맞춘다
tc = lambda s: '%02d:%02d:%02d,%03d' % (s // 3600, s % 3600 // 60, s % 60, round(s % 1 * 1000) % 1000)
SPLIT = dict(hook='근데', fact='주차', bill='많게는', home='여기', early='이건', over='주차장', send='거기', got='그럼', find='이름', drive='빨간', stand='골목', data='금지', outro='딱지'); rows = []
for l in lines:
    k = l['id']; a, b = L[k] + W[k]['words'][0][1], L[k] + said(k)
    if len(l['sub']) == 1: rows.append((a, b + 0.3, l['sub'][0])); continue
    c = L[k] + at(k, SPLIT[k]) - 0.05; rows += [(a, c, l['sub'][0]), (c, b + 0.3, l['sub'][1])]
rows = [(a, min(b, rows[i + 1][0]) if i + 1 < len(rows) else b, x) for i, (a, b, x) in enumerate(rows)]
open(os.path.join(out, 'ddakji.srt'), 'w', encoding='utf-8').write('\n'.join(f'{i}\n{tc(a)} --> {tc(b)}\n{x}\n' for i, (a, b, x) in enumerate(rows, 1)))
print('길이', round(end, 2), '초 / 답', len(bits), '주차', sum(bits)); print({k: round(v, 2) for k, v in L.items()}); print('딱지', round(slap, 2), '이름', round(drop, 2), '보는 꼴', [(round(z['at'], 2), z['to']) for z in T['view']])
