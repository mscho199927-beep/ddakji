'use client';
// 가게 둘레의 지도. 금지 구역은 길을 따라가는 빨간 띠로 그리고, 세우면 금액만큼 솟는다(1만 원에 2.4m).
// 차는 누른 곳까지 길을 따라 달리고, 끌면 길에 붙어 따라온다. 띠 위에 서면 차 위에 딱지가 붙는다.
// 지도는 MapLibre GL JS, 바탕은 OpenFreeMap의 벡터 타일이다. 키가 없다.
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { ONE_MINUTE, RADIUS, ZONE_NAME, amount, type Cond, type ZoneKind } from '@/lib/fines';
import { circle, fromXY, meters, offset, toXY, type LngLat } from '@/lib/geo';
import type { Zone } from '@/lib/judge';
import { ROAD_WIDTH, along, bandFor, buildGraph, link, nearestOnRoads, onBand, pathLength, route, smooth, type Band, type Graph, type Road, type XY } from '@/lib/roads';
import { ICONS } from './icons';

export type MapLot = { p: LngLat; n: string; fee: number | null };
export type CarInfo = { at: LngLat; zone: ZoneKind | null; lot: MapLot | null };
export type MapApi = { driveTo: (p: LngLat) => void };
type Props = {
  center: LngLat; name: string; zones: Zone[]; lots: MapLot[]; cond: Cond;
  tilt: boolean; sensor?: boolean;
  onCar?: (info: CarInfo) => void;                                          // 사람이 차를 옮겨 세운 자리. 처음 세워 둔 자리는 알리지 않는다
  api?: (a: MapApi | null) => void;                                         // 바깥에서 차를 보낼 때 쓴다(주차장으로 보내기)
  pin?: LngLat | null; pinning?: boolean; onPin?: (p: LngLat) => void;     // 문 자리 찍기
  free?: boolean; onMove?: (p: LngLat) => void;                             // 지도에서 직접 고르기: 끌어 옮기기와 확대를 켠다
  onReady?: () => void; onFail?: () => void;
};

const M_PER_10K = 2.4;                    // 솟는 높이: 1만 원에 2.4m
const VIEW = 110;                         // 처음 보이는 범위: 가게에서 사방 110m
const REACH = 330;                        // 차가 다닐 길을 꺼내 두는 범위
const BAND_REACH: Record<string, number> = { bus: 45, cross: 30, hydrant: 30 };   // 구역의 점에서 이만큼 안에 있는 길에 띠를 그린다. 정류소 자료는 길에서 꽤 떨어진 점이 많다
const LABEL_W = 36, LABEL_H = 18;         // 말풍선 하나가 차지하는 크기(m). 지도 폭 375px에 220m가 들어갈 때의 값
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track']);   // 차가 다니는 길. 걷는 길과 철길은 뺀다
const C = { land: '#ECEEF1', road: '#FFFFFF', edge: '#D9DCE1', roof: '#FBFCFD', wall: '#D3D7DD', water: '#D8E3EE', green: '#E1EAE2', zone: '#F23F3A', lot: '#06B85C', car: '#2F6BFF', text: '#6B7078' };
const TICKET = 'M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z';
// 위에서 본 차. 머리가 위(북쪽)를 본다.
const CAR = '<svg width="28" height="52" viewBox="0 0 28 52" aria-hidden="true">'
  + '<rect x="0.4" y="15.5" width="3.4" height="2.6" rx="1.2" fill="#1B49C9"/><rect x="24.2" y="15.5" width="3.4" height="2.6" rx="1.2" fill="#1B49C9"/>'
  + '<rect x="2.5" y="1.2" width="23" height="49.6" rx="8.5" fill="#2F6BFF" stroke="#1B49C9" stroke-width="1.2"/>'
  + '<path d="M6 16.2Q14 12.4 22 16.2L20.4 22.6Q14 21 7.6 22.6Z" fill="#101D40"/>'
  + '<path d="M7.6 37.4Q14 38.8 20.4 37.4L21.8 42.4Q14 44.8 6.2 42.4Z" fill="#101D40"/>'
  + '<rect x="7.4" y="22.4" width="13.2" height="15.2" rx="3" fill="#5B8DFF"/>'
  + '<rect x="5.4" y="2.6" width="5.4" height="2.2" rx="1.1" fill="#EAF1FF"/><rect x="17.2" y="2.6" width="5.4" height="2.2" rx="1.1" fill="#EAF1FF"/>'
  + '<rect x="5.4" y="47.2" width="5.4" height="2" rx="1" fill="#FF6B66"/><rect x="17.2" y="47.2" width="5.4" height="2" rx="1" fill="#FF6B66"/>'
  + '</svg>';

// 길은 실제 폭대로 그린다. 그래야 띠가 길에 꼭 맞는다.
function style(lat: number): StyleSpecification {
  const ppm = (z: number) => 2 ** z / (78271.517 * Math.cos((lat * Math.PI) / 180));          // 그 확대에서 1m가 몇 px인가
  const at = (z: number, plus: number) => ['match', ['get', 'class'], ...Object.entries(ROAD_WIDTH).flatMap(([k, m]) => [k, m * ppm(z) + plus]), 7.5 * ppm(z) + plus];
  const width = (plus: number) => ['interpolate', ['exponential', 2], ['zoom'], 13, at(13, plus), 19, at(19, plus)] as never;
  const drive = ['in', ['get', 'class'], ['literal', [...DRIVE]]] as never;
  return {
    version: 8,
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
        paint: { 'fill-extrusion-color': C.roof, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 7], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.9, 'fill-extrusion-vertical-gradient': true } },
      { id: 'road-name', type: 'symbol', source: 'ofm', 'source-layer': 'transportation_name', layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:ko'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'symbol-spacing': 260 },
        paint: { 'text-color': C.text, 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.4 } },
    ],
  };
}

const FC = (features: unknown[]) => ({ type: 'FeatureCollection' as const, features });
const poly = (ring: LngLat[], properties: Record<string, unknown>) => ({ type: 'Feature' as const, geometry: { type: 'Polygon' as const, coordinates: [ring] }, properties });
// 세운 차. 바퀴, 몸통, 유리, 지붕을 높이를 달리해 쌓는다. 지도에서 바로 보이도록 실제보다 훨씬 크게 그린다(길이 20m).
function carSolid(p: LngLat | null, dir: number) {
  if (!p) return FC([]);
  const c = Math.cos(dir), s = Math.sin(dir);
  const K = 1.8;
  const put = (pts: XY[]) => pts.map(([x, y]) => offset(p, (x * c - y * s) * K, (x * s + y * c) * K));
  const round = (cx: number, len: number, wid: number, r: number) => {                    // 모서리가 둥근 네모. x가 앞쪽
    const hx = len / 2 - r, hy = wid / 2 - r, pts: XY[] = [];
    for (const [x, y, a0] of [[hx, hy, 0], [-hx, hy, 90], [-hx, -hy, 180], [hx, -hy, 270]]) for (let i = 0; i <= 4; i++) { const a = ((a0 + i * 22.5) * Math.PI) / 180; pts.push([cx + x + Math.cos(a) * r, y + Math.sin(a) * r]); }
    pts.push(pts[0]);
    return pts;
  };
  const box = (cx: number, cy: number, len: number, wid: number): XY[] => [[cx - len / 2, cy - wid / 2], [cx + len / 2, cy - wid / 2], [cx + len / 2, cy + wid / 2], [cx - len / 2, cy + wid / 2], [cx - len / 2, cy - wid / 2]];
  const part = (pts: XY[], b: number, h: number, col: string) => poly(put(pts), { b: b * K, h: h * K, c: col });
  return FC([
    part(box(3.4, 2.2, 2.4, 0.9), 0, 1.9, '#17181C'), part(box(3.4, -2.2, 2.4, 0.9), 0, 1.9, '#17181C'),
    part(box(-3.4, 2.2, 2.4, 0.9), 0, 1.9, '#17181C'), part(box(-3.4, -2.2, 2.4, 0.9), 0, 1.9, '#17181C'),
    part(round(0, 11.2, 4.6, 1.5), 0.7, 2.6, C.car),
    part(round(-0.6, 6.2, 4.0, 1.3), 2.6, 4.0, '#14234A'),
    part(round(-0.7, 4.8, 3.5, 1.1), 4.0, 4.25, '#5B8DFF'),
  ]);
}
const el = (cls: string, html: string) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
const svg = (name: keyof typeof ICONS, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;
const turn = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;                      // 각도 차이를 -180~180으로

type State = {
  map?: MlMap; ml?: typeof import('maplibre-gl'); ready: boolean; marks: Marker[];
  car?: Marker; tag?: Marker; body?: HTMLElement; tagKey: string;
  roads: Road[]; graph: Graph | null; sig: string; locked: boolean; bands: (Band | null)[];
  pos: LngLat | null; dir: number; rot: number; touched: boolean; anim: number; far: boolean; tell?: ReturnType<typeof setTimeout>;
};

export default function DoorMap(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef(props); now.current = props;
  const st = useRef<State>({ ready: false, marks: [], tagKey: '', roads: [], graph: null, sig: '', locked: false, bands: [], pos: null, dir: 0, rot: 0, touched: false, anim: 0, far: false });
  const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const xy = (p: LngLat) => toXY(now.current.center, p);
  const ll = (q: XY) => fromXY(now.current.center, q[0], q[1]);

  // 그 자리에 세우면 무엇인가: 1분 단속 띠, 주차장, 어린이 보호구역일 수 있는 곳, 아무것도 아님
  function hit(p: LngLat): { zone: ZoneKind | null; lot: MapLot | null } {
    const { zones, lots, cond } = now.current, q = xy(p);
    let best: ZoneKind | null = null;
    zones.forEach((z, i) => {
      if (!ONE_MINUTE.includes(z.k)) return;
      const b = st.current.bands[i];
      if ((b ? onBand(b, q) : meters(p, z.p) <= RADIUS[z.k]) && (!best || amount(z.k, cond) > amount(best, cond))) best = z.k;
    });
    if (best) return { zone: best, lot: null };
    const lot = lots.find(l => meters(p, l.p) <= 14) ?? null;
    if (lot) return { zone: null, lot };
    return { zone: zones.some(z => z.k === 'school' && meters(p, z.p) <= RADIUS.school) ? 'school' : null, lot: null };
  }
  // 차 위의 딱지
  function showTag(h: { zone: ZoneKind | null; lot: MapLot | null }) {
    const s = st.current, node = s.tag?.getElement(); if (!node) return;
    const a = h.zone ? amount(h.zone, now.current.cond) : 0;
    const key = h.zone ? `${h.zone}${a}` : h.lot ? `lot${h.lot.n}` : '';
    if (key === s.tagKey) return;
    s.tagKey = key;
    node.innerHTML = h.zone === 'school' ? `<div class="tag tag-ask"><svg viewBox="0 0 56 42"><path d="${TICKET}" vector-effect="non-scaling-stroke"/></svg><small>보호구역일 수 있음</small><b>${a}만 원</b></div>`
      : h.zone ? `<div class="tag"><svg viewBox="0 0 56 42"><path d="${TICKET}" vector-effect="non-scaling-stroke"/></svg><small>${ZONE_NAME[h.zone]}</small><b>${a}만 원</b></div>`
      : h.lot ? `<div class="tag tag-lot"><i>P</i><span><small>주차장</small><b>${h.lot.fee === null ? '요금 확인' : h.lot.fee === 0 ? '무료' : `2시간 ${h.lot.fee.toLocaleString()}원`}</b></span></div>` : '';
  }
  // 가장 가까운 길 위의 점. 주차장 점 가까이면 주차장에 붙는다.
  function snapTo(p: LngLat): { at: LngLat; dir: number | null } {
    for (const l of now.current.lots) if (meters(p, l.p) <= 14) return { at: l.p, dir: null };
    const s = st.current, n = nearestOnRoads(s.roads, xy(p));
    if (!n) return { at: p, dir: null };
    const a = s.roads[n.road].pts[n.seg - 1], b = s.roads[n.road].pts[n.seg];
    return { at: ll(n.p), dir: Math.atan2(b[1] - a[1], b[0] - a[0]) };
  }
  // 평면의 차 그림을 머리 방향으로 돌린다. 지도가 돌아가 있으면 그만큼 뺀다.
  function spin() {
    const s = st.current; if (!s.body || !s.map) return;
    s.rot += turn(90 - (s.dir * 180) / Math.PI - s.map.getBearing() - s.rot);
    s.body.style.transform = `rotate(${s.rot.toFixed(1)}deg)`;
  }
  // 차를 그 자리에 놓는다. dir은 차 머리의 방향(라디안, 동쪽이 0).
  function place(p: LngLat, dir?: number) {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    s.pos = p; if (dir !== undefined) s.dir = dir;
    s.car?.setLngLat(p); s.tag?.setLngLat(p);
    spin();
    (map.getSource('car') as GeoJSONSource | undefined)?.setData(carSolid(p, s.dir) as never);
    (map.getSource('pad') as GeoJSONSource | undefined)?.setData(FC([poly(circle(p, 17, 36), {})]) as never);
    const h = hit(p);
    showTag(h);
    (map.getSource('walk') as GeoJSONSource | undefined)?.setData((h.lot ? FC([{ type: 'Feature', geometry: { type: 'LineString', coordinates: [h.lot.p, now.current.center] }, properties: {} }]) : FC([])) as never);
  }
  function tell(delay = 220) {
    const s = st.current; clearTimeout(s.tell);
    s.tell = setTimeout(() => { if (s.pos && s.touched) { const h = hit(s.pos); now.current.onCar?.({ at: s.pos, ...h }); } }, delay);
  }
  // 차가 화면 밖(먼 주차장)으로 가면 가게와 차가 함께 보이게 물러나고, 돌아오면 처음 범위로 돌아온다
  function frame(to: LngLat) {
    const s = st.current, map = s.map; if (!map) return;
    const { center } = now.current, [x, y] = xy(to), far = Math.abs(x) > VIEW * 0.9 || Math.abs(y) > VIEW * 0.9;
    if (!far && !s.far) return;
    s.far = far; s.locked = false;
    const r = far ? Math.max(Math.abs(x), Math.abs(y)) + 40 : VIEW;
    const cam = map.cameraForBounds([offset(center, -r, -r), offset(center, r, r)], { bearing: map.getBearing() });
    if (cam?.zoom !== undefined) map.easeTo({ center, zoom: cam.zoom, duration: reduced() ? 0 : 500 });
  }
  // 그 자리까지 길을 따라 달린다
  function drive(target: LngLat) {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    cancelAnimationFrame(s.anim);
    const from = s.pos ?? now.current.center, end = snapTo(target), a = xy(from), b = xy(end.at);
    frame(end.at);
    let pts: XY[] = [a, b];
    const na = nearestOnRoads(s.roads, a), nb = nearestOnRoads(s.roads, b);
    if (s.graph && na && nb) {
      const mid = route(s.graph, na, nb);
      if (mid && pathLength(mid) < Math.hypot(a[0] - b[0], a[1] - b[1]) * 4 + 150) pts = [a, ...mid, b];     // 너무 멀리 돌아가는 길이면 곧장 간다
    }
    pts = smooth(pts);
    const L = pathLength(pts);
    if (reduced() || L < 0.8) { place(end.at, end.dir ?? s.dir); tell(0); return; }
    (map.getSource('nav') as GeoJSONSource | undefined)?.setData(FC([
      { type: 'Feature', geometry: { type: 'LineString', coordinates: pts.map(ll) }, properties: {} },
      { type: 'Feature', geometry: { type: 'Point', coordinates: end.at }, properties: {} },
    ]) as never);
    const dur = Math.max(450, Math.min(2400, 320 + L * 11)), t0 = performance.now();
    let head = s.dir;
    const step = (t: number) => {
      const u = Math.min(1, (t - t0) / dur), e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2;
      const at = along(pts, L * e), want = (at.dir * 180) / Math.PI, have = (head * 180) / Math.PI;
      head = ((have + Math.max(-14, Math.min(14, turn(want - have) * 0.35))) * Math.PI) / 180;       // 머리를 조금씩 돌린다
      if (u < 1) { place(ll(at.p), head); s.anim = requestAnimationFrame(step); return; }
      place(end.at, end.dir === null ? head : Math.abs(turn(((end.dir - head) * 180) / Math.PI)) > 90 ? end.dir + Math.PI : end.dir);
      (map.getSource('nav') as GeoJSONSource | undefined)?.setData(FC([]) as never);
      tell(0);
    };
    s.anim = requestAnimationFrame(step);
  }
  function show3d(on: boolean) {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    for (const id of ['bldg-3d', 'zone-3d', 'car-3d', 'car-pad']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    map.setLayoutProperty('bldg', 'visibility', on ? 'none' : 'visible');
    s.car?.getElement().classList.toggle('solid', on);
    s.tag?.setOffset([0, on ? -46 : -30]);
  }
  // 금지 구역을 띠로 바꾼다. 가까운 길이 없으면 원으로 둔다.
  function makeBands() {
    const s = st.current, { zones } = now.current;
    s.bands = zones.map(z => (ONE_MINUTE.includes(z.k) && s.roads.length ? bandFor(s.roads, xy(z.p), RADIUS[z.k], z.k === 'cross', BAND_REACH[z.k]) : null));
  }
  function drawZones() {
    const s = st.current, map = s.map; if (!map || !s.ready) return;
    const { zones, lots, cond } = now.current;
    const sure: unknown[] = [], school: unknown[] = [];
    zones.forEach((z, i) => {
      if (!ONE_MINUTE.includes(z.k)) { school.push(poly(circle(z.p, RADIUS[z.k], 48), {})); return; }
      const b = s.bands[i];
      sure.push(poly(b ? b.poly.map(ll) : circle(z.p, RADIUS[z.k], 32), { h: amount(z.k, cond) * M_PER_10K }));
    });
    (map.getSource('zones') as GeoJSONSource).setData(FC(sure) as never);
    (map.getSource('school') as GeoJSONSource).setData(FC(school) as never);
    (map.getSource('lots') as GeoJSONSource).setData(FC(lots.map(l => ({ type: 'Feature', geometry: { type: 'Point', coordinates: l.p }, properties: {} }))) as never);
  }
  function drawMarks() {
    const s = st.current, { map, ml } = s; if (!map || !ml || !s.ready) return;
    const { center, zones, lots, cond, name, pin, free } = now.current;
    s.marks.forEach(m => m.remove()); s.marks = [];
    const add = (node: HTMLElement, p: LngLat, anchor: 'bottom' | 'center' = 'bottom', off: [number, number] = [0, -6]) => { const m = new ml.Marker({ element: node, anchor, offset: off }).setLngLat(p).addTo(map); s.marks.push(m); return node; };
    if (free) return;
    // 말풍선은 가게에서 가까운 것부터 여섯 곳까지 붙인다. 서로 겹치면 금액이 큰 쪽만 남기고, 나머지는 자리만 그린다.
    const picks: { x: number; y: number; a: number; make: () => void }[] = [];
    const offer = (p: LngLat, a: number, make: () => void) => {
      const [x, y] = toXY(center, p), i = picks.findIndex(k => Math.abs(k.x - x) < LABEL_W && Math.abs(k.y - y) < LABEL_H);
      if (i < 0) { picks.push({ x, y, a, make }); return true; }
      if (a > picks[i].a) picks[i] = { x, y, a, make };
      return false;
    };
    const go = (p: LngLat) => () => { s.touched = true; drive(p); };
    const zoneMark = (z: Zone, at: LngLat) => () => {
      const node = add(el('mk', `<i>${svg(z.k === 'hydrant' ? 'hydrant' : z.k === 'cross' ? 'cross' : 'bus')}</i>${amount(z.k, cond)}만`), at);
      node.setAttribute('role', 'button'); node.setAttribute('aria-label', `${ZONE_NAME[z.k]}, 예상 과태료 ${amount(z.k, cond)}만 원. 누르면 차가 여기로 가요`);
      node.addEventListener('click', e => { e.stopPropagation(); go(at)(); });
    };
    const lotMark = (l: MapLot) => () => {
      const node = add(el('mk mk-lot', `<i>P</i>${l.fee === null ? '주차장' : l.fee === 0 ? '무료' : `${l.fee.toLocaleString()}원`}`), l.p);
      node.setAttribute('role', 'button'); node.setAttribute('aria-label', `주차장. 누르면 차가 여기로 가요`);
      node.addEventListener('click', e => { e.stopPropagation(); go(l.p)(); });
    };
    const nearLots = lots.map(l => ({ l, d: meters(center, l.p) })).filter(o => o.d <= VIEW + 40).sort((a, b) => a.d - b.d);
    if (nearLots[0]) offer(nearLots[0].l.p, 99, lotMark(nearLots[0].l));          // 가장 가까운 주차장은 언제나 보인다
    let shown = 0;
    const sure = zones.map((z, i) => ({ z, at: s.bands[i] ? ll(s.bands[i]!.mid) : z.p })).filter(o => ONE_MINUTE.includes(o.z.k)).map(o => ({ ...o, d: meters(center, o.at) })).filter(o => o.d <= VIEW + 30).sort((a, b) => a.d - b.d);
    for (const o of sure) {
      if (shown >= 6) break;
      if (offer(o.at, amount(o.z.k, cond), zoneMark(o.z, o.at))) shown++;
    }
    for (const { l } of nearLots.slice(1)) offer(l.p, 0, lotMark(l));
    for (const k of picks) k.make();
    const kid = zones.filter(z => z.k === 'school').map(z => ({ z, d: meters(center, z.p) })).sort((a, b) => a.d - b.d)[0];
    if (kid && kid.d <= VIEW) add(el('mk mk-note', `${svg('school', 13)}어린이 보호구역일 수 있는 곳`), kid.z.p, 'center', [0, 0]);
    add(el('mk mk-store', name.length > 14 ? name.slice(0, 13) + '…' : name), center, 'bottom', [0, -10]);
    if (pin) add(el('mk mk-pin', ''), pin, 'center', [0, 0]);
  }

  useEffect(() => {
    let dead = false; const s = st.current; const { center, free } = props;
    const timer = setTimeout(() => { if (!s.ready && !dead) now.current.onFail?.(); }, 15000);
    const demo = typeof location !== 'undefined' && new URLSearchParams(location.search).get('demo') === 'roads';   // 지도 타일 없이 길 위의 움직임을 볼 때 쓴다
    (async () => {
      try {
        const mod = await import('maplibre-gl');
        const ml = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;      // 묶는 방식에 따라 default 아래에 들어 있기도 하다
        if (dead || !box.current) return;
        const map = new ml.Map({ container: box.current, style: style(center[1]), center, zoom: 17, interactive: !!free, attributionControl: { compact: true }, maxPitch: 60, fadeDuration: 0, canvasContextAttributes: { antialias: true }, localIdeographFontFamily: "'Pretendard Variable', 'Noto Sans KR', sans-serif" });
        s.map = map; s.ml = ml;
        const credit = box.current.querySelector('.maplibregl-ctrl-attrib');                              // 지도 출처 표시는 접어 둔다. 단추를 누르면 펴진다
        credit?.classList.remove('maplibregl-compact-show'); credit?.removeAttribute('open');
        if (!free) map.fitBounds([offset(center, -VIEW, -VIEW), offset(center, VIEW, VIEW)], { duration: 0 });
        const useRoads = (raw: Road[]) => {
          const sig = `${raw.length}:${raw.reduce((n, r) => n + r.pts.length, 0)}`;
          if (!raw.length || sig === s.sig) return;
          const first = !s.roads.length;
          s.sig = sig; s.roads = link(raw); s.graph = buildGraph(s.roads);
          makeBands(); drawZones(); drawMarks();
          if (first && !s.touched) { const n = snapTo(center); place(n.at, n.dir ?? 0); }             // 가게에서 가장 가까운 길에 세워 둔다. 읽는 값은 가게의 것 그대로다
          else if (s.pos) place(s.pos);
        };
        map.on('load', () => {
          if (dead) return;
          const none = FC([]) as never;
          for (const id of ['zones', 'school', 'lots', 'car', 'pad', 'nav', 'walk']) map.addSource(id, { type: 'geojson', data: none });
          map.addLayer({ id: 'school-line', type: 'line', source: 'school', paint: { 'line-color': C.zone, 'line-opacity': 0.5, 'line-width': 1.2, 'line-dasharray': [2, 3] } }, 'bldg');
          map.addLayer({ id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': C.zone, 'fill-opacity': 0.62 } }, 'bldg');
          map.addLayer({ id: 'zone-line', type: 'line', source: 'zones', paint: { 'line-color': '#D92D20', 'line-width': 1.2 } }, 'bldg');
          map.addLayer({ id: 'lot-pad', type: 'circle', source: 'lots', paint: { 'circle-color': C.lot, 'circle-opacity': 0.22, 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 14, 2, 18, 30], 'circle-stroke-color': C.lot, 'circle-stroke-width': 1.5 } }, 'bldg');
          map.addLayer({ id: 'walk-line', type: 'line', source: 'walk', layout: { 'line-cap': 'round' }, paint: { 'line-color': C.lot, 'line-width': 3.2, 'line-dasharray': [0.1, 2.2] } }, 'bldg');
          map.addLayer({ id: 'nav-line', type: 'line', source: 'nav', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.car, 'line-opacity': 0.55, 'line-width': 4 } }, 'bldg');
          map.addLayer({ id: 'nav-end', type: 'circle', source: 'nav', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': '#FFFFFF', 'circle-radius': 6, 'circle-stroke-color': C.car, 'circle-stroke-width': 2.5 } }, 'bldg');
          map.addLayer({ id: 'zone-3d', type: 'fill-extrusion', source: 'zones', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': C.zone, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.7 } });
          map.addLayer({ id: 'car-pad', type: 'fill', source: 'pad', layout: { visibility: 'none' }, paint: { 'fill-color': C.car, 'fill-opacity': 0.16, 'fill-outline-color': C.car } }, 'bldg');
          map.addLayer({ id: 'car-3d', type: 'fill-extrusion', source: 'car', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'] } });
          if (demo) {
            const g = [-140, -70, 0, 70, 140], lines: Road[] = [...g.map(v => ({ pts: [[-170, v], [170, v]] as XY[], cls: v === 0 ? 'secondary' : 'minor' })), ...g.map(v => ({ pts: [[v + 22, -170], [v + 22, 170]] as XY[], cls: 'minor' }))];
            map.addSource('demo', { type: 'geojson', data: FC(lines.map(r => ({ type: 'Feature', geometry: { type: 'LineString', coordinates: r.pts.map(q => fromXY(center, q[0], q[1])) }, properties: { class: r.cls } }))) as never });
            map.addLayer({ id: 'demo-road', type: 'line', source: 'demo', layout: { 'line-cap': 'round' }, paint: { 'line-color': C.road, 'line-width': ['match', ['get', 'class'], 'secondary', 22, 11] } }, 'school-line');
            s.locked = true; setTimeout(() => { if (!dead) useRoads(lines); }, 0);
          }
          s.ready = true; clearTimeout(timer);
          if (!free) {
            const node = el('car', `<span class="car-ring"></span><span class="car-body">${CAR}</span>`); node.setAttribute('aria-hidden', 'true');
            s.body = node.querySelector('.car-body') as HTMLElement;
            s.car = new ml.Marker({ element: node, anchor: 'center' }).setLngLat(center).addTo(map);
            s.tag = new ml.Marker({ element: el('tagbox', ''), anchor: 'bottom', offset: [0, -30] }).setLngLat(center).addTo(map);
            dragCar(node, map);
            now.current.api?.({ driveTo: p => { s.touched = true; drive(p); } });
          }
          makeBands(); drawZones(); drawMarks(); show3d(now.current.tilt);
          if (!free) place(s.pos ?? center, s.dir);
          if (now.current.tilt) map.jumpTo({ pitch: 50, bearing: -28 });
          now.current.onReady?.();
        });
        // 타일을 다 받으면 차가 다닐 수 있는 길을 꺼내 둔다
        map.on('idle', () => {
          if (dead || free || s.locked || !s.ready) return;
          const raw: Road[] = [];
          for (const f of map.querySourceFeatures('ofm', { sourceLayer: 'transportation' })) {
            const cls = String(f.properties?.class);
            if (!DRIVE.has(cls)) continue;
            const g = f.geometry, parts = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
            for (const part of parts) { const pts = part.map(c => toXY(center, c as LngLat)); if (pts.some(([x, y]) => Math.abs(x) < REACH && Math.abs(y) < REACH)) raw.push({ pts, cls, lift: f.properties?.brunnel === 'bridge' || f.properties?.brunnel === 'tunnel' }); }
          }
          if (map.areTilesLoaded()) s.locked = true;
          useRoads(raw);
        });
        map.on('rotate', spin);
        if (free) map.on('moveend', () => { const c = map.getCenter(); now.current.onMove?.([c.lng, c.lat]); });
        map.on('click', e => {
          const p: LngLat = [e.lngLat.lng, e.lngLat.lat];
          if (now.current.pinning) now.current.onPin?.(p);
          else if (!free) { s.touched = true; drive(p); }
        });
        if (!free) rotateByDrag(map);
      } catch { if (!dead) now.current.onFail?.(); }
    })();
    return () => {
      dead = true; clearTimeout(timer); clearTimeout(s.tell); cancelAnimationFrame(s.anim); now.current.api?.(null);
      s.marks.forEach(m => m.remove()); s.marks = []; s.car?.remove(); s.tag?.remove(); s.car = s.tag = s.body = undefined; s.map?.remove(); s.map = undefined;
      Object.assign(s, { ready: false, roads: [], graph: null, sig: '', locked: false, bands: [], pos: null, dir: 0, rot: 0, touched: false, far: false, tagKey: '' });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.center[0], props.center[1], props.free]);

  // 차 끌기: 손가락 자리에서 가장 가까운 길 위로 따라온다
  function dragCar(node: HTMLElement, map: MlMap) {
    const s = st.current; let on = false;
    node.addEventListener('pointerdown', e => { on = true; cancelAnimationFrame(s.anim); (map.getSource('nav') as GeoJSONSource | undefined)?.setData(FC([]) as never); node.setPointerCapture(e.pointerId); node.classList.add('held'); e.stopPropagation(); e.preventDefault(); });
    node.addEventListener('pointermove', e => {
      if (!on) return;
      const r = map.getContainer().getBoundingClientRect(), p = map.unproject([e.clientX - r.left, e.clientY - r.top]), n = snapTo([p.lng, p.lat]);
      let dir = n.dir ?? s.dir;
      if (n.dir !== null && s.pos) {                                                        // 끄는 쪽으로 머리를 둔다
        const [dx, dy] = toXY(s.pos, n.at);
        if (Math.hypot(dx, dy) > 0.4 && Math.cos(Math.atan2(dy, dx) - n.dir) < 0) dir = n.dir + Math.PI;
        else if (Math.hypot(dx, dy) <= 0.4 && Math.cos(s.dir - n.dir) < 0) dir = n.dir + Math.PI;
      }
      s.touched = true; place(n.at, dir); tell();
    });
    const end = () => { if (on) { on = false; node.classList.remove('held'); tell(0); } };
    node.addEventListener('pointerup', end); node.addEventListener('pointercancel', end);
    node.addEventListener('click', e => e.stopPropagation());
  }
  // 지도를 가로로 끌면 돌아간다. 세로로 끌면 페이지가 내려간다(touch-action: pan-y).
  function rotateByDrag(map: MlMap) {
    const c = map.getCanvasContainer(); let x0 = 0, b0 = 0, on = false, moved = false;
    c.addEventListener('pointerdown', e => { on = true; moved = false; x0 = e.clientX; b0 = map.getBearing(); });
    c.addEventListener('pointermove', e => { if (!on) return; const dx = e.clientX - x0; if (Math.abs(dx) > 8) { moved = true; map.setBearing(b0 + dx * 0.4); } });
    const end = () => { on = false; };
    c.addEventListener('pointerup', end); c.addEventListener('pointercancel', end); c.addEventListener('pointerleave', end);
    c.addEventListener('click', e => { if (moved) { e.stopPropagation(); moved = false; } }, true);
  }

  useEffect(() => { makeBands(); drawZones(); drawMarks(); if (st.current.pos) { st.current.tagKey = ''; place(st.current.pos); } }, [props.zones, props.lots, props.cond, props.name, props.pin]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {                                                                                         // 평면 <-> 입체. 0.7초에 일어선다
    const map = st.current.map; if (!map || !st.current.ready || props.sensor) return;
    if (props.tilt) show3d(true);
    map.easeTo({ pitch: props.tilt ? 50 : 0, bearing: props.tilt ? -28 : 0, duration: reduced() ? 0 : 700 });
    if (!props.tilt) { const t = setTimeout(() => show3d(false), reduced() ? 0 : 700); return () => clearTimeout(t); }
  }, [props.tilt, props.sensor]);                                                                           // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {                                                                                         // 세워 보기: 휴대폰을 세우면 지도가 따라 일어선다
    if (!props.sensor) return;
    let target = 0, cur = st.current.map?.getPitch() ?? 0, raf = 0;
    const onTilt = (e: DeviceOrientationEvent) => { if (e.beta !== null) target = Math.max(0, Math.min(1, (e.beta - 20) / 50)) * 55; };   // 앞뒤 기울기 20도면 0도, 70도면 55도
    const tick = () => {
      const map = st.current.map;
      if (map && st.current.ready) { cur += (target - cur) * 0.18; map.jumpTo({ pitch: cur, bearing: -28 * (cur / 55) }); show3d(cur > 6); }
      raf = requestAnimationFrame(tick);
    };
    window.addEventListener('deviceorientation', onTilt); raf = requestAnimationFrame(tick);
    return () => { window.removeEventListener('deviceorientation', onTilt); cancelAnimationFrame(raf); };
  }, [props.sensor]);                                                                                       // eslint-disable-line react-hooks/exhaustive-deps

  // 화살표 키로 차를 6m씩 옮긴다
  function onKey(e: React.KeyboardEvent) {
    const d: Record<string, [number, number]> = { ArrowUp: [0, 6], ArrowDown: [0, -6], ArrowLeft: [-6, 0], ArrowRight: [6, 0] };
    const v = d[e.key], s = st.current; if (!v || props.free) return;
    e.preventDefault();
    s.touched = true; drive(offset(s.pos ?? props.center, v[0], v[1]));
  }
  return <div ref={box} className="map" tabIndex={props.free ? -1 : 0} role="application" aria-label={`${props.name} 둘레 지도. 지도를 누르면 차가 그 자리로 가고, 화살표 키로도 옮길 수 있어요.`} onKeyDown={onKey} />;
}
