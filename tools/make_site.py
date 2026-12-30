import os, sys, random, gzip, json
v, out = sys.argv[1], sys.argv[2]
random.seed(7)
W = 'parking fine bus stop crosswalk store building public lot walk min won AI pick week suwon gangnam div class span href slug data'.split()
def text(n):
    parts, size = [], 0
    while size < n:
        s = '<div class="row"><span>%s</span><a href="/e/store-%d/">%d</a></div>\n' % (' '.join(random.choice(W) for _ in range(12)), random.randint(1, 9999), random.randint(1, 999999))
        parts.append(s); size += len(s)
    return ''.join(parts).encode()[:n]
def put(path, data):
    p = os.path.join(out, path); os.makedirs(os.path.dirname(p), exist_ok=True)
    with open(p, 'wb') as f: f.write(data)
def pages(prefix, count, html, txt):
    for i in range(count):
        d = '%s-%d/' % (prefix, i)
        put(d + 'index.html', text(html)); put(d + 'index.txt', text(txt))
        put(d + '__next.x.$d$slug.__PAGE__.txt', text(txt)); put(d + '__next._tree.txt', text(236))
def site():
    pages('e/store', 1000, 28000, 15000); pages('q/q', 170, 20000, 10000)
    for i in range(300): put('og/%d.png' % i, os.urandom(33000))
    for i in range(130): put('data/%d.json' % i, text(40000))
def packs():
    for name, n in [('names.pack', 55262754), ('shops.pack', 40090742), ('grid.pack', 4172548)]:
        with open(os.path.join(out, name), 'wb') as f:
            while n > 0:
                k = min(n, 1 << 20); f.write(os.urandom(k)); n -= k
    put('names.idx.json', text(105240)); put('shops.idx.json', text(16410)); put('grid.idx.json', text(158649))
def final():
    idx, off, blob = [], 0, b''
    for c in range(40):
        rows = [['shop %d-%d' % (c, i), i % 247, 41117, 'dong', round(127.0 + i / 1e5, 5), round(37.26 + c / 1e4, 5)] for i in range(1000)]
        z = gzip.compress(json.dumps(rows, separators=(',', ':')).encode(), 9)
        idx.append(['c%02d' % c, off, len(z)]); blob += z; off += len(z)
    put('test.pack', blob); put('test.idx.json', json.dumps(idx).encode())
os.makedirs(out, exist_ok=True)
if v in 'bc': site()
if v in 'cd': packs()
if v == 'e': final()
put('index.html', ('<!doctype html><meta charset="utf-8"><title>ddakji</title><h1>ddakji</h1><p>test %s</p>' % v).encode())
