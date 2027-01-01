// 첫 화면 지도의 밑그림을 그린다. 화면의 지도(DoorMap)와 같은 길, 건물, 금지 구역, 황색선을 같은 색과 자리로 그린 그림(SVG)과, 차가 길을 따라 달려와 서는 움직임이다.
//   자리는 모두 지도의 가운데(focus)를 원점으로 하고, 지도 칸의 보이는 높이가 236px일 때의 크기다. 화면에서는 그 높이의 236분의 1(--u)을 곱해, 휴대폰의 폭과 높이가 달라도 실제 지도와 겹친다.
import { ONE_MINUTE, RADIUS, type ZoneKind } from '../app/lib/fines';
import { fromXY, nearestOnSegment, toXY, type LngLat } from '../app/lib/geo';
import type { Lot, Zone } from '../app/lib/judge';
import { C, CAR_LEN, CHIPS, MARK_H, RING, VEIL } from '../app/lib/look';
import { BAND_REACH, DRIVE, ROAD_WIDTH, SPLIT, SPLIT_WIDTH, along, bandFor, buildGraph, curbOffset, curbSide, cut, link, nearestOnRoads, onBand, pathLength, roadOf, route, smooth, snapToCurbs, spread, widthOf, type OnRoad, type Road, type XY } from '../app/lib/roads';
import type { CurbLine } from '../app/lib/curb';
import type { Scene } from '../app/lib/site';
import type { Piece } from './tiles';

export const VIEW = 37, TALL = 236, SIDE = 260, LOW = 330;                 // 가게에서 사방 37m가 236px에 담긴다(HomeTicket의 view, phone.css의 --map + 8px). SIDE, LOW: 가운데에서 옆과 아래로 그려 두는 만큼(px)
const S = TALL / (VIEW * 2), COME = 75;                                    // S: 1m가 몇 px인가, COME: 차가 달려오는 거리(m)
const r1 = (v: number) => String(Math.round(v * 10) / 10), turn = (d: number) => ((((d + 180) % 360) + 360) % 360) - 180;

export type Around = { center: LngLat; name: string; slug: string; zones: Zone[]; lots: Lot[]; lines: CurbLine[]; hit: { k: ZoneKind; p: LngLat } | null; layers: Record<'transportation' | 'building' | 'park' | 'water', Piece[]> };

// 길가에 차를 세울 자리: 가장 가까운 길에서 q가 있는 쪽 길가 (DoorMap의 spot과 같은 셈)
function curbSpot(roads: Road[], q: XY) {
  const n = nearestOnRoads(roads, q); if (!n) return null;
  const road = roads[n.road]!, a = road.pts[n.seg - 1]!, b = road.pts[n.seg]!, len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[0] - a[0]) / len, uy = (b[1] - a[1]) / len, nx = -uy, ny = ux;
  let f = (q[0] - n.p[0]) * nx + (q[1] - n.p[1]) * ny; if (Math.abs(f) < 0.7) f = -(n.p[0] * nx + n.p[1] * ny);
  const side = curbSide(road) || (f < 0 ? -1 : 1), lat = curbOffset(widthOf(road)) * side;
  return { at: [n.p[0] + nx * lat, n.p[1] + ny * lat] as XY, dir: Math.atan2(uy, ux), on: n.p, side };
}

export function drawScene(a: Around): Scene | null {
  const xy = (p: LngLat) => toXY(a.center, p) as XY, drive = a.layers.transportation.filter(p => DRIVE.has(String(p.props.class)));
  const roads = link(drive.flatMap(p => p.lines.map(pts => roadOf(pts, p.props)))), hit = a.hit && ONE_MINUTE.includes(a.hit.k) ? a.hit : null;
  const band = hit && bandFor(roads, xy(hit.p), RADIUS[hit.k], hit.k === 'cross', BAND_REACH[hit.k]);
  if (!band?.strips.length) return null;                                                   // 길가에 차가 설 자리가 없으면 그리지 않는다

  // 차가 설 자리: 그 구역의 띠에서 가게에 가장 가까운 길가
  let near: XY = band.mid, d = Infinity;
  for (const s of band.strips) for (let i = 1; i < s.line.length; i++) { const [x, y, f] = nearestOnSegment([0, 0], s.line[i - 1]!, s.line[i]!); if (f < d) { d = f; near = [x, y]; } }
  const end = [near, band.mid].map(q => curbSpot(roads, q)).find(o => o && onBand(band, o.at)); if (!end) return null;

  // 지도의 가운데(DoorMap의 focus와 같은 셈): 이름표와 차, 까닭 표시가 위의 단추와 아래의 딱지 사이 한가운데에 온다
  const len = CAR_LEN * S, w = [...a.name].length * 13 + 24, cx = end.at[0] * S, cy = -end.at[1] * S, far = len / 2 + 8 + MARK_H, half = w / 2;
  const under = Math.abs(cx) < half + 22 && cy - far < -4 && cy > -54, top = Math.min(-42, under ? cy - 20 : cy - far), bottom = Math.max(10, under ? cy + far : cy + 20);
  const mid: XY = [end.at[0] / 2, (CHIPS / 2 - (top + bottom) / 2) / S], X = (p: XY) => (p[0] - mid[0]) * S, Y = (p: XY) => -(p[1] - mid[1]) * S;

  // ---- 그림 ----
  const seen = (pts: XY[], out = 0) => { const xs = pts.map(X), ys = pts.map(Y); return Math.max(...xs) > -SIDE - out && Math.min(...xs) < SIDE + out && Math.max(...ys) > -TALL / 2 - out && Math.min(...ys) < LOW + out; };
  const at = (p: XY) => `${r1(X(p))} ${r1(Y(p))}`, ring = (pts: XY[]) => `M${pts.map(at).join('L')}Z`;
  const line = (pts: XY[]) => {                                                            // 긴 길은 보이는 데만 남긴다
    let d = '', on = false;
    for (let i = 1; i < pts.length; i++) { if (!seen([pts[i - 1]!, pts[i]!], 40)) { on = false; continue; } d += on ? `L${at(pts[i]!)}` : `M${at(pts[i - 1]!)}L${at(pts[i]!)}`; on = true; }
    return d;
  };
  const path = (d: string, rest: string) => (d ? `<path d="${d}" ${rest}/>` : ''), rings = (list: XY[][]) => list.filter(r => seen(r)).map(ring).join('');
  const wide = new Map<number, string>();
  for (const p of drive) { const c = String(p.props.class), px = (ROAD_WIDTH[c] ?? 7.5) * S * ([1, -1].includes(Number(p.props.oneway)) && SPLIT.includes(c) ? SPLIT_WIDTH : 1); wide.set(px, (wide.get(px) ?? '') + p.lines.map(line).join('')); }
  const lanes = (plus: number, color: string) => `<g fill="none" stroke="${color}" stroke-linecap="round" stroke-linejoin="round">${[...wide].map(([px, d]) => path(d, `stroke-width="${r1(px + plus)}"`)).join('')}</g>`;
  const houses = a.layers.building.flatMap(p => p.rings), inside = (r: XY[]) => { let on = false; for (let i = 1; i < r.length; i++) { const [x1, y1] = r[i - 1]!, [x2, y2] = r[i]!; if (y1 > 0 !== y2 > 0 && ((x2 - x1) * -y1) / (y2 - y1) + x1 > 0) on = !on; } return on; };
  const gap = (r: XY[]) => (inside(r) ? 0 : Math.min(...r.slice(1).map((p, i) => nearestOnSegment([0, 0], r[i]!, p)[2]))), shop = houses.map(r => ({ r, d: gap(r) })).filter(o => o.d <= 8).sort((p, q) => p.d - q.d)[0]?.r;       // 가게가 든 건물
  const zoom = Math.log2(S * 78271.517 * Math.cos((a.center[1] * Math.PI) / 180)), thick = zoom < 17.5 ? 2 + ((zoom - 16) / 1.5) * 1.2 : 3.2 + ((zoom - 17.5) / 1.5) * 1.8;                  // 황색선의 굵기(DoorMap의 curbW와 같은 셈)
  let firm = '', loose = ''; for (const l of a.lines) { const pts = l.pts.map(xy); if (l.k === 1) loose += line(pts); else if (l.k === 2) firm += line(pts); else firm += snapToCurbs(roads, pts).map(line).join(''); }
  const bands = a.zones.filter(z => ONE_MINUTE.includes(z.k)).map(z => ({ z, b: bandFor(roads, xy(z.p), RADIUS[z.k], z.k === 'cross', BAND_REACH[z.k]) })), red = (cross: boolean) => rings(bands.filter(o => (o.z.k === 'cross') === cross).flatMap(o => o.b?.strips.map(s => s.poly) ?? []));
  const hub: XY = [end.at[0] / 2, end.at[1] / 2], r0 = Math.hypot(...end.at) / 2 + VEIL.clear, veil = Array.from({ length: VEIL.steps }, (_, i) => { const r = r1((r0 + (VEIL.fade * i) / VEIL.steps) * S), h = r1(2 * +r); return `<path d="M-999-999H999V999H-999ZM${r1(X(hub) - +r)} ${r1(Y(hub))}a${r} ${r} 0 1 0 ${h} 0a${r} ${r} 0 1 0-${h} 0Z"/>`; }).join('');
  const parks = a.lots.map(l => ({ l, p: xy(l.p) })).filter(o => !o.l.street && seen([o.p], 30)).map(o => { const n = nearestOnRoads(roads, o.p, 60), g = n ? roads[n.road]!.pts : null, deg = g ? (-Math.atan2(g[n!.seg]![1] - g[n!.seg - 1]![1], g[n!.seg]![0] - g[n!.seg - 1]![0]) * 180) / Math.PI : 0, H = (o.l.slots ? Math.max(7, Math.min(16, Math.sqrt(o.l.slots * 25) / 2)) : 9) * S; return `<g transform="translate(${at(o.p)}) rotate(${r1(deg)})"><rect x="${r1(-H)}" y="${r1(-H)}" width="${r1(2 * H)}" height="${r1(2 * H)}" rx="6" fill="${C.lotFill}" stroke="${C.lot}" stroke-width="2"/></g><text x="${r1(X(o.p))}" y="${r1(Y(o.p) + 7)}" text-anchor="middle" font-size="20" font-weight="800" fill="${C.lotInk}">P</text>`; }).join('');
  const svg = [
    `<path d="M-999-999H999V999H-999Z" fill="${C.land}"/>`,
    path(rings(a.layers.park.flatMap(p => p.rings)), `fill="${C.green}"`), path(rings(a.layers.water.flatMap(p => p.rings)), `fill="${C.water}"`),
    path(a.layers.transportation.filter(p => p.props.class === 'path').flatMap(p => p.lines.map(line)).join(''), 'fill="none" stroke="#F6F7F9" stroke-width="3"'),
    lanes(2.4, C.edge), lanes(0, C.road),
    path(rings(houses), `fill="${C.roof}" stroke="${C.wall}" stroke-width=".8"`),
    shop && path(ring(shop), `fill="${C.shop}"`),
    `<circle cx="${r1(X(xy(hit!.p)))}" cy="${r1(Y(xy(hit!.p)))}" r="${r1(RADIUS[hit!.k] * S)}" fill="${C.zone}" fill-opacity="${RING.fill}" stroke="${C.zone}" stroke-opacity="${RING.line}"/>`,
    firm && `<g fill="none" stroke-linejoin="round">${path(firm, `stroke="${C.curbEdge}" stroke-width="${r1(thick + 1.6)}"`)}${path(firm, `stroke="${C.curb}" stroke-width="${r1(thick)}"`)}</g>`,
    loose && `<g fill="none" stroke-linejoin="round" stroke-dasharray="${r1(thick * 2.2)}">${path(loose, `stroke="${C.curbEdge}" stroke-width="${r1(thick * 1.5)}"`)}${path(loose, `stroke="${C.curb}" stroke-width="${r1(thick)}"`)}</g>`,
    path(rings(bands.flatMap(o => o.b?.bars ?? [])), 'fill="#CDD2D9"'),
    path(red(true), `fill="${C.zone}" fill-opacity=".5" stroke="${C.zoneEdge}"`), path(red(false), `fill="${C.zone}" fill-opacity=".92" stroke="${C.zoneEdge}"`),
    `<g fill="#fff" fill-opacity="${VEIL.dim}" fill-rule="evenodd">${veil}</g>`, parks,
  ].filter(Boolean).join('');

  // ---- 달려오는 차 ----
  // 설 자리에서 길을 따라 COME쯤 떨어진, 화면 안의 자리에서 떠난다(DoorMap의 entrance와 같은 셈)
  const graph = buildGraph(roads), to = nearestOnRoads(roads, end.on)!, tried = new Set<string>(), away = spread(graph, to, COME * 4); let from: OnRoad | null = null, miss = Infinity;
  roads.forEach((r, road) => { for (let seg = 1; seg < r.pts.length; seg++) for (const t of [0, 0.5, 1]) {
    const q: XY = [r.pts[seg - 1]![0] + (r.pts[seg]![0] - r.pts[seg - 1]![0]) * t, r.pts[seg - 1]![1] + (r.pts[seg]![1] - r.pts[seg - 1]![1]) * t], key = `${Math.round(q[0] / 9)},${Math.round(q[1] / 9)}`, air = Math.hypot(q[0] - end.at[0], q[1] - end.at[1]);
    if (Math.abs(X(q)) > 180 || Math.abs(Y(q)) > TALL / 2 - 16 || air < 26 || tried.has(key)) continue;
    tried.add(key); const o = { p: q, road, seg, t, d: 0 }, L = away(o); if (L < 30 || L > air * 1.7 || Math.abs(L - COME) >= miss) continue;
    miss = Math.abs(L - COME); from = o;
  } });
  const way = from && route(graph, from, to), L = way ? pathLength(way) : 0, run = way && L > 10 ? smooth([...cut(way, 0, L - Math.min(7, L / 3)), end.at], 4) : null;
  const head = run ? along(run, pathLength(run)).dir : end.dir + (end.side > 0 ? Math.PI : 0), dir = Math.cos(end.dir - head) < 0 ? end.dir + Math.PI : end.dir, deg = (v: number) => 90 - (v * 180) / Math.PI;          // 달려온 쪽을 보고 선다. 달려올 길이 없으면 오른쪽 길가에 선 쪽
  const pose = (p: XY, g: number) => `translate(calc(var(--u)*${r1(X(p))}),calc(var(--u)*${r1(Y(p))})) rotate(${r1(g)}deg)`, last = deg(dir); let steps = '', turned = last;
  if (run) for (let i = 30, all = pathLength(run); i >= 0; i--) {
    const u = i / 30, e = u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2, p0 = along(run, Math.max(0, all * e - 2.5)).p, p1 = along(run, Math.min(all, all * e + 2.5)).p;
    if (i < 30) turned += turn(deg(Math.atan2(p1[1] - p0[1], p1[0] - p0[0])) - turned) * (i > 24 ? (30 - i) / 6 : 1);      // 설 때는 길가와 나란해지게 천천히 머리를 튼다
    steps = `${r1(u * 100)}%{transform:${pose(along(run, all * e).p, turned)}}${steps}`;
  }

  // ---- 이름표와 까닭 표시 (DoorMap의 nameSide, dodge와 같은 셈) ----
  const reach = Math.max(44, len * 1.5) * 0.42, touch = (t: number, dx = 0) => Math.abs(dx - cx) < half + reach && cy + reach > t && cy - reach < t + 32, aside = Math.ceil(half + reach + 2 - Math.abs(cx)) * (0 < cx ? -1 : 1);
  const spots: [number, number][] = [[0, -42], [0, 10], ...(Math.abs(aside) <= half - 8 ? [[aside, -42], [aside, 10]] as [number, number][] : [])], name = spots.find(([dx, t]) => !touch(t, dx)) ?? [0, Math.min(-42, cy - reach - 36)];
  const r = MARK_H / 2, up = len / 2 + 8, side = len * 0.75 + 8, marks: [number, number, number, number][] = [[cx, cy - up + 8, 0, -8 - r], [cx, cy + up - 8, 0, 8 + r], [cx + side - 8, cy, 8 + r, 0], [cx - side + 8, cy, -8 - r, 0]];
  const why = marks.find(([a, b, dx, dy]) => { const x = a + dx, y = b + dy; return !(Math.abs(x - name[0]) < half + r + 6 && y + r > name[1] - 6 && y - r < name[1] + 38) && !(Math.abs(x) < r + 5 && Math.abs(y) < r + 5) && y - r + Y([0, 0]) > -TALL / 2 + CHIPS; }) ?? marks[1]!;
  const o: [number, number] = [X([0, 0]), Y([0, 0])], px = (v: [number, number]): [number, number] => [Math.round(v[0]), Math.round(v[1])];
  return { slug: a.slug, svg, pose: pose(end.at, last), steps, car: +r1(len), dot: px(o), name: px([name[0], name[1] + 16]), why: [Math.round(o[0] + why[0]), Math.round(o[1] + why[1]), why[2], why[3]], curbs: [...new Set(a.lines.filter(l => seen(l.pts.map(xy))).map(l => l.k))], stand: { at: fromXY(a.center, ...end.at), dir, focus: fromXY(a.center, ...mid) } };
}
