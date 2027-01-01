// 판정. 빌드 스크립트와 브라우저가 이 파일 하나를 함께 쓴다.
// 구역은 점과 반경이다. '틈'은 점까지의 거리에서 반경을 뺀 값이고, 0 이하면 구역 안이다.
import { amount, RADIUS, ONE_MINUTE, type Cond, type ZoneKind, DEFAULT_COND } from './fines';
import { meters, type LngLat } from './geo';
import type { GridCell, Pos } from './types';

export const NEAR = 30;          // 가게에서 이만큼 안에 구역이 있으면 '둘레에 있다'고 한다
export const MAP_RADIUS = 150;   // 지도에 보여 주는 범위
export const LOT_RADIUS = 600;   // 주차장을 찾는 범위

export type Zone = { k: ZoneKind; p: LngLat; n?: string };
export type Lot = { p: LngLat; n: string; pub: 0 | 1; fee: number | null; hours: string; street?: 0 | 1; slots?: number };   // street: 길가에 줄지어 대는 노상 주차장. 자료에는 점 하나만 있다
export type Hit = { k: ZoneKind; gap: number; p: LngLat; n?: string };

export function unpack(cells: (GridCell | undefined)[]) {
  const zones: Zone[] = [], lots: Lot[] = [], asOf: Record<string, string> = {};
  for (const c of cells) {
    if (!c) continue;
    for (const [lng, lat, n] of c.bus) zones.push({ k: 'bus', p: [lng, lat], n });
    for (const [lng, lat] of c.cross) zones.push({ k: 'cross', p: [lng, lat] });
    for (const [lng, lat] of c.hydrant) zones.push({ k: 'hydrant', p: [lng, lat] });
    for (const [lng, lat, n] of c.school) zones.push({ k: 'school', p: [lng, lat], n });
    for (const [lng, lat, n, pub, fee, hours, street, slots] of c.lot) lots.push({ p: [lng, lat], n, pub, fee, hours, street: street ?? 0, slots: slots ?? 0 });
    for (const [k, v] of Object.entries(c.asOf)) if (!asOf[k] || v < asOf[k]) asOf[k] = v;
  }
  return { zones, lots, asOf };
}

// 점 p에서 틈이 within 이하인 구역들. 가까운 순.
export function hitsAt(p: LngLat, zones: Zone[], within: number): Hit[] {
  const out: Hit[] = [];
  for (const z of zones) {
    const gap = meters(p, z.p) - RADIUS[z.k];
    if (gap <= within) out.push({ k: z.k, gap, p: z.p, n: z.n });
  }
  return out.sort((a, b) => a.gap - b.gap);
}

// 가게 자리의 값. 1분 구역(버스정류소, 횡단보도, 소방시설) 가운데 가장 가까운 것이 한 줄 결론이 된다.
// 어린이 보호구역은 경계 자료가 없어서, 1분 구역이 없을 때만 '일 수 있음'으로 값이 된다.
export function doorOf(p: LngLat, zones: Zone[]) {
  const list = hitsAt(p, zones, NEAR);
  const sure = list.find(h => ONE_MINUTE.includes(h.k)) ?? null;
  const school = list.find(h => h.k === 'school' && h.gap <= 0) ?? null;
  return { hit: sure ?? school, sure, school, list };
}

// 차가 선 자리. 구역 안에 있을 때만 값이 붙는다. 금액이 큰 것을 먼저 본다.
export function carAt(p: LngLat, zones: Zone[], cond: Cond = DEFAULT_COND): Hit | null {
  const inside = hitsAt(p, zones, 0);
  if (!inside.length) return null;
  const sure = inside.filter(h => ONE_MINUTE.includes(h.k));
  const pool = sure.length ? sure : inside;
  return pool.sort((a, b) => amount(b.k, cond) - amount(a.k, cond) || a.gap - b.gap)[0];
}

// 거리는 띠로만 말한다. 건물 기준인 가게에는 '문 앞'이라고 쓰지 않는다.
export function band(gap: number, pos: Pos): string {
  if (pos === 'door') return gap <= 15 ? '문 앞' : '문에서 30m 안';
  return '이 건물 둘레';
}

export const lotName = (n: string) => (/주차/.test(n) ? n : `${n} 주차장`);
// 좁은 자리에 적는 이름: 열두 자가 넘으면 "공영주차장"을 "주차장"으로 줄이고, 그래도 길면 꼬리를 뗀다(곁에 P나 걷는 시간이 있어 주차장인 줄 안다)
export const lotShort = (n: string) => { const full = lotName(n); if ([...full].length <= 12) return full; const t = full.replace(/\s*(공영|민영|노외|노상|부설|환승|공용)?\s*주차장$/, ''), lot = `${t} 주차장`; return !t ? full : [...lot].length <= 15 ? lot : t; };

// 가까운 주차장. 가까운 순으로 n곳.
export function lotsNear(p: LngLat, lots: Lot[], within = LOT_RADIUS, n = 5) {
  return lots
    .map(l => ({ ...l, d: meters(p, l.p) }))
    .filter(l => l.d <= within)
    .sort((a, b) => a.d - b.d)
    .slice(0, n);
}
