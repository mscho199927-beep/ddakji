// 상가(상권)정보 원본 zip을 읽어 전국 가게 묶음 파일을 굽는다.
//   사이트에 싣는 것: names.pack(이름순 1,000곳씩), shops.pack(시군구별 음식/그 밖), regions.json, dongs.json, cats.json
//   빌드 때만 쓰는 것: addr.pack(주소 -> 건물 좌표), food.pack(음식 업종의 상호명과 지점명을 따로), sggcells.json(격자 칸 -> 시군구)
// 쓰는 법: npm run bake:shops -- raw/shops.zip
import yauzl from 'yauzl';
import { join } from 'node:path';
import { norm } from '../app/lib/text';
import type { NameRow, Regions, ShopRow } from '../app/lib/types';
import { BAKED_BUILD, BAKED_SITE, CsvLines, DATA_TAG, PackWriter, fmt, inKorea, kb, mb, r5, writeJson } from './lib';

const ZIP = process.argv[2] || join('raw', 'shops.zip');
const BIG = 30;                      // 같은 좌표에 가게가 이만큼 있으면 큰 건물

type Shop = { key: string; name: string; cut: number; small: string; food: boolean; sgg: number; dong: string; lng: number; lat: number };   // cut: 상호명의 길이. 그 뒤가 지점명이다
const shops = new Map<string, Shop>();           // 이름|좌표 -> 가게. 이름과 좌표가 같은 줄은 하나로 합친다
const perCoord = new Map<string, number>();
const sggName = new Map<number, [string, string]>();
const road = new Map<number, Record<string, [number, number]>>();
const jibun = new Map<number, Record<string, [number, number]>>();
const cells = new Map<string, Map<number, number>>();
let lines = 0, noName = 0, merged = 0, badCoord = 0, wrongCols = 0;

function eachEntry(zipPath: string, onText: (name: string, chunk: string) => void, onEnd: (name: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    // 파일 이름이 CP949라 이름은 풀지 않고(decodeStrings: false) 확장자만 본다
    yauzl.open(zipPath, { lazyEntries: true, decodeStrings: false }, (err, zip) => {
      if (err || !zip) return reject(err);
      zip.on('entry', entry => {
        const raw = entry.fileName as unknown as Buffer;
        const name = raw.toString('latin1');
        if (!name.toLowerCase().endsWith('.csv')) return zip.readEntry();
        zip.openReadStream(entry, (e, stream) => {
          if (e || !stream) return reject(e);
          const dec = new TextDecoder('utf-8');
          stream.on('data', (b: Buffer) => onText(name, dec.decode(b, { stream: true })));
          stream.on('end', () => { onEnd(name); zip.readEntry(); });
          stream.on('error', reject);
        });
      });
      zip.on('end', () => resolve());
      zip.on('error', reject);
      zip.readEntry();
    });
  });
}

const t0 = Date.now();
let col: Record<string, number> | null = null, width = 0;
let parser = new CsvLines(onRow);

function onRow(row: string[]) {
  if (!col) {                                        // 파일마다 첫 줄은 머리글
    col = {}; row.forEach((n, i) => { col![n.replace(/^\uFEFF/, '').trim()] = i; }); width = row.length;
    for (const need of ['상호명', '지점명', '상권업종대분류코드', '상권업종소분류명', '시도명', '시군구코드', '시군구명', '행정동명', '법정동명', '지번본번지', '지번부번지', '도로명', '건물본번지', '건물부번지', '경도', '위도'])
      if (!(need in col)) throw new Error('열이 없다: ' + need);
    return;
  }
  if (row.length !== width) { wrongCols++; return; }
  lines++;
  const c = col, name0 = row[c['상호명']];
  if (name0 === '업소명없음') { noName++; return; }
  const lng = +row[c['경도']], lat = +row[c['위도']];
  if (!row[c['경도']] || !row[c['위도']] || !inKorea(lng, lat)) { badCoord++; return; }
  const x = r5(lng), y = r5(lat), sgg = +row[c['시군구코드']];
  if (!sggName.has(sgg)) sggName.set(sgg, [row[c['시도명']], row[c['시군구명']]]);

  // 주소 -> 건물 좌표. AI 답에 적힌 주소로 건물을 찾을 때 쓴다
  const rn = row[c['도로명']].split(' ').pop() ?? '', b1 = row[c['건물본번지']].replace(/^0+/, '');
  if (rn && b1) { let m = road.get(sgg); if (!m) road.set(sgg, m = {}); m[`${rn}|${b1}|${row[c['건물부번지']].replace(/^0+/, '')}`] ??= [x, y]; }
  const ld = row[c['법정동명']], j1 = row[c['지번본번지']].replace(/^0+/, '');
  if (ld && j1) { let m = jibun.get(sgg); if (!m) jibun.set(sgg, m = {}); m[`${ld}|${j1}|${row[c['지번부번지']].replace(/^0+/, '')}`] ??= [x, y]; }

  // 격자 칸(500m쯤) -> 시군구. 금지 구역 점이 어느 시군구에 있는지 좌표로 정할 때 쓴다
  const ck = `${Math.floor(lng * 200)},${Math.floor(lat * 200)}`;
  let cm = cells.get(ck); if (!cm) cells.set(ck, cm = new Map()); cm.set(sgg, (cm.get(sgg) ?? 0) + 1);

  const branch = row[c['지점명']], name = branch ? `${name0} ${branch}` : name0;
  const food = row[c['상권업종대분류코드']] === 'I2', small = row[c['상권업종소분류명']].trim();
  const k = `${name}|${x},${y}`, had = shops.get(k);
  if (had) { merged++; if (food && !had.food) { had.food = true; had.small = small; } return; }   // 업종이 다르면 음식 업종을 남긴다
  shops.set(k, { key: norm(name), name, cut: name0.length, small, food, sgg, dong: row[c['행정동명']], lng: x, lat: y });
  const ckey = `${x},${y}`; perCoord.set(ckey, (perCoord.get(ckey) ?? 0) + 1);
}

await eachEntry(ZIP, (_n, chunk) => parser.push(chunk), () => { parser.end(); col = null; parser = new CsvLines(onRow); });
console.log(`읽은 줄 ${fmt(lines)} | 업소명없음 ${fmt(noName)} | 합친 줄 ${fmt(merged)} | 좌표를 못 쓰는 줄 ${fmt(badCoord)} | 열 수가 다른 줄 ${fmt(wrongCols)} | 남은 가게 ${fmt(shops.size)} | ${((Date.now() - t0) / 1000).toFixed(0)}초`);

const rows = [...shops.values()];
shops.clear();
const cats = [...new Set(rows.map(r => r.small))].sort();
const catIdx = new Map(cats.map((n, i) => [n, i]));
const isBig = (r: Shop) => (perCoord.get(`${r.lng},${r.lat}`) ?? 0) >= BIG;
let bigCount = 0;
for (const r of rows) if (isBig(r)) bigCount++;

// 1) 이름순 조각
rows.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : a.sgg - b.sgg));
const names = new PackWriter();
for (let i = 0; i < rows.length; i += 1000) {
  const part = rows.slice(i, i + 1000);
  names.add(part[0].key, part.map((r): NameRow => (isBig(r) ? [r.name, catIdx.get(r.small)!, r.sgg, r.dong, r.lng, r.lat, 1] : [r.name, catIdx.get(r.small)!, r.sgg, r.dong, r.lng, r.lat])));
}
const ns = names.save(join(BAKED_SITE, 'names'));
console.log(`names.pack ${mb(ns.bytes)} | 조각 ${fmt(ns.chunks)} | 보통 ${kb(ns.median)}, 가장 큰 것 ${kb(ns.max)}`);

// 2) 시군구별 목록. 음식 업종(-f)과 그 밖(-x)을 따로 담는다
const bySgg = new Map<string, Shop[]>();
for (const r of rows) { const k = `${r.sgg}-${r.food ? 'f' : 'x'}`; let a = bySgg.get(k); if (!a) bySgg.set(k, a = []); a.push(r); }
const list = new PackWriter();
for (const k of [...bySgg.keys()].sort()) {
  const a = bySgg.get(k)!;
  list.add(k, a.map((r): ShopRow => (isBig(r) ? [r.name, catIdx.get(r.small)!, r.dong, r.lng, r.lat, 1] : [r.name, catIdx.get(r.small)!, r.dong, r.lng, r.lat])), a.length);
}
const ss = list.save(join(BAKED_SITE, 'shops'));
console.log(`shops.pack ${mb(ss.bytes)} | 목록 ${fmt(ss.chunks)} | 보통 ${kb(ss.median)}, 가장 큰 것 ${kb(ss.max)}`);

// 3) 지역 이름과 가운데 좌표
const agg = new Map<number, { n: number; food: number; x: number; y: number; dongs: Map<string, [number, number, number]> }>();
for (const r of rows) {
  let a = agg.get(r.sgg); if (!a) agg.set(r.sgg, a = { n: 0, food: 0, x: 0, y: 0, dongs: new Map() });
  a.n++; if (r.food) a.food++; a.x += r.lng; a.y += r.lat;
  const d = a.dongs.get(r.dong) ?? [0, 0, 0]; d[0] += r.lng; d[1] += r.lat; d[2]++; a.dongs.set(r.dong, d);
}
const sidoOrder: string[] = [];
for (const [, [sido]] of sggName) if (!sidoOrder.includes(sido)) sidoOrder.push(sido);
sidoOrder.sort((a, b) => a.localeCompare(b, 'ko'));
const regions: Regions = {
  asOf: `${DATA_TAG.slice(0, 4)}-${DATA_TAG.slice(4, 6)}-${DATA_TAG.slice(6, 8)}`,
  sido: sidoOrder.map(name => ({
    name,
    sgg: [...sggName].filter(([, v]) => v[0] === name).map(([code, v]) => { const a = agg.get(code)!; return { code, name: v[1], n: a.n, food: a.food, lng: r5(a.x / a.n), lat: r5(a.y / a.n) }; })
      .sort((a, b) => a.name.localeCompare(b.name, 'ko')),
  })),
};
writeJson(join(BAKED_SITE, 'regions.json'), regions);
const dongs: Record<string, [string, number, number, number][]> = {};
for (const [code, a] of agg) dongs[code] = [...a.dongs].map(([d, v]): [string, number, number, number] => [d, r5(v[0] / v[2]), r5(v[1] / v[2]), v[2]]).sort((p, q) => p[0].localeCompare(q[0], 'ko'));
writeJson(join(BAKED_SITE, 'dongs.json'), dongs);
writeJson(join(BAKED_SITE, 'cats.json'), cats);
writeJson(join(BAKED_BUILD, 'shops-meta.json'), { tag: DATA_TAG, lines, stores: rows.length, noName, merged, badCoord, big: bigCount, sgg: sggName.size, cats: cats.length });

// 4) 빌드 때만 쓰는 표
// AI가 권한 가게의 이름을 맞출 때는 상호명과 지점명을 따로 봐야 한다. 음식 업종만 시군구별로 담는다.
const food = new PackWriter();
for (const k of [...bySgg.keys()].filter(k => k.endsWith('-f')).sort()) {
  food.add(k.slice(0, -2), bySgg.get(k)!.map(r => [r.name.slice(0, r.cut), r.name.slice(r.cut + 1), catIdx.get(r.small)!, r.dong, r.lng, r.lat, ...(isBig(r) ? [1] : [])]));
}
const fs = food.save(join(BAKED_BUILD, 'food'));
const addr = new PackWriter();
for (const code of [...sggName.keys()].sort((a, b) => a - b)) addr.add(String(code), { r: road.get(code) ?? {}, j: jibun.get(code) ?? {} });
const as = addr.save(join(BAKED_BUILD, 'addr'));
const cellOut: Record<string, number> = {};
for (const [k, m] of cells) cellOut[k] = [...m].sort((a, b) => b[1] - a[1])[0][0];
writeJson(join(BAKED_BUILD, 'sggcells.json'), cellOut);
console.log(`food.pack ${mb(fs.bytes)} | addr.pack ${mb(as.bytes)} (도로명 ${fmt([...road.values()].reduce((s, m) => s + Object.keys(m).length, 0))}, 지번 ${fmt([...jibun.values()].reduce((s, m) => s + Object.keys(m).length, 0))}) | 격자 칸 ${fmt(cells.size)} | 큰 건물 표시 ${fmt(bigCount)} | 업종 ${cats.length} | 시군구 ${sggName.size} | 전체 ${((Date.now() - t0) / 1000).toFixed(0)}초`);
