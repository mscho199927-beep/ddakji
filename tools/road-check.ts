// 오늘의 가게 앞 길가에 정말 차가 서서 딱지를 받을 자리가 있는지 실제 길(지도 타일)로 본다.
// 시설의 점이 가게와 가까워도, 띠가 붙는 길은 건물 반대편이거나 길가에 닿지 않는 일이 있다. 그런 가게는 첫 화면에 세우지 않는다.
import { RADIUS, ONE_MINUTE, type ZoneKind } from '../lib/fines';
import { toXY, type LngLat } from '../lib/geo';
import { BAND_REACH, DRIVE, bandFor, bestOn, link, roadOf, type Road, type XY } from '../lib/roads';
import { curbSpot } from './scene';
import { around } from './tiles';

const FRONT = 35;                                                                          // 차가 서는 자리가 가게에서 이만큼 안이어야 '앞'이다(m)
const LOOSE = 1;                                                                           // 차의 한가운데가 시설의 둘레에서 이만큼까지 벗어나도 된다(m)
export type Stand = { ok: boolean; gap: number; off: number; roof: boolean };              // gap: 가게에서 띠까지, off: 차에서 시설까지(m), roof: 차가 건물 모양 위에 얹히는가
type Zone = { k: ZoneKind; p: LngLat };

const within = ([x, y]: XY, ring: XY[]) => { let on = false; for (let i = 1; i < ring.length; i++) { const [x1, y1] = ring[i - 1]!, [x2, y2] = ring[i]!; if (y1 > y !== y2 > y && ((x2 - x1) * (y - y1)) / (y2 - y1) + x1 > x) on = !on; } return on; };
const stripsOf = (roads: Road[], center: LngLat, zone: Zone) => (ONE_MINUTE.includes(zone.k) ? bandFor(roads, toXY(center, zone.p) as XY, RADIUS[zone.k], zone.k === 'cross', BAND_REACH[zone.k])?.strips ?? [] : []);
// 그 구역의 띠에서 가게에 가장 가까운 곳까지의 거리(m). 띠가 없으면 Infinity
export function bandGap(roads: Road[], center: LngLat, zone: Zone): number {
  let best = Infinity;
  for (const s of stripsOf(roads, center, zone)) for (let i = 1; i < s.line.length; i++) {
    const [ax, ay] = s.line[i - 1], vx = s.line[i][0] - ax, vy = s.line[i][1] - ay, L = vx * vx + vy * vy, t = L ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / L)) : 0;
    best = Math.min(best, Math.hypot(ax + vx * t, ay + vy * t));
  }
  return best;
}
// 그 구역에 세운 차가 시설의 둘레(소방시설 5m, 버스정류소 10m) 안에 서는가. 자료의 점이 길에서 먼 시설은 원과 차가 따로 놀아, 첫 화면에서 까닭이 안 보인다
export function standOf(roads: Road[], houses: XY[][], center: LngLat, zone: Zone): Stand {
  const gap = bandGap(roads, center, zone), q = bestOn(stripsOf(roads, center, zone)), at = q && curbSpot(roads, q)?.at, [x, y] = toXY(center, zone.p);
  const off = at ? Math.hypot(at[0] - x, at[1] - y) : Infinity, roof = !!at && houses.some(r => within(at, r));
  return { ok: gap <= FRONT && off <= RADIUS[zone.k] + LOOSE && !roof, gap, off, roof };
}
// 길 자료를 받지 못해 알 수 없으면 null
export async function standable(center: LngLat, zone: Zone): Promise<Stand | null> {
  try {
    const { transportation, building } = await around(center, 250, ['transportation', 'building']);
    return standOf(link(transportation.filter(p => DRIVE.has(String(p.props.class))).flatMap(p => p.lines.map(pts => roadOf(pts, p.props)))), building.flatMap(p => p.rings), center, zone);
  } catch { return null; }
}
