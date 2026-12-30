# GenRank.com API의 실제 응답 모양과 수를 센다. 답 원문은 남기지 않고, 수와 가게 이름 몇 개만 적는다.
import collections, json, os, re, sys, urllib.error, urllib.parse, urllib.request
KEY = os.environ.get('GENRANK_API_KEY', '')
if not KEY:
    print('- GENRANK_API_KEY 비밀값이 아직 없다. 저장소 Settings > Secrets and variables > Actions 에 넣고 다시 돌린다.'); sys.exit(0)
B = 'https://www.genrank.com/api/v2'; calls = [0]

def get(path, **q):
    calls[0] += 1; q['language'] = 'ko'
    req = urllib.request.Request(B + path + '?' + urllib.parse.urlencode(q), headers={'Authorization': 'Bearer ' + KEY, 'Accept': 'application/json', 'User-Agent': 'ddakji-probe'})
    try:
        with urllib.request.urlopen(req, timeout=90) as r: return json.loads(r.read().decode())
    except urllib.error.HTTPError as e:
        print('- %s: HTTP %d %s' % (path, e.code, e.read().decode('utf-8', 'replace')[:160].replace('\n', ' '))); return None

def shape(o, d=0):
    if isinstance(o, dict): return '{' + ', '.join('%s: %s' % (k, shape(v, d + 1) if d < 3 else type(v).__name__) for k, v in list(o.items())[:16]) + '}'
    if isinstance(o, list): return '[%d: %s]' % (len(o), shape(o[0], d + 1) if o else '')
    return type(o).__name__

def lists_with(o, key, depth=0):      # key를 가진 객체들의 목록을 어디에 있든 찾는다
    if isinstance(o, list) and o and isinstance(o[0], dict) and key in o[0]: return o
    if isinstance(o, dict) and depth < 4:
        for v in o.values():
            r = lists_with(v, key, depth + 1)
            if r: return r
    return None

def mid(a): return sorted(a)[len(a) // 2] if a else 0

reg = get('/regions'); print('- /regions 모양: `%s`' % shape(reg)[:700])
runs = get('/runs'); print('- /runs 모양: `%s`' % shape(runs)[:500])
regions = lists_with(reg, 'leaves') or []
slugs = ['%s--%s' % (l.get('key'), r.get('slug')) for r in regions for l in (r.get('leaves') or [])]
print('- 지역 %d곳, 질문 주소 %d개. 예: %s' % (len(regions), len(slugs), ', '.join(slugs[:3])))
print('- 측정 주: %s' % ', '.join('%s(%s)' % (x.get('week_start'), x.get('status')) for x in (lists_with(runs, 'status') or [])[:6]))
qs, shown = [], False
for i in range(0, len(slugs), 50):
    res = get('/questions/results', slugs=','.join(slugs[i:i + 50]))
    if res is None: continue
    if not shown: shown = True; print('- /questions/results 모양: `%s`' % shape(res)[:1400])
    qs += lists_with(res, 'responses') or []
PARK, BAN = re.compile('주차|발레|파킹'), re.compile('주정차|과태료|단속|불법 ?주차|견인')
status, roles, hist, weeks = collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter()
names, per_q, lens, models, park, ban = {}, [], [], set(), 0, 0
for q in qs:
    weeks[str(q.get('week_start'))] += 1; seen = collections.defaultdict(set)
    for r in q.get('responses') or []:
        status[str(r.get('status'))] += 1; models.add(str(r.get('model_id')))
        t = r.get('response_text') or ''; lens.append(len(t)); park += bool(PARK.search(t)); ban += bool(BAN.search(t))
        for e in r.get('entities') or []:
            k = e.get('slug') or e.get('id'); roles[str(e.get('role'))] += 1; seen[k].add(r.get('model_id')); names[k] = e.get('name')
    per_q.append(len(seen))
    for ms in seen.values(): hist[len(ms)] += 1
print('- 질문 %d개 (측정 주 %s), AI %d곳, 답 %d편 (상태 %s)' % (len(qs), dict(weeks), len(models), sum(status.values()), dict(status)))
print('- 서로 다른 가게 %d곳. 질문 하나에 보통 %d곳, 많으면 %d곳' % (len(names), mid(per_q), max(per_q or [0])))
print('- 가게를 권한 AI 수별 가게 수: %s' % ', '.join('%d곳이 권함=%d' % (k, hist[k]) for k in sorted(hist)))
print('- 답 길이는 보통 %d자. 주차를 말한 답 %d편, 금지·과태료·단속을 말한 답 %d편' % (mid(lens), park, ban))
print('- 가게의 role 값: %s' % dict(roles))
print('- 가게 이름 예: %s' % ', '.join(str(v) for v in list(names.values())[:15]))
print('- API를 %d번 불렀다' % calls[0])
