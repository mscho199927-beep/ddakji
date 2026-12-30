// 길가의 황색선(주차 금지·주정차 금지 노면 표시)을 지도 타일 격자(확대 14) 한 칸에 한 조각씩 담아 lines.pack을 굽는다.
// 함께 만드는 것: lines.json(자료마다 기준일과 선의 수)
// 쓰는 법: npm run bake:lines            (raw/seoul_lanes.zip 을 읽는다. 없으면 그 자료는 건너뛴다)
//
// 자료: 서울시 차선 관련 정보(서울 열린데이터광장 OA-15537)의 선 파일 A058_L. 좌표계 EPSG:5186.
//   차선코드대분류(A058_KND_C) 009 주차금지 = 황색 점선, 010 주정차금지 = 황색 실선(복선은 따로 나뉘어 있지 않다)
//   고가·지하(EVE_CDE 002, 003)와 지운 선(FRM_CDE 003)은 뺀다.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LINE_PIECE, lineCell, packLine, type CurbKind, type LineCell, type LinesMeta } from '../app/lib/curb';
import { BAKED_SITE, PackWriter, RAW, fmt, kb, mb, writeJson } from './lib';
import { readDbf, readShpLines, readZip, simplify, tmToLngLat } from './shp';

type XY = [number, number];
type Line = { k: CurbKind; pts: XY[] };                  // 평면 좌표(m)
type Source = { name: string; title: string; file: string; read: (file: string) => Promise<{ lines: Line[]; asOf: string }> };

const ymd = (d: string) => (/^\d{8}$/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : '');

async function seoul(file: string) {
  const files = await readZip(file, n => n.endsWith('.shp') || n.endsWith('.dbf'));
  const pick = (ext: string) => { const f = [...files].find(([n]) => n.endsWith(ext)); if (!f) throw new Error(`${file} 안에 ${ext} 파일이 없다`); return f[1]; };
  const dbf = readDbf(pick('.dbf'));
  const kind = dbf.col('A058_KND_C'), level = dbf.col('EVE_CDE'), form = dbf.col('FRM_CDE'), set = dbf.col('ESB_YMD'), redo = dbf.col('CAE_YMD');
  const lines: Line[] = [];
  let newest = '';
  for (const { i, parts } of readShpLines(pick('.shp'))) {
    if (i >= dbf.count) break;
    const c = kind(i), k: CurbKind | 0 = c === '009' ? 1 : c === '010' ? 2 : 0;
    if (!k || level(i) === '002' || level(i) === '003' || form(i) === '003') continue;
    for (const d of [set(i), redo(i)]) if (/^(19|20)\d{6}$/.test(d) && d > newest) newest = d;      // 황색선의 가장 최근 설치·교체일을 기준일로 삼는다
    for (const pts of parts) if (pts.length > 1) lines.push({ k, pts });
  }
  return { lines, asOf: ymd(newest) };
}

const SOURCES: Source[] = [
  { name: '서울특별시', title: '서울시 차선 관련 정보(서울 열린데이터광장 OA-15537)', file: 'seoul_lanes.zip', read: seoul },
];

// 긴 선을 LINE_PIECE 미터보다 짧은 토막으로 자른다. 토막마다 가운데 점이 든 칸에 담는다.
function pieces(pts: XY[]): XY[][] {
  const out: XY[][] = [];
  let cur: XY[] = [pts[0]], run = 0;
  for (let i = 1; i < pts.length; i++) {
    let a = pts[i - 1];
    const b = pts[i];
    let d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (run + d > LINE_PIECE) {
      const t = (LINE_PIECE - run) / d, m: XY = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      cur.push(m); out.push(cur); cur = [m]; run = 0; a = m; d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    }
    if (d > 0) { cur.push(b); run += d; }
  }
  if (cur.length > 1) out.push(cur);
  return out;
}
function middle(pts: XY[]): XY {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  let s = L / 2;
  for (let i = 1; i < pts.length; i++) {
    const d = Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
    if (s <= d) { const t = d ? s / d : 0; return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * t, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * t]; }
    s -= d;
  }
  return pts[0];
}

const cells = new Map<string, LineCell>();
const meta: LinesMeta = { asOf: '', lines: 0, park: 0, stop: 0, km: 0, cells: 0, sources: [] };
for (const src of SOURCES) {
  const file = join(RAW, src.file);
  if (!existsSync(file)) { console.log(`${src.file} 이 없어서 건너뛴다`); continue; }
  const { lines, asOf } = await src.read(file);
  let used = 0, points = 0, meters = 0;
  for (const line of lines) {
    const slim = simplify(line.pts, 0.3);
    for (let i = 1; i < slim.length; i++) meters += Math.hypot(slim[i][0] - slim[i - 1][0], slim[i][1] - slim[i - 1][1]);
    for (const piece of pieces(slim)) {
      const [mx, my] = tmToLngLat(...middle(piece)), [x, y] = lineCell(mx, my), key = `${x}/${y}`;
      let c = cells.get(key);
      if (!c) cells.set(key, c = { src: [], asOf: asOf || '', l: [] });
      if (!c.src.includes(src.name)) c.src.push(src.name);
      if (asOf && (!c.asOf || asOf < c.asOf)) c.asOf = asOf;
      c.l.push(packLine(line.k, piece.map(p => tmToLngLat(p[0], p[1])), x, y));
      points += piece.length;
    }
    used++; if (line.k === 1) meta.park++; else meta.stop++;
  }
  meta.lines += used; meta.km += meters / 1000;
  if (asOf && (!meta.asOf || asOf < meta.asOf)) meta.asOf = asOf;
  meta.sources.push({ name: src.name, title: src.title, asOf, lines: used });
  console.log(`${src.file}: ${src.name} 황색선 ${fmt(used)}개 (점선 ${fmt(meta.park)}, 실선 ${fmt(meta.stop)}), ${fmt(Math.round(meters / 1000))}km, 점 ${fmt(points)}개, 기준일 ${asOf || '모름'}`);
}

const pack = new PackWriter();
for (const key of [...cells.keys()].sort()) pack.add(key, cells.get(key));
const s = pack.save(join(BAKED_SITE, 'lines'));
meta.cells = s.chunks; meta.km = Math.round(meta.km);
writeJson(join(BAKED_SITE, 'lines.json'), meta);
console.log(`lines.pack ${mb(s.bytes)} | 칸 ${fmt(s.chunks)} | 보통 ${kb(s.median)}, 가장 큰 것 ${kb(s.max)}`);
