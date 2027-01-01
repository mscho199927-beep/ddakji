// 오늘의 가게 앞 길가에 정말 차가 서서 딱지를 받을 자리가 있는지 실제 길(지도 타일)로 본다.
// 시설의 점이 가게와 가까워도, 띠가 붙는 길은 건물 반대편이거나 길가에 닿지 않는 일이 있다. 그런 가게는 첫 화면에 세우지 않는다.
import { RADIUS, ONE_MINUTE, type ZoneKind } from '../app/lib/fines';
import { toXY, type LngLat } from '../app/lib/geo';
import { BAND_REACH, DRIVE, bandFor, link, roadOf, type Road, type XY } from '../app/lib/roads';
import { around } from './tiles';

const FRONT = 35;                                                                          // 차가 서는 자리가 가게에서 이만큼 안이어야 '앞'이다(m)
export async function roadsAround(center: LngLat): Promise<Road[]> {
  const { transportation } = await around(center, 250, ['transportation']);
  return link(transportation.filter(p => DRIVE.has(String(p.props.class))).flatMap(p => p.lines.map(pts => roadOf(pts, p.props))));
}
// 그 구역의 띠에서 가게에 가장 가까운 곳까지의 거리(m). 띠가 없으면 Infinity
export function bandGap(roads: Road[], center: LngLat, zone: { k: ZoneKind; p: LngLat }): number {
  if (!ONE_MINUTE.includes(zone.k)) return Infinity;
  const band = bandFor(roads, toXY(center, zone.p) as XY, RADIUS[zone.k], zone.k === 'cross', BAND_REACH[zone.k]);
  let best = Infinity;
  for (const s of band?.strips ?? []) for (let i = 1; i < s.line.length; i++) {
    const [ax, ay] = s.line[i - 1], vx = s.line[i][0] - ax, vy = s.line[i][1] - ay, L = vx * vx + vy * vy, t = L ? Math.max(0, Math.min(1, -(ax * vx + ay * vy) / L)) : 0;
    best = Math.min(best, Math.hypot(ax + vx * t, ay + vy * t));
  }
  return best;
}
// 차가 설 수 있으면 true, 없으면 false. 길 자료를 받지 못해 알 수 없으면 null
export async function standable(center: LngLat, zone: { k: ZoneKind; p: LngLat }): Promise<{ ok: boolean; gap: number } | null> {
  try { const gap = bandGap(await roadsAround(center), center, zone); return { ok: gap <= FRONT, gap }; } catch { return null; }
}
