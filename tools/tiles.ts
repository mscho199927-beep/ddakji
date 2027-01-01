// 지도 타일을 받아 읽는다. 화면의 지도와 같은 자료(OpenFreeMap)이고, 첫 화면의 가게 한 곳 둘레만 몇 장 받는다.
//   쓰는 곳: 가게 앞 길가에 차가 설 자리가 있는지 볼 때(road-check.ts), 첫 화면 지도의 밑그림을 그릴 때(bake-scene.ts)
import { VectorTile } from '@mapbox/vector-tile';
import Pbf from 'pbf';
import { offset, tileOf, toXY, type LngLat } from '../app/lib/geo';
import type { XY } from '../app/lib/roads';

const Z = 14, SOURCE = process.env.TILES_URL || 'https://tiles.openfreemap.org/planet';
const get = (url: string) => fetch(url, { signal: AbortSignal.timeout(10000) }).then(r => { if (!r.ok) throw new Error(`${r.status}`); return r; });
let template: Promise<string> | null = null;
const path = () => (template ??= get(SOURCE).then(r => r.json()).then(j => (j as { tiles: string[] }).tiles[0]!));
const held = new Map<string, Promise<VectorTile>>();                                       // 같은 장을 두 번 받지 않는다

export type Piece = { lines: XY[][]; rings: XY[][]; props: Record<string, unknown> };      // 타일에서 꺼낸 것 하나. 좌표는 center를 원점으로 한 미터다. lines는 선, rings는 면의 바깥 테두리
// center에서 reach(m) 안에 걸치는 것을 층마다 꺼낸다
export async function around<K extends string>(center: LngLat, reach: number, layers: readonly K[]): Promise<Record<K, Piece[]>> {
  const url = await path(), keys = new Set([[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => tileOf(...offset(center, a! * reach, b! * reach), Z).join('/')));
  const out = Object.fromEntries(layers.map(k => [k, [] as Piece[]])) as Record<K, Piece[]>, near = (pts: XY[]) => { const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]); return Math.min(...xs) < reach && Math.max(...xs) > -reach && Math.min(...ys) < reach && Math.max(...ys) > -reach; };
  for (const key of keys) {
    const [x, y] = key.split('/').map(Number) as [number, number];
    if (!held.has(key)) held.set(key, get(url.replace('{z}', String(Z)).replace('{x}', String(x)).replace('{y}', String(y))).then(r => r.arrayBuffer()).then(b => new VectorTile(new Pbf(new Uint8Array(b)))));
    const tile = await held.get(key)!;
    for (const k of layers) for (let i = 0; i < (tile.layers[k]?.length ?? 0); i++) {
      const f = tile.layers[k]!.feature(i), g = f.toGeoJSON(x, y, Z).geometry, at = (c: number[]) => toXY(center, c as LngLat) as XY;
      const lines = (g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : []).map(l => l.map(at)).filter(near);
      const rings = (g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : []).map(p => p[0]!.map(at)).filter(near);
      if (lines.length || rings.length) out[k].push({ lines, rings, props: f.properties });
    }
  }
  return out;
}
