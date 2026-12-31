# 올린 사이트의 새 첫 화면을 실제 지도 위에서 찍어 본다: README에 쓸 화면과, 오늘의 가게 후보마다 차가 딱지 자리에 서는지.
import os, sys, time
from urllib.parse import quote
from playwright.sync_api import sync_playwright
SITE = os.environ.get('SITE', 'https://mscho199927-beep.github.io/ddakji'); out = sys.argv[1]; os.makedirs(out, exist_ok=True)
CANDS = '화곡영양족발-seoul-gangseo 봄이보리밥-노원점-seoul-nowon 도우또-seoul-jung 화국반점-busan 오구반점-seoul-jung 파피오-gg-gunpo 영일분식-seoul-yeongdeungpo 디자이너리-카페-seoul-gwanak 예가원-seoul-yeongdeungpo 왕가동해장-gg-pyeongtaek 안동장-seoul-jung 수타우동-겐-gg-bundang 도도일식-gimhae 을지다락-강남-seoul-gangnam 닭한마리-공릉본점-seoul-nowon 공간갑-seoul-jung'.split()
STORE = '/e/' + quote('오구반점-seoul-jung') + '/'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--hide-scrollbars'])
    def open_(path, dpr=3, w=390, h=844):
        c = b.new_context(viewport={'width': w, 'height': h}, device_scale_factor=dpr, has_touch=w < 700, is_mobile=w < 700, locale='ko-KR', timezone_id='Asia/Seoul'); pg = c.new_page()
        pg.on('pageerror', lambda e: print('  화면 오류', path, str(e)[:200])); pg.goto(SITE + path, wait_until='load'); return c, pg
    def arrive(pg, sel='.tk-in[data-hit]', most=60):
        t = time.time()
        try: pg.wait_for_selector(sel, timeout=most * 1000, state='attached')
        except Exception: return None
        pg.wait_for_timeout(1200); return round(time.time() - t, 1)
    tag = lambda pg: ' '.join((pg.locator('.tagbox .tag').first.inner_text() if pg.locator('.tagbox .tag').count() else '없음').split())
    only = sys.argv[2].split(',') if len(sys.argv) > 2 else None
    if not only or 'home' in only:
        c, pg = open_('/'); print('첫 화면', arrive(pg), '초', tag(pg)); pg.screenshot(path=f'{out}/home-hint.png'); pg.wait_for_timeout(6000); pg.screenshot(path=f'{out}/home.png')
        pg.locator('.tk-front .tk-turn').click(); pg.wait_for_timeout(1200); pg.screenshot(path=f'{out}/back.png'); pg.locator('.tk-back .tk-turn').click(); pg.wait_for_timeout(1000)
        pg.locator('.tdy-map .chip').first.click(); pg.wait_for_timeout(700); pg.locator('.low-quick .pill').nth(3).click(); pg.wait_for_timeout(600); pg.screenshot(path=f'{out}/when.png'); pg.keyboard.press('Escape'); pg.wait_for_timeout(500)
        pg.screenshot(path=f'{out}/home-sat.png'); pg.locator('.map-ui.r button').click(); pg.wait_for_timeout(3500); pg.screenshot(path=f'{out}/tilt.png')
        for n, q in (('wk', '.wk'), ('find', '.find')): pg.evaluate(f"(() => {{ const e = document.querySelector('{q}'); scrollTo(0, e.getBoundingClientRect().top + scrollY - 70); }})()"); pg.wait_for_timeout(900); pg.screenshot(path=f'{out}/{n}.png')
        c.close()
        c, pg = open_('/', 1.5); arrive(pg); pg.wait_for_timeout(6000); pg.screenshot(path=f'{out}/full.png', full_page=True); c.close()
        c, pg = open_('/', 2, 1280, 844); arrive(pg); pg.wait_for_timeout(5000); pg.screenshot(path=f'{out}/wide.png'); c.close()
        c, pg = open_('/', 2, 320, 640); arrive(pg); pg.wait_for_timeout(5000); pg.screenshot(path=f'{out}/w320.png'); c.close()
    if not only or 'store' in only:
        for n, q in (('store', ''), ('sent', '?sent=1&d=2027-01-02T12')):
            c, pg = open_(STORE + q); print(n, arrive(pg, '.tagbox .tag'), '초', tag(pg)); pg.wait_for_timeout(3000); pg.screenshot(path=f'{out}/{n}.png')
            if n == 'store': pg.get_by_role('button', name='입체').click(); pg.wait_for_timeout(3500); pg.screenshot(path=f'{out}/store-tilt.png')
            c.close()
    if not only or 'cands' in only:
        for i, s in enumerate(CANDS):
            c, pg = open_('/?e=' + quote(s), 1.5); t = arrive(pg, '.tk-in[data-hit]', 45); h = ' '.join(pg.locator('.tdy-h').inner_text().split())
            for _ in range(20):                       # 주소의 가게로 바뀐 뒤에 찍는다
                if s.split('-')[0][:3] in h.replace(' ', ''): break
                pg.wait_for_timeout(500); h = ' '.join(pg.locator('.tdy-h').inner_text().split())
            pg.wait_for_timeout(5000); print(i, s, t, '초 |', h, '| 지도의 딱지:', tag(pg), flush=True); pg.screenshot(path=f'{out}/c{i:02d}.png'); c.close()
    b.close()
