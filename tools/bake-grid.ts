// 금지 구역과 주차장 자료 다섯 가지를 지도 타일 격자(확대 12) 한 칸에 한 조각씩 담아 grid.pack을 굽는다.
// 함께 만드는 것: cover.json(시군구마다 있는 자료), meta.json(자료마다 기준일과 줄 수)
// 쓰는 법: npm run bake:grid            (raw/ 폴더의 busstop.csv, crosswalk.csv, seoul_hydrant.csv, schoolzone.csv, parking.csv 를 읽는다)
// bake:shops 를 먼저 돌려야 한다. 점이 어느 시군구에 있는지를 그때 만든 격자 표로 정한다.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { tileOf } from '../app/lib/geo';
import type { Cover, GridCell, Regions } from '../app/lib/types';
import { BAKED_BUILD, BAKED_SITE, DATA_TAG, PackWriter, RAW, fmt, inKorea, kb, mb, r5, readCsv, readJson, writeJson } from './lib';

type Kind = 'bus' | 'cross' | 'hydrant' | 'school' | 'lot';
const KINDS: Kind[] = ['bus', 'cross', 'hydrant', 'school', 'lot'];
const cells = new Map<string, GridCell>();
const meta: Record<string, { file: string; rows: number; used: number; newest: string; oldest: string }> = {};
const sggCells = readJson<Record<string, number>>(join(BAKED_BUILD, 'sggcells.json'));
const perSgg = new Map<number, Record<Kind, number>>();

function sggAt(lng: number, lat: number): number | undefined {      // 가장 가까운 가게가 있는 칸의 시군구
  const cx = Math.floor(lng * 200), cy = Math.floor(lat * 200);
  for (let r = 0; r <= 2; r++) for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) {
    if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
    const s = sggCells[`${cx + dx},${cy + dy}`];
    if (s) return s;
  }
}

function put(kind: Kind, lng: number, lat: number, row: unknown[], date: string) {
  const [x, y] = tileOf(lng, lat), key = `${x}/${y}`;
  let c = cells.get(key);
  if (!c) cells.set(key, c = { asOf: {}, bus: [], cross: [], hydrant: [], school: [], lot: [] });
  (c[kind] as unknown[][]).push(row);
  if (date && (!c.asOf[kind] || date < c.asOf[kind])) c.asOf[kind] = date;      // 칸 안에서 가장 오래된 기준일
  const s = sggAt(lng, lat);
  if (s) { let p = perSgg.get(s); if (!p) perSgg.set(s, p = { bus: 0, cross: 0, hydrant: 0, school: 0, lot: 0 }); p[kind]++; }
}

const strict = (v: string | undefined) => (v && /^\s*-?\d+(\.\d+)?\s*$/.test(v) ? +v : null);     // 숫자 꼴이 아닌 좌표는 쓰지 않는다

function load(kind: Kind, file: string, encoding: string, dateCol: string, make: (r: string[], h: Record<string, number>, lng: number, lat: number) => unknown[] | null, box = inKorea) {
  const path = join(RAW, file);
  if (!existsSync(path)) { console.log(`${file} 이 없어서 건너뛴다`); return; }
  const { head, rows } = readCsv(path, encoding);
  let used = 0, newest = '', oldest = '9';
  for (const r of rows) {
    const lat = strict(r[head['위도']]), lng = strict(r[head['경도']]);
    if (lat === null || lng === null || !box(lng, lat)) continue;
    const row = make(r, head, r5(lng), r5(lat));
    if (!row) continue;
    const date = (r[head[dateCol]] || '').slice(0, 10);
    put(kind, lng, lat, row, date); used++;
    if (date > newest) newest = date;
    if (date && date < oldest) oldest = date;
  }
  meta[kind] = { file, rows: rows.length, used, newest, oldest: oldest === '9' ? '' : oldest };
  console.log(`${file}: ${fmt(rows.length)}줄 가운데 ${fmt(used)}곳을 쓴다 (기준일 ${oldest} ~ ${newest})`);
}

const num = (v: string) => { const n = parseFloat(v); return Number.isFinite(n) ? n : null; };

// 버스정류소와 서울 소방용수시설은 CP949다. 깨진 글자는 건너뛴다(TextDecoder가 바꿔 읽는다).
load('bus', 'busstop.csv', 'euc-kr', '정보수집일', (r, h, lng, lat) => [lng, lat, r[h['정류장명']]]);
load('cross', 'crosswalk.csv', 'utf-8', '데이터기준일자', (_r, _h, lng, lat) => [lng, lat]);
load('hydrant', 'seoul_hydrant.csv', 'euc-kr', '데이터기준일자', (_r, _h, lng, lat) => [lng, lat], (lng, lat) => lat > 37.3 && lat < 37.8 && lng > 126.6 && lng < 127.3);
load('school', 'schoolzone.csv', 'utf-8', '데이터기준일자', (r, h, lng, lat) => [lng, lat, r[h['대상시설명']]]);
load('lot', 'parking.csv', 'utf-8', '데이터기준일자', (r, h, lng, lat) => {
  // 2시간 요금: 기본 요금 + 남은 시간을 추가 단위로 올림. 10만 원이 넘게 나오면 자료 오류로 보고 버린다.
  let fee: number | null = null;
  if (r[h['요금정보']] === '무료') fee = 0;
  else {
    const bt = num(r[h['주차기본시간']]), bc = num(r[h['주차기본요금']]), at = num(r[h['추가단위시간']]), ac = num(r[h['추가단위요금']]);
    if (bt && bt > 0 && bc !== null) {
      if (bt >= 120) fee = bc;
      else if (at && at > 0 && ac !== null) fee = bc + Math.ceil((120 - bt) / at) * ac;
    }
    if (fee !== null && fee > 100000) fee = null;
    if (fee !== null) fee = Math.round(fee);
  }
  const slots = Math.max(0, Math.round(num(r[h['주차구획수']]) ?? 0));
  return [lng, lat, r[h['주차장명']], r[h['주차장구분']] === '공영' ? 1 : 0, fee, `${r[h['평일운영시작시각']]}~${r[h['평일운영종료시각']]}`, r[h['주차장유형']] === '노상' ? 1 : 0, slots];
});

const pack = new PackWriter();
for (const key of [...cells.keys()].sort()) pack.add(key, cells.get(key));
const s = pack.save(join(BAKED_SITE, 'grid'));
console.log(`grid.pack ${mb(s.bytes)} | 칸 ${fmt(s.chunks)} | 보통 ${kb(s.median)}, 가장 큰 것 ${kb(s.max)}`);

// 시군구마다 있는 자료. 점은 좌표로 시군구에 넣는데, 경계 너머 옆 동네의 점이 조금씩 걸친다.
// 그래서 점의 수와, 가게 1,000곳에 견준 수가 함께 문턱을 넘을 때만 '자료 있음'으로 친다.
// 소방시설은 서울시 자료뿐이라 서울의 구에만 있다.
const MIN_COUNT: Record<Kind, number> = { bus: 10, cross: 30, hydrant: 10, school: 1, lot: 1 };
const MIN_PER_1000: Record<Kind, number> = { bus: 10, cross: 2.5, hydrant: 0, school: 0, lot: 0 };
const shopsIn = new Map<number, number>();
for (const s of readJson<Regions>(join(BAKED_SITE, 'regions.json')).sido) for (const g of s.sgg) shopsIn.set(g.code, g.n);
const cover: Cover = {};
const covered: Record<Kind, number> = { bus: 0, cross: 0, hydrant: 0, school: 0, lot: 0 };
for (const [code, p] of perSgg) {
  const c: Cover[string] = {};
  for (const k of KINDS) {
    if (k === 'hydrant' && Math.floor(code / 1000) !== 11) continue;
    if (p[k] >= MIN_COUNT[k] && (p[k] / (shopsIn.get(code) ?? 1)) * 1000 >= MIN_PER_1000[k]) { c[k] = 1; covered[k]++; }
  }
  cover[code] = c;
}
writeJson(join(BAKED_SITE, 'cover.json'), cover);
const shopsMeta = existsSync(join(BAKED_BUILD, 'shops-meta.json')) ? readJson<Record<string, unknown>>(join(BAKED_BUILD, 'shops-meta.json')) : {};
writeJson(join(BAKED_SITE, 'meta.json'), { tag: DATA_TAG, bakedAt: new Date().toISOString().slice(0, 10), shops: shopsMeta, ...meta, covered });
console.log('자료가 있는 시군구 수:', covered);
if (process.argv.includes('--counts')) for (const k of KINDS) console.log(k, [...perSgg].map(([c, p]) => [c, p[k]] as const).filter(([, n]) => n > 0 && n < 400).sort((a, b) => a[1] - b[1]).map(([c, n]) => `${c}:${n}`).join(' '));
