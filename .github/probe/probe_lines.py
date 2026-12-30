# 황색선(주정차 금지 차선) 자료를 지도에 붙일 수 있는지 알아보는 확인용.
#   1) 서울시 차선 자료(열린데이터광장 OA-15537)의 선 파일을 받아 out/ 에 둔다
#   2) 공공데이터포털에 올라온 지자체의 주정차금지구역 공간정보 파일을 받아 무엇이 들었는지 적는다
#   3) 포털에서 비슷한 자료가 더 있는지 찾아 이름을 적는다
# 결과는 out/probe-lines.txt 에 쓴다. 받은 파일은 Release probe 에 올려 두고 살펴본 뒤 지운다.
import collections, http.cookiejar, io, json, os, re, struct, sys, time, urllib.parse, urllib.request, zipfile
UA = 'Mozilla/5.0 (compatible; ddakji-collector; +https://github.com/mscho199927-beep/ddakji)'
out = sys.argv[1]; os.makedirs(out, exist_ok=True)
log = []
def P(*a):
    s = ' '.join(str(x) for x in a); print(s); log.append(s)

# ---- 파일 살펴보기 ----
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
        if len(seen[k]) <= 40: P('   ', f, '값:', seen[k].most_common(40))
        else: P('   ', f, '값이 %d가지 넘음. 예:' % len(seen[k]), [v for v, _ in seen[k].most_common(8)])
    for v in samples: P('    예', v)

def shp(b, name):
    typ, = struct.unpack('<i', b[32:36]); box = struct.unpack('<4d', b[36:68])
    P('  shp', name, '도형 종류', typ, '(1 점, 3 선, 5 면, 11/13/15 는 Z값 있는 점/선/면)', '범위', [round(v, 1) for v in box], '크기', format(len(b), ','))

def look_zip(b, label, depth=0):
    try: z = zipfile.ZipFile(io.BytesIO(b))
    except Exception as e: P(' zip 열기 실패', label, repr(e)[:160]); return
    infos = z.infolist()
    def nm(i):          # 한글 파일 이름이 CP437로 읽힌 것은 CP949로 다시 읽는다
        if i.flag_bits & 0x800: return i.filename
        try: return i.filename.encode('cp437').decode('cp949')
        except Exception: return i.filename
    P(' zip', label, '안에', len(infos), '개:', [(nm(i), i.file_size) for i in infos][:60])
    for i in infos:
        low = nm(i).lower()
        try:
            if low.endswith('.dbf'): dbf(z.read(i), nm(i))
            elif low.endswith('.shp'): shp(z.read(i), nm(i))
            elif low.endswith('.prj') or low.endswith('.cpg'): P('  ', nm(i), z.read(i)[:300].decode('utf-8', 'replace'))
            elif low.endswith('.zip') and depth < 2: look_zip(z.read(i), nm(i), depth + 1)
        except Exception as e: P('  읽기 실패', nm(i), repr(e)[:200])

# ---- 1) 서울 열린데이터광장 ----
def seoul(inf, want):
    page = 'https://data.seoul.go.kr/dataList/%s/S/1/datasetView.do' % inf
    def fetch(url, data=None, timeout=600):
        return urllib.request.urlopen(urllib.request.Request(url, data=urllib.parse.urlencode(data).encode() if data else None, headers={'User-Agent': UA, 'Referer': page}), timeout=timeout)
    html = fetch(page).read().decode('utf-8', 'replace')
    files = re.findall(r'<span title="([^"]+)" onclick="javascript:downloadFile\(\'(\d+)\'\)', html)
    P('#', inf, '파일', files)
    m = re.search(r'<form[^>]*name=["\']frmFile["\'][\s\S]*?</form>', html); hidden = {}
    for t in re.findall(r'<input[^>]*>', m.group(0) if m else ''):
        n = re.search(r'name=["\']([^"\']+)', t); v = re.search(r'value=["\']([^"\']*)', t)
        if n: hidden[n.group(1)] = v.group(1) if v else ''
    for name, seq in files:
        if not re.search(want, name): continue
        b = fetch('https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?&useCache=false', dict(hidden, seq=seq)).read()
        P('파일', name, format(len(b), ','), '바이트', '앞머리', b[:4])
        if b[:2] == b'PK': return b
    return None

# ---- 2) 공공데이터포털의 파일데이터 ----
B = 'https://www.data.go.kr'
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
def get(url, data=None, referer=None, ajax=False, timeout=180):
    h = {'User-Agent': UA}
    if referer: h['Referer'] = referer
    if ajax: h['X-Requested-With'] = 'XMLHttpRequest'
    return op.open(urllib.request.Request(url, data=urllib.parse.urlencode(data).encode() if data else None, headers=h), timeout=timeout)
def file_data(pk):          # 화면의 다운로드 단추와 같은 순서로 부른다. 확인 문자를 요구하면 그만둔다
    page = B + '/data/%s/fileData.do' % pk
    html = get(page).read().decode('utf-8', 'replace')
    title = re.search(r'<title>([^<|]+)', html)
    P('#', pk, title.group(1).strip() if title else '')
    for key in ('확장자', '등록일', '수정일', '업데이트 주기', '이용허락범위', '전체 행'):
        m = re.search(r'%s\s*</th>\s*<td[^>]*>\s*([^<]{0,80})' % key, html)
        if m: P('   ', key, ':', re.sub(r'\s+', ' ', m.group(1)).strip())
    m = re.search(r"fn_fileDataDown\('%s',\s*'([^']+)'" % pk, html)
    if not m:                # 화면이 다른 꼴이면 내려받기 둘레의 글을 적어 두고 그만둔다
        for x in list(re.finditer(r'[^\n]{0,160}(?:fileDataDown|fn_fileDown|atchFileId|다운로드|바로가기)[^\n]{0,200}', html))[:14]: P('    |', re.sub(r'\s+', ' ', x.group(0)).strip()[:340])
        raise RuntimeError('내려받기 단추를 찾지 못함')
    uddi = m.group(1)
    j = json.loads(get(B + '/tcs/dss/selectFileDataDownload.do?' + urllib.parse.urlencode({'recommendDataYn': 'Y', 'publicDataPk': pk, 'publicDataDetailPk': uddi}), referer=page, ajax=True).read().decode())
    if isinstance(j, str): j = json.loads(j)
    ids = {'atchFileId': j['atchFileId'], 'fileDetailSn': j['fileDetailSn']}
    lim = json.loads(get(B + '/cmm/cmm/check-limit.json', data=ids, referer=page, ajax=True).read().decode())
    if lim.get('needCaptcha'): raise RuntimeError('포털이 확인 문자를 요구한다')
    return get(B + '/cmm/cmm/fileDownload.do?' + urllib.parse.urlencode(dict(ids, dataNm='file')), referer=page, timeout=900).read()

def search(word, ext):       # 포털의 목록 화면에서 이름만 읽는다
    q = urllib.parse.urlencode({'dType': 'FILE', 'keyword': word, 'operator': 'AND', 'currentPage': 1, 'perPage': 40, 'extsn': ext})
    html = get(B + '/tcs/dss/selectDataSetList.do?' + q).read().decode('utf-8', 'replace')
    found = []
    for m in re.finditer(r'href="/data/(\d+)/fileData\.do[^"]*"[^>]*>([\s\S]{0,600}?)</a>', html):
        t = re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', m.group(2))).strip()
        if t and (m.group(1), t) not in found: found.append((m.group(1), t[:90]))
    total = re.search(r'파일데이터\s*\(([\d,]+)건\)', html)
    P('검색', repr(word), ext or '-', '결과', total.group(1) if total else '?', '건 가운데', len(found))
    for pk, t in found: P('   ', pk, t)

jobs = sys.argv[2].split(',') if len(sys.argv) > 2 else ['files', 'search']
def twice(fn, *a):           # 포털이 연결을 끊으면 20초 쉬고 한 번만 더 해 본다
    try: return fn(*a)
    except RuntimeError: raise
    except Exception as e:
        P('  다시 해 봄:', repr(e)[:80]); time.sleep(20); return fn(*a)
if 'seoul' in jobs:
    try:
        b = seoul('OA-15537', r'\.zip$')
        if b: open(os.path.join(out, 'seoul_lanes.zip'), 'wb').write(b); look_zip(b, 'seoul_lanes.zip')
    except Exception as e: P('서울 차선 자료를 받지 못함', repr(e)[:200])
if 'files' in jobs:
    for pk, name in (('15084057', 'busan_lanes.bin'), ('15067300', 'gwangmyeong_lanes.zip'), ('15089138', 'yangju_zone.zip'), ('15097264', 'daejeon_school_enf.zip'), ('15097265', 'daejeon_cctv_enf.zip'), ('15095885', 'daegu_street_slots.zip'), ('15102412', 'incheon_time.bin')):
        try:
            b = twice(file_data, pk); P('  받음', name, format(len(b), ','), '바이트', '앞머리', b[:4])
            if b[:2] == b'PK': look_zip(b, name)
            else: P('  앞부분', b[:600].decode('cp949', 'replace').replace('\r', ' ').replace('\n', ' | ')[:600])
            if len(b) < 60_000_000: open(os.path.join(out, name), 'wb').write(b)
        except Exception as e: P('받지 못함', pk, repr(e)[:200])
        time.sleep(4)
if 'search' in jobs:
    for word, ext in (('교통시설물관리시스템', ''), ('주정차 금지구간', ''), ('황색실선', ''), ('주정차금지 노면', '')):
        try: twice(search, word, ext)
        except Exception as e: P('검색 실패', word, repr(e)[:160])
        time.sleep(4)
open(os.path.join(out, 'probe-lines.txt'), 'w', encoding='utf-8').write('\n'.join(log) + '\n')
