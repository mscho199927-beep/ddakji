'use client';
// 가게 둘레의 자료를 모으는 훅. 빌드 때 넣어 둔 것이 있으면 그것을 쓰고, 자리가 바뀌었거나 없으면 묶음 파일에서 받는다.
// 가게 화면과 첫 화면의 딱지가 함께 쓴다.
import { useEffect, useMemo, useState } from 'react';
import type { StoreData } from '@/components/StoreView';
import { nearCurb, type CurbKind, type CurbLine } from './curb';
import { ZONE_NAME, type Cond, type ZoneKind } from './fines';
import { meters, type LngLat } from './geo';
import { LOT_RADIUS, MAP_RADIUS, doorOf, hitsAt, lotsNear, type Lot, type Zone } from './judge';
import { gridAround, linesAround } from './pack';
import type { Cover, Pos } from './types';
import { verdict } from './verdict';

export const KIND_ORDER: ZoneKind[] = ['bus', 'cross', 'hydrant', 'school'];
type NearLot = Lot & { d: number };
const NO_LINES: CurbLine[] = [];
const same = (a: LngLat | undefined, b: LngLat | null) => !!a && !!b && a[0] === b[0] && a[1] === b[1];

export function useAround(data: StoreData, pin: LngLat | null, cond: Cond, far = true) {
  const [grid, setGrid] = useState<{ at: LngLat; zones: Zone[]; lots: NearLot[]; asOf: Record<string, string> } | null>(null);
  const [wide, setWide] = useState<{ at: LngLat; zones: Zone[]; lots: NearLot[] } | null>(null);                     // 지도에 그릴 것: 옮겨 볼 수 있는 범위 전체의 금지 구역과 주차장
  const [curbs, setCurbs] = useState<{ at: LngLat; lines: CurbLine[]; asOf: string; src: string[] } | null>(null);   // 길가의 황색선과 금지 구간. 자료가 있는 지역에서만 온다
  const center = pin ?? data.center, x = center?.[0], y = center?.[1];
  const pos: Pos | null = center ? (pin || data.how === 'door' ? 'door' : 'building') : null;

  // 빌드 때 넣어 둔 구역은 원래 자리 둘레의 것이다. 자리가 바뀌었거나 없으면 묶음 파일에서 받는다.
  const fromProps = !!data.center && !!center && meters(center, data.center) < 40 && (data.zones.length > 0 || data.lots.length > 0 || !!data.cover);
  useEffect(() => {
    if (!center || fromProps) { setGrid(null); return; }
    let dead = false;
    gridAround(center, LOT_RADIUS).then(g => {
      if (dead) return;
      setGrid({ at: center, zones: hitsAt(center, g.zones, MAP_RADIUS).map(h => ({ k: h.k, p: h.p, n: h.n })), lots: lotsNear(center, g.lots).map(l => ({ ...l, d: Math.round(l.d) })), asOf: g.asOf });
    }).catch(() => { if (!dead) setGrid({ at: center, zones: [], lots: [], asOf: {} }); });
    return () => { dead = true; };
  }, [x, y, fromProps]);   // eslint-disable-line react-hooks/exhaustive-deps
  const zones = fromProps ? data.zones : grid?.zones ?? [];
  const lots = fromProps ? data.lots : grid?.lots ?? [];
  const asOf = fromProps ? data.asOf : grid?.asOf ?? {};
  const cover: Cover[string] | null = fromProps ? data.cover : grid ? Object.fromEntries(Object.keys(grid.asOf).map(k => [k, 1])) : null;
  const loading = !!center && !fromProps && !grid;

  // 지도는 가게 둘레 150m보다 넓게 옮겨 볼 수 있다. 그 범위(가장 가까운 주차장까지는 들어가게, 450~750m)의 금지 구역과 주차장을 받아 지도에 모두 그린다.
  const range = Math.min(750, Math.max(450, (lots[0]?.d ?? 0) + 150));
  useEffect(() => {
    if (!center) { setWide(null); return; }
    if (!far) return;
    let dead = false;
    gridAround(center, range).then(g => {
      if (dead) return;
      setWide({ at: center, zones: hitsAt(center, g.zones, range).map(h => ({ k: h.k, p: h.p, n: h.n })), lots: lotsNear(center, g.lots, range, 60).map(l => ({ ...l, d: Math.round(l.d) })) });
    }).catch(() => undefined);
    return () => { dead = true; };
  }, [x, y, range, far]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!center) { setCurbs(null); return; }
    if (!far) return;
    let dead = false;
    linesAround(center, range).then(r => { if (!dead) setCurbs({ at: center, ...r }); });
    return () => { dead = true; };
  }, [x, y, range, far]);   // eslint-disable-line react-hooks/exhaustive-deps

  const linesHere = same(curbs?.at, center), here = same(wide?.at, center);
  const mapLines = linesHere ? curbs!.lines : NO_LINES;
  const mapZones = here ? wide!.zones : zones, mapLots = here && wide!.lots.length >= lots.length ? wide!.lots : lots;

  const door = useMemo(() => (center ? doorOf(center, zones) : null), [center, zones]);
  const doorHit = door?.hit ?? null;
  const missing = cover ? KIND_ORDER.filter(k => !cover[k]) : [];
  // 1분 단속 구역이 없을 때는 가게 옆 길가(15m 안)의 황색선을 답으로 삼는다. 목록의 딱지와 같은 셈이다.
  // 황색선을 받기 전에는 빌드 때 셈해 둔 값을 쓴다(가게 자리를 옮기지 않았을 때만).
  const curbNear = useMemo(() => (center && linesHere ? nearCurb(center, curbs!.lines) : undefined), [center, linesHere, curbs]);   // undefined: 아직 받지 못함, null: 받았는데 없음
  const doorLine: CurbKind | 0 = doorHit || !center ? 0 : curbNear !== undefined ? curbNear?.k ?? 0 : fromProps ? data.curb ?? 0 : 0;
  const v = verdict({ known: !!center, wait: loading, pos, hit: doorHit, line: doorLine, when: curbNear !== undefined ? curbNear?.when : data.curbWhen, missing: missing.map(k => ZONE_NAME[k]), cond });
  return { center, pos, zones, lots, asOf, cover, loading, range, mapZones, mapLots, mapLines, curbs, doorHit, doorLine, missing, v };
}
