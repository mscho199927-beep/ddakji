'use client';
// 가게 둘레의 지도.
// 금지 구역은 길가에 붙은 빨간 띠로 그린다(횡단보도는 길을 가로지르는 줄무늬).
// 선 차와 가게 둘레만 또렷하고 먼 곳은 옅어진다. 사람이 지도를 옮기거나 키우면 옅은 막을 걷어 모두 또렷하게 보여 준다.
// 입체에서는 선 차에서 가게를 바라보게 지도를 돌리고, 가게와 차 둘레의 건물은 낮게 눌러 둘을 가리지 않는다. 가게가 든 건물은 따로 칠한다.
// 차는 누른 곳까지 길을 따라 달려 그쪽 길가에 붙어 선다. 달리는 동안에는 아무것도 붙지 않고, 선 뒤에 그 자리의 값이 차 위에 붙는다.
// 금액 말풍선은 평소에는 숨기고, 선 차 가까이의 구역과 마우스를 올린 구역에만 붙인다.
// 길가의 황색선(주차 금지 점선, 주정차 금지 실선)은 자료가 있는 곳에 노란 선으로 그린다. 자료에 적힌 자리 그대로 그린다.
// 지자체가 지정한 주정차 금지 구간은 길 가운데를 따라 그은 자료라서, 가까운 길의 양쪽 길가에 붙여 그린다.
// 지도는 MapLibre GL JS, 바탕은 OpenFreeMap의 벡터 타일이다. 키가 없다.
import type { GeoJSONSource, Map as MlMap, MapMouseEvent, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { lineAmount, type CurbKind, type CurbLine } from '@/lib/curb';
import { ONE_MINUTE, RADIUS, ZONE_NAME, amount, type Cond, type ZoneKind } from '@/lib/fines';
import { circle, fromXY, meters, nearestOnSegment, offset, toXY, type LngLat } from '@/lib/geo';
import { lotShort, type Zone } from '@/lib/judge';
import { along, BAND_REACH, bandFor, bestOn, buildGraph, curbOffset, curbSide, curbStrips, cut, distToLine, DRIVE, link, nearestOnRoads, onBand, onPaved, pathLength, ROAD_WIDTH, roadOf, route, smooth, snapToCurbs, SPLIT, spread, SPLIT_WIDTH, unspur, widthOf, within, type Band, type Graph, type OnRoad, type Road, type Strip, type XY } from '@/lib/roads';
import { leanPitch } from '@/lib/lean';
import { C, CAR, CAR_LEN, CHIPS, NEARBY, RING, VEIL } from '@/lib/look';
import { still } from '@/lib/slap';
import { PIN, arrange, bodyOf, cross as meets, frameBoth, nameSpot, pinSpot, type Body, type Both, type Box as Frame } from '@/lib/spots';
import { ICONS } from './icons';

export type MapLot = { p: LngLat; n: string; fee: number | null; street?: 0 | 1; slots?: number };
// line: 그 자리 길가의 황색선이나 금지 구간(없으면 0). when: 금지 구간의 금지 시간. lined: 그 둘레에 황색선 자료가 있는가(없는 지역에서는 현장에서 확인하라고 알린다)
// mine: 사람이 지도에서 옮긴 것인가(딱지를 넘겨 보낸 것이 아니라)
export type CarInfo = { at: LngLat; zone: ZoneKind | null; lot: MapLot | null; line: CurbKind | 0; when?: string; lined: boolean; mine: boolean };
export type MapApi = { driveTo: (p: LngLat) => void; goBack: () => void };      // goBack: 처음 섰던 가게 앞 길가로 돌아온다
type Props = {
  center: LngLat; name: string; zones: Zone[]; lots: MapLot[]; cond: Cond;
  lines?: CurbLine[];                                                       // 길가의 황색선. 자료가 있는 지역에서만 온다
  tilt: boolean; sensor?: boolean;
  onCar?: (info: CarInfo) => void;                                          // 사람이 차를 옮겨 세운 자리. 처음 세워 둔 자리는 알리지 않는다
  api?: (a: MapApi | null) => void;                                         // 바깥에서 차를 보낼 때 쓴다(주차장으로 보내기)
  pin?: LngLat | null; pinning?: boolean; onPin?: (p: LngLat) => void;     // 문 자리 찍기
  free?: boolean; onMove?: (p: LngLat) => void;                             // 지도에서 직접 고르기: 한 손가락으로 끌어 옮긴다
  range?: number;                                                           // 지도를 옮겨 볼 수 있는 범위(m). 이 안의 금지 구역과 주차장을 모두 받아 그린다
  view?: number;                                                            // 처음 보이는 범위: 가게에서 사방 몇 m
  stand?: { at: LngLat; dir: number; focus: LngLat };                       // 첫 화면의 밑그림이 이미 세워 둔 차의 자리와 방향, 지도의 가운데. 달려오지 않고 그 자리를 이어받는다
  arrive?: LngLat | null; onArrive?: () => void;                            // 첫 화면: 차가 조금 떨어진 길에서 달려와 이 구역(점)의 길가에 선다. 서면 onArrive
  bare?: boolean;                                                           // 확대·축소 단추를 빼고 그린다
  told?: boolean;                                                           // 댈 주차장의 이름이 바로 아래의 넘긴 딱지에 적혀 있는가. 그러면 지도에는 '여기'라고만 적는다
  lift?: number;                                                            // 아래쪽 이만큼(px)을 비워 두고 가운데를 맞춘다. 첫 화면에서는 딱지가 지도 아래에 걸쳐 있다
  onReady?: () => void; onFail?: () => void;
};

const CLEAR = 20;                         // 입체에서 가게와 차에서 이만큼(m) 안에 있는 건물은 낮게 누른다
const FLAT = 5, THREE = 10;               // 지도 자료는 높이를 모르는 건물에 5m를 적어 둔다. 납작하게 보이지 않게 3층쯤(10m)으로 그린다
const VIEW = 44;                          // 처음 보이는 범위: 가게에서 사방 44m. 바깥에서 view로 바꿀 수 있다
const COME = 60;                          // 처음에 차가 달려오는 거리(m)
const ROAM = 450;                         // 지도를 옮기고 줄여 볼 수 있는 범위(m). 바깥에서 range로 더 넓게 줄 수 있다
const WIDE = 500;                         // 댈 주차장으로 갈 때는 범위를 이만큼(m) 넓힌다
const ROAD_MARGIN = 60;                   // 차가 다닐 길은 그 범위보다 이만큼 더 넓게 꺼내 둔다
// 주차장 네모의 한 변의 절반(m). 자료에 넓이가 없어 구획 수로 어림한다(한 구획에 25㎡). 구획 수를 모르면 9m.
const lotHalf = (l: MapLot) => (l.slots ? Math.max(7, Math.min(16, Math.sqrt(l.slots * 25) / 2)) : 9);
// 노상 주차장 띠의 길이의 절반(m). 양쪽 길가에 나눠 댄다고 보고 한 구획에 5.5m로 어림한다. 자료에 점 하나만 있어 60m에서 끊는다.
const laneHalf = (l: MapLot) => (l.slots ? Math.max(12, Math.min(60, l.slots * 1.4)) : 15);
const TWIST = 30;                         // 입체로 볼 때 지도를 돌리는 가장 큰 각도(도)
const TIP_NEAR = 32;                      // 선 차에서 이만큼 안에 있는 구역에는 금액을 붙인다
const LINE_REACH = 6.5;                   // 차를 세운 길가에서 이만큼 안에 나란히 있는 황색선을 그 자리의 선으로 본다. 그린 길의 폭이 어림이라 넉넉히 잡는다
const LINE_DATA = 150;                    // 이만큼 안에 황색선이 하나라도 있으면 그 둘레는 황색선 자료가 있는 곳으로 본다
const BIG = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];                                   // 걷는 길을 보여 줄 때도 이름을 남기는 큰길
// 차에서 내린 사람. 운전석 문 옆(차의 왼쪽 앞)으로 나와 두어 걸음 물러선다. u는 0(차 안)에서 1(다 물러섬)까지.
// x는 앞쪽, y는 왼쪽이고 차 모형의 단위다(차의 길이가 11.2).
function whoAt(u: number) {
  const a = Math.min(1, u / 0.2), w = Math.max(0, (u - 0.2) / 0.8), e = w * w * (3 - 2 * w);
  return { x: 1.2 - 2.0 * e, y: 3.05 + 2.65 * e, a, e, bob: w < 1 ? Math.abs(Math.sin(w * Math.PI * 3)) * 0.22 : 0 };
}
const HELP = {
  'CooperativeGesturesHandler.WindowsHelpText': 'Ctrl 키를 누른 채 스크롤하면 지도가 커져요',
  'CooperativeGesturesHandler.MacHelpText': '⌘ 키를 누른 채 스크롤하면 지도가 커져요',
  'CooperativeGesturesHandler.MobileHelpText': '두 손가락으로 지도를 옮기고 키워요',
};

// 입체 건물의 높이: 낮은 건물은 거의 그대로, 높은 건물일수록 눌러 그린다. at(가게와 차)에 가까운 건물은 담장만큼만 세운다.
const low = (k: string, none: number) => ['interpolate', ['linear'], k === 'render_height' ? ['case', ['<=', ['coalesce', ['get', k], none], FLAT], THREE, ['get', k]] : ['coalesce', ['get', k], none], 0, 0, 15, 13, 40, 22, 100, 32, 300, 46];
const tall = (k: string, none: number, at: LngLat[]) => (at.length ? ['case', ['<', ['distance', { type: 'MultiPoint', coordinates: at }], CLEAR], k === 'render_height' ? 2 : 0, low(k, none)] : low(k, none)) as never;
const ppmAt = (lat: number, zoom: number) => 2 ** zoom / (78271.517 * Math.cos((lat * Math.PI) / 180));   // 그 확대에서 1m가 몇 px인가
// 길은 실제 폭대로 그린다. 그래야 띠가 길가에 꼭 맞는다.
function style(lat: number): StyleSpecification {
  const half = ['case', ['all', ['in', ['get', 'oneway'], ['literal', [1, -1]]], ['in', ['get', 'class'], ['literal', SPLIT]]], SPLIT_WIDTH, 1];   // 가운데가 나뉜 큰길의 한쪽 차로
  const at = (z: number, plus: number) => ['+', ['*', ['match', ['get', 'class'], ...Object.entries(ROAD_WIDTH).flatMap(([k, m]) => [k, m * ppmAt(lat, z)]), 7.5 * ppmAt(lat, z)], half], plus];
  const width = (plus: number) => ['interpolate', ['exponential', 2], ['zoom'], 13, at(13, plus), 19, at(19, plus)] as never;
  const drive = ['in', ['get', 'class'], ['literal', [...DRIVE]]] as never;
  return {
    version: 8,
    light: { anchor: 'viewport', color: '#FFFFFF', intensity: 0.17, position: [1.25, 220, 38] },      // 벽이 짙은 회색으로 죽지 않게 빛을 고르게 준다
    glyphs: 'https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf',
    sources: { ofm: { type: 'vector', url: 'https://tiles.openfreemap.org/planet' } },
    layers: [
      { id: 'land', type: 'background', paint: { 'background-color': C.land } },
      { id: 'green', type: 'fill', source: 'ofm', 'source-layer': 'park', paint: { 'fill-color': C.green } },
      { id: 'water', type: 'fill', source: 'ofm', 'source-layer': 'water', paint: { 'fill-color': C.water } },
      { id: 'path', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: ['==', ['get', 'class'], 'path'], paint: { 'line-color': '#F6F7F9', 'line-width': 3 } },
      { id: 'road-edge', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: drive, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.edge, 'line-width': width(2.4) } },
      { id: 'road', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: drive, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.road, 'line-width': width(0) } },
      { id: 'bldg', type: 'fill', source: 'ofm', 'source-layer': 'building', paint: { 'fill-color': C.roof, 'fill-outline-color': C.wall } },
      { id: 'bldg-3d', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': C.block, 'fill-extrusion-height': tall('render_height', 7, []), 'fill-extrusion-base': tall('render_min_height', 0, []), 'fill-extrusion-vertical-gradient': false } },
      // 길 이름은 길이 어느 쪽으로 뻗었든 가로로 쓴다. 길을 따라 쓰면 세로로 선 길에서 글자가 한 자씩 떨어지고 숫자는 눕는다
      { id: 'road-name', type: 'symbol', source: 'ofm', 'source-layer': 'transportation_name', layout: { 'symbol-placement': 'line', 'text-rotation-alignment': 'viewport', 'text-pitch-alignment': 'viewport', 'text-field': ['coalesce', ['get', 'name:ko'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-letter-spacing': 0.02, 'text-padding': 8, 'symbol-spacing': 150 },
        paint: { 'text-color': C.text, 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.4 } },
    ],
  };
}

const FC = (features: unknown[]) => ({ type: 'FeatureCollection' as const, features });
const poly = (ring: LngLat[], properties: Record<string, unknown>) => ({ type: 'Feature' as const, geometry: { type: 'Polygon' as const, coordinates: [ring] }, properties });
const lineOf = (coordinates: LngLat[]) => ({ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates }, properties: {} });
const pointOf = (coordinates: LngLat, properties: Record<string, unknown> = {}) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates }, properties });
// 세운 차. 바퀴, 몸통, 유리, 지붕을 높이를 달리해 쌓는다. K가 1이면 길이 11.2m.
function carSolid(p: LngLat | null, dir: number, K: number, u = 0, blink = false) {
  if (!p) return FC([]);
  const c = Math.cos(dir), s = Math.sin(dir);
  const put = (pts: XY[]) => pts.map(([x, y]) => offset(p, (x * c - y * s) * K, (x * s + y * c) * K));
  const round = (cx: number, len: number, wid: number, r: number) => {                    // 모서리가 둥근 네모. x가 앞쪽
    const hx = len / 2 - r, hy = wid / 2 - r, pts: XY[] = [];
    for (const [x, y, a0] of [[hx, hy, 0], [-hx, hy, 90], [-hx, -hy, 180], [hx, -hy, 270]]) for (let i = 0; i <= 4; i++) { const a = ((a0 + i * 22.5) * Math.PI) / 180; pts.push([cx + x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    pts.push(pts[0]);
    return pts;
  };
  const box = (cx: number, cy: number, len: number, wid: number): XY[] => [[cx - len / 2, cy - wid / 2], [cx + len / 2, cy - wid / 2], [cx + len / 2, cy + wid / 2], [cx - len / 2, cy + wid / 2], [cx - len / 2, cy - wid / 2]];
  const part = (pts: XY[], b: number, h: number, col: string) => poly(put(pts), { b: b * K, h: h * K, c: col });
  const amber = '#FFB020', lamp = (x: number, y: number, col: string) => part(box(x, y, 0.7, 1.3), blink ? 1.1 : 1.3, blink ? 2.4 : 2.1, blink ? amber : col);
  const four = (x: number, y: number, len: number, wid: number, b: number, h: number, col: string) => [1, -1].map(side => part(box(x, y * side, len, wid), b, h, col));
  const parts = [
    ...four(3.5, 2.08, 2.1, 0.5, 0, 1.45, '#17181C'), ...four(-3.4, 2.08, 2.1, 0.5, 0, 1.45, '#17181C'),            // 바퀴는 몸통의 옆면과 나란히
    part(round(0, 11.2, 4.6, 1.5), 0.5, 2.3, C.car),
    part(round(-0.7, 6.6, 3.9, 1.1), 2.3, 3.6, '#14234A'),                                                           // 유리
    ...four(2.05, 1.72, 0.45, 0.4, 2.3, 3.62, C.car), ...four(-0.7, 1.84, 0.4, 0.26, 2.3, 3.62, C.car), ...four(-3.5, 1.66, 0.6, 0.5, 2.3, 3.62, C.car),      // 앞, 가운데, 뒤의 기둥이 앞 유리와 옆 유리를 나눈다
    part(round(-0.9, 5.2, 3.7, 1.0), 3.6, 3.85, '#5B8DFF'),
    lamp(5.35, 1.5, '#EAF1FF'), lamp(5.35, -1.5, '#EAF1FF'), lamp(-5.35, 1.5, '#FF6B66'), lamp(-5.35, -1.5, '#FF6B66'),
  ];
  const who = whoAt(u);
  if (who.a > 0) {                                                                        // 내린 사람: 바지, 윗옷, 머리, 머리카락을 쌓는다
    const at = offset(p, (who.x * c - who.y * s) * K, (who.x * s + who.y * c) * K), z = who.bob;
    const ring = (r: number, b: number, h: number, col: string) => poly(circle(at, r * K * who.a, 10), { b: (z + b * who.a) * K, h: (z + h * who.a) * K, c: col });
    parts.push(ring(0.6, 0, 1.6, '#2B3350'), ring(0.66, 1.6, 3.1, '#FF8A3D'), ring(0.5, 3.15, 4.05, '#F3C9A5'), ring(0.54, 3.85, 4.3, '#3A2A1E'));
  }
  return FC(parts);
}
// 주차장: 모서리가 둥근 초록 네모와 그 안의 주차 칸 줄. dir은 가까운 길의 방향이다.
function lotShape(p: LngLat, dir: number, H: number) {
  const c = Math.cos(dir), s = Math.sin(dir), r = 2;
  const put = (u: number, v: number): LngLat => offset(p, u * c - v * s, u * s + v * c);
  const ring: LngLat[] = [];
  for (const [x, y, a0] of [[H - r, H - r, 0], [-(H - r), H - r, 90], [-(H - r), -(H - r), 180], [H - r, -(H - r), 270]]) for (let i = 0; i <= 4; i++) { const a = ((a0 + i * 22.5) * Math.PI) / 180; ring.push(put(x + Math.cos(a) * r, y + Math.sin(a) * r)); }
  ring.push(ring[0]);
  const bays: LngLat[][] = [];
  const n = Math.max(1, Math.floor((H - 3.2) / 2.9)), deep = Math.min(4.7, H - 3.4);
  for (let k = -n; k <= n; k++) { const u = k * 2.9; bays.push([put(u, H - 0.9), put(u, H - 0.9 - deep)]); bays.push([put(u, -(H - 0.9)), put(u, -(H - 0.9 - deep))]); }
  return { ring, bays };
}
const el = (cls: string, html: string) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
const svg = (name: keyof typeof ICONS, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
const rest = () => new Promise<void>(ok => setTimeout(ok, 0));                            // 긴 일을 나눠 하려고 잠깐 쉰다. 느린 휴대폰에서 그 사이에 누른 것이 먹힌다
const turn = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;                      // 각도 차이를 -180~180으로
const kindIcon = (k: ZoneKind): keyof typeof ICONS => (k === 'hydrant' ? 'hydrant' : k === 'cross' ? 'cross' : k === 'school' ? 'school' : 'bus');
// 지도의 주차장 이름표. 꼬리를 떼도 길면 끝을 줄인다
const lotLabel = (n: string) => { const t = lotShort(n).replace(/[&<>]/g, ''); return t.length > 15 ? `${t.slice(0, 14)}…` : t; };
const feeShort = (fee: number | null) => (fee === null ? '요금 확인' : fee === 0 ? '무료' : `2시간 ${fee.toLocaleString()}원`);

type Hit = { zone: ZoneKind | null; lot: MapLot | null; i: number; line: CurbKind | 0; when?: string; lined: boolean };   // i: 걸린 1분 구역의 번호. 없으면 -1
type Curb = { k: CurbKind; pts: XY[]; box: [number, number, number, number]; when?: string };   // 황색선 하나. 미터 좌표와 둘레 상자. 금지 구간은 길가에 붙인 뒤의 선이다
type Spot = { at: LngLat; dir: number | null; lot: MapLot | null; on: XY | null };        // at: 차를 세울 자리, on: 그 옆 길 가운데의 점
type State = {
  map?: MlMap; ml?: typeof import('maplibre-gl'); ready: boolean; marks: Marker[]; tips: Marker[]; hover?: Marker; hoverKey: string;
  car?: Marker; tag?: Marker; body?: HTMLElement; tagKey: string;
  roads: Road[]; raw: Map<string, Road>; graph: Graph | null; locked: boolean;                           // raw: 지금까지 받은 타일에서 꺼낸 길. 지도를 옮기면 더해진다
  bands: (Band | null)[]; lotDirs: number[]; lanes: (Strip[] | null)[];   // lanes: 노상 주차장의 길가 띠. 네모로 그리는 주차장은 null
  curbs: Curb[]; demoLines?: CurbLine[]; shop: number; alone: boolean; only: number; way: LngLat[]; holdKey: string;             // only: 차가 가 있는 주차장의 번호. 아니면 -1. shop: 가게가 든 건물의 키(m). 아직 못 찾았으면 0. holdKey: 길 이름을 비켜 놓은 자리
  pos: LngLat | null; dir: number; rot: number; touched: boolean; moving: boolean; solid: boolean; onZone: number;
  who: { on: boolean; u: number; blink: boolean; raf: number; wait?: ReturnType<typeof setTimeout>; beeps: ReturnType<typeof setTimeout>[] };   // 차에서 내린 사람. beeps는 깜빡이를 켜고 끄는 타이머
  sent: LngLat | null;                                                                          // 딱지를 넘겨 보낸 주차장. 거기 서면 값 대신 이름을 적는다(값은 딱지에 있다)
  lotAt: LngLat | null;                                                                         // 차를 보낸 주차장의 점. 거기 서 있는 동안에는 그 주차장의 값을 붙인다
  both: Both | null;                                                                            // 가게와 그 주차장을 함께 보일 때 정한 배율과 두 이름표의 자리
  first: LngLat | null; firstDir: number; cause: LngLat | null; goal: LngLat | null; trip: number;     // first, firstDir: 처음 설 자리와 방향, cause: 까닭 표시가 가리킬 시설이나 선의 자리, goal: 달려오는 차가 선 뒤에 갈 곳, trip: 떠난 횟수
  came: 0 | 1 | 2;                                                                              // 첫 화면에서 달려오는 차. 0은 아직, 1은 오는 중, 2는 도착
  mine: boolean; nudge: boolean;                                                                // mine: 지금 선 자리가 사람이 옮긴 자리인가. nudge: 말풍선이 가렸으면 지도를 한 번 밀어도 되는가
  hand: boolean;                                                                                // 사람이 지도에 손을 댔는가. 그 전에는 가게와 차, 까닭만 두고, 손을 대면 확대 단추와 다른 자리의 금액, 먼 주차장까지 보여 준다
  anim: number; dodge: number; len: number; k: number; homed: boolean; sizer?: ResizeObserver; chips?: MutationObserver;   // homed: 사람이 지도를 옮기기 전. 지도 크기가 바뀌면 처음 범위를 다시 맞춘다
};
const blank = (): State => ({ ready: false, came: 0, lotAt: null, both: null, mine: false, nudge: false, sent: null, first: null, firstDir: 0, cause: null, goal: null, trip: 0, marks: [], tips: [], hoverKey: '', tagKey: '-', roads: [], raw: new Map(), graph: null, locked: false, bands: [], lotDirs: [], lanes: [], curbs: [], shop: 0, alone: false, only: -1, way: [], holdKey: '', pos: null, dir: 0, rot: 0, touched: false, hand: false, moving: false, solid: false, onZone: -1, who: { on: false, u: 0, blink: false, raf: 0, beeps: [] }, anim: 0, dodge: 0, len: 34, k: CAR_LEN / 11.2, homed: true });

export default function DoorMap(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef(props); now.current = props;
  const st = useRef<State>(blank());
  const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const view = () => now.current.view ?? VIEW;
  const xy = (p: LngLat) => toXY(now.current.center, p);
  const ll = (q: XY) => fromXY(now.current.center, q[0], q[1]);
  const data = (id: string, fc: unknown) => (st.current.map?.getSource(id) as GeoJSONSource | undefined)?.setData(fc as never);

  // 그 자리에 세우면 무엇인가: 1분 단속 띠, 주차장, 어린이 보호구역 근처, 아무것도 아님
  function hit(p: LngLat): Hit {
    const { zones, lots, cond } = now.current, q = xy(p);
    let best = -1;
    zones.forEach((z, i) => {
      if (!ONE_MINUTE.includes(z.k)) return;
      const b = st.current.bands[i];
      const on = b ? onBand(b, q) : st.current.locked && !st.current.roads.length && meters(p, z.p) <= RADIUS[z.k];   // 길을 하나도 못 받았을 때만 원으로 본다
      if (on && (best < 0 || amount(z.k, cond) > amount(zones[best].k, cond))) best = i;
    });
    const lined = linedAt(q);
    if (best >= 0) return { zone: zones[best].k, lot: null, i: best, line: 0, lined };
    const lot = lots.find((l, j) => { const lane = st.current.lanes[j]; return lane ? lane.some(strip => distToLine(q, strip.line) <= strip.half + 0.9) : meters(p, l.p) <= 4; }) ?? null;
    if (lot) return { zone: null, lot, i: -1, line: 0, lined };
    const line = lineAt(q);
    if (line) return { zone: null, lot: null, i: -1, line: line.k, when: line.when, lined };
    return { zone: zones.some(z => z.k === 'school' && meters(p, z.p) <= RADIUS.school) ? 'school' : null, lot: null, i: -1, line: 0, lined };
  }
  // 그 자리 길가의 황색선. 차를 세운 쪽 길가에 길과 나란히 놓인 선만 본다(건너편 길가의 선, 모퉁이를 돌아간 옆길의 선은 빼려는 것이다).
  // 실선(주정차 금지)과 점선(주차 금지)이 함께 걸리면 가까운 쪽을 고르고, 비슷하면 실선으로 본다. 금지 구간은 실선처럼 다룬다.
  function lineAt(q: XY): Curb | null {
    const s = st.current; if (!s.curbs.length) return null;
    const n = nearestOnRoads(s.roads, q, 14);
    let ux = 0, uy = 0, side = 0;
    if (n) {
      const a = s.roads[n.road].pts[n.seg - 1], b = s.roads[n.road].pts[n.seg], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      ux = (b[0] - a[0]) / len; uy = (b[1] - a[1]) / len;
      const f = (q[0] - n.p[0]) * -uy + (q[1] - n.p[1]) * ux;
      side = Math.abs(f) < 0.5 ? 0 : Math.sign(f);
    }
    const reach = n ? LINE_REACH : 3;
    let best: { c: Curb; d: number } | null = null;
    for (const c of s.curbs) {
      if (q[0] < c.box[0] - reach || q[0] > c.box[2] + reach || q[1] < c.box[1] - reach || q[1] > c.box[3] + reach) continue;
      for (let i = 1; i < c.pts.length; i++) {
        const a = c.pts[i - 1], b = c.pts[i], [x, y, d] = nearestOnSegment(q, a, b);
        if (d > reach) continue;
        if (n) {
          const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          if (Math.abs(((b[0] - a[0]) * ux + (b[1] - a[1]) * uy) / len) < 0.75) continue;          // 길과 나란하지 않은 선
          const f = (x - n.p[0]) * -uy + (y - n.p[1]) * ux;
          if (side && Math.abs(f) > 1 && Math.sign(f) !== side) continue;                           // 길 건너편의 선
        }
        const firm = c.k !== 1, held = !!best && best.c.k !== 1;
        if (!best || d < best.d - (firm && !held ? -1.5 : !firm && held ? 1.5 : 0)) best = { c, d };
      }
    }
    return best ? best.c : null;
  }
  // 선 차에서 가장 가까운 황색 실선의 자리
  function lineSpot(q: XY): LngLat | null {
    let best: XY | null = null, d = LINE_REACH + 4;
    for (const c of st.current.curbs) if (c.k !== 1) for (let i = 1; i < c.pts.length; i++) { const [x, y, f] = nearestOnSegment(q, c.pts[i - 1], c.pts[i]); if (f < d) { d = f; best = [x, y]; } }
    return best && ll(best);
  }
  // 그 둘레에 황색선 자료가 있는가. 금지 구간만 있는 지역은 길가의 선 자료가 없는 곳이다.
  function linedAt(q: XY) {
    return st.current.curbs.some(c => c.k !== 3 && Math.hypot(Math.max(c.box[0] - q[0], 0, q[0] - c.box[2]), Math.max(c.box[1] - q[1], 0, q[1] - c.box[3])) <= LINE_DATA);
  }
  // 차 위에 붙는 것. 달리는 동안(h가 없을 때)에는 아무것도 붙이지 않는다.
  function showTag(h: Hit | null) {
    const s = st.current, node = s.tag?.getElement(); if (!node) return;
    const a = h?.zone ? amount(h.zone, now.current.cond) : h?.line ? lineAmount(now.current.cond) : 0;
    const key = !h ? '' : h.zone ? `${h.zone}${a}${s.hand}${s.mine}` : h.lot ? `lot${h.lot.n}${now.current.told}` : h.line ? `line${h.line}${a}${s.hand}${s.mine}` : 'ok';
    if (key === s.tagKey) return;
    s.tagKey = key;
    const chip = (cls: string, icon: string, text: string) => `<div class="tag ${cls}"><i>${icon}</i><b>${text}</b></div>`;      // 말풍선은 한 줄이다. 왜 그런지는 딱지 아래의 한 줄이 말한다(lib/carText.ts)
    const inner = !h ? ''
      : h.zone === 'school' ? chip('is-info', svg('school', 16), `구역 안이면 ${a}만 원`)
      : (now.current.bare || !s.hand) && !s.mine && (h.zone || h.line === 2) ? `<div class="tag-why${h.zone ? '' : ' line'}">${h.zone ? svg(kindIcon(h.zone), 15) : '<u class="bar"></u>'}</div>`      // 처음 선 자리: 값은 바로 아래의 큰 딱지에 있어서 까닭(소방시설, 버스정류소, 횡단보도, 황색선)의 그림만 붙이고 빨간 띠를 덜 가린다. 사람이 차를 옮기면 그 자리의 값을 적는다
      : h.zone ? chip('is-due', svg(kindIcon(h.zone), 16), `${a}만 원`)
      : h.lot ? chip('is-lot', 'P', s.sent && meters(h.lot.p, s.sent) < 1 ? (now.current.told ? '여기' : lotLabel(h.lot.n)) : feeShort(h.lot.fee))
      : h.line === 2 ? chip('is-due', '<u class="bar"></u>', `${a}만 원`)
      : h.line === 1 ? chip('is-info', '<u class="dash"></u>', `주차하면 ${a}만 원`)
      : h.line === 3 ? chip('is-info', '<u class="bar"></u>', `세우면 ${a}만 원`)
      : chip('is-ok', svg('check', 16), '과태료 구역 아님');
    node.innerHTML = inner ? `<div class="hold">${inner}</div>` : '';
  }
  // 걷는 길을 그리는 동안, 화면의 네모가 그 길을 얼마나 덮는가(점의 수). 표지와 이름표는 덜 덮는 쪽에 놓는다
  const onWay = (map: MlMap, left: number, top: number, w: number, h: number) => st.current.way.reduce((n, p) => { const q = map.project(p); return n + (q.x > left - 5 && q.x < left + w + 5 && q.y > top - 5 && q.y < top + h + 5 ? 1 : 0); }, 0);
  const chipsOf = (map: MlMap) => [...(map.getContainer().parentElement?.querySelectorAll('.map-ui:not([hidden])') ?? [])].map(e => e.getBoundingClientRect());      // 지도 위에 떠 있는 단추들
  // 화면에 그려진 차. 처음 달려오는 중이면 설 자리의 모습으로 본다. 그래야 차가 설 때 이름표가 옮겨 앉지 않는다
  function body(): Body | null {
    const s = st.current, map = s.map, at = s.came === 1 ? s.first : s.pos, dir = s.came === 1 ? s.firstDir : s.dir; if (!map || !at) return null;
    const [x, y] = xy(at), c = map.project(at), h = map.project(ll([x + Math.cos(dir) * 4, y + Math.sin(dir) * 4])), n = Math.hypot(h.x - c.x, h.y - c.y) || 1;
    return bodyOf([c.x, c.y], [(h.x - c.x) / n, (h.y - c.y) / n], s.len, s.solid ? 0.34 : 0.23);
  }
  // 지도 위의 단추와 딱지, 지도 끝에 가리지 않는 자리인가
  const room = (map: MlMap) => {
    const f = map.getContainer().getBoundingClientRect(), low = f.height - (now.current.lift ? now.current.lift + 12 : 4), chips = chipsOf(map).map(q => ({ left: q.left - f.left, right: q.right - f.left, top: q.top - f.top, bottom: q.bottom - f.top }));
    return (b: Frame) => b.left >= 4 && b.right <= f.width - 4 && b.top >= 4 && b.bottom <= low && !chips.some(q => meets(b, q, 2));
  };
  // 가게 이름은 가게 점 위에 둔다. 차나 지도 위의 단추, 걷는 길에 닿으면 옆이나 아래로 옮긴다. 입체에서는 건물 지붕 위에 띄운다
  function nameSide() {
    const s = st.current, map = s.map, mark = s.marks.find(m => m.getElement().classList.contains('mk-store'));
    if (!map || !mark || !s.car) return;
    if (s.moving && (s.solid || s.came !== 1)) return;
    const w = mark.getElement().offsetWidth, h = mark.getElement().offsetHeight, q = map.project(now.current.center);
    const roof = s.solid && s.shop ? Math.round(s.shop * ppmAt(now.current.center[1], map.getZoom()) * Math.sin((map.getPitch() * Math.PI) / 180)) : 0;      // 입체에서는 점을 가게가 든 건물의 지붕 위에 띄운다
    const why = s.lotAt || (s.hand && !now.current.bare) ? null : s.cause ?? now.current.arrive, z = why && map.project(why);
    const [x, y] = s.lotAt && s.both ? s.both.name : nameSpot([q.x, q.y - roof], w, { car: body(), free: room(map), cost: b => onWay(map, b.left, b.top, w, h) }, z && [z.x, z.y]), o = mark.getOffset(), dot = s.marks.find(m => m.getElement().classList.contains('mk-dot'));
    if (dot && dot.getOffset().y !== -roof) dot.setOffset([0, -roof]);
    if (Math.abs(o.x - x) > 0.5 || Math.abs(o.y - (y + h / 2 - roof)) > 0.5) mark.setOffset([x, y + h / 2 - roof]);
  }
  // 차 위에 붙는 것이 가게 표식을 가리면 차 아래에 붙인다. 그래도 가린 말풍선은 숨겨 둔다. 다음 그림을 그리기 직전에 한 번만 잰다.
  function dodge() {
    const s = st.current; if (s.dodge) return;
    s.dodge = requestAnimationFrame(() => {
      s.dodge = 0;
      const map = s.map, box = s.tag?.getElement(), hold = box?.firstElementChild as HTMLElement | null | undefined;
      nameSide();
      const all = [...s.marks, ...s.tips].map(m => ({ node: m.getElement(), q: m.getElement().getBoundingClientRect() }));
      type Box = { left: number; right: number; top: number; bottom: number };
      const cross = (a: Box, b: Box, slack: number) => a.left < b.right - slack && a.right > b.left + slack && a.top < b.bottom - slack && a.bottom > b.top + slack;
      const chips = map ? chipsOf(map) : [];
      let r: Box | null = null;
      if (map && box && hold && s.pos) {
        const frame = map.getContainer().getBoundingClientRect(), c = map.project(s.pos), w = hold.offsetWidth, h = hold.offsetHeight, sure = s.cause && hold.querySelector('.tag-why') ? map.project(s.cause) : null;
        if (sure) {
          const here = (o: { q: DOMRect }) => ({ left: o.q.left - frame.left, right: o.q.right - frame.left, top: o.q.top - frame.top, bottom: o.q.bottom - frame.top });
          const { at, turn: to } = pinSpot([sure.x, sure.y], { car: body(), free: room(map) }, all.filter(o => o.node.classList.contains('mk-store') || o.node.classList.contains('mk-dot')).map(here));
          hold.classList.add('pin'); hold.style.setProperty('--x', `${(at[0] - c.x).toFixed(1)}px`); hold.style.setProperty('--y', `${(at[1] - c.y).toFixed(1)}px`); hold.style.setProperty('--turn', `${(to - 45).toFixed(1)}deg`);
          r = { left: frame.left + at[0] - PIN - 2, right: frame.left + at[0] + PIN + 2, top: frame.top + at[1] - PIN - 2, bottom: frame.top + at[1] + PIN + 2 };
        } else {
        const up = s.solid ? s.len * 0.85 + 8 : s.len * 0.5 + 8, down = s.solid ? s.len * 0.36 + 6 : s.len * 0.5 + 8, side = s.len * 0.75 + 8, cx = frame.left + c.x, cy = frame.top + c.y;
        const x0 = Math.max(frame.left + 8, Math.min(frame.right - 8 - w, cx - w / 2)), lean = x0 - (cx - w / 2);                 // 차가 지도 가장자리에 있으면 말풍선을 안쪽으로 민다
        const spots: [string, Box][] = [                                                                       // 위, 아래, 오른쪽, 왼쪽 차례로 본다
          ['', { left: x0, right: x0 + w, top: cy - up - h, bottom: cy - up }],
          ['down', { left: x0, right: x0 + w, top: cy + down, bottom: cy + down + h }],
          ['right', { left: cx + side, right: cx + side + w, top: cy - h / 2, bottom: cy + h / 2 }],
          ['left', { left: cx - side - w, right: cx - side, top: cy - h / 2, bottom: cy + h / 2 }],
        ];
        const shop = all.filter(o => o.node.classList.contains('mk-store') || o.node.classList.contains('mk-dot'));
        const hides = (t: Box) => shop.some(o => cross(t, o.q, o.node.classList.contains('mk-store') ? -6 : 2));
        const ctl: Box = now.current.bare || !s.hand ? { left: 0, right: 0, top: 0, bottom: 0 } : { left: frame.right - 62, right: frame.right, top: frame.top + 58, bottom: frame.top + 204 };   // 확대·축소 단추
        const clear = (t: Box) => t.top >= frame.top + 6 && !chips.some(q => cross(t, q, 0)) && t.bottom <= frame.bottom - (now.current.lift ? now.current.lift + 14 : 8) && t.left >= frame.left + 6 && t.right <= frame.right - 6 && !cross(t, ctl, 0);
        const over = (t: Box) => (s.way.length ? onWay(map, t.left - frame.left, t.top - frame.top, t.right - t.left, t.bottom - t.top) : 0);
        const good = spots.filter(k => !hides(k[1]) && clear(k[1])).map(k => ({ k, n: over(k[1]) })).sort((a, b) => a.n - b.n);      // 차례가 앞선 것을 먼저 보되, 걷는 길을 덜 덮는 쪽을 고른다
        const plan = s.lotAt && s.both ? spots.find(k => k[0] === s.both!.tag && !hides(k[1]) && clear(k[1])) : undefined;                                // 가게와 함께 보일 때 정한 자리가 먼저다
        const pick = plan ?? good[0]?.k ?? spots.find(k => !hides(k[1])) ?? spots[0];
        for (const k of ['down', 'right', 'left']) box.classList.toggle(k, pick[0] === k);
        hold.style.setProperty('--lean', `${lean.toFixed(1)}px`);
        if (!plan && !good.length && s.nudge && !s.moving && !map.isMoving()) {                 // 사람이 옮긴 차의 말풍선이 단추나 딱지에 가리면, 가장 조금 미는 쪽으로 지도를 한 번만 민다
          s.nudge = false; const lo = chips.some(q => q.height > 0) ? Math.max(...chips.map(q => q.bottom)) + 6 : frame.top + 10, hi = frame.bottom - (now.current.lift ? now.current.lift + 16 : 10), end = frame.right - (now.current.bare ? 10 : 70);
          const best = spots.map(([at, t], i) => { const q = { left: Math.min(t.left, cx - 16), right: Math.max(t.right, cx + 16), top: Math.min(t.top, cy - 16), bottom: Math.max(t.bottom, cy + 16) }, over = (a: number, z: number, from: number, to: number) => (a < from ? a - from : z > to ? z - to : 0); return { by: [over(q.left, q.right, frame.left + 10, end), over(q.top, q.bottom, lo, hi)] as [number, number], n: i + (hides(t) ? 1e4 : 0) }; }).sort((p, q) => Math.hypot(...p.by) + p.n - Math.hypot(...q.by) - q.n)[0]!;
          if (best.by[0] || best.by[1]) map.panBy(best.by, { duration: reduced() ? 0 : 260 });
        }
        r = pick[1];
        }
      }
      const ring = s.pos ? s.car?.getElement().getBoundingClientRect() : undefined, sign = all.find(o => o.node.classList.contains('mk-store'));
      for (const o of all) if (o.node.classList.contains('mk') && !o.node.classList.contains('mk-pin')) {              // 다른 자리의 금액은 차, 가게 이름, 지도 위의 단추와 겹쳐도 숨긴다
        const other = ((!!ring && cross(ring, o.q, 8)) || (!!sign && cross(sign.q, o.q, -10)) || chips.some(q => cross(q, o.q, -8)));
        o.node.classList.toggle('under', o !== sign && ((!!r && cross(r, o.q, -6)) || other));           // 가게 이름은 숨기지 않는다
      }
      if (map) clearNames(map, [r, sign?.q ?? null], all.filter(o => o !== sign && o.node.classList.contains('mk') && !o.node.classList.contains('under')).map(o => o.q));
    });
  }
  // 딱지와 가게 이름표가 덮는 자리에는 길 이름을 놓지 않는다. 반쯤 가린 이름이 남지 않게, 보이지 않는 네모를 그 자리에 먼저 놓아 둔다
  function clearNames(map: MlMap, boxes: ({ left: number; right: number; top: number; bottom: number } | null)[], tips: { left: number; right: number; top: number; bottom: number }[]) {
    const s = st.current, frame = map.getContainer().getBoundingClientRect(); if (!s.ready || s.moving || map.isMoving() || now.current.free) return;
    const mid = (b: { left: number; right: number; top: number; bottom: number }): LngLat => { const g = map.unproject([(b.left + b.right) / 2 - frame.left, (b.top + b.bottom) / 2 - frame.top]); return [g.lng, g.lat]; };
    const tk = map.getContainer().closest('.tdy-stage')?.querySelector('.tk')?.getBoundingClientRect(), { left, right, top, bottom } = frame;
    const over = [...chipsOf(map), ...tips, ...(tk ? [{ left: tk.left - 6, right: tk.right + 6, top: tk.top - 10, bottom: tk.bottom + 6 }] : []),            // 지도 위의 단추와 금액표, 큰 딱지가 덮는 자리, 화면 끝에 걸쳐 잘릴 자리도 비운다
      { left: left - 22, right: left + 2, top, bottom }, { left: right - 2, right: right + 22, top, bottom }, { left, right, top: top - 22, bottom: top + 2 }];
    const red = s.only >= 0 ? [] : s.bands.flatMap(b => { const q = b ? map.project(ll(b.mid)) : null; return q && q.x > 0 && q.y > 0 && q.x < right - left && q.y < bottom - top ? [{ left: left + q.x - 10, right: left + q.x + 10, top: top + q.y - 10, bottom: top + q.y + 10 }] : []; }).slice(0, 40);      // 길 이름이 빨간 띠에 물리지 않게
    let last = { x: -99, y: -99 }; const way = s.way.map(p => map.project(p)).filter(q => q.x > 0 && q.y > 0 && q.x < right - left && q.y < bottom - top && Math.hypot(q.x - last.x, q.y - last.y) > 18 && !!(last = q)).map(q => ({ left: left + q.x - 12, right: left + q.x + 12, top: top + q.y - 12, bottom: top + q.y + 12 }));      // 걷는 길에 물려 반쯤 가리는 길 이름도 비킨다
    const at = [s.pos, now.current.center], made = [...boxes, ...over, ...red, ...way].flatMap((b, i) => {
      const p = b && (i < 2 ? at[i] : mid(b)); if (!b || !p) return [];
      const c = map.project(p), w = Math.ceil((b.right - b.left) / 8) * 8, h = Math.ceil((b.bottom - b.top) / 8) * 8, name = `hold-${w}x${h}`;
      if (!map.hasImage(name)) map.addImage(name, { width: w, height: h, data: new Uint8Array(w * h * 4) });
      return [pointOf(p, { name, off: [Math.round((b.left + b.right) / 2 - frame.left - c.x), Math.round((b.top + b.bottom) / 2 - frame.top - c.y)] })];
    });
    const key = JSON.stringify(made); if (key === s.holdKey) return;
    s.holdKey = key; data('hold', FC(made));
  }
  // 말풍선 하나. 구역이나 주차장의 금액을 적고, 누르면 차가 그리로 간다.
  function tip(html: string, cls: string, at: LngLat, label: string | null) {
    const s = st.current, node = el(cls, html);
    if (label) { node.setAttribute('role', 'button'); node.setAttribute('aria-label', label); node.addEventListener('click', e => { e.stopPropagation(); byHand(); drive(at); }); }
    else node.style.pointerEvents = 'none';
    return new s.ml!.Marker({ element: node, anchor: 'bottom', offset: [0, -8] }).setLngLat(at).addTo(s.map!);
  }
  const zoneAt = (i: number): LngLat => { const b = st.current.bands[i]; return b ? ll(b.mid) : now.current.zones[i].p; };
  const zoneTip = (i: number, live: boolean) => { const z = now.current.zones[i], a = amount(z.k, now.current.cond); return tip(`<i>${svg(kindIcon(z.k))}</i>${a}만`, 'mk', zoneAt(i), live ? `${ZONE_NAME[z.k]}, 예상 과태료 ${a}만 원. 누르면 차가 여기로 가요` : null); };
  const lotTip = (l: MapLot, live: boolean) => tip(`<i>P</i>${l.fee === null ? '주차장' : l.fee === 0 ? '무료' : `${l.fee.toLocaleString()}원`}`, 'mk mk-lot', l.p, live ? '주차장. 누르면 차가 여기로 가요' : null);
  function clearTips() { const s = st.current; s.tips.forEach(m => m.remove()); s.tips = []; }
  // 선 차 가까이에 있는 구역 두 곳과 주차장 한 곳에 금액을 붙인다
  function showTips(h: Hit) {
    const s = st.current; clearTips();
    if (!s.map || !s.ml || !s.pos || now.current.free || !s.hand) return;
    const { zones, lots } = now.current, here = s.pos, picked: LngLat[] = [];
    const near = zones.map((z, i) => ({ z, i })).filter(o => ONE_MINUTE.includes(o.z.k) && o.i !== h.i && (s.roads.length ? !!s.bands[o.i]?.strips.length : s.locked)).map(o => ({ ...o, at: zoneAt(o.i) })).map(o => ({ ...o, d: meters(here, o.at) })).filter(o => o.d <= TIP_NEAR).sort((a, b) => a.d - b.d);
    for (const o of near) {
      if (picked.length >= 2) break;
      if (picked.some(p => meters(p, o.at) < 16)) continue;
      picked.push(o.at); s.tips.push(zoneTip(o.i, true));
    }
    const lot = lots.map(l => ({ l, d: meters(here, l.p) })).filter(o => !(h.lot && meters(o.l.p, h.lot.p) < 1) && o.d <= 70).sort((a, b) => a.d - b.d)[0];
    if (lot) s.tips.push(lotTip(lot.l, true));
  }
  // 차를 세울 자리. 주차장 네모 안이면 주차장 한가운데, 아니면 가장 가까운 길에서 누른 쪽 길가.
  function spot(p: LngLat, lotsToo = true): Spot {
    const s = st.current, { lots } = now.current, q = xy(p);
    if (lotsToo) for (let j = 0; j < lots.length; j++) {
      if (s.lanes[j]) continue;                                                              // 노상 주차장은 길가에 그냥 세운다
      const [x, y] = toXY(lots[j].p, p), d = s.lotDirs[j] ?? 0, u = x * Math.cos(d) + y * Math.sin(d), v = -x * Math.sin(d) + y * Math.cos(d), H = lotHalf(lots[j]) + 2;
      if (Math.abs(u) <= H && Math.abs(v) <= H) return { at: lots[j].p, dir: d + Math.PI / 2, lot: lots[j], on: null };
    }
    const n = nearestOnRoads(s.roads, q);
    if (!n) return { at: p, dir: null, lot: null, on: null };
    const a = s.roads[n.road].pts[n.seg - 1], b = s.roads[n.road].pts[n.seg], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = -uy, ny = ux;
    let f = (q[0] - n.p[0]) * nx + (q[1] - n.p[1]) * ny;
    if (Math.abs(f) < 0.7) f = -(n.p[0] * nx + n.p[1] * ny);                                 // 길 한가운데를 눌렀으면 가게 쪽 길가에 세운다
    const lat = curbOffset(widthOf(s.roads[n.road])) * (curbSide(s.roads[n.road]) || (f < 0 ? -1 : 1));   // 가운데가 나뉜 큰길에서는 바깥쪽 길가에만
    return { at: ll([n.p[0] + nx * lat, n.p[1] + ny * lat]), dir: Math.atan2(uy, ux), lot: null, on: n.p };
  }
  // 주차장으로 보낸 차가 설 자리. 네모 주차장은 한가운데, 노상 주차장은 1분 단속 구역에 걸리지 않는 띠에서 자료의 점에 가장 가까운 곳이다.
  function lotSpot(j: number): Spot {
    const s = st.current, l = now.current.lots[j], z = xy(l.p); let best: Spot | null = null, d = Infinity;
    for (const strip of s.lanes[j] ?? []) for (let k = 0, L = pathLength(strip.line); k <= 14; k++) {
      const o = along(strip.line, L * (0.03 + (0.94 * k) / 14)), f = Math.hypot(o.p[0] - z[0], o.p[1] - z[1]);
      if (f < d && hit(ll(o.p)).i < 0) { d = f; best = { at: ll(o.p), dir: o.dir, lot: l, on: nearestOnRoads(s.roads, o.p)?.p ?? null }; }
    }
    return best ?? spot(l.p);
  }
  // 평면의 차 그림을 머리 방향으로 돌린다. 지도가 돌아가 있으면 그만큼 뺀다.
  function spin() {
    const s = st.current; if (!s.body || !s.map) return;
    s.rot += turn(90 - (s.dir * 180) / Math.PI - s.map.getBearing() - s.rot);
    s.body.style.transform = `rotate(${s.rot.toFixed(1)}deg)`;
  }
  // 차의 크기를 지도 배율에 맞춘다. 길과 같은 비율로 커지고 작아진다.
  function sizeCar() {
    const s = st.current, map = s.map; if (!map || !s.car) return;
    const ppm = ppmAt(now.current.center[1], map.getZoom());
    s.len = Math.max(24, Math.min(110, CAR_LEN * ppm)); s.k = s.len / ppm / 11.2;
    s.car.getElement().style.setProperty('--len', `${s.len.toFixed(1)}px`); s.car.getElement().classList.toggle('far', s.len < 34);              // 작게 보일 때는 차에서 내린 사람이 점으로만 보여 그리지 않는다
    const tag = s.tag?.getElement();
    tag?.style.setProperty('--up', `${Math.round(s.solid ? s.len * 0.85 + 8 : s.len * 0.5 + 8)}px`); tag?.style.setProperty('--down', `${Math.round(s.solid ? s.len * 0.36 + 6 : s.len * 0.5 + 8)}px`); tag?.style.setProperty('--side', `${Math.round(s.len * 0.75 + 8)}px`);
    if (s.solid && s.pos) solidCar();
  }
  function solidCar() {
    const s = st.current;
    data('car', carSolid(s.pos, s.dir, s.k, s.who.on ? s.who.u : 0, s.who.blink)); data('pad', s.pos ? FC([poly(circle(s.pos, 8.5 * s.k, 36), {})]) : FC([]));
  }
  // 과태료 구역이 아닌 자리에 2초쯤 서 있으면 사람이 내려 리모컨으로 문을 잠근다(깜빡이가 두 번 켜진다). 다시 떠날 때는 얼른 올라탄다.
  function drawWho() {
    const s = st.current, w = s.who, at = whoAt(w.on ? w.u : 0);
    s.car?.getElement().classList.toggle('blink', w.blink);
    const g = s.body?.querySelector('.who') as SVGGElement | null;
    if (g) { g.style.display = at.a > 0 ? '' : 'none'; g.setAttribute('transform', `translate(${(-4 - 11.5 * at.e).toFixed(2)} ${(20 + 10 * at.e).toFixed(2)}) scale(${at.a.toFixed(2)})`); }
    if (s.solid) solidCar();
  }
  function quietWho() {
    const w = st.current.who;
    clearTimeout(w.wait); w.beeps.forEach(clearTimeout); w.beeps = []; cancelAnimationFrame(w.raf); w.blink = false;
  }
  function getOut() {
    const s = st.current, w = s.who; if (!s.pos || s.moving || !s.map || !s.ml || reduced()) return;
    w.on = true; w.u = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      w.u = Math.min(1, (t - t0) / 900); drawWho();
      if (w.u < 1) { w.raf = requestAnimationFrame(step); return; }
      const set = (on: boolean) => () => { w.blink = on; drawWho(); };
      w.beeps = [setTimeout(set(true), 60), setTimeout(set(false), 210), setTimeout(set(true), 360), setTimeout(set(false), 510)];
    };
    w.raf = requestAnimationFrame(step);
  }
  function getIn(done: () => void) {
    const w = st.current.who;
    quietWho();
    if (!w.on || w.u <= 0 || reduced()) { w.on = false; w.u = 0; drawWho(); done(); return; }
    const from = w.u, t0 = performance.now();
    const step = (t: number) => {
      w.u = from * (1 - Math.min(1, (t - t0) / 180)); drawWho();
      if (w.u > 0) { w.raf = requestAnimationFrame(step); return; }
      w.on = false; done();
    };
    w.raf = requestAnimationFrame(step);
  }
  // 차를 그 자리에 놓는다. dir은 차 머리의 방향(라디안, 동쪽이 0).
  function place(p: LngLat, dir?: number) {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    s.pos = p; if (dir !== undefined) s.dir = dir;
    s.car?.setLngLat(p); s.tag?.setLngLat(p);
    spin();
    if (s.solid) solidCar();
    dodge();
  }
  // 주차장에서 가게까지 걷는 길. 길을 따라 그리고, 길이 이어지지 않거나 너무 돌아가면 곧은 선으로 잇는다
  function walkWay(from: LngLat): XY[] {
    const s = st.current, a = xy(from), b: XY = [0, 0], na = nearestOnRoads(s.roads, a, 60), nb = nearestOnRoads(s.roads, b, 60), mid = s.graph && na && nb ? route(s.graph, na, nb) : null;
    return mid && pathLength(mid) < Math.hypot(a[0], a[1]) * 2.2 + 40 ? unspur([a, ...mid, b]) : [a, b];
  }
  // 차가 주차장에 있을 때는 그 주차장과 걷는 길, 가게만 남긴다. 금지 구역, 황색선, 다른 주차장, 골목 이름은 감춘다
  function quiet(lot: MapLot | null) {
    const s = st.current, map = s.map, j = lot ? now.current.lots.findIndex(l => meters(l.p, lot.p) < 1) : -1; if (!map || !s.ready || s.only === j) return;
    s.only = j;
    for (const id of ['zone-fill', 'zone-line', 'bars', 'school-line', 'curb-edge', 'curb-solid', 'curb-dash-edge', 'curb-dash']) map.setLayoutProperty(id, 'visibility', lot ? 'none' : 'visible');
    pickLots();
    names();
  }
  // 길 이름: 손대기 전과 걷는 길을 보여 줄 때는 큰길만. 골목 이름은 황색선과 겹쳐 읽히지 않는다
  function names() {
    const s = st.current; s.map?.setFilter('road-name', s.only >= 0 || (!s.hand && !now.current.free) ? ['in', ['get', 'class'], ['literal', BIG]] : null);
  }
  // 그릴 주차장: 차가 가 있는 곳 하나, 사람이 지도에 손대기 전에는 가게 가까이의 것만, 그 뒤에는 모두
  function pickLots() {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    for (const id of ['lot-fill', 'lot-line', 'lot-bays', 'lane-fill', 'lot-p']) map.setFilter(id, s.only >= 0 ? ['==', ['get', 'i'], id === 'lot-p' ? -1 : s.only] : s.hand || now.current.free ? null : ['<', ['get', 'd'], NEARBY]);      // 차가 서 있는 주차장의 P는 말풍선에 있다. 바닥에도 적으면 차 뒤로 반쯤 삐져나온다
  }
  // 입체에서 보는 방향: 선 차에서 가게 쪽으로 조금만 돌린다
  function facing() {
    const p = st.current.first, [x, y] = p ? xy(p) : [0, 0]; if (Math.hypot(x, y) < 3) return -TWIST;
    const b = (Math.atan2(-x, -y) * 180) / Math.PI; return Math.max(-TWIST, Math.min(TWIST, b));                // 평면에서 보던 방향을 잃지 않게 조금만 돌린다
  }
  // 처음 보이는 범위의 배율. 입체로 일어서면 먼 곳까지 보이므로 그만큼 다가간다
  const fitZoom = () => { const { center } = now.current; return st.current.map?.cameraForBounds([offset(center, -view(), -view()), offset(center, view(), view())], { bearing: 0 })?.zoom ?? 17.4; };
  const closer = (pitch: number) => 0.45 * Math.min(1, pitch / 42);
  // 가게와 선 차의 둘레만 또렷하게 두고 먼 곳을 옅게 한다. 가운데가 뚫린 흰 막을 여러 장 겹쳐 서서히 옅어진다. 사람이 지도를 옮기거나 키우면 걷는다
  function veil(on: boolean) {
    const s = st.current, map = s.map; if (!map || !s.ready || now.current.free) return;
    const show = on && s.homed && !!s.pos && s.only < 0;
    if (show) {
      const [x, y] = xy(s.pos!), mid = ll([x / 2, y / 2]), r = Math.hypot(x, y) / 2 + VEIL.clear, far = ([[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as XY[]).map(([a, b]) => offset(mid, a * 1200, b * 1200));
      data('veil', FC(Array.from({ length: VEIL.steps }, (_, i) => ({ type: 'Feature', geometry: { type: 'Polygon', coordinates: [far, circle(mid, r + (VEIL.fade * i) / VEIL.steps, 64)] }, properties: {} }))));
    }
    map.setPaintProperty('veil', 'fill-opacity', show ? VEIL.dim : 0);
  }
  const roamed = () => { st.current.homed = false; veil(false); wake(); };
  const byHand = () => { st.current.touched = st.current.mine = true; wake(); };             // 사람이 차를 옮긴다
  // 사람이 지도에 손을 댄 때. 그때부터 확대 단추가 나오고, 둘레의 다른 금지 구역과 주차장의 금액이 보인다
  function wake() {
    const s = st.current; if (s.hand || now.current.free) return;
    s.hand = true; box.current?.parentElement?.classList.add('by-hand'); pickLots(); names(); drawZones(); drawLines();
    if (s.pos && !s.moving && !s.lotAt) { showTips(hit(s.pos)); dodge(); }
  }
  // 입체에서 가게와 선 차 둘레의 건물을 낮게 누르고, 먼 건물은 옅게 칠한다
  function clearing() {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    const at = [now.current.center, ...(s.pos ? [s.pos] : [])];
    map.setPaintProperty('bldg-3d', 'fill-extrusion-height', tall('render_height', 7, at)); map.setPaintProperty('bldg-3d', 'fill-extrusion-base', tall('render_min_height', 0, at));
    map.setPaintProperty('bldg-3d', 'fill-extrusion-color', ['interpolate', ['linear'], ['distance', { type: 'MultiPoint', coordinates: at }], 25, C.block, 110, C.haze] as never);
  }
  // 가게가 든 건물을 받은 타일에서 찾아 따로 칠한다: 가게 자리를 품은 건물, 없으면 8m 안에서 가장 가까운 건물
  function paintShop() {
    const s = st.current, map = s.map; if (!map || s.shop || now.current.free) return;
    let best: { ring: LngLat[]; d: number; h: number } | null = null;
    for (const f of map.querySourceFeatures('ofm', { sourceLayer: 'building' })) {
      const g = f.geometry, polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
      for (const rings of polys) {
        const ring = rings[0] as LngLat[], pts = ring.map(xy); if (!pts.some(([x, y]) => Math.abs(x) < 90 && Math.abs(y) < 90)) continue;
        let inside = false, d = Infinity;
        for (let i = 1; i < pts.length; i++) {
          const [x1, y1] = pts[i - 1], [x2, y2] = pts[i];
          if (y1 > 0 !== y2 > 0 && ((x2 - x1) * -y1) / (y2 - y1) + x1 > 0) inside = !inside;
          d = Math.min(d, nearestOnSegment([0, 0], pts[i - 1], pts[i])[2]);
        }
        if (inside) d = 0;
        if (d <= 8 && (!best || d < best.d)) best = { ring, d, h: Number(f.properties?.render_height) || FLAT };
      }
    }
    if (!best) { s.alone = map.areTilesLoaded(); lead(); return; }
    s.alone = false; data('lead', FC([])); s.shop = best.h <= FLAT ? THREE : Math.max(7, Math.min(14, best.h)); const pts = best.ring.map(xy), cx = pts.reduce((n, p) => n + p[0], 0) / pts.length, cy = pts.reduce((n, p) => n + p[1], 0) / pts.length;
    const ring = pts.map(([x, y]) => { const d = Math.hypot(x - cx, y - cy) || 1; return ll([x + ((x - cx) / d) * 0.4, y + ((y - cy) / d) * 0.4]); });       // 같은 자리의 벽 둘이 겹쳐 얼룩지지 않게 40cm 크게 그린다
    data('shop', FC([poly(ring, { h: s.shop })])); dodge();
  }
  // 건물 모양이 지도에 없는 가게는 빈 땅에 점만 떠 있다. 선 차에서 가게까지 점선을 이어 '가게 앞'인 것을 보인다
  function lead() {
    const s = st.current, [x, y] = s.pos ? xy(s.pos) : [0, 0], d = Math.hypot(x, y), on = s.alone && s.pos && !s.moving && !s.lotAt && d > 9 && d < 40;
    data('lead', FC(on ? [lineOf([ll([(x / d) * 3, (y / d) * 3]), ll([x - (x / d) * 3, y - (y / d) * 3])])] : []));
  }
  // 차가 떠날 때: 붙어 있던 것을 뗀다
  function leave() {
    const s = st.current;
    s.moving = true; s.onZone = -1;
    showTag(null); clearTips(); s.way = []; data('walk', FC([])); data('ring', FC([])); data('lead', FC([])); veil(false);
    s.car?.getElement().classList.add('used');
  }
  // 차가 섰을 때: 그 자리의 값을 붙이고, 가까운 구역의 금액을 보여 주고, 바깥에 알린다
  function settle(say: boolean) {
    const s = st.current; if (!s.pos || !s.ready) return;
    s.moving = false;
    const here = hit(s.pos), sentTo = s.lotAt && now.current.lots.find(l => meters(l.p, s.lotAt!) < 1), h: Hit = sentTo ? { zone: null, lot: sentTo, i: -1, line: 0, lined: here.lined } : here;
    s.onZone = h.i;
    showTag(h); showTips(h);
    const zone = h.i >= 0 && !h.lot ? now.current.zones[h.i] : null; s.cause = zone ? zone.p : h.line === 2 ? lineSpot(xy(s.pos)) : null; data('ring', FC(zone ? [pointOf(zone.p, { r: RADIUS[zone.k] })] : [])); lead();
    s.way = h.lot ? smooth(walkWay(s.pos), 4).map(ll) : [];                                                  // 걷는 길은 선 차에서 시작한다. 길가 주차장은 자료의 점이 건물 쪽에 있어, 거기서 그으면 차 밖으로 꼬리가 남는다
    data('walk', s.way.length ? FC([lineOf(s.way)]) : FC([])); quiet(h.lot); veil(!h.lot);
    if (s.solid) clearing();
    if (say && s.touched) now.current.onCar?.({ at: s.pos, zone: h.zone, lot: h.lot, line: h.line, when: h.when, lined: h.lined, mine: s.mine });
    s.nudge = s.mine; dodge();
    clearTimeout(s.who.wait);
    if (h.zone || h.line) { if (s.who.on) getIn(() => undefined); }                        // 금지 구역, 황색선 구간, 어린이 보호구역 근처에서는 내리지 않는다
    else if (!s.who.on) s.who.wait = setTimeout(getOut, 2000);
  }
  // 가게와 댈 주차장을 함께 보인다. 걷는 길과 두 이름표가 위의 단추와 아래의 딱지에 가리지 않는 가장 큰 배율을 고른다(lib/spots.ts). 입체에서는 쓰지 않고, 입체에서 막 눕는 중이면 이어서 눕힌다
  function seeBoth(to: LngLat, still = false): boolean {
    const s = st.current, map = s.map, j = now.current.lots.findIndex(l => meters(l.p, to) < 1), lot = now.current.lots[j]; if (!map || now.current.tilt) return false;
    const { center, bare, told, lift = 0 } = now.current, el = map.getContainer(), W = el.clientWidth, H = el.clientHeight - lift, up = el.getBoundingClientRect().top, chips = chipsOf(map).filter(q => q.height > 0);
    const name = s.marks.find(m => m.getElement().classList.contains('mk-store'))?.getElement().offsetWidth ?? 90, text = told || !lot ? '여기' : lotLabel(lot.n), tag: XY = [50 + [...text].reduce((n, ch) => n + (/[ㄱ-힣]/.test(ch) ? 13 : 9), 0), 36];
    const way = walkWay(to).slice().reverse(), near = ppmAt(center[1], fitZoom()), free = { left: 10, right: W - (bare || !s.hand ? 10 : 68), top: chips.length ? Math.max(...chips.map(q => q.bottom - up)) + 4 : 10, bottom: H - 16 };
    let both = frameBoth(way, tag, name, free, near); if (!both) return false;
    both = frameBoth(way, tag, name, free, near, Math.max(24, CAR_LEN * both.k)) ?? both;
    s.both = both; s.homed = false; roam(WIDE);
    map.easeTo({ center: offset(center, (W / 2 - both.shop[0]) / both.k, (both.shop[1] - H / 2) / both.k), zoom: map.getZoom() + Math.log2(both.k / ppmAt(center[1], map.getZoom())), bearing: 0, pitch: 0, duration: still || reduced() ? 0 : 500 });
    return true;
  }
  // 주차장으로 가면 가게와 함께 보이게 하고, 그 밖에는 차가 갈 곳이 화면 밖일 때만 모자란 만큼 지도를 민다
  function see(to: LngLat) {
    const s = st.current, map = s.map; if (!map) return;
    s.both = null;
    if (s.lotAt && seeBoth(to)) return;
    const p = map.project(to), c = map.getContainer(), { lift = 0 } = now.current, top = chipsOf(map).some(q => q.height > 0) ? CHIPS + 20 : 24;
    const into = (v: number, lo: number, hi: number) => (v < lo ? v - lo : v > hi ? v - hi : 0), x = into(p.x, 24, c.clientWidth - 24), y = into(p.y, top, c.clientHeight - lift - 28);
    if (!x && !y) return;                                                                   // 보이는 자리면 그대로 둔다. 말풍선이 가리면 선 뒤에 조금 민다(dodge)
    s.homed = false; map.panBy([x, y], { duration: reduced() ? 0 : 400 });
  }
  // 바깥에서 보낸 곳으로 간다(딱지를 넘기면 그 주차장으로). 처음 달려오는 중이면 선 뒤에 떠나고, 그 둘레의 길을 아직 못 받았으면 받은 뒤에 떠난다.
  function send(p: LngLat) {
    const s = st.current, map = s.map, trip = ++s.trip; if (!map) return;
    s.goal = null; s.sent = p; s.mine = false;
    if (!s.pos || s.came === 1) { s.goal = p; return; }
    s.touched = true;
    if (!s.roads.length || nearestOnRoads(s.roads, xy(p), 90)) { drive(p); return; }
    let gone = false;
    const go = () => { clearTimeout(t); if (gone || s.trip !== trip || s.map !== map) return; gone = true; drive(p); }, t = setTimeout(go, 1800);
    map.once('idle', () => setTimeout(go, 0)); see(p);
  }
  function comeBack() {
    const s = st.current; s.trip++; s.goal = null;
    if (!s.pos || !s.first || s.came === 1) return;
    s.touched = true; s.mine = false; home(); drive(s.first);
  }
  const leftGoal = () => { const s = st.current, g = s.goal, map = s.map; if (g) setTimeout(() => { if (s.goal === g && s.map === map) send(g); }, 350); };
  // 그 자리까지 길을 따라 달려 길가에 선다
  function drive(target: LngLat) {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    cancelAnimationFrame(s.anim);
    const j = now.current.lots.findIndex(l => meters(l.p, target) < 1), end = j < 0 ? spot(target) : lotSpot(j), from = s.pos ?? now.current.center, a = xy(from), b = xy(end.at);
    s.lotAt = j < 0 ? null : target;
    see(end.at);
    let pts: XY[] = [a, b];
    const na = nearestOnRoads(s.roads, a), nb = nearestOnRoads(s.roads, end.on ?? b);
    if (s.graph && na && nb) {
      const mid = route(s.graph, na, nb), L = mid ? pathLength(mid) : 0;
      if (mid && L < Math.hypot(a[0] - b[0], a[1] - b[1]) * 4 + 150) {                           // 너무 멀리 돌아가는 길이면 곧장 간다
        const ease = Math.min(7, L / 3);                                                          // 길가에서 비스듬히 나오고 비스듬히 붙는다
        pts = L > 6 ? [a, ...cut(mid, ease, L - ease), b] : [a, b];
      }
    }
    run(smooth(pts, 4), end);
  }
  // 첫 화면: 그 구역의 띠에서 가게에 가장 가까운 자리와, 거기까지 길을 따라 COME쯤 떨어진 자리를 고른다. 화면 안에서 출발해야 달려오는 것이 보인다.
  function entrance(goal: LngLat): { pts: XY[]; end: Spot } | null {
    const s = st.current, i = now.current.zones.findIndex(z => z.p[0] === goal[0] && z.p[1] === goal[1]), b = i < 0 ? null : s.bands[i], box = s.map?.getContainer();
    if (!b?.strips.length || !s.graph || !box) return null;
    const end = [bestOn(b.strips) ?? b.mid, b.mid].map(q => spot(ll(q), false)).find(o => o.on && hit(o.at).i === i), to = end?.on ? nearestOnRoads(s.roads, end.on) : null;
    if (!end || !to) return null;
    const ppm = ppmAt(now.current.center[1], s.map!.getZoom()), lift = now.current.lift ?? 0, cy = (box.clientHeight - lift) / 2, b1 = xy(end.at), [fx, fy] = xy(focus());
    const W = box.clientWidth / 2 / ppm + 4, N = cy / ppm + 4, S = (box.clientHeight - lift - cy) / ppm + 4;                    // 화면에 보이는 범위(m): 옆, 북쪽, 남쪽. 가장자리에서 들어오는 것도 좋다
    let best: { from: OnRoad; miss: number } | null = null;
    const tried = new Set<string>(), far = spread(s.graph, to, COME * 4);                     // 설 자리에서 거꾸로 한 번만 센 거리
    for (let road = 0; road < s.roads.length; road++) for (let r = s.roads[road], seg = 1; seg < r.pts.length; seg++) for (const t of [0, 0.5, 1]) {
      const q: XY = [r.pts[seg - 1][0] + (r.pts[seg][0] - r.pts[seg - 1][0]) * t, r.pts[seg - 1][1] + (r.pts[seg][1] - r.pts[seg - 1][1]) * t];
      const key = `${Math.round(q[0] / 9)},${Math.round(q[1] / 9)}`, air = Math.hypot(q[0] - b1[0], q[1] - b1[1]);
      if (Math.abs(q[0] - fx) > W || q[1] - fy > N || q[1] - fy < -S || air < 26 || tried.has(key)) continue;
      tried.add(key);
      const from = { p: q, road, seg, t, d: 0 }, L = far(from), miss = Math.abs(L - COME);
      if (L < 30 || L > air * 1.7) continue;                                                // 빙 돌아오는 길은 뺀다
      if (!best || miss < best.miss) best = { miss, from };
    }
    const mid = best && route(s.graph, best.from, to), L = mid ? pathLength(mid) : 0;
    return mid ? { pts: smooth([...cut(mid, 0, L - Math.min(7, L / 3)), b1], 4), end } : null;
  }
  function run(pts: XY[], end: Spot, dur0?: number) {
    const s = st.current, map = s.map; if (!map) return;
    const L = pathLength(pts);
    leave();
    const park = (head: number) => {
      place(end.at, end.dir === null ? head : Math.cos(end.dir - head) < 0 ? end.dir + Math.PI : end.dir);
      data('nav', FC([])); settle(true);
      if (s.came === 1) { s.came = 2; now.current.onArrive?.(); }
      leftGoal();
    };
    if (reduced() || L < 0.5) { getIn(() => undefined); park(s.dir); return; }
    data('nav', FC([lineOf(pts.map(ll)), pointOf(end.at)]));
    const dur = dur0 ?? Math.max(260, Math.min(2400, 260 + L * 11)), short = L < 6;
    let head = s.dir, t0 = 0;
    const step = (t: number) => {
      if (!t0) t0 = t;
      const u = Math.min(1, (t - t0) / dur), e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      const at = along(pts, L * e), want = (at.dir * 180) / Math.PI, have = (head * 180) / Math.PI;
      if (!short) head = ((have + Math.max(-14, Math.min(14, turn(want - have) * 0.35))) * Math.PI) / 180;   // 머리를 조금씩 돌린다. 옆으로 조금 옮길 때는 돌리지 않는다
      if (u < 1) { place(ll(at.p), head); s.anim = requestAnimationFrame(step); return; }
      park(head);
    };
    getIn(() => { s.anim = requestAnimationFrame(step); });                                // 내려 있던 사람이 올라탄 뒤에 떠난다
  }
  function show3d(on: boolean) {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    if (on) clearing();
    for (const id of ['bldg-3d', 'shop-3d', 'car-3d', 'car-pad']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    for (const id of ['bldg', 'shop-fill', 'road-name']) map.setLayoutProperty(id, 'visibility', on ? 'none' : 'visible');      // 누운 길 이름은 일으킨 건물 위에 겹쳐 읽히지 않는다
    s.solid = on;
    s.car?.getElement().classList.toggle('solid', on);
    sizeCar();
  }
  // 금지 구역을 길가의 띠로 바꾼다. 가까운 길이 없으면 원으로 둔다. 주차장 네모는 가까운 길과 나란히 놓는다.
  function plan() {
    const s = st.current, { zones, lots } = now.current;
    s.bands = zones.map(z => (ONE_MINUTE.includes(z.k) && s.roads.length ? bandFor(s.roads, xy(z.p), RADIUS[z.k], z.k === 'cross', BAND_REACH[z.k]) : null));
    s.lotDirs = lots.map(l => { const n = nearestOnRoads(s.roads, xy(l.p), 60); if (!n) return 0; const a = s.roads[n.road].pts[n.seg - 1], b = s.roads[n.road].pts[n.seg]; return Math.atan2(b[1] - a[1], b[0] - a[0]); });
    s.lanes = lots.map(l => { if (!l.street) return null; const strips = curbStrips(s.roads, xy(l.p), laneHalf(l)); return strips.length ? strips : null; });
  }
  // 황색선: 미터 좌표로 바꿔 두고(차가 선 자리의 판정에 쓴다) 지도에는 자료의 자리 그대로 그린다
  // 금지 구간(길 가운데를 따라 그은 선)은 받은 길의 양쪽 길가에 붙인다. 길을 아직 못 받았으면 그리지 않는다.
  function drawLines() {
    const s = st.current, lines = s.demoLines ?? now.current.lines ?? [], curbs: Curb[] = [], drawn: unknown[] = [], near = !s.hand && !now.current.free;       // near: 손대기 전에는 가게 가까이의 것만 그린다
    const add = (k: CurbKind, pts: XY[], at: LngLat[], when?: string) => {
      const box: Curb['box'] = [Infinity, Infinity, -Infinity, -Infinity];
      for (const [x, y] of pts) { if (x < box[0]) box[0] = x; if (y < box[1]) box[1] = y; if (x > box[2]) box[2] = x; if (y > box[3]) box[3] = y; }
      curbs.push({ k, pts, box, when });
      if (k !== 3 && s.roads.length && !onPaved(s.roads, pts)) return;
      for (const part of near ? within(pts, NEARBY).map(q => q.map(ll)) : [at]) drawn.push({ ...lineOf(part), properties: { k: k === 1 ? 1 : 2 } });
    };
    for (const l of lines) {
      if (l.k !== 3) add(l.k, l.pts.map(xy), l.pts);
      else for (const side of snapToCurbs(s.roads, l.pts.map(xy))) add(3, side, side.map(ll), l.when);
    }
    s.curbs = curbs;
    if (!s.map || !s.ready) return;
    data('curbs', FC(drawn));
  }
  function drawZones() {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    const { zones, lots } = now.current;
    const sure: unknown[] = [], bars: unknown[] = [], school: unknown[] = [], all = s.hand || now.current.free;
    zones.forEach((z, i) => {
      if (!ONE_MINUTE.includes(z.k)) { school.push(poly(circle(z.p, RADIUS[z.k], 48), {})); return; }
      const b = s.bands[i];
      if (!b) { if (s.locked && !s.roads.length) sure.push(poly(circle(z.p, RADIUS[z.k], 32), { i, o: 0.55 })); return; }   // 길가에 닿지 않는 시설(길 한가운데, 건물 안)은 그리지 않는다. 길을 하나도 못 받았을 때만 원으로 그린다
      if (!all && !b.strips.some(strip => distToLine([0, 0], strip.line) < NEARBY)) return;
      for (const strip of b.strips) sure.push(poly(strip.poly.map(ll), { i, o: z.k === 'cross' ? 0.5 : 0.92 }));
      for (const bar of b.bars) bars.push(poly(bar.map(ll), {}));
    });
    data('zones', FC(sure)); data('bars', FC(bars)); data('school', FC(school));
    const squares: unknown[] = [], bays: unknown[] = [], lanes: unknown[] = [], marks: unknown[] = [], seen = new Set<string>();
    lots.forEach((l, i) => {
      const key = `${l.p[0]},${l.p[1]}`; if (seen.has(key)) return; seen.add(key);            // 같은 점에 여러 주차장이 올라 있으면 한 번만 그린다
      const lane = s.lanes[i], own = { i, d: Math.round(meters(now.current.center, l.p)) };
      if (lane) { for (const strip of lane) lanes.push(poly(strip.poly.map(ll), own)); marks.push(pointOf(ll(lane[0].line[Math.floor(lane[0].line.length / 2)]), own)); return; }
      const g = lotShape(l.p, s.lotDirs[i] ?? 0, lotHalf(l)); squares.push(poly(g.ring, own)); for (const b of g.bays) bays.push({ ...lineOf(b), properties: own }); marks.push(pointOf(l.p, own));
    });
    data('lots', FC(squares)); data('bays', FC(bays)); data('lanes', FC(lanes)); data('lotp', FC(marks));
  }
  // 늘 보이는 표식은 가게 자리와 이름뿐이다
  function drawMarks() {
    const s = st.current, { map, ml } = s; if (!map || !ml || !s.ready) return;
    const { center, name, pin, free } = now.current;
    s.marks.forEach(m => m.remove()); s.marks = [];
    const add = (node: HTMLElement, p: LngLat, anchor: 'bottom' | 'center', off: [number, number]) => { s.marks.push(new ml.Marker({ element: node, anchor, offset: off }).setLngLat(p).addTo(map)); };
    if (free) return;
    add(el('mk-dot', ''), center, 'center', [0, 0]);
    add(el('mk mk-store', name.length > 14 ? name.slice(0, 13) + '…' : name), center, 'bottom', [0, -10]);
    if (pin) add(el('mk mk-pin', ''), pin, 'center', [0, 0]);
    dodge();
  }
  // 지도를 옮기고 줄일 수 있는 범위. 이 범위 안의 금지 구역과 주차장은 모두 그린다.
  function roam(more = 0) {
    const s = st.current, map = s.map; if (!map || now.current.free) return;
    const { center, range } = now.current, R = (range ?? ROAM) + more;
    map.setMaxBounds([offset(center, -R, -R), offset(center, R, R)]);
  }
  // 차가 화면 안에 있으면 차를 가운데 두고 키우고 줄인다
  function zoomBy(d: number) {
    const s = st.current, map = s.map; if (!map) return;
    roamed();
    const p = s.pos ? map.project(s.pos) : null, c = map.getContainer();
    const around = s.pos && p && p.x > 0 && p.x < c.clientWidth && p.y > 0 && p.y < c.clientHeight ? s.pos : undefined;
    map.easeTo({ zoom: map.getZoom() + d, around, duration: reduced() ? 0 : 220 });
  }
  // 처음 보여 줄 때의 가운데. 가게 이름표와 차, 까닭 표시가 위의 단추(56px까지)와 아래의 큰 딱지 사이 한가운데 오게 한다.
  function focus(): LngLat {
    const { center, arrive, stand: held, tilt } = now.current, s = st.current, stand = s.first ?? arrive; if (held && !tilt) return held.focus; if (!stand || !s.map || now.current.free) return center;
    const [x, y] = xy(stand), k = ppmAt(center[1], fitZoom()), cx = x * k, cy = -y * k, far = s.len * 0.5 + 8 + PIN * 2, wide = s.marks.find(m => m.getElement().classList.contains('mk-store'))?.getElement().offsetWidth ?? 80, half = wide / 2;
    if (!tilt) {
      const q = arrive ? xy(arrive) : null, dir = s.first ? s.firstDir : s.dir, { box: b } = arrange(wide, bodyOf([cx, cy], [Math.cos(dir), -Math.sin(dir)], Math.max(24, CAR_LEN * k)), q && [q[0] * k, -q[1] * k]);
      return offset(center, (b.left + b.right) / 2 / k, (CHIPS / 2 - (b.top + b.bottom) / 2) / k);
    }
    const roof = now.current.tilt ? (s.shop || 8) * k * 0.77 : 0, under = Math.abs(cx) < half + 22 && cy - far < -4 && cy > -54 - roof, top = Math.min(-42 - roof, under ? cy - 20 : cy - far), bottom = Math.max(10, under ? cy + far : cy + 20);      // under: 차 위에 붙이면 이름표와 닿아 아래에 붙는 때
    return offset(center, x / 2, (CHIPS / 2 - (top + bottom) / 2) / k);
  }
  function home() {
    const map = st.current.map; if (!map) return;
    st.current.homed = true;
    if (!st.current.moving) veil(true);
    const { tilt } = now.current;
    map.once('moveend', () => { if (!st.current.lotAt) roam(); });
    map.easeTo({ center: focus(), zoom: fitZoom() + closer(tilt ? 50 : 0), pitch: tilt ? 50 : 0, bearing: tilt ? facing() : 0, duration: reduced() ? 0 : 400 });
  }

  useEffect(() => {
    let dead = false; const s = st.current; const { center, free } = props;
    // 화면을 그린 시간이 15초를 넘도록 지도가 안 뜨면 못 불러온 것으로 본다. 탭이 뒤에 있어 그리지 못한 시간은 세지 않는다.
    let drawn = 0, last = 0, watch = 0;
    const tick = (t: number) => {
      if (dead || s.ready) return;
      if (last) drawn += Math.min(t - last, 250);
      last = t;
      if (drawn >= 15000) { now.current.onFail?.(); return; }
      watch = requestAnimationFrame(tick);
    };
    watch = requestAnimationFrame(tick);
    const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === 'roads';   // 지도 타일 없이 길 위의 움직임을 볼 때 쓴다
    (async () => {
      try {
        const mod = await import('maplibre-gl');
        const ml = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;      // 묶는 방식에 따라 default 아래에 들어 있기도 하다
        await rest();
        if (dead || !box.current) return;
        // 터치 기기에서는 한 손가락은 페이지를 내리고 두 손가락으로 지도를 옮기고 키운다. 마우스에서는 끌어서 옮기고 휠로 바로 키운다.
        const touch = !free && matchMedia('(pointer: coarse)').matches;
        const map = new ml.Map({
          container: box.current, style: style(center[1]), center, zoom: 17, maxZoom: 18.8, maxPitch: 60, fadeDuration: 0, trackResize: false, validateStyle: process.env.NODE_ENV !== 'production',     // 모양은 이 파일에 고정돼 있어 올린 뒤에는 다시 살피지 않는다
          cooperativeGestures: touch, doubleClickZoom: !!free, keyboard: false, touchPitch: false, pitchWithRotate: false, locale: HELP,
          attributionControl: { compact: true }, canvasContextAttributes: { antialias: true }, localIdeographFontFamily: "'Pretendard Variable', 'Noto Sans KR', sans-serif",
        });
        s.map = map; s.ml = ml;
        // 지도 칸의 크기가 바뀌면 그 장면을 그리기 전에 지도를 맞춘다. 라이브러리에 맡기면 0.05초 늦어서 잠깐 어긋난 지도가 보인다.
        const el0 = box.current; let was = `${el0.clientWidth}x${el0.clientHeight}`;
        s.sizer = new ResizeObserver(() => {
          const is = `${el0.clientWidth}x${el0.clientHeight}`;
          if (dead || is === was || el0.clientWidth < 120) return;                             // 화면을 길게 찍는 동안에는 칸이 순간 몇 px로 줄어든다. 그때는 그대로 둔다
          was = is; map.resize(); map.redraw();
        });
        s.sizer.observe(el0);
        if (now.current.lift) { map.setPadding({ top: 0, left: 0, right: 0, bottom: now.current.lift }); box.current.parentElement?.style.setProperty('--lift', `${now.current.lift}px`); }
        // 지도 출처 표시는 접어 둔다. 단추를 누르면 펴진다. 출처 글이 들어온 뒤에 한 번 접는다.
        map.once('idle', () => { const credit = box.current?.querySelector('.maplibregl-ctrl-attrib'); credit?.classList.remove('maplibregl-compact-show'); credit?.removeAttribute('open'); });
        // 처음 범위. 지도 칸의 크기가 나중에 정해지는 때가 있어서, 사람이 지도를 옮기기 전에는 크기가 바뀔 때마다 다시 맞춘다.
        const fit = () => {
          if (!box.current?.clientWidth) return;
          const cam = map.cameraForBounds([offset(center, -view(), -view()), offset(center, view(), view())], { bearing: map.getBearing() });
          if (cam?.zoom !== undefined) map.jumpTo({ center: focus(), zoom: cam.zoom });
        };
        if (!free) {
          roam(); fit();
          map.on('resize', () => { if (s.homed) fit(); else if (s.lotAt && s.both) seeBoth(s.lotAt, true); });
          map.on('dragstart', roamed);
          map.on('zoomstart', e => { if ((e as { originalEvent?: Event }).originalEvent) roamed(); });
        }
        // 차를 처음 세워 두는 자리: 가게에서 가장 가까운 길의 가게 쪽 길가. 읽는 값은 가게의 것 그대로다.
        const parkAtShop = () => {
          if (s.came) { if (s.came === 2 && !s.moving) settle(false); return; }                 // 달려온 차는 새 길이 더해져도 그 자리에 둔다
          const held = now.current.stand;
          if (held && s.roads.length) { s.came = 2; s.first = held.at; s.firstDir = held.dir; place(held.at, held.dir); s.car?.getElement().classList.remove('wait'); settle(false); now.current.onArrive?.(); leftGoal(); return; }
          const goal = now.current.arrive, way = goal && s.roads.length ? entrance(goal) : null;
          if (way) {
            s.came = 1; s.first = way.end.at; s.firstDir = along(way.pts, pathLength(way.pts)).dir; if (s.homed && !now.current.tilt) map.easeTo({ center: focus(), duration: reduced() ? 0 : 700 });
            place(ll(way.pts[0]), along(way.pts, 0.5).dir); s.car?.getElement().classList.remove('wait');
            run(way.pts, way.end, 2300);
            return;
          }
          const sp = s.roads.length ? spot(center, false) : { at: center, dir: null };
          s.first = sp.at; s.firstDir = sp.dir ?? 0; place(sp.at, sp.dir ?? 0); s.car?.getElement().classList.remove('wait'); settle(false);
          if (now.current.tilt && s.homed && !now.current.sensor) map.easeTo({ bearing: facing(), duration: reduced() ? 0 : 500 });      // 입체로 연 화면은 차가 선 뒤에 차 쪽에서 본다
          if (goal && s.roads.length) { s.came = 2; now.current.onArrive?.(); }
          if (s.roads.length || s.locked) leftGoal();
        };
        // 받은 타일에서 꺼낸 길을 모아 둔다. 지도를 옮겨 새 타일이 오면 길이 더해지고, 띠와 경로를 다시 만든다.
        // 느린 휴대폰에서 화면이 멈칫하지 않게, 길 잇기, 띠 만들기, 그리기, 차 보내기를 잠깐씩 쉬어 가며 한다.
        const useRoads = async (found: Road[]) => {
          let grew = false;
          for (const r of found) {
            const a = r.pts[0], b = r.pts[r.pts.length - 1], key = `${r.cls}:${r.pts.length}:${a[0].toFixed(1)},${a[1].toFixed(1)}:${b[0].toFixed(1)},${b[1].toFixed(1)}`;
            if (!s.raw.has(key)) { s.raw.set(key, r); grew = true; }
          }
          if (!grew) return;
          await rest(); if (dead) return;
          const roads = link([...s.raw.values()]), graph = buildGraph(roads);
          await rest(); if (dead) return;
          s.roads = roads; s.graph = graph; plan();
          await rest(); if (dead) return;
          drawZones(); drawLines();
          await rest(); if (dead) return;
          if (!s.touched || !s.pos) parkAtShop(); else if (!s.moving) settle(false);
        };
        map.on('load', () => {
          if (dead) return;
          const none = FC([]) as never;
          for (const id of ['zones', 'bars', 'school', 'lots', 'bays', 'lanes', 'lotp', 'car', 'pad', 'nav', 'walk', 'curbs', 'shop', 'ring', 'lead', 'veil', 'hold']) map.addSource(id, { type: 'geojson', data: none });
          names();
          // 황색선: 실선은 이어진 선, 점선은 끊어진 선. 길가의 띠와 주차장보다 아래에 둔다.
          // 흰 길 위의 노란 선은 잘 안 보여서 짙은 테두리를 깔고 그 위에 노란 선을 얹는다.
          const curbW = (plus: number, k = 1) => ['interpolate', ['linear'], ['zoom'], 14, 1 * k + plus, 16, 2 * k + plus, 17.5, 3.2 * k + plus, 19, 5 * k + plus] as never;
          const solid = ['==', ['get', 'k'], 2] as never, dash = ['==', ['get', 'k'], 1] as never, flat = { 'line-cap': 'butt', 'line-join': 'round' } as const;
          map.addLayer({ id: 'curb-edge', type: 'line', source: 'curbs', filter: solid, layout: flat, paint: { 'line-color': C.curbEdge, 'line-width': curbW(1.6) } }, 'bldg-3d');
          map.addLayer({ id: 'curb-solid', type: 'line', source: 'curbs', filter: solid, layout: flat, paint: { 'line-color': C.curb, 'line-width': curbW(0) } }, 'bldg-3d');
          map.addLayer({ id: 'curb-dash-edge', type: 'line', source: 'curbs', filter: dash, layout: flat, paint: { 'line-color': C.curbEdge, 'line-width': curbW(0, 1.5), 'line-dasharray': [2.2 / 1.5, 2.2 / 1.5] } }, 'bldg-3d');          // 테두리와 속의 굵기 비를 늘 같게 두어 점이 서로 어긋나지 않는다
          map.addLayer({ id: 'curb-dash', type: 'line', source: 'curbs', filter: dash, layout: flat, paint: { 'line-color': C.curb, 'line-width': curbW(0), 'line-dasharray': [2.2, 2.2] } }, 'bldg-3d');
          // 금지 구역은 건물 위에 그린다. 그린 길이 실제보다 넓어 건물과 겹치는 자리에서도 띠가 가려지지 않는다.
          map.addLayer({ id: 'lane-fill', type: 'fill', source: 'lanes', paint: { 'fill-color': C.lotFill, 'fill-outline-color': C.lot } }, 'bldg-3d');   // 노상 주차장: 길가의 초록 띠. 금지 구역이 그 위에 온다
          map.addLayer({ id: 'bars', type: 'fill', source: 'bars', paint: { 'fill-color': '#CDD2D9' } }, 'bldg-3d');
          map.addLayer({ id: 'school-line', type: 'line', source: 'school', paint: { 'line-color': C.zone, 'line-opacity': 0.5, 'line-width': 1.2, 'line-dasharray': [2, 3] } }, 'bldg-3d');
          map.addLayer({ id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': C.zone, 'fill-opacity': ['get', 'o'] } }, 'bldg-3d');
          map.addLayer({ id: 'zone-line', type: 'line', source: 'zones', paint: { 'line-color': C.zoneEdge, 'line-width': 1 } }, 'bldg-3d');
          map.addLayer({ id: 'veil', type: 'fill', source: 'veil', paint: { 'fill-color': '#FFFFFF', 'fill-opacity': 0, 'fill-antialias': false } }, 'bldg-3d');
          map.addLayer({ id: 'lead', type: 'line', source: 'lead', layout: { 'line-cap': 'round' }, paint: { 'line-color': '#0E0E10', 'line-opacity': 0.5, 'line-width': 3, 'line-dasharray': [0.1, 2.2] } }, 'bldg-3d');       // 건물 모양이 지도에 없는 가게와 차를 잇는 점선
          map.addLayer({ id: 'shop-fill', type: 'fill', source: 'shop', paint: { 'fill-color': C.shop } }, 'curb-edge');                                     // 가게가 든 건물
          map.addLayer({ id: 'ring', type: 'circle', source: 'ring', paint: { 'circle-color': C.zone, 'circle-opacity': RING.fill, 'circle-stroke-color': C.zone, 'circle-stroke-opacity': RING.line, 'circle-stroke-width': RING.width, 'circle-pitch-alignment': 'map',      // 차가 선 금지 구역의 둘레. 점을 키워 그려 모가 나지 않는다
            'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 13, ['*', ['get', 'r'], ppmAt(center[1], 13)], 19, ['*', ['get', 'r'], ppmAt(center[1], 19)]] } }, 'curb-edge');
          map.addLayer({ id: 'shop-3d', type: 'fill-extrusion', source: 'shop', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': C.shopTop, 'fill-extrusion-height': ['get', 'h'] } }, 'road-name');
          map.addLayer({ id: 'nav-line', type: 'line', source: 'nav', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.car, 'line-opacity': 0.55, 'line-width': 4 } }, 'bldg');
          map.addLayer({ id: 'nav-end', type: 'circle', source: 'nav', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#FFFFFF', 'circle-radius': 6, 'circle-stroke-color': C.car, 'circle-stroke-width': 2.5 } }, 'bldg');
          map.addLayer({ id: 'car-pad', type: 'fill', source: 'pad', layout: { visibility: 'none' }, paint: { 'fill-color': '#0E0E10', 'fill-opacity': 0.07 } }, 'bldg');
          // 주차장은 건물 위에 그린다. 건물 안에 있는 주차장도 네모가 온전히 보인다.
          map.addLayer({ id: 'lot-fill', type: 'fill', source: 'lots', paint: { 'fill-color': C.lotFill, 'fill-opacity': 0.94 } }, 'road-name');
          map.addLayer({ id: 'lot-bays', type: 'line', source: 'bays', minzoom: 16, layout: { 'line-cap': 'round' }, paint: { 'line-color': '#FFFFFF', 'line-width': 1.3 } }, 'road-name');
          map.addLayer({ id: 'lot-line', type: 'line', source: 'lots', layout: { 'line-join': 'round' }, paint: { 'line-color': C.lot, 'line-width': 2 } }, 'road-name');
          const way = { 'line-cap': 'round', 'line-join': 'round' } as const;                                                                       // 주차장에서 가게까지 걷는 길. 길 이름과 건물에 끊겨 보이지 않게 맨 위에 그린다
          map.addLayer({ id: 'walk-edge', type: 'line', source: 'walk', layout: way, paint: { 'line-color': '#FFFFFF', 'line-width': 9 } });
          map.addLayer({ id: 'walk-line', type: 'line', source: 'walk', layout: way, paint: { 'line-color': C.lot, 'line-width': 5 } });
          map.addLayer({ id: 'lot-p', type: 'symbol', source: 'lotp', layout: { 'text-field': 'P', 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 14, 11, 17, 17, 19, 26], 'text-allow-overlap': true, 'text-ignore-placement': true }, paint: { 'text-color': C.lotInk, 'text-halo-color': C.lotFill, 'text-halo-width': 1 } });
          map.addLayer({ id: 'hold', type: 'symbol', source: 'hold', layout: { 'icon-image': ['get', 'name'], 'icon-offset': ['get', 'off'], 'icon-allow-overlap': true, 'icon-pitch-alignment': 'viewport', 'icon-rotation-alignment': 'viewport', 'icon-padding': 4 } });
          map.addLayer({ id: 'car-3d', type: 'fill-extrusion', source: 'car', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'] } });
          if (demo) {
            const g = [-140, -70, 0, 70, 140], lines: Road[] = [...g.map(v => ({ pts: [[-170, v], [170, v]] as XY[], cls: v === 0 ? 'secondary' : 'minor' })), ...g.map(v => ({ pts: [[v + 22, -170], [v + 22, 170]] as XY[], cls: 'minor' }))];
            map.addSource('demo', { type: 'geojson', data: FC(lines.map(r => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: r.pts.map(q => fromXY(center, q[0], q[1])) }, properties: { class: r.cls } }))) as never });
            const w = (z: number) => ['match', ['get', 'class'], 'secondary', 15 * ppmAt(center[1], z), 7.5 * ppmAt(center[1], z)];
            map.addLayer({ id: 'demo-road', type: 'line', source: 'demo', layout: { 'line-cap': 'round' }, paint: { 'line-color': C.road, 'line-width': ['interpolate', ['exponential', 2], ['zoom'], 13, w(13), 19, w(19)] as never } }, 'bars');
            // 시험용 황색선: 큰길 북쪽 길가의 실선, 왼쪽 세로 골목 동쪽 길가의 점선, 오른쪽 세로 골목 동쪽 길가의 실선
            const yl = (k: CurbKind, a: XY, b: XY): CurbLine => ({ k, pts: [fromXY(center, a[0], a[1]), fromXY(center, b[0], b[1])] });
            s.demoLines = [yl(2, [-150, 7.4], [-52, 7.4]), yl(1, [-44.3, 14], [-44.3, 62]), yl(2, [25.7, -62], [25.7, -14])];
            if (new URLSearchParams(location.search).get('zone')) s.demoLines.push({ ...yl(3, [-110, -68], [0, -71]), when: '평일 9~21시, 주말 9~18시' });   // 시험용 금지 구간: 아래쪽 골목을 따라 2m쯤 어긋나게 그은 선
            s.locked = true; setTimeout(async () => { if (!dead) { await useRoads(lines); if (dead) return; drawLines(); if (s.pos && !s.moving) { s.tagKey = '-'; settle(false); } } }, 0);
          }
          s.ready = true; cancelAnimationFrame(watch);
          if (!free) {
            const node = el('car wait', `<span class="car-ring"></span><span class="car-body">${CAR}</span>`); node.setAttribute('aria-hidden', 'true');
            s.body = node.querySelector('.car-body') as HTMLElement;
            s.car = new ml.Marker({ element: node, anchor: 'center' }).setLngLat(center).addTo(map);
            s.tag = new ml.Marker({ element: el('tagbox', ''), anchor: 'center' }).setLngLat(center).addTo(map);
            dragCar(node, map);
            s.chips = new MutationObserver(dodge);                                            // 지도 위의 단추가 나오거나 들어가면 그 자리의 길 이름을 다시 비킨다. 반쯤 가린 이름이 남지 않게
            for (const e of box.current?.parentElement?.querySelectorAll('.map-ui') ?? []) s.chips.observe(e, { attributes: true, attributeFilter: ['hidden'] });
            now.current.api?.({ driveTo: send, goBack: comeBack });
          }
          plan(); drawZones(); drawLines(); drawMarks(); pickLots(); show3d(now.current.tilt);
          if (now.current.tilt) map.jumpTo({ pitch: 50, bearing: facing() });
          now.current.onReady?.();
        });
        // 타일을 다 받으면 차가 다닐 수 있는 길을 꺼내 둔다
        // 지도 자료를 하나도 못 받으면(길이 하나도 없으면) 못 불러온 것으로 알린다. 길 없는 바탕에 표식만 떠 있지 않게 한다.
        let broken = false, fresh = true, line = Promise.resolve();                            // fresh: 마지막으로 길을 꺼낸 뒤에 새 타일이 왔거나 지도를 옮겼는가
        map.on('error', e => { if ((e as unknown as { sourceId?: string }).sourceId === 'ofm') broken = fresh = true; });
        map.on('sourcedata', e => { if (e.sourceId === 'ofm' && (e as unknown as { tile?: unknown }).tile) fresh = true; });
        map.on('moveend', () => { fresh = true; });
        map.on('idle', () => {
          if (dead || free || demo || !s.ready || !fresh) return;
          fresh = false;
          const raw: Road[] = [], REACH = (now.current.range ?? ROAM) + ROAD_MARGIN;
          for (const f of map.querySourceFeatures('ofm', { sourceLayer: 'transportation' })) {
            if (!DRIVE.has(String(f.properties?.class))) continue;
            const g = f.geometry, parts = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
            for (const part of parts) { const pts = part.map(c => toXY(center, c as LngLat)); if (pts.some(([x, y]) => Math.abs(x) < REACH && Math.abs(y) < REACH)) raw.push(roadOf(pts, f.properties)); }
          }
          line = line.then(async () => {
            await useRoads(raw); if (dead) return;
            if (broken && !s.roads.length) { now.current.onFail?.(); return; }
            paintShop();
            if (map.areTilesLoaded() && !s.locked) { s.locked = true; if (!s.roads.length) drawZones(); if (!s.pos) parkAtShop(); }   // 길을 하나도 못 받았으면 구역을 원으로 그리고 차는 가게 자리에 세워 둔다
          }).catch(e => { setTimeout(() => { throw e; }); });                                  // 잘못된 것이 있으면 숨기지 않고 화면 오류로 드러낸다
        });
        map.on('rotate', spin);
        map.on('move', dodge); map.on('moveend', dodge);
        map.on('zoom', sizeCar);
        if (free) map.on('moveend', () => { const c = map.getCenter(); now.current.onMove?.([c.lng, c.lat]); });
        map.on('click', e => {
          const p: LngLat = [e.lngLat.lng, e.lngLat.lat];
          if (now.current.pinning) now.current.onPin?.(p);
          else if (!free && s.ready && s.pos) { byHand(); drive(p); }                    // 차가 놓이기 전에 누른 것은 넘긴다
        });
        // 차를 끄는 동안에는 지도가 따라 움직이지 않게 한다
        const onCarNode = (e: { originalEvent: Event; preventDefault: () => void }) => { if (s.car?.getElement().contains(e.originalEvent.target as Node)) e.preventDefault(); };
        map.on('mousedown', onCarNode); map.on('touchstart', onCarNode);
        // 마우스를 올린 구역과 주차장에는 금액을 붙인다
        if (!free && matchMedia('(hover: hover)').matches) {
          const over = (e: MapMouseEvent | null) => {
            const f = e && !s.moving ? map.queryRenderedFeatures(e.point, { layers: ['zone-fill', 'lot-fill', 'lane-fill'] })[0] : undefined;
            const key = f ? `${f.layer.id}${f.properties?.i}` : '';
            if (key === s.hoverKey) return;
            s.hoverKey = key; s.hover?.remove(); s.hover = undefined;
            map.getCanvas().style.cursor = f ? 'pointer' : '';
            if (!f) return;
            const i = Number(f.properties?.i), { zones, lots } = now.current;
            if (f.layer.id === 'zone-fill') { if (zones[i] && i !== s.onZone) s.hover = zoneTip(i, false); }
            else if (lots[i] && !(s.pos && hit(s.pos).lot === lots[i])) s.hover = lotTip(lots[i], false);
          };
          map.on('mousemove', over); map.on('mouseout', () => over(null));
        }
      } catch { if (!dead) now.current.onFail?.(); }
    })();
    return () => {
      dead = true; cancelAnimationFrame(watch); cancelAnimationFrame(s.anim); cancelAnimationFrame(s.dodge); quietWho(); now.current.api?.(null);
      s.sizer?.disconnect(); s.chips?.disconnect(); [...s.marks, ...s.tips].forEach(m => m.remove()); s.hover?.remove(); s.car?.remove(); s.tag?.remove(); s.map?.remove();
      Object.assign(s, blank(), { map: undefined, ml: undefined, car: undefined, tag: undefined, body: undefined, hover: undefined });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.center[0], props.center[1], props.free]);

  // 차 끌기: 끄는 동안에는 손가락에서 가장 가까운 길을 따라오고, 놓으면 그쪽 길가에 붙어 선다
  function dragCar(node: HTMLElement, map: MlMap) {
    const s = st.current; let on = false, at: LngLat | null = null;
    node.addEventListener('pointerdown', e => {
      on = true; at = null; cancelAnimationFrame(s.anim); data('nav', FC([]));
      node.setPointerCapture(e.pointerId); node.classList.add('held'); e.stopPropagation(); e.preventDefault();
    });
    node.addEventListener('pointermove', e => {
      if (!on) return;
      const r = map.getContainer().getBoundingClientRect(), g = map.unproject([e.clientX - r.left, e.clientY - r.top]);
      if (!at) { leave(); getIn(() => undefined); }
      at = [g.lng, g.lat];
      const sp = spot(at), to = sp.on ? ll(sp.on) : sp.at;
      let dir = sp.dir ?? s.dir;
      if (sp.dir !== null && s.pos) {                                                       // 끄는 쪽으로 머리를 둔다
        const [dx, dy] = toXY(s.pos, to), far = Math.hypot(dx, dy) > 0.4;
        if (Math.cos((far ? Math.atan2(dy, dx) : s.dir) - sp.dir) < 0) dir = sp.dir + Math.PI;
      }
      byHand(); place(to, dir);
    });
    const end = () => {
      if (!on) return;
      on = false; node.classList.remove('held');
      if (!at || !s.pos) return;                                                            // 누르기만 했으면 그대로 둔다
      const sp = spot(at); s.lotAt = null;
      run([xy(s.pos), xy(sp.at)], sp);
    };
    node.addEventListener('pointerup', end); node.addEventListener('pointercancel', end);
    node.addEventListener('click', e => e.stopPropagation());
  }

  useEffect(() => {
    const s = st.current;
    plan(); drawZones(); drawMarks(); roam(s.lotAt ? WIDE : 0);                                             // 주차장에 가 있는 동안 범위를 도로 좁히면 지도가 가게로 끌려와 주차장이 화면 밖으로 밀린다
    if (s.pos && !s.moving) { s.tagKey = '-'; settle(false); }
  }, [props.zones, props.lots, props.cond, props.name, props.pin]);                                           // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {                                                                                         // 황색선을 받았을 때: 그리고, 서 있는 차의 값을 다시 본다
    const s = st.current;
    drawLines();
    if (s.pos && !s.moving) { s.tagKey = '-'; settle(false); }
  }, [props.lines]);                                                                                        // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {                                                                                         // 평면 <-> 입체. 0.7초에 일어선다
    const map = st.current.map; if (!map || !st.current.ready || props.sensor) return;
    if (props.tilt) show3d(true);
    map.easeTo({ ...(st.current.homed ? { center: focus(), zoom: fitZoom() + closer(props.tilt ? 50 : 0) } : {}), pitch: props.tilt ? 50 : 0, bearing: props.tilt ? facing() : 0, duration: reduced() ? 0 : 700 });
    if (!props.tilt) { const t = setTimeout(() => show3d(false), reduced() ? 0 : 700); return () => clearTimeout(t); }
  }, [props.tilt, props.sensor]);                                                                           // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {                                                                                         // 휴대폰을 세우면 지도가 따라 더 일어선다. 딱지를 내려치는 동안은 멈춘다
    if (!props.sensor) return;
    let target = 50, raf = 0; const z0 = fitZoom();                                                         // 기울기가 오기 전에는 그냥 입체로 둔다
    const onTilt = (e: DeviceOrientationEvent) => { if (e.beta !== null) target = leanPitch(e.beta); };
    const tick = () => {
      const map = st.current.map, gap = target - (map?.getPitch() ?? 0);                                    // 단추나 손가락으로 지도를 옮기는 동안에는 끼어들지 않는다
      if (map && st.current.ready && Math.abs(gap) > 0.3 && !map.isMoving() && performance.now() > still.until) { const cur = target - gap * 0.82; map.jumpTo({ ...(st.current.homed ? { zoom: z0 + closer(cur) } : {}), pitch: cur, bearing: facing() * Math.min(1, cur / 42) }); if (cur > 6 !== st.current.solid) show3d(cur > 6); }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener('deviceorientation', onTilt); raf = requestAnimationFrame(tick);
    return () => { window.removeEventListener('deviceorientation', onTilt); cancelAnimationFrame(raf); };
  }, [props.sensor]);                                                                                       // eslint-disable-line react-hooks/exhaustive-deps

  // 화살표 키로 차를 6m씩 옮기고, +와 -로 지도를 키우고 줄인다
  function onKey(e: React.KeyboardEvent) {
    if (props.free) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1); return; }
    if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(-1); return; }
    const d: Record<string, [number, number]> = { ArrowUp: [0, 6], ArrowDown: [0, -6], ArrowLeft: [-6, 0], ArrowRight: [6, 0] };
    const v = d[e.key], s = st.current; if (!v) return;
    e.preventDefault();
    byHand(); drive(offset(s.pos ?? props.center, v[0], v[1]));
  }
  const ctl = (name: keyof typeof ICONS) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[name] }} />;
  return (<>
    <div ref={box} className="map" tabIndex={props.free ? -1 : 0} role="application" aria-label={`${props.name} 둘레 지도. 지도를 누르면 차가 그 자리 길가로 가요. 화살표 키로 차를 옮기고 +, - 키로 지도를 키우고 줄여요.`} onKeyDown={onKey} />
    {!props.free && !props.bare && (
      <div className="map-zoom" role="group" aria-label="지도 크기">
        <button type="button" aria-label="지도 키우기" onClick={() => zoomBy(1)}>{ctl('plus')}</button>
        <button type="button" aria-label="지도 줄이기" onClick={() => zoomBy(-1)}>{ctl('minus')}</button>
        <button type="button" aria-label="가게 자리로 돌아가기" onClick={home}>{ctl('locate')}</button>
      </div>
    )}
  </>);
}
