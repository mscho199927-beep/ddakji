// 오늘의 가게 앞 길가에 정말 차가 서서 딱지를 받을 자리가 있는지 실제 길(지도 타일)로 본다.
// 시설의 점이 가게와 가까워도, 띠가 붙는 길은 건물 반대편이거나 길가에 닿지 않는 일이 있다. 그런 가게는 첫 화면에 세우지 않는다.
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { RADIUS, ONE_MINUTE, type ZoneKind } from '../app/lib/fines';
import { offset, toXY, type LngLat } from '../app/lib/geo';
import { BAND_REACH, DRIVE, bandFor, link, roadOf, type Road, type XY } from '../app/lib/roads';

const Z = 14, FRONT = 35, STYLE = 'https://tiles.openfreemap.org/planet';                                    // 화면의 지도와 같은 자료. FRONT: 차가 서는 자리가 가게에서 이만큼 안이어야 '앞'이다(m)
const get = (url: string) => fetch(url, { signal: AbortSignal.timeout(10000) }).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r; });
let template: Promise<string> | null = null;
const tiles = () => (template ??= get(STYLE).then(r => r.json()).then(j => (j as { tiles: string[] }).tiles[0]));

function tileOf([lng, lat]: LngLat): [number, number] {
  const n = 2 ** Z, a = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.asinh(Math.tan(a)) / Math.PI) / 2) * n)];
}
async function roadsAround(center: LngLat): Promise<Road[]> {
  const url = await tiles(), keys = new Set([[-90, -90], [90, -90], [-90, 90], [90, 90]].map(([x, y]) => tileOf(offset(center, x, y)).join('/'))), raw: Road[] = [];
  for (const key of keys) {
    const [x, y] = key.split('/').map(Number), res = await get(url.replace('{z}', String(Z)).replace('{x}', String(x)).replace('{y}', String(y)));
    const layer = new VectorTile(new Pbf(new Uint8Array(await res.arrayBuffer()))).layers.transportation;
    for (let i = 0; i < (layer?.length ?? 0); i++) {
      const f = layer.feature(i); if (!DRIVE.has(String(f.properties.class))) continue;
      const g = f.toGeoJSON(x, y, Z).geometry, parts = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
      for (const part of parts) { const pts = part.map(c => toXY(center, c as LngLat)) as XY[]; if (pts.some(([a, b]) => Math.abs(a) < 250 && Math.abs(b) < 250)) raw.push(roadOf(pts, f.properties)); }
    }
  }
  return link(raw);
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
