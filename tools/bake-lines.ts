// 길가의 황색선과 주정차 금지 구간을 지도 타일 격자(확대 14) 한 칸에 한 조각씩 담아 lines.pack을 굽는다.
// 함께 만드는 것: lines.json(자료마다 기준일과 선의 수)
// 쓰는 법: npm run bake:lines            (raw/ 의 파일을 읽는다. 없는 자료는 건너뛴다)
//
// 황색선(길가에 그어진 선 그대로): 서울시 차선 관련 정보(서울 열린데이터광장 OA-15537)의 선 파일 A058_L
//   차선코드대분류(A058_KND_C) 009 주차금지 = 황색 점선, 010 주정차금지 = 황색 실선(복선은 따로 나뉘어 있지 않다)
//   고가·지하(EVE_CDE 002, 003)와 지운 선(FRM_CDE 003)은 뺀다.
// 주정차 금지 구간(길을 따라 그은 선. 화면에서 가까운 길의 양쪽 길가에 붙여 그린다): 김포시, 경기 광주시, 과천시가 공공데이터포털에 올린 공간정보
// 좌표계는 모두 EPSG:5186이다.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { LINE_PIECE, lineCell, packLine, type CurbKind, type LineCell, type LinesMeta } from '../app/lib/curb';
import { BAKED_SITE, PackWriter, RAW, fmt, kb, mb, writeJson } from './lib';
import { readDbf, readShpLines, readZip, simplify, tmToLngLat } from './shp';

type XY = [number, number];
type Line = { k: CurbKind; pts: XY[]; when?: string };   // 평면 좌표(m). when: 금지 구간의 금지 시간
type Source = { name: string; title: string; link: string; file: string; kind: 'line' | 'zone'; asOf?: string; read: (file: string) => Promise<{ lines: Line[]; asOf: string }> };

const ymd = (d: string) => (/^\d{8}/.test(d) ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : /^\d{4}-\d{2}-\d{2}/.test(d) ? d.slice(0, 10) : '');
const KR = 'euc-kr';
async function open(file: string, layer = '') {
  const files = await readZip(file, n => (n.endsWith('.shp') || n.endsWith('.dbf')) && n.includes(layer));
  const pick = (ext: string) => { const f = [...files].find(([n]) => n.endsWith(ext)); if (!f) throw new Error(`${file} 안에 ${layer}${ext} 파일이 없다`); return f[1]; };
  return { dbf: readDbf(pick('.dbf')), shp: pick('.shp') };
}

async function seoul(file: string) {
  const { dbf, shp } = await open(file);
  const kind = dbf.col('A058_KND_C'), level = dbf.col('EVE_CDE'), form = dbf.col('FRM_CDE'), set = dbf.col('ESB_YMD'), redo = dbf.col('CAE_YMD');
  const lines: Line[] = [];
  let newest = '';
  for (const { i, parts } of readShpLines(shp)) {
    if (i >= dbf.count) break;
    const c = kind(i), k: CurbKind | 0 = c === '009' ? 1 : c === '010' ? 2 : 0;
    if (!k || level(i) === '002' || level(i) === '003' || form(i) === '003') continue;
    for (const d of [set(i), redo(i)]) if (/^(19|20)\d{6}$/.test(d) && d > newest) newest = d;      // 황색선의 가장 최근 설치·교체일을 기준일로 삼는다
    for (const pts of parts) if (pts.length > 1) lines.push({ k, pts });
  }
  return { lines, asOf: ymd(newest) };
}

// 금지 시간을 한 줄로: "평일 9~21시, 주말 9~18시", "매일 7~22시", "24시간"
const hour = (t: string) => { const m = /^(\d{1,2})/.exec(t); return m ? String(+m[1]) : ''; };
const span = (from: string, to: string) => (hour(from) && hour(to) ? `${hour(from)}~${hour(to)}시` : '');
// 금지 구간 자료는 줄마다 선 하나와 금지 시간을 가진다. when이 줄 번호로 금지 시간을, date가 기준일을 준다.
async function zones(file: string, layer: string, when: (dbf: ReturnType<typeof readDbf>) => (i: number) => string, date?: (dbf: ReturnType<typeof readDbf>) => (i: number) => string, live?: (dbf: ReturnType<typeof readDbf>) => (i: number) => boolean) {
  const { dbf, shp } = await open(file, layer);
  const say = when(dbf), day = date?.(dbf), ok = live?.(dbf);
  const lines: Line[] = [];
  let newest = '';
  for (const { i, parts } of readShpLines(shp)) {
    if (i >= dbf.count) break;
    if (ok && !ok(i)) continue;
    const d = day ? ymd(day(i)) : '';
    if (d > newest) newest = d;
    for (const pts of parts) if (pts.length > 1) lines.push({ k: 3, pts, when: say(i) });
  }
  return { lines, asOf: newest };
}
const today = new Date().toISOString().slice(0, 10);
const gimpo = (file: string) => zones(file, 'aml_stpr', dbf => {
  const c = (n: string) => dbf.col(n);
  const wb = c('WKDPHB_BTM'), we = c('WKDPHB_ETM'), sb = c('SATPHB_BTM'), se = c('SATPHB_ETM'), hb = c('HDPHB_BTM'), he = c('HDPHB_ETM');
  return i => { const wk = span(wb(i), we(i)), sat = span(sb(i), se(i)), hd = span(hb(i), he(i)); return !wk ? '' : wk === sat && wk === hd ? `매일 ${wk}` : sat && sat === hd ? `평일 ${wk}, 주말 ${sat}` : `평일 ${wk}`; };
}, dbf => dbf.col('CRTR_YMD'), dbf => { const off = dbf.col('RMV_YMD'); return i => !off(i) || off(i) >= today; });          // 해제일이 지난 구간은 뺀다
const gwangju = (file: string) => zones(file, 'nopk', dbf => {
  const days = dbf.col('NOP_DAT', KR), time = dbf.col('NOP_TIM', KR);
  return i => {
    const day = days(i).includes('일요일') ? '매일' : days(i).includes('금요일') ? '평일' : '';
    const t = (/^[0-9~시간, ]+/.exec(time(i))?.[0] ?? '').trim().replace(/,\s*$/, '').replace(/\b0(\d)/g, '$1').replace(/^24시$/, '24시간');
    return !t ? '' : t === '24시간' ? (day === '평일' ? '평일 24시간' : '24시간') : `${day} ${t}`.trim();
  };
}, dbf => { const t = dbf.col('FTR_TIM'); return i => t(i).slice(0, 8); });
const gwacheon = (file: string) => zones(file, 'nopk', dbf => { const t = dbf.col('NOP_TIM', KR); return i => (t(i) === '24' ? '24시간' : ''); });

const SOURCES: Source[] = [
  { name: '서울특별시', title: '서울시 차선 관련 정보', link: 'https://data.seoul.go.kr/dataList/OA-15537/S/1/datasetView.do', file: 'seoul_lanes.zip', kind: 'line', read: seoul },
  { name: '김포시', title: '경기도 김포시_주정차단속구역', link: 'https://www.data.go.kr/data/15108939/fileData.do', file: 'gimpo_nopark.zip', kind: 'zone', read: gimpo },
  { name: '경기 광주시', title: '경기도 광주시_불법주정차금지구역(공간정보)', link: 'https://www.data.go.kr/data/15120818/fileData.do', file: 'gwangju_nopark.zip', kind: 'zone', read: gwangju },
  { name: '과천시', title: '경기도 과천시_공간정보(교통시설물)', link: 'https://www.data.go.kr/data/15129910/fileData.do', file: 'gwacheon_traffic.zip', kind: 'zone', asOf: '2026-02-04', read: gwacheon },      // 자료 안에 기준일이 없어 포털의 등록일을 적는다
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
const meta: LinesMeta = { asOf: '', lines: 0, park: 0, stop: 0, zone: 0, km: 0, cells: 0, sources: [] };
for (const src of SOURCES) {
  const file = join(RAW, src.file);
  if (!existsSync(file)) { console.log(`${src.file} 이 없어서 건너뛴다`); continue; }
  const got = await src.read(file), asOf = got.asOf || src.asOf || '';
  let used = 0, points = 0, meters = 0;
  const times = new Map<string, number>();
  for (const line of got.lines) {
    const slim = simplify(line.pts, 0.3);
    for (let i = 1; i < slim.length; i++) meters += Math.hypot(slim[i][0] - slim[i - 1][0], slim[i][1] - slim[i - 1][1]);
    for (const piece of pieces(slim)) {
      const [mx, my] = tmToLngLat(...middle(piece)), [x, y] = lineCell(mx, my), key = `${x}/${y}`;
      let c = cells.get(key);
      if (!c) cells.set(key, c = { src: [], asOf: asOf || '', l: [] });
      if (!c.src.includes(src.name)) c.src.push(src.name);
      if (asOf && (!c.asOf || asOf < c.asOf)) c.asOf = asOf;
      let k: number = line.k;
      if (line.k === 3) { const w = (c.w ??= []), t = line.when ?? ''; let at = w.indexOf(t); if (at < 0) { at = w.length; w.push(t); } k = 3 + at; }
      c.l.push(packLine(k, piece.map(p => tmToLngLat(p[0], p[1])), x, y));
      points += piece.length;
    }
    used++;
    if (line.k === 1) meta.park++; else if (line.k === 2) meta.stop++; else { meta.zone++; times.set(line.when || '시간 없음', (times.get(line.when || '시간 없음') ?? 0) + 1); }
  }
  meta.lines += used; meta.km += meters / 1000;
  if (asOf && (!meta.asOf || asOf < meta.asOf)) meta.asOf = asOf;
  meta.sources.push({ name: src.name, title: src.title, link: src.link, asOf, lines: used, kind: src.kind });
  console.log(`${src.file}: ${src.name} ${src.kind === 'line' ? '황색선' : '금지 구간'} ${fmt(used)}개, ${fmt(Math.round(meters / 1000))}km, 점 ${fmt(points)}개, 기준일 ${asOf || '모름'}${times.size ? ' | ' + [...times].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([t, n]) => `${t} ${n}`).join(', ') : ''}`);
}

const pack = new PackWriter();
for (const key of [...cells.keys()].sort()) pack.add(key, cells.get(key));
const s = pack.save(join(BAKED_SITE, 'lines'));
meta.cells = s.chunks; meta.km = Math.round(meta.km);
writeJson(join(BAKED_SITE, 'lines.json'), meta);
console.log(`lines.pack ${mb(s.bytes)} | 칸 ${fmt(s.chunks)} | 보통 ${kb(s.median)}, 가장 큰 것 ${kb(s.max)} | 황색 실선 ${fmt(meta.stop)}, 점선 ${fmt(meta.park)}, 금지 구간 ${fmt(meta.zone)}`);
