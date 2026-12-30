// 공간정보 파일(SHP와 DBF)을 읽고, 평면 좌표(EPSG:5186)를 경도·위도로 바꾼다.
// 서울시 차선 자료처럼 지자체가 올린 공간정보 파일에 쓴다. 바깥 라이브러리 없이 필요한 만큼만 읽는다.
import yauzl from 'yauzl';

// ---- 좌표 바꾸기: 한국 2000 중부원점(EPSG:5186) -> 경도·위도(GRS80, WGS84와 1m 안에서 같다) ----
// 가로 메르카토르 도법의 거꾸로 셈(Krüger 급수). 원점 북위 38도·동경 127도, 더하는 값 동 200,000m·북 600,000m, 축척 1.
const A = 6378137, F = 1 / 298.257222101, LON0 = 127, LAT0 = 38, FE = 200000, FN = 600000;
const n = F / (2 - F), n2 = n * n, n3 = n2 * n;
const RA = (A / (1 + n)) * (1 + n2 / 4 + (n2 * n2) / 64);
const ALPHA = [n / 2 - (2 * n2) / 3 + (5 * n3) / 16, (13 * n2) / 48 - (3 * n3) / 5, (61 * n3) / 240];
const BETA = [n / 2 - (2 * n2) / 3 + (37 * n3) / 96, n2 / 48 + n3 / 15, (17 * n3) / 480];
const DELTA = [2 * n - (2 * n2) / 3 - 2 * n3, (7 * n2) / 3 - (8 * n3) / 5, (56 * n3) / 15];
const rad = Math.PI / 180;
function xiOf(lat: number) {                             // 그 위도까지의 자오선 길이를 RA로 나눈 값
  const s = Math.sin(lat * rad), e = (2 * Math.sqrt(n)) / (1 + n);
  const xi = Math.atan(Math.sinh(Math.atanh(s) - e * Math.atanh(e * s)));
  return xi + ALPHA.reduce((sum, a, j) => sum + a * Math.sin(2 * (j + 1) * xi), 0);
}
const XI0 = xiOf(LAT0);
export function tmToLngLat(x: number, y: number): [number, number] {
  const xi = (y - FN) / RA + XI0, eta = (x - FE) / RA;
  let xi1 = xi, eta1 = eta;
  BETA.forEach((b, j) => { const k = 2 * (j + 1); xi1 -= b * Math.sin(k * xi) * Math.cosh(k * eta); eta1 -= b * Math.cos(k * xi) * Math.sinh(k * eta); });
  const chi = Math.asin(Math.sin(xi1) / Math.cosh(eta1));
  const lat = chi + DELTA.reduce((sum, d, j) => sum + d * Math.sin(2 * (j + 1) * chi), 0);
  return [LON0 + Math.atan2(Math.sinh(eta1), Math.cos(xi1)) / rad, lat / rad];
}

// ---- zip 안의 파일을 통째로 읽는다. 이름이 CP949여도 확장자만 본다 ----
export function readZip(zipPath: string, want: (lowerName: string) => boolean): Promise<Map<string, Buffer>> {
  return new Promise((resolve, reject) => {
    const out = new Map<string, Buffer>();
    yauzl.open(zipPath, { lazyEntries: true, decodeStrings: false }, (err, zip) => {
      if (err || !zip) return reject(err);
      zip.on('entry', entry => {
        const name = (entry.fileName as unknown as Buffer).toString('latin1').toLowerCase();
        if (!want(name)) return zip.readEntry();
        zip.openReadStream(entry, (e, stream) => {
          if (e || !stream) return reject(e);
          const parts: Buffer[] = [];
          stream.on('data', (b: Buffer) => parts.push(b));
          stream.on('end', () => { out.set(name, Buffer.concat(parts)); zip.readEntry(); });
          stream.on('error', reject);
        });
      });
      zip.on('end', () => resolve(out));
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}

// ---- DBF: 줄마다 칸의 글자를 그대로 돌려준다 ----
export function readDbf(b: Buffer) {
  const count = b.readUInt32LE(4), headLen = b.readUInt16LE(8), recLen = b.readUInt16LE(10);
  const fields: { name: string; at: number; len: number }[] = [];
  let at = 1;
  for (let p = 32; b[p] !== 0x0d && p < headLen; p += 32) {
    const raw = b.subarray(p, p + 11), end = raw.indexOf(0);
    const len = b[p + 16];
    fields.push({ name: raw.subarray(0, end < 0 ? 11 : end).toString('latin1'), at, len });
    at += len;
  }
  // 한글이 든 칸은 encoding을 준다('euc-kr'). 빈 자리를 0으로 채운 파일도 있어서 0도 떼어 낸다.
  const col = (name: string, encoding?: string) => {
    const f = fields.find(x => x.name === name);
    if (!f) throw new Error(`DBF에 ${name} 칸이 없다. 있는 칸: ${fields.map(x => x.name).join(', ')}`);
    const dec = encoding ? new TextDecoder(encoding) : null;
    return (i: number) => {
      const from = headLen + i * recLen + f.at, raw = b.subarray(from, from + f.len);
      return (dec ? dec.decode(raw) : raw.toString('latin1')).replace(/\0/g, '').trim();
    };
  };
  return { count, fields: fields.map(f => f.name), has: (name: string) => fields.some(x => x.name === name), col };
}

// ---- SHP: 선(3)과 Z값이 있는 선(13)의 점들을 줄마다 돌려준다. 여러 조각으로 된 선은 조각마다 따로 ----
export function* readShpLines(b: Buffer): Generator<{ i: number; parts: [number, number][][] }> {
  let p = 100, i = 0;
  while (p + 8 <= b.length) {
    const words = b.readInt32BE(p + 4), body = p + 8, type = b.readInt32LE(body);
    const parts: [number, number][][] = [];
    if (type === 3 || type === 13 || type === 23) {
      const nParts = b.readInt32LE(body + 36), nPoints = b.readInt32LE(body + 40), first = body + 44 + nParts * 4;
      for (let k = 0; k < nParts; k++) {
        const from = b.readInt32LE(body + 44 + k * 4), to = k + 1 < nParts ? b.readInt32LE(body + 44 + (k + 1) * 4) : nPoints;
        const pts: [number, number][] = [];
        for (let j = from; j < to; j++) pts.push([b.readDoubleLE(first + j * 16), b.readDoubleLE(first + j * 16 + 8)]);
        parts.push(pts);
      }
    }
    yield { i, parts };
    p = body + words * 2; i++;
  }
}

// 선을 덜 꺾이게 줄인다(Douglas-Peucker). tol 미터보다 덜 벗어나는 점은 뺀다.
export function simplify(pts: [number, number][], tol: number): [number, number][] {
  if (pts.length <= 2) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, c] = stack.pop()!;
    const [ax, ay] = pts[a], [cx, cy] = pts[c], vx = cx - ax, vy = cy - ay, len = Math.hypot(vx, vy);
    let far = -1, most = tol;
    for (let k = a + 1; k < c; k++) {
      const d = len ? Math.abs((pts[k][0] - ax) * vy - (pts[k][1] - ay) * vx) / len : Math.hypot(pts[k][0] - ax, pts[k][1] - ay);
      if (d > most) { most = d; far = k; }
    }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, c]); }
  }
  return pts.filter((_, k) => keep[k]);
}
