'use client';
// 가게 둘레 150m의 지도. 금지 구역은 평면에서 빨간 자리, 세우면 금액만큼 솟는 벽이 된다(1만 원에 2.4m).
// 차를 끌면 가장 가까운 길에 붙고, 선 자리의 값을 부모에게 알린다.
// 지도는 MapLibre GL JS, 바탕은 OpenFreeMap의 벡터 타일이다. 키가 없다.
import type { GeoJSONSource, Map as MlMap, Marker, StyleSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { useEffect, useRef } from 'react';
import { ONE_MINUTE, RADIUS, amount, type Cond } from '@/lib/fines';
import { circle, fromXY, meters, nearestOnSegment, offset, toXY, type LngLat } from '@/lib/geo';
import { MAP_RADIUS, type Zone } from '@/lib/judge';
import { ICONS } from './icons';

export type MapLot = { p: LngLat; n: string; fee: number | null };
type Props = {
  center: LngLat; name: string; zones: Zone[]; lots: MapLot[]; cond: Cond;
  tilt: boolean; sensor?: boolean;
  car: LngLat | null; onCar?: (p: LngLat) => void;
  pin?: LngLat | null; pinning?: boolean; onPin?: (p: LngLat) => void;     // 문 자리 찍기
  free?: boolean; onMove?: (p: LngLat) => void;                             // 지도에서 직접 고르기: 끌어 옮기기와 확대를 켠다
  onReady?: () => void; onFail?: () => void;
};

const M_PER_10K = 2.4;                    // 솟는 높이: 1만 원에 2.4m
const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track']);   // 차가 다니는 길. 걷는 길과 철길은 뺀다
const C = { land: '#ECEEF1', road: '#FFFFFF', edge: '#D9DCE1', roof: '#FBFCFD', wall: '#D3D7DD', water: '#D8E3EE', green: '#E1EAE2', zone: '#F23F3A', lot: '#06B85C', car: '#2F6BFF', text: '#6B7078' };

function roadWidth(scale: number) {
  const w = (cls: Record<string, number>, other: number) => ['match', ['get', 'class'], ...Object.entries(cls).flat(), other] as unknown;
  return ['interpolate', ['exponential', 2], ['zoom'],
    14, w({ motorway: 2.2 * scale, trunk: 2 * scale, primary: 1.8 * scale, secondary: 1.5 * scale, tertiary: 1.2 * scale }, 0.7 * scale),
    18, w({ motorway: 36 * scale, trunk: 32 * scale, primary: 28 * scale, secondary: 24 * scale, tertiary: 19 * scale }, 11 * scale)] as never;
}
function style(): StyleSpecification {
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
      { id: 'road-edge', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: drive, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.edge, 'line-width': roadWidth(1.18) } },
      { id: 'road', type: 'line', source: 'ofm', 'source-layer': 'transportation', filter: drive, layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': C.road, 'line-width': roadWidth(1) } },
      { id: 'bldg', type: 'fill', source: 'ofm', 'source-layer': 'building', paint: { 'fill-color': C.roof, 'fill-outline-color': C.wall } },
      { id: 'bldg-3d', type: 'fill-extrusion', source: 'ofm', 'source-layer': 'building', layout: { visibility: 'none' },
        paint: { 'fill-extrusion-color': C.roof, 'fill-extrusion-height': ['coalesce', ['get', 'render_height'], 7], 'fill-extrusion-base': ['coalesce', ['get', 'render_min_height'], 0], 'fill-extrusion-opacity': 0.9, 'fill-extrusion-vertical-gradient': true } },
      { id: 'road-name', type: 'symbol', source: 'ofm', 'source-layer': 'transportation_name', layout: { 'symbol-placement': 'line', 'text-field': ['coalesce', ['get', 'name:ko'], ['get', 'name']], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'symbol-spacing': 260 },
        paint: { 'text-color': C.text, 'text-halo-color': '#FFFFFF', 'text-halo-width': 1.4 } },
    ],
  };
}

const ring = (p: LngLat, r: number) => ({ type: 'Polygon' as const, coordinates: [circle(p, r, 40)] });
function zoneData(zones: Zone[], cond: Cond) {
  return { type: 'FeatureCollection' as const, features: zones.map(z => ({ type: 'Feature' as const, geometry: ring(z.p, RADIUS[z.k]), properties: { sure: ONE_MINUTE.includes(z.k) ? 1 : 0, h: amount(z.k, cond) * M_PER_10K } })) };
}
// 차는 상자 둘을 세워 그린다. 눈에 띄도록 실제보다 2.5배 크게.
function carData(p: LngLat | null, heading: number) {
  if (!p) return { type: 'FeatureCollection' as const, features: [] };
  const box = (len: number, wid: number, shift: number) => {
    const c = Math.cos(heading), s = Math.sin(heading);
    const pts = [[-len / 2 + shift, -wid / 2], [len / 2 + shift, -wid / 2], [len / 2 + shift, wid / 2], [-len / 2 + shift, wid / 2], [-len / 2 + shift, -wid / 2]];
    return { type: 'Polygon' as const, coordinates: [pts.map(([x, y]) => offset(p, x * c - y * s, x * s + y * c))] };
  };
  return { type: 'FeatureCollection' as const, features: [
    { type: 'Feature' as const, geometry: box(11, 4.6, 0), properties: { h: 3.4, b: 0.6, c: C.car } },
    { type: 'Feature' as const, geometry: box(5.6, 4.1, -0.6), properties: { h: 6, b: 3.4, c: '#1F54D9' } },
  ] };
}
const el = (cls: string, html: string) => { const d = document.createElement('div'); d.className = cls; d.innerHTML = html; return d; };
const svg = (name: keyof typeof ICONS, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

export default function DoorMap(props: Props) {
  const box = useRef<HTMLDivElement>(null);
  const now = useRef(props); now.current = props;
  const st = useRef<{ map?: MlMap; ml?: typeof import('maplibre-gl'); car?: Marker; marks: Marker[]; roads: [number, number][][]; heading: number; ready: boolean }>({ marks: [], roads: [], heading: 0, ready: false });
  const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // 가장 가까운 길 위의 점. 주차장 점 가까이면 주차장에 붙는다.
  function snap(p: LngLat): LngLat {
    const o = now.current.center;
    for (const l of now.current.lots) if (meters(p, l.p) <= 14) return l.p;
    const q = toXY(o, p); let best: [number, number, number] | null = null, dir = 0;
    for (const line of st.current.roads) for (let i = 1; i < line.length; i++) {
      const n = nearestOnSegment(q, line[i - 1], line[i]);
      if (!best || n[2] < best[2]) { best = n; dir = Math.atan2(line[i][1] - line[i - 1][1], line[i][0] - line[i - 1][0]); }
    }
    if (!best) return p;
    st.current.heading = dir;
    return fromXY(o, best[0], best[1]);
  }
  function show3d(on: boolean) {
    const map = st.current.map; if (!map || !st.current.ready) return;
    for (const id of ['bldg-3d', 'zone-3d', 'car-3d']) map.setLayoutProperty(id, 'visibility', on ? 'visible' : 'none');
    map.setLayoutProperty('bldg', 'visibility', on ? 'none' : 'visible');
    st.current.car?.getElement().classList.toggle('sr', on && !!now.current.car);
  }
  function drawCar() {
    const { map, car } = st.current; if (!map || !st.current.ready) return;
    const p = now.current.car;
    if (p && car) car.setLngLat(p);
    (map.getSource('car') as GeoJSONSource | undefined)?.setData(carData(p, st.current.heading) as never);
  }
  function drawMarks() {
    const { map, ml } = st.current; if (!map || !ml || !st.current.ready) return;
    const { center, zones, lots, cond, name, pin, free } = now.current;
    st.current.marks.forEach(m => m.remove()); st.current.marks = [];
    (map.getSource('zones') as GeoJSONSource).setData(zoneData(zones, cond) as never);
    (map.getSource('lots') as GeoJSONSource).setData({ type: 'FeatureCollection', features: lots.map(l => ({ type: 'Feature', geometry: { type: 'Point', coordinates: l.p }, properties: {} })) } as never);
    const add = (node: HTMLElement, p: LngLat, anchor: 'bottom' | 'center' = 'bottom', off: [number, number] = [0, -6]) => { const m = new ml.Marker({ element: node, anchor, offset: off }).setLngLat(p).addTo(map); st.current.marks.push(m); return node; };
    if (free) return;
    // 말풍선은 가게에서 가까운 여섯 곳에만 붙인다. 나머지는 자리만 그린다.
    const sure = zones.filter(z => ONE_MINUTE.includes(z.k)).map(z => ({ z, d: meters(center, z.p) })).sort((a, b) => a.d - b.d).slice(0, 6);
    for (const { z } of sure) {
      const node = add(el('mk', `<i>${svg(z.k === 'hydrant' ? 'hydrant' : z.k === 'cross' ? 'cross' : 'bus')}</i>${amount(z.k, cond)}만`), z.p);
      node.addEventListener('click', () => now.current.onCar?.(z.p));
    }
    for (const l of lots.filter(l => meters(center, l.p) <= MAP_RADIUS + 60)) {
      const node = add(el('mk mk-lot', `<i>P</i>${l.fee === null ? '주차장' : l.fee === 0 ? '무료' : `${l.fee.toLocaleString()}원`}`), l.p);
      node.addEventListener('click', () => now.current.onCar?.(l.p));
    }
    add(el('mk mk-store', name.length > 14 ? name.slice(0, 13) + '…' : name), center, 'bottom', [0, -10]);
    if (pin) add(el('mk mk-pin', ''), pin, 'center', [0, 0]);
  }

  useEffect(() => {
    let dead = false; const s = st.current; const { center, free } = props;
    const timer = setTimeout(() => { if (!s.ready && !dead) now.current.onFail?.(); }, 15000);
    (async () => {
      try {
        const mod = await import('maplibre-gl');
        const ml = ((mod as unknown as { default?: typeof mod }).default ?? mod) as typeof mod;      // 묶는 방식에 따라 default 아래에 들어 있기도 하다
        if (dead || !box.current) return;
        const map = new ml.Map({ container: box.current, style: style(), center, zoom: 17, interactive: !!free, attributionControl: { compact: true }, maxPitch: 60, fadeDuration: 0, localIdeographFontFamily: "'Pretendard Variable', 'Noto Sans KR', sans-serif" });
        s.map = map; s.ml = ml;
        if (!free) map.fitBounds([offset(center, -MAP_RADIUS, -MAP_RADIUS), offset(center, MAP_RADIUS, MAP_RADIUS)], { duration: 0 });
        map.on('load', () => {
          if (dead) return;
          map.addSource('zones', { type: 'geojson', data: zoneData([], now.current.cond) as never });
          map.addSource('lots', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
          map.addSource('car', { type: 'geojson', data: carData(null, 0) as never });
          map.addLayer({ id: 'zone-fill', type: 'fill', source: 'zones', paint: { 'fill-color': C.zone, 'fill-opacity': ['case', ['==', ['get', 'sure'], 1], 0.3, 0.05] } }, 'bldg');
          map.addLayer({ id: 'zone-line', type: 'line', source: 'zones', paint: { 'line-color': C.zone, 'line-width': ['case', ['==', ['get', 'sure'], 1], 1.5, 1], 'line-opacity': ['case', ['==', ['get', 'sure'], 1], 0.8, 0.35], 'line-dasharray': [2, 2] } }, 'bldg');
          map.addLayer({ id: 'lot-pad', type: 'circle', source: 'lots', paint: { 'circle-color': C.lot, 'circle-opacity': 0.22, 'circle-radius': ['interpolate', ['exponential', 2], ['zoom'], 14, 2, 18, 30], 'circle-stroke-color': C.lot, 'circle-stroke-width': 1.5 } }, 'bldg');
          map.addLayer({ id: 'zone-3d', type: 'fill-extrusion', source: 'zones', filter: ['==', ['get', 'sure'], 1], layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': C.zone, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.62 } });
          map.addLayer({ id: 'car-3d', type: 'fill-extrusion', source: 'car', layout: { visibility: 'none' }, paint: { 'fill-extrusion-color': ['get', 'c'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': ['get', 'b'] } });
          s.ready = true; clearTimeout(timer);
          if (!free) {
            const node = el('mk mk-car', svg('car', 22)); node.setAttribute('aria-hidden', 'true');
            s.car = new ml.Marker({ element: node, anchor: 'center' }).setLngLat(now.current.car ?? center).addTo(map);
            dragCar(node, map);
          }
          drawMarks(); drawCar(); show3d(now.current.tilt);
          if (now.current.tilt) map.jumpTo({ pitch: 50, bearing: -28 });
          now.current.onReady?.();
        });
        // 타일을 다 받으면 차가 다닐 수 있는 길을 꺼내 두고, 차를 가게에서 가장 가까운 길에 세운다
        map.on('idle', () => {
          if (dead || free) return;
          const lines: [number, number][][] = [];
          for (const f of map.querySourceFeatures('ofm', { sourceLayer: 'transportation' })) {
            if (!DRIVE.has(String(f.properties?.class))) continue;
            const g = f.geometry, parts = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
            for (const part of parts) { const xy = part.map(c => toXY(center, c as LngLat)); if (xy.some(([x, y]) => Math.hypot(x, y) < 320)) lines.push(xy); }
          }
          const first = !s.roads.length && lines.length > 0;
          if (lines.length) s.roads = lines;
          if (first && !now.current.car) now.current.onCar?.(snap(center));
        });
        if (free) map.on('moveend', () => { const c = map.getCenter(); now.current.onMove?.([c.lng, c.lat]); });
        map.on('click', e => {
          const p: LngLat = [e.lngLat.lng, e.lngLat.lat];
          if (now.current.pinning) now.current.onPin?.(p);
          else if (!free) now.current.onCar?.(snap(p));
        });
        if (!free) rotateByDrag(map);
      } catch { if (!dead) now.current.onFail?.(); }
    })();
    return () => { dead = true; clearTimeout(timer); s.marks.forEach(m => m.remove()); s.marks = []; s.car?.remove(); s.car = undefined; s.map?.remove(); s.map = undefined; s.ready = false; s.roads = []; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.center[0], props.center[1], props.free]);

  // 차 끌기: 손가락 자리에서 가장 가까운 길 위로 옮긴다
  function dragCar(node: HTMLElement, map: MlMap) {
    let on = false;
    node.addEventListener('pointerdown', e => { on = true; node.setPointerCapture(e.pointerId); e.stopPropagation(); e.preventDefault(); });
    node.addEventListener('pointermove', e => {
      if (!on) return;
      const r = map.getContainer().getBoundingClientRect(), ll = map.unproject([e.clientX - r.left, e.clientY - r.top]);
      now.current.onCar?.(snap([ll.lng, ll.lat]));
    });
    const end = () => { on = false; };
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

  useEffect(() => { drawMarks(); }, [props.zones, props.lots, props.cond, props.name, props.pin]);        // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { drawCar(); }, [props.car]);                                                             // eslint-disable-line react-hooks/exhaustive-deps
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

  // 화살표 키로 차를 3m씩 옮긴다
  function onKey(e: React.KeyboardEvent) {
    const d: Record<string, [number, number]> = { ArrowUp: [0, 3], ArrowDown: [0, -3], ArrowLeft: [-3, 0], ArrowRight: [3, 0] };
    const v = d[e.key]; if (!v || props.free) return;
    e.preventDefault();
    props.onCar?.(snap(offset(props.car ?? props.center, v[0], v[1])));
  }
  return <div ref={box} className="map" tabIndex={props.free ? -1 : 0} role="application" aria-label={`${props.name} 둘레 지도. 화살표 키로 차를 옮길 수 있어요.`} onKeyDown={onKey} />;
}
