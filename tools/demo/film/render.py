# 시연 영상의 그림을 한 장씩 담아 mp4로 만든다. 장면을 나눠 동시에 담고 이어 붙인다.
#   python render.py <timeline.json 이 든 폴더> <녹화를 프레임으로 푼 폴더> <저장할 폴더> [--at 1.2,3.4 | --only 2 | --card …]    --at 은 그때의 그림만 png로 본다
import base64, functools, http.server, json, os, subprocess, sys, threading, time
from multiprocessing import Process
from playwright.sync_api import sync_playwright
build, frames, out = [os.path.abspath(p) for p in sys.argv[1:4]]; here = os.path.dirname(os.path.abspath(__file__)); root = os.path.abspath(os.path.join(here, '..', '..', '..'))
FONT = os.path.join(root, 'node_modules', 'pretendard', 'dist', 'web', 'variable', 'woff2', 'PretendardVariable.woff2'); FPS, SCALE = 30, 4 / 3                # 1920x1080으로 짜고 2560x1440으로 담는다
class Files(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = path.split('?')[0]
        for head, base in (('/build/', build), ('/frames/', frames)):
            if p.startswith(head): return os.path.join(base, *p[len(head):].split('/'))
        return FONT if p == '/font.woff2' else os.path.join(here, p.strip('/'))
    def log_message(self, *a): pass
def serve():
    s = http.server.ThreadingHTTPServer(('127.0.0.1', 0), Files); threading.Thread(target=s.serve_forever, daemon=True).start(); return f'http://127.0.0.1:{s.server_port}'
def page(p, url, html='film.html', size=(1920, 1080), scale=SCALE):
    b = p.chromium.launch(args=['--hide-scrollbars', '--force-color-profile=srgb']); pg = b.new_context(viewport={'width': size[0], 'height': size[1]}, device_scale_factor=scale).new_page()
    pg.on('pageerror', lambda e: print('그림 오류', str(e)[:300], flush=True)); pg.goto(f'{url}/{html}'); pg.wait_for_function('window.ready === true', timeout=30000); return b, pg
def part(i, a, b, url):                                   # a번째부터 b번째 앞까지의 프레임
    tmp, dst = os.path.join(out, f'part{i}.tmp.mp4'), os.path.join(out, f'part{i}.mp4'); t0 = time.time()
    with sync_playwright() as p:
        br, pg = page(p, url); cdp = pg.context.new_cdp_session(pg)
        ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int+full_chroma_inp+bicubic,format=yuv420p', '-c:v', 'libx264', '-preset', 'medium', '-crf', '15', '-g', '60', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', tmp], stdin=subprocess.PIPE)
        for f in range(a, b):
            pg.evaluate(f'draw({f / FPS})')
            ff.stdin.write(base64.b64decode(cdp.send('Page.captureScreenshot', {'format': 'jpeg', 'quality': 96, 'optimizeForSpeed': True, 'clip': {'x': 0, 'y': 0, 'width': 1920, 'height': 1080, 'scale': SCALE}})['data']))
            if (f - a) % 150 == 149: print(f'  {i}: {f - a + 1}/{b - a}  {time.time() - t0:.0f}초', flush=True)
        ff.stdin.close(); assert ff.wait() == 0; br.close()
    os.replace(tmp, dst); print(f'  {i} 끝 {time.time() - t0:.0f}초', flush=True)
if __name__ == '__main__':
    os.makedirs(out, exist_ok=True); T = json.load(open(os.path.join(build, 'timeline.json'), encoding='utf-8')); url = serve()
    if '--card' in sys.argv:                              # 멈춘 그림 한 장: --card thumb.html 1280 720 1.5 thumbnail.png
        name, w, h, k, dst = sys.argv[sys.argv.index('--card') + 1:][:5]
        with sync_playwright() as p: b, pg = page(p, url, name, (int(w), int(h)), float(k)); pg.screenshot(path=os.path.join(out, dst)); b.close()
        sys.exit()
    if '--at' in sys.argv:
        with sync_playwright() as p:
            b, pg = page(p, url, scale=1)
            for t in [float(x) for x in sys.argv[sys.argv.index('--at') + 1].split(',')]:
                pg.evaluate(f'draw({t})'); pg.screenshot(path=os.path.join(out, f'at-{t:05.2f}.png'))
            b.close()
        sys.exit()
    n = round(T['end'] * FPS); cuts = [0, round(T['scenes']['name']['start'] * FPS) + 20, round((T['lines']['drive'] - 0.2) * FPS), n]      # 세 토막. 자르는 곳은 어디든 같은 그림이 이어진다
    only = [int(x) for x in sys.argv[sys.argv.index('--only') + 1].split(',')] if '--only' in sys.argv else [0, 1, 2]      # 고친 토막만 다시: --only 2
    ps = [Process(target=part, args=(i, cuts[i], cuts[i + 1], url)) for i in only]; [q.start() for q in ps]; [q.join() for q in ps]
    assert all(q.exitcode == 0 for q in ps); open(os.path.join(out, 'list.txt'), 'w').write(''.join(f"file 'part{i}.mp4'\n" for i in range(3)))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', os.path.join(out, 'list.txt'), '-c', 'copy', os.path.join(out, 'picture.mp4')], check=True); print('그림 끝', n, '장')
