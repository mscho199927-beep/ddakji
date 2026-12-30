# 서울시 차선 자료(열린데이터광장 OA-15537)를 받아 무엇이 들었는지 적는다.
# 길가의 황색 실선·복선·점선(주정차 금지 표시)을 가려낼 수 있는지 보려는 것이다. 결과는 out/probe-lines.txt 에 쓴다.
import collections, io, os, re, struct, sys, urllib.parse, urllib.request, zipfile
UA = 'Mozilla/5.0 (compatible; ddakji-collector; +https://github.com/mscho199927-beep/ddakji)'
INF = sys.argv[2] if len(sys.argv) > 2 else 'OA-15537'
PAGE = 'https://data.seoul.go.kr/dataList/%s/S/1/datasetView.do' % INF
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
log = []
def P(*a):
    s = ' '.join(str(x) for x in a); print(s); log.append(s)

def fetch(url, data=None, timeout=600):
    req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode() if data else None, headers={'User-Agent': UA, 'Referer': PAGE})
    return urllib.request.urlopen(req, timeout=timeout)

def dbf(b, name):
    n, hlen, rlen = struct.unpack('<IHH', b[4:12])
    fields, pos = [], 32
    while b[pos] != 0x0D:
        fields.append((b[pos:pos + 11].split(b'\0')[0].decode('cp949', 'replace'), chr(b[pos + 11]), b[pos + 16])); pos += 32
    P('  dbf', name, '레코드', format(n, ','), '필드', [(f, t, l) for f, t, l in fields])
    step = max(1, n // 200000); seen = [collections.Counter() for _ in fields]; samples = []
    for i in range(0, n, step):
        rec = b[hlen + i * rlen: hlen + (i + 1) * rlen]; o, vals = 1, []
        for k, (f, t, l) in enumerate(fields):
            v = rec[o:o + l]; o += l
            try: v = v.decode('cp949').strip()
            except UnicodeDecodeError: v = v.decode('utf-8', 'replace').strip()
            vals.append(v)
            if len(seen[k]) < 400: seen[k][v] += 1
        if len(samples) < 6: samples.append(vals)
    for k, (f, t, l) in enumerate(fields):
        if len(seen[k]) <= 60: P('   ', f, '값:', seen[k].most_common(60))
        else: P('   ', f, '값이 %d가지 넘음. 예:' % len(seen[k]), [v for v, _ in seen[k].most_common(6)])
    for v in samples: P('    예', v)

def shp(b, name):
    code, = struct.unpack('>i', b[0:4]); typ, = struct.unpack('<i', b[32:36]); box = struct.unpack('<4d', b[36:68])
    P('  shp', name, '도형 종류', typ, '(1 점, 3 선, 5 면, 13/15 는 Z값 있는 선/면)', '범위', [round(v, 1) for v in box], '크기', format(len(b), ','))

def look_zip(b, label):
    z = zipfile.ZipFile(io.BytesIO(b))
    names = z.namelist()
    P(' zip', label, '안에', len(names), '개:', names[:40])
    if any(n.startswith('xl/') for n in names):
        try:
            import openpyxl
            wb = openpyxl.load_workbook(io.BytesIO(b), read_only=True)
            for ws in wb.worksheets[:3]:
                P('  시트', ws.title, '크기', ws.max_row, 'x', ws.max_column)
                rows = ws.iter_rows(values_only=True); head = next(rows, None); P('   머리글', head)
                seen = [collections.Counter() for _ in (head or [])]; k = 0
                for r in rows:
                    k += 1
                    if k <= 5: P('   예', r)
                    if k > 120000: break
                    for i, v in enumerate(r[:len(seen)]):
                        if len(seen[i]) < 200: seen[i][v] += 1
                for i, h in enumerate(head or []):
                    if len(seen[i]) <= 40: P('   ', h, '값:', seen[i].most_common(40))
        except Exception as e: P('  xlsx 읽기 실패', repr(e)[:200])
        return
    for n in names:
        low = n.lower()
        try:
            if low.endswith('.dbf'): dbf(z.read(n), n)
            elif low.endswith('.shp'): shp(z.read(n), n)
            elif low.endswith('.prj') or low.endswith('.cpg'): P('  ', n, z.read(n)[:300].decode('utf-8', 'replace'))
            elif low.endswith('.zip'): look_zip(z.read(n), n)
        except Exception as e: P('  읽기 실패', n, repr(e)[:200])

html = fetch(PAGE).read().decode('utf-8', 'replace')
P('#', INF, '페이지', format(len(html), ','), '바이트')
for m in re.finditer(r'[^\n]{0,140}(?:downloadFile|nio_download|fileDown)[^\n]{0,240}', html):
    P('  |', re.sub(r'\s+', ' ', m.group(0)).strip()[:380])
seqs = sorted(set(re.findall(r"downloadFile\(\s*'?(\d+)'?", html)), key=int) or [str(i) for i in range(1, 7)]
P('파일 번호', seqs)
# 내려받기 단추가 보내는 양식을 그대로 따른다: 함수가 채우는 칸과 양식에 숨겨 둔 칸
i = html.find('function downloadFile')
P('함수:', re.sub(r'\s+', ' ', html[i:i + 700]))
m = re.search(r'<form[^>]*name=["\']frmFile["\'][\s\S]*?</form>', html)
form = m.group(0) if m else ''
P('양식:', re.sub(r'\s+', ' ', form)[:900])
hidden = {}
for t in re.findall(r'<input[^>]*>', form):
    n = re.search(r'name=["\']([^"\']+)', t); v = re.search(r'value=["\']([^"\']*)', t)
    if n: hidden[n.group(1)] = v.group(1) if v else ''
P('숨긴 칸:', hidden)
def grab(seq):               # 단추와 같은 칸을 먼저 보내 본다: 숨긴 칸에 seq만 채운 것
    tries = [dict(hidden, seq=seq), {'infId': INF, 'seqNo': '', 'seq': seq, 'infSeq': '1'}, {'infId': INF, 'seqNo': '', 'seq': seq, 'infSeq': '2'}, dict(hidden, seqNo=seq)]
    last = None
    for d in tries:
        try:
            r = fetch('https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?&useCache=false', d)
            b = r.read()
            if not b.startswith(b'<html'): P('  통한 칸:', d); return r, b
            last = (r, b)
        except Exception as e: P('  안 통한 칸:', d, repr(e)[:80])
    if last: return last
    raise RuntimeError('어느 칸으로도 받지 못함')
for seq in seqs:
    try:
        r, b = grab(seq); disp = r.headers.get('Content-Disposition', '')
        try: disp = urllib.parse.unquote(disp.encode('latin-1').decode('utf-8', 'replace'))
        except Exception: pass
        P('파일', seq, format(len(b), ','), '바이트', disp[:160], '앞머리', b[:8])
        if b[:2] == b'PK': look_zip(b, 'seq%s' % seq)
        elif b[:4] == b'%PDF': open(os.path.join(out, '%s-%s.pdf' % (INF, seq)), 'wb').write(b); P('  PDF로 저장')
        else: P('  앞부분', b[:300].decode('utf-8', 'replace'))
    except Exception as e: P('파일', seq, '받지 못함', repr(e)[:200])
open(os.path.join(out, 'probe-lines-%s.txt' % INF), 'w', encoding='utf-8').write('\n'.join(log) + '\n')
