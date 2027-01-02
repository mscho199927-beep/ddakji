# 올린 사이트를 아이폰의 사파리로 열어 보고 찍는다. GitHub Actions의 맥에 있는 아이폰 시뮬레이터를 쓴다(진짜 iOS와 진짜 사파리이고, 손에 쥔 기기는 아니다).
#   누르기와 재기는 사파리에 들어 있는 WebDriver로, 사진은 simctl로 상태 표시줄과 주소창까지 통째로 찍는다.
# 쓰는 법: python3 tools/phones/iphone.py <저장할 폴더>
import json, os, plistlib, re, subprocess, sys, time, urllib.error, urllib.request
from urllib.parse import quote

SITE, OUT = os.environ.get('SITE_URL', 'https://mscho199927-beep.github.io/ddakji'), sys.argv[1]
os.makedirs(OUT, exist_ok=True)
say = lambda *a: print(*a, flush=True)

def sh(*a, check=True, timeout=600):
    r = subprocess.run(a, capture_output=True, text=True, timeout=timeout)
    if check and r.returncode: raise RuntimeError(f"{' '.join(a)} → {r.returncode}\n{r.stdout[-800:]}\n{r.stderr[-800:]}")
    return r.stdout

# 가장 새 iOS에서 흔한 아이폰을 고른다
devices = json.loads(sh('xcrun', 'simctl', 'list', 'devices', 'available', '--json'))['devices']
runs = sorted(((tuple(int(x) for x in re.findall(r'\d+', k.split('.iOS-')[1])), v) for k, v in devices.items() if '.iOS-' in k and v), key=lambda x: x[0], reverse=True)
ver, phone = next((ver, d) for name in ('iPhone 17', 'iPhone 16', 'iPhone 15', 'iPhone 14') for ver, v in runs for d in v if d['name'] == name)
udid, ios = phone['udid'], '.'.join(map(str, ver)); say(f"- {phone['name']}, iOS {ios}")

# 한국어와 한국 시각으로 켠다
pref = os.path.expanduser(f'~/Library/Developer/CoreSimulator/Devices/{udid}/data/Library/Preferences/.GlobalPreferences.plist')
os.makedirs(os.path.dirname(pref), exist_ok=True)
p = plistlib.load(open(pref, 'rb')) if os.path.exists(pref) else {}
p.update(AppleLanguages=['ko-KR'], AppleLocale='ko_KR'); plistlib.dump(p, open(pref, 'wb'))
sh('xcrun', 'simctl', 'boot', udid, check=False); sh('xcrun', 'simctl', 'bootstatus', udid, '-b')
sh('xcrun', 'simctl', 'status_bar', udid, 'override', '--time', '21:41', '--dataNetwork', 'wifi', '--wifiMode', 'active', '--wifiBars', '3', '--cellularMode', 'active', '--cellularBars', '4', '--batteryState', 'charged', '--batteryLevel', '100', check=False)
def shot(name): sh('xcrun', 'simctl', 'io', udid, 'screenshot', '--type=png', os.path.join(OUT, f'iphone-{name}.png')); say(f'  찍음 {name}')

# 1. 사람이 여는 대로: 주소를 눌러 사파리로 연다
def keep(*a, times=8):                                     # 막 켠 시뮬레이터는 한동안 대답이 늦다. 될 때까지 다시 시킨다
    for i in range(times):
        try: return sh(*a, timeout=150)
        except (RuntimeError, subprocess.TimeoutExpired) as e: say(f'  ({i + 1}번째 안 됨: {str(e)[-160:].strip()!r})'); time.sleep(20)
    raise SystemExit('시뮬레이터가 대답하지 않는다')
time.sleep(40); keep('xcrun', 'simctl', 'launch', udid, 'com.apple.mobilesafari'); time.sleep(15)
keep('xcrun', 'simctl', 'openurl', udid, SITE + '/'); time.sleep(45)
sh('xcrun', 'simctl', 'terminate', udid, 'com.apple.mobilesafari', check=False); time.sleep(5)              # 처음 켠 사파리는 안내 말풍선을 띄운다. 껐다 켜면 나오지 않는다
def paint(path, name):                                     # 그래픽 장치가 없는 맥의 시뮬레이터는 화면 조각을 검게 남길 때가 있다. 어둡게 했다가 밝게 바꿔 다시 그리게 하며 세 번 찍는다
    for i in range(3):
        keep('xcrun', 'simctl', 'openurl', udid, SITE + path); time.sleep(40 if i == 0 else 25); shot(name if i == 0 else f'{name}-{i}')
        for look in ('dark', 'light'): sh('xcrun', 'simctl', 'ui', udid, 'appearance', look, check=False); time.sleep(3)
        time.sleep(4); shot(f'{name}-{i}r')
paint('/', 'open'); paint('/e/' + quote('오구반점-seoul-jung') + '/?sent=1', 'opensent')

# 2. 눌러 보고 재기
sh('sudo', 'safaridriver', '--enable', check=False)
log = open(os.path.join(OUT, 'safaridriver.log'), 'w'); drv = subprocess.Popen(['safaridriver', '-p', '4455'], stdout=log, stderr=log); time.sleep(3)
def wd(method, path, body=None, timeout=180):
    q = urllib.request.Request('http://127.0.0.1:4455' + path, None if body is None else json.dumps(body).encode(), {'Content-Type': 'application/json'}, method=method)
    try: return json.load(urllib.request.urlopen(q, timeout=timeout))['value']
    except urllib.error.HTTPError as e: raise RuntimeError(f'{method} {path} → {e.code} {e.read()[:600]!r}') from None

MEASURE = r'''
const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), c = getComputedStyle(e); return { top: Math.round(b.top + scrollY), left: Math.round(b.left), w: Math.round(b.width), h: Math.round(b.height), font: parseFloat(c.fontSize) + 'px ' + c.fontWeight, back: c.backgroundColor }; };
const seen = e => { const b = e.getBoundingClientRect(), s = getComputedStyle(e); return b.width > 1 && b.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && !e.closest('[hidden],[aria-hidden="true"],.maplibregl-ctrl'); };
const taps = [...document.querySelectorAll('a[href],button,summary,input')].filter(e => seen(e) && !(e.matches('a') && e.closest('p,small')) && !e.closest('.tdy-sub'));
return { ua: navigator.userAgent, w: innerWidth, h: innerHeight, dpr: devicePixelRatio, over: document.documentElement.scrollWidth - innerWidth, font: getComputedStyle(document.body).fontFamily.split(',')[0], loaded: [...document.fonts].filter(f => f.status === 'loaded').length,
  small: taps.map(e => [e.textContent.trim().slice(0, 20), (e.matches('.row-go') ? e.closest('.row,.won') : e).getBoundingClientRect()]).filter(([, b]) => b.height < 43.5 || b.width < 43.5).map(([t, b]) => `${t} ${Math.round(b.width)}x${Math.round(b.height)}`), taps: taps.length,
  at: { h1: r('h1'), map: r('.map-wrap'), ticket: r('.tk'), price: r('.tk-stub b'), turn: r('.tk-turn'), send: r('.btn'), search: r('.search') }, live: !!document.querySelector('.map-wrap.live'), canvas: !!document.querySelector('canvas'), slap: document.querySelector('.tk')?.dataset.slap, back: !!document.querySelector('.tk.back'),
  text: document.querySelector('main')?.innerText.slice(0, 500) };
'''
RULER = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'measure.mjs'), encoding='utf-8').read().split('export const measure = ', 1)[1].strip().rstrip(';')      # 글줄을 보는 자는 폭마다 잴 때 쓰는 것 그대로다
UNFOLD = "document.querySelectorAll('details').forEach(d => { d.open = true; }); document.querySelectorAll('.fold-body[hidden]').forEach(d => { d.hidden = false; });"
LINES = 'const m = (' + RULER + ')(); return { words: m.words, bad: Object.entries(m.lines).flatMap(([k, v]) => v.map(x => `${k}: ${x}`)) };'
# 지도를 눌러 차를 옮기고, 차 위의 말풍선이 한 줄로 제 틀 안에 드는지 본다. 안드로이드에서도 이 두 줄을 쓴다
POKE = '''const c = document.querySelector('.tdy-map canvas'), m = document.querySelector('.tdy-map').getBoundingClientRect(), t = document.querySelector('.tk').getBoundingClientRect(), x = m.left + 20 + (m.width - 60) * arguments[0], y = m.top + 66 + (Math.min(m.bottom, t.top) - m.top - 84) * arguments[1]; for (const k of ['mousedown', 'mouseup', 'click']) c.dispatchEvent(new MouseEvent(k, { bubbles: true, cancelable: true, view: window, clientX: x, clientY: y, button: 0, buttons: k === 'mousedown' ? 1 : 0 })); return [Math.round(x), Math.round(y)];'''
BUBBLE = '''const e = document.querySelector('.tagbox .hold > *'); if (!e) return null; const c = e.getBoundingClientRect(), g = document.createRange(), bad = []; for (const b of e.querySelectorAll('b')) { g.selectNodeContents(b); const r = [...g.getClientRects()]; if (new Set(r.map(x => Math.round(x.top))).size > 1) bad.push('글자가 접혔다'); if (r.some(x => x.left < c.left - 1 || x.right > c.right + 1 || x.top < c.top - 1 || x.bottom > c.bottom + 1)) bad.push('글자가 틀 밖으로 나갔다'); } return { text: e.innerText.trim(), w: Math.round(c.width), h: Math.round(c.height), bad, next: document.querySelector('.tdy-next')?.textContent };'''
SPOTS = [[x, y] for y in (0.1, 0.5, 0.9) for x in (0.05, 0.35, 0.65, 0.95)]
saw = {'phone': phone['name'], 'ios': ios, 'pages': {}, 'lines': {}, 'bubbles': []}
try:
    for i in range(5):                                     # 느린 시뮬레이터에서는 사파리를 여는 데 오래 걸려 몇 번 다시 해야 할 때가 있다
        try: s = wd('POST', '/session', {'capabilities': {'alwaysMatch': {'browserName': 'Safari', 'platformName': 'iOS', 'safari:useSimulator': True, 'safari:deviceUDID': udid}}}, 300); break
        except RuntimeError as e:
            say(f'  ({i + 1}번째 사파리 열기 안 됨)', str(e)[:160])
            if i == 4: raise
            time.sleep(20)
    sid = f"/session/{s['sessionId']}"; say('- 사파리를 손에 쥐었다', json.dumps(s.get('capabilities', {}), ensure_ascii=False)[:400])
    run = lambda js, *a: wd('POST', sid + '/execute/sync', {'script': js, 'args': list(a)})
    def tap(css): e = wd('POST', sid + '/element', {'using': 'css selector', 'value': css}); wd('POST', f"{sid}/element/{list(e.values())[0]}/click", {})
    def go(path, name, wait=12):
        wd('POST', sid + '/url', {'url': SITE + path}); t = time.time()
        while time.time() - t < 40 and not run('return !document.querySelector(".map-wrap") || !!document.querySelector(".map-wrap.live")'): time.sleep(1)
        time.sleep(wait); saw['pages'][name] = run(MEASURE); say(f'  {name}', json.dumps({k: v for k, v in saw['pages'][name].items() if k != 'text'}, ensure_ascii=False)); shot(name)
    go('/', 'home')
    # 눌러서 넘기기. 시뮬레이터가 느리면 짧은 누름이 길게 누른 것으로 들어가 눌리지 않는다. 그래서 손가락이 닿고 떨어진 때를 적어 두고, 손가락 움직임을 직접 보내 본다
    run('window.__t = []; for (const k of ["touchstart", "touchend", "touchcancel", "click"]) document.addEventListener(k, e => window.__t.push([k, Math.round(e.timeStamp), e.target.className || e.target.tagName]), true);')
    AT = 'const b = document.querySelector(".tk-front .tk-turn").getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; return [Math.round(x), Math.round(y), document.elementFromPoint(x, y).closest("button")?.className]'
    x, y, hit = run(AT); say('  단추 자리', x, y, hit); back = False
    def quick(ms): wd('POST', sid + '/actions', {'actions': [{'type': 'pointer', 'id': 'finger', 'parameters': {'pointerType': 'touch'}, 'actions': [{'type': 'pointerMove', 'duration': 0, 'x': x, 'y': y}, {'type': 'pointerDown', 'button': 0}, {'type': 'pause', 'duration': ms}, {'type': 'pointerUp', 'button': 0}]}]}); wd('DELETE', sid + '/actions')
    quick(0)                                               # 시뮬레이터의 첫 누름은 손가락이 몇 초 뒤에 떨어진다. 한 번 흘려보내고 시작한다
    time.sleep(3); run('window.__t.splice(0); if (document.querySelector(".tk.back")) document.querySelector(".tk-back .tk-turn").click()'); time.sleep(2)
    for i, (how, go_tap) in enumerate([('손가락', lambda: quick(0))] * 5 + [('코드', lambda: run('document.querySelector(".tk-front .tk-turn").click()'))]):
        try: go_tap(); time.sleep(1); shot('turn-1s'); time.sleep(6); back = run('return !!document.querySelector(".tk.back")')
        except RuntimeError as e: back = f'묻는 창이 떴다 {str(e)[-300:]}'
        try: seen = run('return window.__t.splice(0)')
        except RuntimeError as e: seen = str(e)[-200:]
        say(f'  {how}:', back, json.dumps(seen, ensure_ascii=False)[:600])
        if back: saw['how'] = how; break
    saw['taps'] = i + 1
    try: saw['prompt'] = wd('GET', sid + '/alert/text')          # 넘긴 면을 가리는 창이 떠 있으면 안 된다
    except RuntimeError: saw['prompt'] = None
    say('  묻는 창:', saw['prompt'])
    saw['pages']['turn'] = run(MEASURE); shot('turn')
    say('  넘김:', saw['pages']['turn']['back'], '| 센서:', saw['pages']['turn']['slap'], '|', saw['pages']['turn']['text'][:260].replace('\n', ' / '))
    def lines(name): saw['lines'][name] = run(LINES); say(f'  글줄 {name}', json.dumps(saw['lines'][name], ensure_ascii=False))      # 잘리거나 겹치거나 틀 밖으로 나가거나 세로로 선 글자
    def page(path, name, wait=12): go(path, name, wait); run(UNFOLD); time.sleep(1); lines(name)
    lines('turn')
    STORE = '/e/' + quote('오구반점-seoul-jung') + '/'
    page(STORE + '?sent=1', 'sent'); page(STORE, 'store'); page('/search/?q=' + quote('을지로'), 'search', 4); page('/saved/', 'saved', 3); page('/q/places-dining--seoul-seocho/', 'question', 3)
    # [AI에게 사과받기]를 누르면 올라오는 창
    go('/', 'ai0'); saw['pages'].pop('ai0'); run('document.querySelector(".tdy-do .soft").click()'); time.sleep(3); shot('ai'); lines('ai')
    # 지도를 눌러 차를 여기저기 옮긴다
    page('/', 'car0'); saw['pages'].pop('car0'); saw['lines']['home'] = saw['lines'].pop('car0')
    for i, spot in enumerate(SPOTS):
        at = run(POKE, *spot); time.sleep(5); b = run(BUBBLE); saw['bubbles'].append({'at': at, **(b or {'text': None, 'bad': []})}); say('  말풍선', at, json.dumps(b, ensure_ascii=False))
        if i % 4 == 1: shot(f'car-{i // 4}')
    lines('car')
    # 딱지를 손가락으로 옆으로 당겨 뜯는다. 다 당긴 채로 몇 초 멈춘 사이에 찍고, 놓은 뒤에 아이폰의 보내기 창이 떴는지 찍어 본다
    go('/', 'tear0'); saw['pages'].pop('tear0'); import threading
    x, y = run('const b = document.querySelector(".tk-front .tk-r").getBoundingClientRect(); return [Math.round(b.left + 60), Math.round(b.top + 60)]')
    run('window.__s = []; const o = navigator.share.bind(navigator); navigator.share = d => { const p = o(d); window.__s.push([navigator.userActivation?.isActive ?? null, d.url]); p.then(() => window.__s.push("보냄"), e => window.__s.push(String(e))); return p; }')
    move = lambda px, ms: {'type': 'pointerMove', 'duration': ms, 'x': x + px, 'y': y + px // 20}
    pull = threading.Thread(target=lambda: wd('POST', sid + '/actions', {'actions': [{'type': 'pointer', 'id': 'finger', 'parameters': {'pointerType': 'touch'}, 'actions': [move(0, 0), {'type': 'pointerDown', 'button': 0}] + [move(i * 10, 60) for i in range(1, 13)] + [{'type': 'pause', 'duration': 9000}, {'type': 'pointerUp', 'button': 0}]}]}) and None or wd('DELETE', sid + '/actions'))
    pull.start(); time.sleep(6); shot('tear'); pull.join()
    for _ in range(20):                                    # 시뮬레이터에서는 손가락이 떨어진 것이 몇 초 뒤에 들어온다
        time.sleep(2)
        try:
            if run('return window.__s.length'): break
        except RuntimeError: break
    time.sleep(4); shot('tear-sheet')
    try: saw['tear'] = run('return { shared: window.__s, said: document.querySelector(".tdy-next").textContent, pull: document.querySelector(".tk-front .tk-r").style.getPropertyValue("--pull"), low: document.querySelector(".low h2")?.textContent ?? null }')
    except RuntimeError as e: saw['tear'] = str(e)[:300]
    if isinstance(saw['tear'], dict) and saw['tear']['low']:     # 사파리는 당긴 손짓만으로는 보내기 창을 띄우지 않아, 뜯은 조각을 든 창이 올라온다. 그 창의 단추를 손가락으로 눌러 아이폰의 보내기 창까지 가 본다
        had = len(saw['tear']['shared']); x, y = run('const b = document.querySelector(".low .btn").getBoundingClientRect(); return [Math.round(b.left + b.width / 2), Math.round(b.top + b.height / 2)]'); quick(0)
        for _ in range(15):
            time.sleep(2)
            try:
                if run('return window.__s.length') > had: break
            except RuntimeError: break
        time.sleep(5); shot('tear-share')
        try: saw['tear']['tapped'] = run('return window.__s.slice(%d)' % had)
        except RuntimeError as e: saw['tear']['tapped'] = str(e)[:200]
    say('  당겨 뜯기:', json.dumps(saw['tear'], ensure_ascii=False))
except Exception as e: say('! 눌러 보기 실패:', e); saw['error'] = str(e)[:1500]
finally:
    json.dump(saw, open(os.path.join(OUT, 'iphone.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); drv.terminate(); log.close()
    if not os.path.getsize(log.name): os.remove(log.name)
