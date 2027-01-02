# 시연 영상에 쓸 화면을 찍는다. 올린 사이트를 휴대폰 폭으로 열어, 사람이 쓰는 차례대로 누르며 한 프레임씩 담는다.
#   python shoot.py <저장할 폴더> [찍을 장면 이름,…]      SITE 환경변수로 다른 주소를 찍을 수 있다
# 장면마다 mp4 한 개와, 누른 때와 딱지가 붙은 때를 적은 marks.json 을 남긴다.
import base64, json, os, subprocess, sys, time
from urllib.parse import quote
from playwright.sync_api import sync_playwright
SITE = os.environ.get('SITE', 'https://mscho199927-beep.github.io/ddakji'); Q = os.environ.get('QUERY', '')
out = sys.argv[1]; only = sys.argv[2].split(',') if len(sys.argv) > 2 else None
W, H, DPR, FPS = 390, 844, float(os.environ.get('DPR', '3')), 30
os.makedirs(out, exist_ok=True)
CLOCK = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'clock.js'), encoding='utf-8').read()
marks = json.load(open(os.path.join(out, 'marks.json'), encoding='utf-8')) if only and os.path.exists(os.path.join(out, 'marks.json')) else {}      # 몇 장면만 다시 찍을 때는 나머지 때를 그대로 둔다

class Shot:
    def __init__(s, browser, name, geo=None):
        s.name, s.n, s.marks, s.rate, s.boxes = name, 0, [], 1, {}       # rate: 1보다 크면 그만큼 느리게 담는다. boxes: 영상에서 테두리를 두를 자리
        s.ctx = browser.new_context(viewport={'width': W, 'height': H}, device_scale_factor=DPR, has_touch=True, is_mobile=True, locale='ko-KR', timezone_id='Asia/Seoul', **({'geolocation': geo, 'permissions': ['geolocation']} if geo else {}))
        s.ctx.grant_permissions(['accelerometer', 'gyroscope', 'magnetometer', 'clipboard-read', 'clipboard-write'] + (['geolocation'] if geo else []), origin='/'.join(SITE.split('/')[:3]))
        s.ctx.add_init_script(CLOCK)
        s.pg = s.ctx.new_page(); s.busy = set()
        s.pg.on('request', lambda r: s.busy.add(r)); s.pg.on('requestfinished', lambda r: s.busy.discard(r)); s.pg.on('requestfailed', lambda r: s.busy.discard(r))
        s.pg.on('pageerror', lambda e: print('  화면 오류', name, str(e)[:200]))
        s.cdp = s.ctx.new_cdp_session(s.pg)
        s.ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(FPS), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '13', '-pix_fmt', 'yuv420p', os.path.join(out, name + '.part.mp4')], stdin=subprocess.PIPE)
    def js(s, code): return s.pg.evaluate(code)
    def open(s, path, ready=None, settle=1.0):
        s.pg.goto(SITE + path, wait_until='load')
        s.wait(ready, settle)
    def wait(s, ready=None, settle=0.5, most=45):          # 불러오는 동안은 진짜 시간대로 흐르게 둔다. 이때는 찍지 않는다
        s.js('window.__film.live()'); t0 = time.time()
        while time.time() - t0 < most:
            if (not ready or s.js(ready)) and not s.busy: break
            s.pg.wait_for_timeout(100)
        s.pg.wait_for_timeout(int(settle * 1000)); s.js('window.__film.hold()')
    def frame(s):
        y = s.js(f'(async () => {{ window.__film.tick({1000 / FPS / s.rate}); await window.__film.settle(); return window.scrollY; }})()')          # 자르는 자리는 문서의 맨 위에서 잰다
        for _ in range(60):                               # 지도 조각을 받는 중이면 기다렸다가 찍는다
            if not s.busy: break
            s.pg.wait_for_timeout(25)
        s.ff.stdin.write(base64.b64decode(s.cdp.send('Page.captureScreenshot', {'format': 'jpeg', 'quality': 92, 'optimizeForSpeed': True, 'clip': {'x': 0, 'y': y, 'width': W, 'height': H, 'scale': DPR}})['data'])); s.n += 1
    def start(s, path, code, what, most=60):              # 화면을 열고 그 일이 일어나는 순간부터 찍는다. 그때까지는 화면의 시간을 진짜보다 천천히 넘기며 자료를 기다린다
        s.pg.goto(SITE + path, wait_until='load'); s.js('window.__film.hold()'); t0 = time.time()
        while time.time() - t0 < most and not s.js(f'(window.__film.tick(4), {code})'): s.pg.wait_for_timeout(12)
        s.mark(what)
    def roll(s, sec):
        for _ in range(round(sec * FPS)): s.frame()
    def mark(s, what): s.marks.append([what, round(s.n / FPS, 3)]); print('  ', s.name, what, round(s.n / FPS, 2), flush=True)
    def box(s, loc, what): b = loc.bounding_box(); s.boxes[what] = [round(b[k], 1) for k in ('x', 'y', 'width', 'height')]
    def tap(s, x, y, what='누름'):
        s.js(f'window.__film.touch({x},{y})'); s.mark(what); s.roll(0.2); s.pg.mouse.click(x, y)
    def tap_on(s, loc, what='누름', dx=0.5):
        b = loc.bounding_box(); s.tap(b['x'] + b['width'] * dx, b['y'] + b['height'] / 2, what)
    def still(s, name): open(os.path.join(out, f'still-{name}.png'), 'wb').write(base64.b64decode(s.cdp.send('Page.captureScreenshot', {'format': 'png', 'clip': {'x': 0, 'y': s.js('scrollY'), 'width': W, 'height': H, 'scale': 2}})['data']))
    def pull(s, loc, far, sec, what):                     # 손가락을 대고 옆으로 당겼다가 놓는다. 댄 때와 놓은 때를 적는다
        b = loc.bounding_box(); x, y = b['x'] + 72, b['y'] + 64
        def finger(kind, px=0): s.cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [] if kind == 'touchEnd' else [{'x': x + px, 'y': y + px / 24}]}); s.js(f"window.__film.finger({x + px}, {y + px / 24}, {0 if kind == 'touchEnd' else 1})")
        s.mark('손댐'); finger('touchStart'); s.roll(0.16); n = round(sec * FPS)
        for i in range(1, n + 1): finger('touchMove', far * (i / n) ** 1.25); s.frame()
        s.mark('다 당김'); s.roll(0.22); s.mark(what); finger('touchEnd')
    def hand(s, far, stop, seen, what):                   # 휴대폰을 내려친다. 센서 값만 넣고, 화면이 알아보고 움직인 때를 적는다
        s.js(f'window.__film.hand({far}, 0.19, {stop})'); s.until(f"!!document.querySelector('.tk-in[data-air=\"{seen}\"]')", 1.2, what)
    def until(s, code, most=8, what=None):                # 그 일이 일어날 때까지 찍는다
        for _ in range(int(most * FPS)):
            s.frame()
            if s.js(code): break
        if what: s.mark(what)
    def end(s):
        s.ff.stdin.close(); s.ff.wait(); s.ctx.close()
        os.replace(os.path.join(out, s.name + '.part.mp4'), os.path.join(out, s.name + '.mp4')); marks[s.name] = {'sec': round(s.n / FPS, 3), 'marks': s.marks, 'boxes': s.boxes}
        json.dump(marks, open(os.path.join(out, 'marks.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print(s.name, marks[s.name]['sec'], '초', flush=True)

FIRST = '/' + (Q or '?e=' + quote('예가원-seoul-yeongdeungpo'))      # 영상의 첫 화면은 이 가게로 연다. 오늘의 가게는 날마다 바뀌는데 대사에는 값(8만 원이 3,840원으로)이 들어 있다. 이 가게는 어느 요일에나 값이 같다
STORE = '/e/' + quote('오구반점-seoul-jung') + '/'      # QUERY=?demo=roads 를 주면 지도 자료 없이 시험할 수 있다
SPOT1, SPOT2 = [[float(v) for v in os.environ.get(k, d).split(',')] for k, d in (('SPOT1', '8,-27'), ('SPOT2', '-5,-1'))]   # 차를 세워 볼 두 자리: 가게에서 동쪽, 북쪽으로 몇 미터
CAR = "!!document.querySelector('.car:not(.wait)')"
TAG = "!!document.querySelector('.tagbox .hold')"
GONE = "!document.querySelector('.tagbox .hold')"
LOT = "!!document.querySelector('.tagbox .is-lot')"
WHO = "window.__film.state().who.on && window.__film.state().who.u >= 1"
MAPBOX = "(() => { const r = document.querySelector('.map-wrap').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()"
TOP = lambda q, gap: f"document.scrollingElement.scrollTop + document.querySelector('{q}').getBoundingClientRect().top - {gap}"

def home(b):                                               # 첫 화면: 차가 달려와 서고 딱지가 붙음 -> [딱지 넘기기]를 누르면 넘어가고 차가 댈 곳으로
    s = Shot(b, 'home'); s.start(FIRST, CAR, '출발'); s.until(TAG, 9, '도착'); s.roll(4.5)
    s.tap_on(s.pg.locator('.tk-front .tk-turn'), '누름'); s.until("!!document.querySelector('.tk.back')", 1.2, '넘어감'); s.roll(0.2); s.still('fly'); s.rate = 1.35; s.until(GONE, 1.5); s.until(LOT, 9, '주차'); s.rate = 1; s.until(WHO, 5, '내림'); s.roll(3.0); s.end()

def find(b):                                               # 이름으로 찾아 가게 화면으로
    s = Shot(b, 'find'); s.open('/' + Q, settle=1.0); s.js(f"window.scrollTo(0, {TOP('.ask', 330)})"); s.wait(None, 0.4); s.roll(0.7)
    s.tap_on(s.pg.locator('.ask .search'), '입력'); s.wait("location.pathname.includes('/search') && /두 글자/.test(document.querySelector('.hint-line')?.innerText || '')", 0.6); s.roll(0.4); s.mark('치기')
    for word in ('오', '오구', '오구반', '오구반점'):
        s.js(f"(() => {{ const i = document.querySelector('.search input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '{word}'); i.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()"); s.roll(0.24)
    s.until("/오구반점/.test(document.querySelector('.results .rows:not(.skel) .row')?.innerText || '')", 6, '결과'); s.roll(1.5)
    s.tap_on(s.pg.locator('.results .rows .row a', has_text='오구반점').first, '가게', 0.4); s.roll(0.25); s.end()

def store(b):                                              # 가게 화면: 차가 와서 서고, 두 자리에 세워 보고, 휴대폰을 세워 골목을 일으킨다
    s = Shot(b, 'store'); s.start(STORE + Q, CAR, '답'); s.until(TAG, 9, '도착'); s.roll(1.6)
    s.js(f"window.__film.scroll({TOP('.map-wrap', 150)}, 700)"); s.roll(1.0); s.mark('지도'); s.roll(1.2)
    def go(dx, dy, what, after):                           # 지도를 눌러 차를 보내고, 딱지가 붙을 때까지 조금 느리게 담는다
        s.tap(*s.js(f'window.__film.spot({dx},{dy})'), what); s.rate = 1.7; s.until(GONE, 1.5); s.until(TAG, 9, after); s.rate = 1
    go(*SPOT1, '길가', '딱지'); s.roll(1.5)
    go(*SPOT2, '금지', '딱지 둘'); s.roll(1.6)
    s.js('window.__film.stand(20, 20, 1)'); s.tap_on(s.pg.locator('.map-ui.r .chip'), '입체'); s.roll(1.2)
    s.js('window.__film.stand(20, 74, 1500)'); s.mark('세우기'); s.roll(3.4); s.still('tilt'); s.roll(1.4); s.end()

def sent(b):                                               # 보내기 -> 받은 친구가 넘기는 딱지와 댈 곳
    s = Shot(b, 'send'); s.ctx.add_init_script('navigator.share = async () => {};'); s.open(FIRST, "!!document.querySelector('.tk-in[data-hit]')", 6)
    link = s.pg.locator('.tdy-do .btn').first.get_attribute('href'); s.roll(0.6)
    s.pull(s.pg.locator('.tk-front .tk-r'), 118, 1.0, '보내기'); s.roll(3.6); s.end()       # 딱지를 당겨 뜯어 보낸다
    path = '/e/' + link.split('/e/')[1]; s = Shot(b, 'sent'); s.start(path + ('&' + Q[1:] if Q else ''), CAR, '열기'); s.until("!!document.querySelector('.tk-in[data-hit]')", 9, '딱지'); s.roll(3.2)
    s.tap_on(s.pg.get_by_role('button', name='딱지 넘기기').last, '누름'); s.until("!!document.querySelector('.tk.back')", 1.2, '넘어감'); s.rate = 1.35; s.until(GONE, 1.5); s.until(LOT, 9, '주차'); s.rate = 1; s.roll(1.2); s.still('sent'); s.roll(3.0); s.end()

def list_(b):                                              # 첫 화면 아래: 이번 주 딱지 값과 원본 링크, AI가 말하지 않은 것
    s = Shot(b, 'list'); s.open('/' + Q, "!!document.querySelector('.tk-in[data-hit]')", 1.0); s.js(f"window.scrollTo(0, {TOP('.wk', 96)})"); s.wait(None, 0.4); s.box(s.pg.locator('.wk a[href*="genrank.com"]').first, '원본'); s.roll(2.6)
    s.mark('찾은 것'); s.js(f"window.__film.scroll({TOP('.find', 110)}, 1100)"); s.roll(3.6); s.end()

def stills(b):                                             # README에 쓸 멈춘 화면. 첫 화면, 넘긴 딱지, 모은 딱지와 여러 폭의 첫 화면. 나머지는 위의 장면을 찍다가 남긴다
    def still(w, h, name, more=None):
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=w < 700, is_mobile=w < 700, locale='ko-KR', timezone_id='Asia/Seoul'); pg = ctx.new_page(); pg.goto(SITE + '/' + Q, wait_until='load')
        pg.wait_for_selector('.tk-in[data-hit]', timeout=60000, state='attached'); pg.wait_for_timeout(7000); pg.screenshot(path=os.path.join(out, f'still-{name}.png'))
        if more: more(pg)
        ctx.close()
    def after(pg):                                         # 넘기면 차가 주차장에 서기를 기다렸다가 찍고, 다른 두 가게의 딱지도 넘긴 뒤 [내 딱지]를 찍는다
        turn = lambda: pg.locator('.tk-front .tk-turn').click()
        turn(); pg.wait_for_function(LOT, timeout=60000); pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(out, 'still-turn.png'))
        for e in ('화곡영양족발-seoul-gangseo', '임병주-산동칼국수-seoul-seocho'):
            pg.goto(f'{SITE}/?e={quote(e)}', wait_until='load'); pg.wait_for_function(f"document.querySelector('.tdy-h')?.innerText.includes('{e.split('-')[0]}')", timeout=30000); pg.wait_for_timeout(1500); turn(); pg.wait_for_timeout(1200)
        pg.goto(SITE + '/saved/', wait_until='load'); pg.wait_for_timeout(1500); pg.screenshot(path=os.path.join(out, 'still-mine.png'))
    still(W, H, 'home', after)
    for name, ms, kw in (('first', 1500, {}), ('bare', 3600, {'java_script_enabled': False})):      # 막 열었을 때와, 스크립트가 없을 때의 첫 화면: 첫 HTML에 든 밑그림만으로 보이는 모습
        ctx = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='ko-KR', timezone_id='Asia/Seoul', **kw); pg = ctx.new_page(); pg.goto(SITE + '/', wait_until='load')
        pg.wait_for_timeout(ms); pg.screenshot(path=os.path.join(out, f'still-{name}.png')); ctx.close()
    def page(path, name, ready, then=None, w=W, h=H):       # 다른 화면들도 휴대폰 폭으로 하나씩 남긴다
        ctx = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='ko-KR', timezone_id='Asia/Seoul'); pg = ctx.new_page(); pg.goto(SITE + path, wait_until='load')
        pg.wait_for_function(ready, timeout=60000); pg.wait_for_timeout(5000)
        if then: then(pg)
        pg.screenshot(path=os.path.join(out, f'still-{name}.png')); ctx.close()
    def solid(pg): pg.locator('.map-ui.r .chip').click(); pg.wait_for_timeout(6000)
    def over(pg): pg.locator('.tk-front .tk-turn, .fixed .btn').first.click(); pg.wait_for_function(LOT, timeout=60000); pg.wait_for_timeout(2500)      # 받은 딱지는 아래의 큰 단추로 넘긴다
    mail = '/e/' + quote('화곡영양족발-seoul-gangseo') + '/?sent=1'      # 저녁 7시에도 여는 주차장이 가까운 가게
    page(STORE, 'store', TAG); page(STORE, 'solid', TAG, solid); page(mail, 'got', TAG); page(mail, 'gotturn', TAG, over)
    page('/q/places-dining--seoul-seocho/', 'list', "!!document.querySelector('.rows .row')"); page('/search/?q=' + quote('을지로'), 'search', "!!document.querySelector('.results .rows:not(.skel) .row')")
    page(STORE, 'store320', TAG, None, 320, 700); page(STORE, 'solid320', TAG, solid, 320, 700)
    for w, h in ((320, 760), (430, 844), (768, 844)): still(w, h, f'w{w}')

def shops(b):                                              # 고른 가게들로 연 첫 화면과 넘긴 딱지. 날마다 바뀌는 오늘의 가게를 미리 본다
    for i, e in enumerate(x for x in os.environ.get('STORES', '').split(',') if x):
        ctx = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='ko-KR', timezone_id='Asia/Seoul'); pg = ctx.new_page()
        pg.goto(f'{SITE}/?e={quote(e)}', wait_until='load'); pg.wait_for_function("document.querySelector('.tdy-map.live')", timeout=60000); pg.wait_for_timeout(6000); pg.screenshot(path=os.path.join(out, f'still-shop{i}.png'))
        pg.locator('.tk-front .tk-turn').click(); pg.wait_for_timeout(9000); pg.screenshot(path=os.path.join(out, f'still-shopturn{i}.png')); ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch(env={**os.environ, 'LANGUAGE': 'ko_KR', 'LANG': 'ko_KR.UTF-8'}, args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars', '--font-render-hinting=none'])
    for name, fn in (('stills', stills), ('home', home), ('find', find), ('store', store), ('sent', sent), ('list', list_), ('shops', shops)):
        if name not in only if only else name == 'shops': continue
        t = time.time(); fn(b); print(name, '찍는 데', round(time.time() - t), '초', flush=True)
    b.close()
