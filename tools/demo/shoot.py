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
marks = {}

class Shot:
    def __init__(s, browser, name, geo=None):
        s.name, s.n, s.marks = name, 0, []
        s.ctx = browser.new_context(viewport={'width': W, 'height': H}, device_scale_factor=DPR, has_touch=True, is_mobile=True, locale='ko-KR', timezone_id='Asia/Seoul', **({'geolocation': geo, 'permissions': ['geolocation']} if geo else {}))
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
        s.js(f'window.__film.tick({1000 / FPS})')
        for _ in range(60):                               # 지도 조각을 받는 중이면 기다렸다가 찍는다
            if not s.busy: break
            s.pg.wait_for_timeout(25)
        s.ff.stdin.write(base64.b64decode(s.cdp.send('Page.captureScreenshot', {'format': 'jpeg', 'quality': 92, 'optimizeForSpeed': True})['data'])); s.n += 1
    def roll(s, sec):
        for _ in range(round(sec * FPS)): s.frame()
    def mark(s, what): s.marks.append([what, round(s.n / FPS, 3)]); print('  ', s.name, what, round(s.n / FPS, 2), flush=True)
    def tap(s, x, y, what='누름'):
        s.js(f'window.__film.touch({x},{y})'); s.mark(what); s.roll(0.2); s.pg.mouse.click(x, y)
    def tap_on(s, loc, what='누름', dx=0.5):
        b = loc.bounding_box(); s.tap(b['x'] + b['width'] * dx, b['y'] + b['height'] / 2, what)
    def until(s, code, most=8, what=None):                # 그 일이 일어날 때까지 찍는다
        for _ in range(int(most * FPS)):
            s.frame()
            if s.js(code): break
        if what: s.mark(what)
    def end(s):
        s.ff.stdin.close(); s.ff.wait(); s.ctx.close()
        os.replace(os.path.join(out, s.name + '.part.mp4'), os.path.join(out, s.name + '.mp4')); marks[s.name] = {'sec': round(s.n / FPS, 3), 'marks': s.marks}
        json.dump(marks, open(os.path.join(out, 'marks.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1); print(s.name, marks[s.name]['sec'], '초', flush=True)

STORE = '/e/' + quote('오구반점-seoul-jung') + '/' + Q
CAR = "!!document.querySelector('.car:not(.wait)') && !!document.querySelector('.tagbox .tag')"
TAG = "!!document.querySelector('.tagbox .tag')"
MAPBOX = "(() => { const r = document.querySelector('.map-wrap').getBoundingClientRect(); return [r.x, r.y, r.width, r.height]; })()"

def pick(b):                                               # 첫 화면 -> 서울 -> 중구 -> 중식 -> 오구반점
    s = Shot(b, 'pick'); s.open('/', settle=1.2); s.roll(1.3)
    s.tap_on(s.pg.get_by_role('button', name='서울'), '서울'); s.roll(0.75)
    y = s.js("(() => { const r = [...document.querySelectorAll('.sheet .row')].find(e => /중구/.test(e.innerText)).getBoundingClientRect(); return r.y; })()")
    s.js(f"window.__film.scroll({max(0, y - 520)}, 800, '.sheet')"); s.roll(1.0)
    s.tap_on(s.pg.locator('.sheet .row a', has_text='중구').first, '중구'); s.wait("location.pathname.includes('/r/seoul-jung')", 0.6); s.mark('목록'); s.roll(1.7)
    s.tap_on(s.pg.locator('.pills.scroll a', has_text='중식'), '중식'); s.wait("location.pathname.includes('places-dining-chinese') && /중식/.test(document.querySelector('h1').innerText)", 0.6); s.mark('중식 목록'); s.roll(1.8)
    s.tap_on(s.pg.locator('.rows .row a', has_text='오구반점').first, '가게', 0.4); s.roll(0.25); s.end()

def store(b):                                              # 답 -> 지도 -> 을지로 길가로 -> 입체 -> 주차장
    s = Shot(b, 'store'); s.open(STORE, CAR, 2.5); s.mark('답'); s.roll(2.6)
    x, y, w, h = s.js(MAPBOX); s.js(f'window.__film.scroll({y - 150}, 700)'); s.roll(1.0); x, y, w, h = s.js(MAPBOX); s.mark('지도'); s.roll(3.2)
    s.tap(x + w * float(os.environ.get('TX', '0.17')), y + h * float(os.environ.get('TY', '0.665')), '길가'); s.until("!document.querySelector('.tagbox .tag')", 1); s.until(TAG, 8, '딱지'); s.roll(2.6)
    s.tap_on(s.pg.get_by_role('button', name='입체'), '입체'); s.roll(3.6)
    s.tap_on(s.pg.get_by_role('button', name='평면'), '평면'); s.roll(1.1)
    s.js(f"window.__film.scroll(document.scrollingElement.scrollTop + document.querySelector('.alt').getBoundingClientRect().top - 470, 700)"); s.roll(1.0); s.mark('대신'); s.roll(1.5)
    s.tap_on(s.pg.get_by_role('button', name='차를 여기로 보내 보기'), '보내기'); s.until("!document.querySelector('.tagbox .tag')", 1); s.until(TAG, 8, '주차'); s.roll(4.2); s.end()

def find(b):                                               # 이름으로 직접 찾기
    s = Shot(b, 'find'); s.open('/search/', "/두 글자/.test(document.querySelector('.hint-line')?.innerText || '')", 0.8); s.roll(0.7)
    s.mark('치기')
    for word in ('성', '성심', '성심당'):
        s.js(f"(() => {{ const i = document.querySelector('.search input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(i, '{word}'); i.dispatchEvent(new Event('input', {{ bubbles: true }})); }})()"); s.roll(0.3)
    s.until("document.querySelectorAll('.results .rows:not(.skel) .row').length > 2", 6, '결과'); s.roll(3.0); s.end()

def week(b):                                               # 주별 리포트
    s = Shot(b, 'week'); wk = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'genrank', sorted(d for d in os.listdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'genrank')) if d[:2] == '20')[-1], 'meta.json'), encoding='utf-8'))['week']
    s.open(f'/w/{wk}/', settle=1.0); s.roll(1.6); s.js('window.__film.scroll(560, 1600)'); s.roll(3.2); s.end()

def stills(b):                                             # README와 썸네일에 쓸 멈춘 화면
    for name, path, ready, js in (('home', '/', None, None), ('list', '/r/seoul-jung/', None, None), ('store', STORE, CAR, None), ('find', '/search/?q=' + quote('성심당'), "document.querySelectorAll('.results .rows:not(.skel) .row').length > 2", None), ('week', '/w/', None, None)):
        if name == 'week': path = '/w/' + sorted(d for d in os.listdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'data', 'genrank')) if d[:2] == '20')[-1] + '/'
        ctx = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True, locale='ko-KR'); pg = ctx.new_page(); pg.goto(SITE + path, wait_until='load')
        try: ready and pg.wait_for_function(ready, timeout=30000)
        except Exception as e: print('  기다림 끝', name, str(e)[:80])
        pg.wait_for_timeout(3000); pg.screenshot(path=os.path.join(out, f'still-{name}.png'))
        if name == 'store':
            x, y, w, h = pg.evaluate(MAPBOX); pg.mouse.click(x + w * 0.17, y + h * 0.665); pg.wait_for_timeout(4500); pg.screenshot(path=os.path.join(out, 'still-drive.png'))
            pg.get_by_role('button', name='입체').click(); pg.wait_for_timeout(2500); pg.screenshot(path=os.path.join(out, 'still-tilt.png'))
        ctx.close()

with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'])
    for name, fn in (('stills', stills), ('pick', pick), ('store', store), ('find', find), ('week', week)):
        if only and name not in only: continue
        t = time.time(); fn(b); print(name, '찍는 데', round(time.time() - t), '초', flush=True)
    b.close()
