# 공공 자료 원본을 받아 한 폴더에 모은다. 포털이 확인 문자(CAPTCHA)를 요구하면 그 파일은 건너뛴다.
import csv, http.cookiejar, json, os, re, sys, time, urllib.parse, urllib.request
B = 'https://www.data.go.kr'
UA = 'Mozilla/5.0 (compatible; ddakji-collector; +https://github.com/mscho199927-beep/ddakji)'
op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
out = sys.argv[1]; os.makedirs(out, exist_ok=True); log = []

def get(url, data=None, referer=None, ajax=False, timeout=180):
    h = {'User-Agent': UA}
    if referer: h['Referer'] = referer
    if ajax: h['X-Requested-With'] = 'XMLHttpRequest'
    body = urllib.parse.urlencode(data).encode() if data else None
    return op.open(urllib.request.Request(url, data=body, headers=h), timeout=timeout)

def save(resp, name):
    n, t = 0, time.time()
    with resp as r, open(os.path.join(out, name), 'wb') as f:
        while True:
            b = r.read(1 << 20)
            if not b: break
            f.write(b); n += len(b)
    return n, time.time() - t

def file_data(pk, name):          # 파일데이터: 화면의 다운로드 단추와 같은 순서로 부른다
    page = B + '/data/%s/fileData.do' % pk
    html = get(page).read().decode('utf-8', 'replace')
    uddi = re.search(r"fn_fileDataDown\('%s',\s*'([^']+)'" % pk, html).group(1)
    title = re.search(r'<title>([^<|]+)', html)
    j = json.loads(get(B + '/tcs/dss/selectFileDataDownload.do?' + urllib.parse.urlencode({'recommendDataYn': 'Y', 'publicDataPk': pk, 'publicDataDetailPk': uddi}), referer=page, ajax=True).read().decode())
    if isinstance(j, str): j = json.loads(j)
    ids = {'atchFileId': j['atchFileId'], 'fileDetailSn': j['fileDetailSn']}
    lim = json.loads(get(B + '/cmm/cmm/check-limit.json', data=ids, referer=page, ajax=True).read().decode())
    if lim.get('needCaptcha'): raise RuntimeError('포털이 확인 문자를 요구한다. 손으로 받아야 한다: ' + page)
    n, sec = save(get(B + '/cmm/cmm/fileDownload.do?' + urllib.parse.urlencode(dict(ids, dataNm=name)), referer=page, timeout=1800), name)
    log.append('%s: %s, %s바이트, %d초' % (name, title.group(1).strip() if title else pk, format(n, ','), sec))

def std_data(pk, name):           # 표준데이터: 화면의 CSV 단추와 같은 요청. 포털이 5만 줄에서 자른다
    page = B + '/data/%s/standard.do' % pk
    get(page).read()
    h = json.loads(get(B + '/download/columList.json?pk=%s&ext=CSV' % pk, referer=page, ajax=True).read().decode())
    cols, total, rows = h['columList'], h['totalCount'], 0
    with open(os.path.join(out, name), 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f); w.writerow([c['columNm'] for c in cols])
        for no in range(1, (total + 9999) // 10000 + 1):
            q = [('publicDataPk', pk)] + [('colNmList', c) for c in h['tableVO']['colNmList']] + [('totalCount', total), ('svcTableNm', h['tableVO']['svcTableNm']), ('perPage', 10000), ('page', no)]
            data = json.loads(get(B + '/download/standard.json?' + urllib.parse.urlencode(q), referer=page, ajax=True).read().decode())
            for o in data: w.writerow(['' if o.get(c['columCode']) is None else o[c['columCode']] for c in cols])
            rows += len(data); time.sleep(0.5)
    log.append('%s: %s, %s줄 (포털이 알려 준 수 %s)' % (name, h.get('fileName', pk), format(rows, ','), format(total, ',')))

def seoul(seq, name):             # 서울 열린데이터광장의 파일 내려받기
    req = urllib.request.Request('https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?&useCache=false',
                                 data=urllib.parse.urlencode({'infId': 'OA-21306', 'seqNo': '', 'seq': seq, 'infSeq': '1'}).encode(),
                                 headers={'User-Agent': UA, 'Referer': 'https://data.seoul.go.kr/dataList/OA-21306/S/1/datasetView.do'})
    n, sec = save(urllib.request.urlopen(req, timeout=600), name)
    log.append('%s: 서울시 소방용수시설(파일 %s), %s바이트, %d초' % (name, seq, format(n, ','), sec))

def seoul_page(arg, name):       # 서울 열린데이터광장: 자료 화면의 파일 목록에서 이름으로 골라 받는다. arg는 '자료 번호|파일 이름 무늬'
    inf, want = arg.split('|')
    page = 'https://data.seoul.go.kr/dataList/%s/S/1/datasetView.do' % inf
    html = urllib.request.urlopen(urllib.request.Request(page, headers={'User-Agent': UA}), timeout=120).read().decode('utf-8', 'replace')
    files = re.findall(r'<span title="([^"]+)" onclick="javascript:downloadFile\(\'(\d+)\'\)', html)
    form = re.search(r'<form[^>]*name=["\']frmFile["\'][\s\S]*?</form>', html)
    hidden = {}
    for t in re.findall(r'<input[^>]*>', form.group(0) if form else ''):
        k = re.search(r'name=["\']([^"\']+)', t); v = re.search(r'value=["\']([^"\']*)', t)
        if k: hidden[k.group(1)] = v.group(1) if v else ''
    title, seq = next((t, q) for t, q in files if re.search(want, t))
    req = urllib.request.Request('https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?&useCache=false', data=urllib.parse.urlencode(dict(hidden, seq=seq)).encode(), headers={'User-Agent': UA, 'Referer': page})
    n, sec = save(urllib.request.urlopen(req, timeout=900), name)
    if open(os.path.join(out, name), 'rb').read(2) != b'PK': raise RuntimeError('zip 파일이 아니다')
    log.append('%s: 서울시 %s (%s), %s바이트, %d초' % (name, inf, title, format(n, ','), sec))

JOBS = [(std_data, '15012896', 'parking.csv'), (std_data, '15012891', 'schoolzone.csv'), (std_data, '15028201', 'crosswalk.csv'),
        (file_data, '15067528', 'busstop.csv'), (seoul, '6', 'seoul_hydrant.csv'), (file_data, '15083033', 'shops.zip'),
        (seoul_page, 'OA-15537|\\.zip$', 'seoul_lanes.zip'),      # 서울시 차선 관련 정보: 길가의 황색선(주차 금지, 주정차 금지)
        # 지자체가 지정한 주정차 금지 구간(길을 따라 그은 선)
        (file_data, '15108939', 'gimpo_nopark.zip'), (file_data, '15120818', 'gwangju_nopark.zip'), (file_data, '15129910', 'gwacheon_traffic.zip')]
only = sys.argv[2].split(',') if len(sys.argv) > 2 else None
for fn, a, name in JOBS:
    if only and name not in only: continue
    for attempt in (1, 2, 3):     # 연결이 끊기면 두 번 더 해 본다. 확인 문자를 요구하면 바로 멈춘다
        try: fn(a, name); break
        except Exception as e:
            if attempt == 3 or '확인 문자' in str(e): log.append('%s: 받지 못함 - %s' % (name, str(e)[:200])); break
            time.sleep(10 * attempt)
print('\n'.join('- ' + l for l in log))
