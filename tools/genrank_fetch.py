# GenRank.com API의 지역 질문 응답을 받아 raw/ 에 그대로 저장하고, 요약에는 수와 항목 이름만 적는다.
# 답 원문은 요약에 적지 않는다. raw/ 는 워크플로가 암호화해서만 내보낸다. 키는 어디에도 적지 않는다.
# 한도: 요청 하나가 분당 1회. /questions/results 는 돌려준 질문 하나마다 하루·한 달 한도를 1씩 쓴다.
import collections, json, os, re, sys, time, urllib.error, urllib.parse, urllib.request

KEY = (os.environ.get('GENRANK_API_KEY') or '').strip()
MODE = (os.environ.get('MODE') or 'plan').strip()          # plan: 구조, 한도, 질문 하나. fetch: 질문 응답까지
LEAVES = [s.strip() for s in (os.environ.get('LEAVES') or '').split(',') if s.strip()]
MAXQ = int((os.environ.get('MAX_QUESTIONS') or '120').strip() or 120)
BASE = os.environ.get('GENRANK_BASE') or 'https://www.genrank.com/api/v2'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'raw'

def say(s): print('- ' + s, flush=True)

if not KEY:
    say('GENRANK_API_KEY 비밀값이 없다. 저장소 Settings > Secrets and variables > Actions 에 넣고 다시 돌린다.'); sys.exit(0)
os.makedirs(OUT, exist_ok=True)
st = {'calls': 0, 'last': 0.0, 'per_min': 10, 'day_lim': None, 'day': None, 'mon_lim': None, 'mon': None, 'spent': 0}
HEAD = (('per_min', 'X-RateLimit-Limit'), ('day_lim', 'X-Quota-Limit'), ('day', 'X-Quota-Remaining'), ('mon_lim', 'X-Quota-Month-Limit'), ('mon', 'X-Quota-Month-Remaining'))

def note(h):
    for k, name in HEAD:
        try: st[k] = int(h.get(name))
        except (TypeError, ValueError, AttributeError): pass

def get(path, **q):
    q['language'] = 'ko'
    url = BASE + path + '?' + urllib.parse.urlencode(q)
    for attempt in (1, 2, 3):
        wait = st['last'] + 60.0 / max(1, st['per_min']) + 0.6 - time.time()
        if wait > 0: time.sleep(wait)
        st['last'] = time.time(); st['calls'] += 1
        req = urllib.request.Request(url, headers={'Authorization': 'Bearer ' + KEY, 'Accept': 'application/json', 'User-Agent': 'ddakji-probe (+https://github.com/mscho199927-beep/ddakji)'})
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                note(r.headers); return json.loads(r.read().decode('utf-8'))
        except urllib.error.HTTPError as e:
            note(e.headers)
            try: j = json.loads(e.read().decode('utf-8', 'replace'))
            except Exception: j = {}
            if not isinstance(j, dict): j = {}
            code = str(j.get('code') or '')
            if e.code == 429 and code == 'RATE_LIMITED' and attempt < 3:
                try: sec = int(j.get('retry_after_seconds') or 30)
                except (TypeError, ValueError): sec = 30
                time.sleep(min(max(sec, 1), 70) + 1); continue
            if e.code in (500, 502, 503, 504) and attempt < 3:
                time.sleep(20 * attempt); continue
            say('%s: HTTP %d %s %s' % (path, e.code, code, str(j.get('error') or '')[:100])); return None
        except Exception as e:
            if attempt < 3: time.sleep(15 * attempt); continue
            say('%s: 받지 못함 (%s)' % (path, type(e).__name__)); return None

def save(name, obj):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f: json.dump(obj, f, ensure_ascii=False)

def shape(o, d=0):
    if isinstance(o, dict):
        return '{' + ', '.join('%s: %s' % (k, shape(v, d + 1) if d < 2 else type(v).__name__) for k, v in list(o.items())[:24]) + '}'
    if isinstance(o, list): return '[%d: %s]' % (len(o), shape(o[0], d + 1) if o else '')
    return type(o).__name__

def room():      # 지금 더 써도 되는 하루·한 달 한도. 다른 일에 쓸 몫을 남긴다
    known = [v for v in (st['day'], st['mon']) if v is not None]
    left = min(known) if known else 100 - st['spent']
    return left - (10 if (st['day_lim'] or 100) <= 100 else 50)

def limits():
    return '분당 %s, 하루 %s (남은 %s), 한 달 %s (남은 %s)' % (st['per_min'], st['day_lim'], st['day'], st['mon_lim'], st['mon'])

def mid(a): return sorted(a)[len(a) // 2] if a else 0
def top(c, n=40): return ', '.join('%s=%d' % (k, v) for k, v in c.most_common(n))
PARK, BAN = re.compile('주차|발레|파킹'), re.compile('주정차|과태료|단속|불법 ?주차|견인')

def main():
    say('출처 GenRank.com. 방식 %s, leaf %s, 질문 위 한계 %d' % (MODE, ','.join(LEAVES) or '전부', MAXQ))
    reg = get('/regions'); st['spent'] += 1
    if not isinstance(reg, dict): return
    save('regions.json', reg)
    say('한도: ' + limits())
    regions = [r for r in (reg.get('regions') or []) if isinstance(r, dict)]
    pairs = [(str(l.get('key')), r, l) for r in regions for l in (r.get('leaves') or []) if isinstance(l, dict) and l.get('key')]
    say('/regions 모양: ' + shape(reg)[:900])
    say('지역 %d곳 (level: %s). 질문이 있는 지역 %d곳. leaf-지역 짝 %d개' % (len(regions), top(collections.Counter(str(r.get('level')) for r in regions)), sum(1 for r in regions if r.get('leaves')), len(pairs)))
    say('leaf별 지역 수: ' + top(collections.Counter(k for k, _, _ in pairs)))
    say('published: %s. weeks_measured: %s' % (top(collections.Counter(str(l.get('published')) for _, _, l in pairs)), top(collections.Counter(str(l.get('weeks_measured')) for _, _, l in pairs), 12)))
    say('지역 이름 예: ' + ', '.join('%s(%s, %s)' % (r.get('name_ko'), r.get('slug'), r.get('level')) for r in regions[:12]))
    runs = get('/runs', scope='regional', weeks=4); st['spent'] += 1
    if isinstance(runs, dict):
        save('runs.json', runs)
        say('/runs 모양: ' + shape(runs)[:700])
        say('지역 측정 주: ' + ', '.join('%s(%s, %s/%s)' % (x.get('week_start'), x.get('status'), x.get('questions_completed'), x.get('questions_total')) for x in (runs.get('runs') or [])[:8] if isinstance(x, dict)))
    groups = collections.OrderedDict()
    for k, r, _ in pairs:
        if LEAVES and k not in LEAVES: continue
        groups.setdefault(k, []).append('%s--%s' % (k, r.get('slug')))
    order = []
    while any(groups.values()):
        for k in list(groups):
            if groups[k]: order.append(groups[k].pop(0))
    want = order[:1] if MODE != 'fetch' else order[:MAXQ]
    results, missing, i, n = [], [], 0, 0
    while i < len(want):
        size = min(50, len(want) - i, room())
        if size < 1:
            say('한도가 모자라 질문 %d개에서 멈춘다' % i); break
        res = get('/questions/results', slugs=','.join(want[i:i + size]))
        if not isinstance(res, dict): break
        save('results-%03d.json' % n, res); n += 1
        got = [x for x in (res.get('results') or []) if isinstance(x, dict)]
        st['spent'] += len(got); results += got; missing += list(res.get('missing') or [])
        if i == 0:
            say('/questions/results 모양: ' + shape(res)[:500])
            if got:
                say('질문 하나의 모양: ' + shape(got[0])[:1500])
                rs = [r for r in (got[0].get('responses') or []) if isinstance(r, dict)]
                if rs:
                    say('답 하나의 모양: ' + shape(rs[0])[:900])
                    for name in ('entities', 'citations'):
                        v = next((r.get(name) for r in rs if r.get(name)), None)
                        if v: say('%s 하나의 모양: %s' % (name, shape(v[0])[:500]))
                say('cells_4w 모양: ' + shape(got[0].get('cells_4w'))[:500])
        i += size
    say('고른 질문 %d개 가운데 %d개를 받았다 (짝은 모두 %d개). missing %d개 %s' % (len(want), len(results), len(order), len(missing), missing[:5]))
    if MODE != 'fetch' and results:      # 나머지 두 경로의 모양만 본다
        slug = (results[0].get('question') or {}).get('slug') or want[0]
        h = get('/questions/%s/history' % urllib.parse.quote(str(slug), safe='')); st['spent'] += 1
        if isinstance(h, dict):
            save('history-sample.json', h); say('/questions/{slug}/history 모양: ' + shape(h)[:700])
        ent = next((e for r in (results[0].get('responses') or []) for e in (r.get('entities') or []) if isinstance(e, dict)), None)
        if ent:
            d = get('/entities/%s' % urllib.parse.quote(str(ent.get('id') or ent.get('slug')), safe='')); st['spent'] += 1
            if isinstance(d, dict):
                save('entity-sample.json', d); say('/entities/{id} 모양: ' + shape(d)[:900])
    status, roles, hist, weeks = collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter()
    names, per_q, lens, cites, models, four, park, ban = {}, [], [], [], {}, set(), 0, 0
    for q in results:
        weeks[str(q.get('week_start'))] += 1; seen = collections.defaultdict(set)
        for m in q.get('models') or []:
            if isinstance(m, dict): models[str(m.get('model_id'))] = m.get('name')
        for r in q.get('responses') or []:
            if not isinstance(r, dict): continue
            status[str(r.get('status'))] += 1
            t = r.get('response_text') or ''; lens.append(len(t)); park += bool(PARK.search(t)); ban += bool(BAN.search(t))
            cites.append(len(r.get('citations') or []))
            for e in r.get('entities') or []:
                if not isinstance(e, dict): continue
                k = e.get('id') or e.get('slug'); roles[str(e.get('role'))] += 1; seen[k].add(r.get('model_id')); names[k] = e.get('name')
        per_q.append(len(seen))
        for ms in seen.values(): hist[len(ms)] += 1
        c4 = q.get('cells_4w')
        for c in (c4.get('cells') if isinstance(c4, dict) else None) or []:
            if isinstance(c, dict) and c.get('entity_id') is not None: four.add(c.get('entity_id'))
    say('받은 질문 %d개 (측정 주 %s). AI %d곳: %s' % (len(results), top(weeks), len(models), ', '.join(str(v) for v in models.values())))
    say('답 %d편 (상태 %s). 길이는 보통 %d자, 인용 주소는 답 하나에 보통 %d개' % (sum(status.values()), top(status), mid(lens), mid(cites)))
    say('이번 주에 답에 나온 서로 다른 가게 %d곳. 질문 하나에 보통 %d곳, 많으면 %d곳. 4주 묶음(cells_4w)에 든 가게 %d곳' % (len(names), mid(per_q), max(per_q or [0]), len(four)))
    say('가게를 말한 AI 수별 가게 수: ' + ', '.join('%d곳=%d' % (k, hist[k]) for k in sorted(hist)))
    say('주차를 말한 답 %d편, 금지·과태료·단속을 말한 답 %d편' % (park, ban))
    say('가게의 role 값: ' + top(roles))
    say('가게 이름 예 (출처 GenRank.com): ' + ', '.join(str(v) for v in list(names.values())[:15]))
    save('meta.json', {'fetched_at': time.strftime('%Y-%m-%dT%H:%M:%SZ', time.gmtime()), 'mode': MODE, 'leaves': LEAVES, 'max_questions': MAXQ, 'pairs': len(order), 'wanted': want, 'got': len(results), 'missing': missing, 'calls': st['calls'], 'limits': {k: st[k] for k, _ in HEAD}})

try:
    main()
except Exception as e:
    say('도중에 멈췄다: %s %s' % (type(e).__name__, str(e)[:200]))
say('API를 %d번 불렀다. 한도: %s' % (st['calls'], limits()))
