// 길 위에서 하는 계산: 가장 가까운 길, 길을 따라가는 경로, 금지 구역을 길 따라 그리는 띠.
// 좌표는 모두 가게를 원점으로 한 미터다(x는 동쪽, y는 북쪽).
export type XY = [number, number];
export type Road = { pts: XY[]; cls: string; lift?: boolean; one?: 1 | -1 };   // lift: 다리나 굴. 겹쳐 보여도 다른 길과 만나지 않는다. one: 일방통행(1은 점의 차례대로, -1은 거꾸로)
export type OnRoad = { p: XY; road: number; seg: number; t: number; d: number };   // seg번째 꼭짓점으로 끝나는 선분 위, t는 0~1

// 길의 폭(m). 지도에 그리는 폭과 띠의 폭이 함께 쓴다.
export const ROAD_WIDTH: Record<string, number> = { motorway: 24, trunk: 22, primary: 20, secondary: 15, tertiary: 11, minor: 7.5, service: 5, track: 4 };
// 차가 다니는 길. 걷는 길과 철길은 뺀다
export const DRIVE = new Set(['motorway', 'trunk', 'primary', 'secondary', 'tertiary', 'minor', 'service', 'track']);
// 구역의 점에서 이만큼 안에 있는 길에 띠를 그린다(m). 정류소 자료는 길에서 꽤 떨어진 점이 많다
export const BAND_REACH: Record<string, number> = { bus: 45, cross: 30, hydrant: 30 };
// 지도 타일의 길 하나를 여기서 쓰는 꼴로 바꾼다
export const roadOf = (pts: XY[], p: Record<string, unknown> | null | undefined): Road => ({ pts, cls: String(p?.class), lift: p?.brunnel === 'bridge' || p?.brunnel === 'tunnel', one: p?.oneway === 1 ? 1 : p?.oneway === -1 ? -1 : undefined });
// 큰길의 일방통행 줄은 가운데가 나뉜 길의 한쪽 차로다. 폭은 그 길의 0.6배로 보고, 차는 달리는 방향의 오른쪽(바깥쪽) 길가에만 세운다.
export const SPLIT = ['motorway', 'trunk', 'primary', 'secondary', 'tertiary'];
export const SPLIT_WIDTH = 0.6;
export const isHalf = (r: Road) => !!r.one && SPLIT.includes(r.cls);
export const widthOf = (r: Road) => (ROAD_WIDTH[r.cls] ?? 7.5) * (isHalf(r) ? SPLIT_WIDTH : 1);
export const curbSide = (r: Road): 1 | -1 | 0 => (isHalf(r) ? (r.one === 1 ? -1 : 1) : 0);   // 세울 수 있는 쪽. +1은 점 차례의 왼쪽, 0은 양쪽

const dist = (a: XY, b: XY) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const lerp = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

export function pathLength(pts: XY[]) {
  let s = 0;
  for (let i = 1; i < pts.length; i++) s += dist(pts[i - 1], pts[i]);
  return s;
}

// 선분 ab 위에서 p에 가장 가까운 점
function project(p: XY, a: XY, b: XY): { q: XY; t: number; d: number } {
  const vx = b[0] - a[0], vy = b[1] - a[1], len2 = vx * vx + vy * vy;
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len2)) : 0;
  const q: XY = [a[0] + vx * t, a[1] + vy * t];
  return { q, t, d: dist(p, q) };
}

// 길마다 둘레 상자를 한 번 만들어 두고, 상자가 이미 찾은 것보다 먼 길은 건너뛴다. 구역이 수백 곳일 때 빨라진다.
const boxes = new WeakMap<Road, [number, number, number, number]>();
function boxOf(road: Road) {
  let b = boxes.get(road);
  if (!b) {
    b = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of road.pts) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; }
    boxes.set(road, b);
  }
  return b;
}
export function nearestOnRoads(roads: Road[], p: XY, maxD = Infinity): OnRoad | null {
  let best: OnRoad | null = null;
  for (let r = 0; r < roads.length; r++) {
    const b = boxOf(roads[r]), far = Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[2]), Math.max(b[1] - p[1], 0, p[1] - b[3]));
    if (far > maxD || (best && far > best.d)) continue;
    const pts = roads[r].pts;
    for (let i = 1; i < pts.length; i++) {
      const n = project(p, pts[i - 1], pts[i]);
      if (n.d <= maxD && (!best || n.d < best.d)) best = { p: n.q, road: r, seg: i, t: n.t, d: n.d };
    }
  }
  return best;
}

// 지도 타일에서 꺼낸 길을 다듬는다: 겹친 점을 지우고, 길이 서로 만나는 곳에 꼭짓점을 넣는다.
// 타일을 만들 때 곧은 길의 가운데 점이 지워져서, 골목이 큰길에 닿는 자리에 큰길 쪽 꼭짓점이 없는 일이 있다.
export function link(input: Road[]): Road[] {
  const roads: Road[] = [];
  for (const r of input) {
    const pts: XY[] = [];
    for (const p of r.pts) if (!pts.length || dist(pts[pts.length - 1], p) > 0.2) pts.push([p[0], p[1]]);
    if (pts.length > 1) roads.push({ ...r, pts });
  }
  const CELL = 40, TOUCH = 1.2;
  const cells = new Map<string, [number, number][]>();           // 칸마다 [길, 선분]
  roads.forEach((r, ri) => {
    for (let i = 1; i < r.pts.length; i++) {
      const a = r.pts[i - 1], b = r.pts[i];
      const x0 = Math.floor((Math.min(a[0], b[0]) - TOUCH) / CELL), x1 = Math.floor((Math.max(a[0], b[0]) + TOUCH) / CELL);
      const y0 = Math.floor((Math.min(a[1], b[1]) - TOUCH) / CELL), y1 = Math.floor((Math.max(a[1], b[1]) + TOUCH) / CELL);
      for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) {
        const k = `${x},${y}`;
        let list = cells.get(k);
        if (!list) cells.set(k, list = []);
        list.push([ri, i]);
      }
    }
  });
  const cuts: { seg: number; t: number; p: XY }[][] = roads.map(() => []);
  const seen = new Set<string>();
  const cut = (ri: number, seg: number, t: number, p: XY) => { if (t > 0.001 && t < 0.999) cuts[ri].push({ seg, t, p }); };
  for (const list of cells.values()) {
    for (let m = 0; m < list.length; m++) for (let n = m + 1; n < list.length; n++) {
      const [ra, ia] = list[m], [rb, ib] = list[n];
      if (ra === rb) continue;
      const key = ra < rb ? `${ra}:${ia}:${rb}:${ib}` : `${rb}:${ib}:${ra}:${ia}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const a = roads[ra].pts[ia - 1], b = roads[ra].pts[ia], c = roads[rb].pts[ib - 1], d = roads[rb].pts[ib];
      // 한 길의 끝이 다른 길의 가운데에 닿는 자리
      let touched = false;
      for (const e of [a, b]) { const n2 = project(e, c, d); if (n2.d <= TOUCH) { cut(rb, ib, n2.t, e); touched = true; } }
      for (const e of [c, d]) { const n2 = project(e, a, b); if (n2.d <= TOUCH) { cut(ra, ia, n2.t, e); touched = true; } }
      if (touched || roads[ra].lift || roads[rb].lift) continue;
      // 가운데끼리 엇갈리는 자리
      const rx = b[0] - a[0], ry = b[1] - a[1], sx = d[0] - c[0], sy = d[1] - c[1], den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-9) continue;
      const t = ((c[0] - a[0]) * sy - (c[1] - a[1]) * sx) / den, u = ((c[0] - a[0]) * ry - (c[1] - a[1]) * rx) / den;
      if (t <= 0 || t >= 1 || u <= 0 || u >= 1) continue;
      const p: XY = [a[0] + rx * t, a[1] + ry * t];
      cut(ra, ia, t, p); cut(rb, ib, u, p);
    }
  }
  return roads.map((r, ri) => {
    if (!cuts[ri].length) return r;
    const add = cuts[ri].sort((x, y) => x.seg - y.seg || x.t - y.t);
    const pts: XY[] = [r.pts[0]];
    let k = 0;
    for (let i = 1; i < r.pts.length; i++) {
      while (k < add.length && add[k].seg === i) { if (dist(pts[pts.length - 1], add[k].p) > 0.3 && dist(add[k].p, r.pts[i]) > 0.3) pts.push(add[k].p); k++; }
      pts.push(r.pts[i]);
    }
    return { ...r, pts };
  });
}

// 길의 꼭짓점을 마디로, 이웃한 꼭짓점 사이를 가지로 하는 그물. 1.2m 안의 꼭짓점은 같은 마디로 본다(타일 경계에서 좌표가 조금 어긋난다).
export type Graph = { nodes: XY[]; adj: [number, number][][]; ids: number[][] };
export function buildGraph(roads: Road[]): Graph {
  const CELL = 1.5, NEAR = 1.2;
  const nodes: XY[] = [], adj: [number, number][][] = [], grid = new Map<string, number[]>();
  const nodeOf = (p: XY) => {
    const cx = Math.floor(p[0] / CELL), cy = Math.floor(p[1] / CELL);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const id of grid.get(`${cx + dx},${cy + dy}`) ?? []) if (dist(nodes[id], p) <= NEAR) return id;
    const id = nodes.length;
    nodes.push(p); adj.push([]);
    const k = `${cx},${cy}`, list = grid.get(k);
    if (list) list.push(id); else grid.set(k, [id]);
    return id;
  };
  const ids = roads.map(r => r.pts.map(nodeOf));
  roads.forEach((r, ri) => {
    for (let i = 1; i < r.pts.length; i++) {
      const u = ids[ri][i - 1], v = ids[ri][i];
      if (u === v) continue;
      const w = dist(r.pts[i - 1], r.pts[i]);
      adj[u].push([v, w]); adj[v].push([u, w]);
    }
  });
  return { nodes, adj, ids };
}

// [거리, 마디]를 담는 더미. 작은 것부터 나온다.
function makeHeap() {
  const h: [number, number][] = [];
  return {
    size: () => h.length,
    push(it: [number, number]) {
      h.push(it);
      for (let i = h.length - 1; i > 0;) { const p = (i - 1) >> 1; if (h[p][0] <= h[i][0]) break; [h[p], h[i]] = [h[i], h[p]]; i = p; }
    },
    pop() {
      const top = h[0], last = h.pop()!;
      if (h.length) {
        h[0] = last;
        for (let i = 0; ;) {
          const l = i * 2 + 1, r = l + 1;
          let m = i;
          if (l < h.length && h[l][0] < h[m][0]) m = l;
          if (r < h.length && h[r][0] < h[m][0]) m = r;
          if (m === i) break;
          [h[m], h[i]] = [h[i], h[m]]; i = m;
        }
      }
      return top;
    },
  };
}
// 길 위의 점에서 그 선분의 두 끝 마디까지
const endsOf = (g: Graph, o: OnRoad): [number, number][] => [g.ids[o.road][o.seg - 1], g.ids[o.road][o.seg]].map(n => [n, dist(o.p, g.nodes[n])]);

// 길 위의 두 점 사이를 길을 따라가는 가장 짧은 꺾은선. 이어진 길이 없으면 null.
export function route(g: Graph, a: OnRoad, b: OnRoad): XY[] | null {
  if (a.road === b.road && a.seg === b.seg) return [a.p, b.p];
  const N = g.nodes.length, S = N, T = N + 1, out = endsOf(g, a), into = new Map<number, number>();
  for (const [n, w] of endsOf(g, b)) into.set(n, Math.min(w, into.get(n) ?? Infinity));
  const best = new Float64Array(N + 2).fill(Infinity), prev = new Int32Array(N + 2).fill(-1), heap = makeHeap();
  best[S] = 0; heap.push([0, S]);
  while (heap.size()) {
    const [d, u] = heap.pop();
    if (d > best[u]) continue;
    if (u === T) break;
    const edges: [number, number][] = u === S ? out : g.adj[u];
    for (const [v, w] of edges) if (d + w < best[v]) { best[v] = d + w; prev[v] = u; heap.push([d + w, v]); }
    const w = u === S ? undefined : into.get(u);
    if (w !== undefined && d + w < best[T]) { best[T] = d + w; prev[T] = u; heap.push([d + w, T]); }
  }
  if (!Number.isFinite(best[T])) return null;
  const pts: XY[] = [b.p];
  for (let u = prev[T]; u !== -1 && u !== S; u = prev[u]) pts.push(g.nodes[u]);
  pts.push(a.p);
  pts.reverse();
  return pts.filter((p, i) => i === 0 || dist(p, pts[i - 1]) > 0.05);
}

// 한 점에서 길을 따라 max(m) 안에 있는 마디까지의 거리를 한 번에 센다. 여러 자리 가운데 하나를 고를 때 자리마다 길을 찾지 않아도 된다.
export function spread(g: Graph, to: OnRoad, max = Infinity): (from: OnRoad) => number {
  const best = new Float64Array(g.nodes.length).fill(Infinity), heap = makeHeap();
  for (const [n, w] of endsOf(g, to)) if (w < best[n]) { best[n] = w; heap.push([w, n]); }
  while (heap.size()) {
    const [d, u] = heap.pop();
    if (d > best[u]) continue;
    if (d > max) break;
    for (const [v, w] of g.adj[u]) if (d + w < best[v]) { best[v] = d + w; heap.push([d + w, v]); }
  }
  return from => (from.road === to.road && from.seg === to.seg ? dist(from.p, to.p) : Math.min(...endsOf(g, from).map(([n, w]) => best[n] + w)));
}

// 꺾이는 곳을 둥글게 깎는다. 차가 모퉁이를 돌 때 뚝 꺾이지 않게.
export function smooth(raw: XY[], radius = 5): XY[] {
  const q = raw.filter((v, i) => i === 0 || dist(v, raw[i - 1]) > 0.05);
  if (q.length < 3) return q;
  const o: XY[] = [q[0]];
  for (let i = 1; i < q.length - 1; i++) {
    const a = q[i - 1], v = q[i], b = q[i + 1], l1 = dist(a, v), l2 = dist(v, b), r = Math.min(radius, l1 / 2, l2 / 2);
    const s = lerp(v, a, r / l1), e = lerp(v, b, r / l2);
    for (let j = 0; j <= 5; j++) { const t = j / 5, u = 1 - t; o.push([u * u * s[0] + 2 * u * t * v[0] + t * t * e[0], u * u * s[1] + 2 * u * t * v[1] + t * t * e[1]]); }
  }
  o.push(q[q.length - 1]);
  return o;
}

// 꺾은선을 따라 s 미터 간 자리와 그때의 방향(라디안, 동쪽이 0)
export function along(pts: XY[], s: number): { p: XY; dir: number } {
  let left = Math.max(0, s);
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]);
    if (left <= d || i === pts.length - 1) {
      const t = d ? Math.min(1, left / d) : 0;
      return { p: lerp(pts[i - 1], pts[i], t), dir: Math.atan2(pts[i][1] - pts[i - 1][1], pts[i][0] - pts[i - 1][0]) };
    }
    left -= d;
  }
  return { p: pts[pts.length - 1] ?? [0, 0], dir: 0 };
}

// 꺾은선을 옆으로 half만큼 넓힌 띠. shift만큼 왼쪽(진행 방향 기준)으로 밀 수 있다.
// 줄을 왼쪽으로 d만큼 옮긴다(오른쪽이면 음수).
export function offsetLine(line: XY[], d: number): XY[] {
  const n = line.length;
  return line.map((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
    return [p[0] + (-dy / len) * d, p[1] + (dx / len) * d] as XY;
  });
}
// 줄을 따라가는 띠 모양의 다각형. half는 폭의 절반, shift는 줄에서 왼쪽으로 옮긴 거리.
export function ribbon(line: XY[], half: number, shift = 0): XY[] {
  const poly = [...offsetLine(line, shift + half), ...offsetLine(line, shift - half).reverse()];
  poly.push(poly[0]);
  return poly;
}
// 줄에서 s0부터 s1까지(줄을 따라 잰 거리)의 토막
export function cut(pts: XY[], s0: number, s1: number): XY[] {
  const out: XY[] = [];
  let run = 0;
  for (let i = 1; i < pts.length; i++) {
    const d = dist(pts[i - 1], pts[i]), a = run, b = run + d;
    if (b >= s0 && a <= s1 && d > 0) {
      if (!out.length) out.push(lerp(pts[i - 1], pts[i], Math.max(0, (s0 - a) / d)));
      out.push(lerp(pts[i - 1], pts[i], Math.min(1, (s1 - a) / d)));
    }
    run = b;
  }
  return out;
}
// 점에서 줄까지의 거리
export function distToLine(p: XY, line: XY[]): number {
  let best = line.length === 1 ? dist(p, line[0]) : Infinity;
  for (let i = 1; i < line.length; i++) best = Math.min(best, project(p, line[i - 1], line[i]).d);
  return best;
}

// 길가의 띠. 차는 길가에 붙여 세우니 금지 구역도 길 가운데가 아니라 길가에 그린다.
export const stripWidth = (W: number) => Math.min(2.4, W * 0.3);        // 띠의 폭
export const curbOffset = (W: number) => W / 2 - stripWidth(W) / 2;     // 길가에 세운 차의 가운데가 길 가운데에서 떨어진 거리

export type Strip = { line: XY[]; half: number; poly: XY[] };           // line은 띠의 가운데 줄, half는 폭의 절반
export type Band = { strips: Strip[]; mid: XY; road: number; bars: XY[][] };   // mid는 말풍선을 붙일 자리, bars는 횡단보도 줄무늬
// 구역의 점 z에서 가장 가까운 길에 띠를 만든다. r은 법이 정한 거리.
// whole(횡단보도)이면 길 전체를 앞뒤 r만큼 덮는다. 띠가 하나도 없는 결과(strips가 빈 것)는 길가에 그릴 것이 없다는 뜻이다.
// 아니면(정류소, 소방시설) 시설이 있는 쪽 길가에 붙이고, 길이 좁아 건너편 길가도 r 안에 들면 건너편에도 그만큼 붙인다.
export function bandFor(roads: Road[], z: XY, r: number, whole: boolean, reach = 25): Band | null {
  const o = nearestOnRoads(roads, z, reach);
  if (!o) return null;
  const pts = roads[o.road].pts;
  const piece = (half: number): XY[] => {
    const walk = (from: number, step: 1 | -1) => {
      const got: XY[] = [];
      let left = half, cur = o.p;
      for (let i = from; i >= 0 && i < pts.length && left > 0; i += step) {
        const d = dist(cur, pts[i]);
        if (d >= left) { got.push(lerp(cur, pts[i], left / d)); left = 0; } else { if (d > 0.05) got.push(pts[i]); left -= d; cur = pts[i]; }
      }
      return got;
    };
    return [...walk(o.seg - 1, -1).reverse(), o.p, ...walk(o.seg, 1)];
  };
  const ok = (line: XY[]) => line.length >= 2 && pathLength(line) >= 1;
  const W = widthOf(roads[o.road]), a = pts[o.seg - 1], b = pts[o.seg];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;   // 길의 왼쪽을 보는 방향
  if (whole) {
    const line = piece(r);
    if (!ok(line)) return null;
    const body = piece(Math.min(r, 2.2)), bars: XY[][] = [];
    if (ok(body)) for (let off = -W / 2 + 0.7; off <= W / 2 - 0.7 + 1e-6; off += 1.3) bars.push(ribbon(body, 0.33, off));
    return { strips: [{ line, half: W / 2, poly: ribbon(line, W / 2) }], mid: o.p, road: o.road, bars };
  }
  const f = (z[0] - o.p[0]) * nx + (z[1] - o.p[1]) * ny, side = f < 0 ? -1 : 1;                                // 시설이 길의 왼쪽이면 +1
  const only = curbSide(roads[o.road]);
  if (only && side !== only) return { strips: [], mid: o.p, road: o.road, bars: [] };                         // 가운데 분리대 쪽에 있는 시설. 길가에는 띠가 없다
  const w = stripWidth(W), lat = curbOffset(W), far = Math.min(Math.abs(f), W / 2 + 1);                       // 길 밖 멀리 찍힌 점은 길가에 있는 것으로 본다
  const halfLen = (d: number) => Math.sqrt(Math.max(0, r * r - Math.max(0, d - 1) ** 2));                     // 시설에서 옆으로 d 떨어진 줄에서 금지인 길이의 절반. 차의 폭 절반(1m)만큼은 봐준다
  const strips: Strip[] = [];
  for (const [sgn, d] of only ? [[side, Math.abs(far - lat)]] : [[side, Math.abs(far - lat)], [-side, far + lat]]) {
    const h = halfLen(d);
    if (h < 1.5) continue;
    const mid = piece(h);
    if (ok(mid)) strips.push({ line: offsetLine(mid, sgn * lat), half: w / 2, poly: ribbon(mid, w / 2, sgn * lat) });
  }
  if (!strips.length) return null;
  return { strips, mid: [o.p[0] + nx * side * lat, o.p[1] + ny * side * lat], road: o.road, bars: [] };
}
// 점 z에서 가장 가까운 길의 양쪽 길가(가운데가 나뉜 큰길이면 바깥쪽만)를 따라 앞뒤 half만큼의 띠. 노상 주차장을 그릴 때 쓴다.
// 자료의 점은 길모퉁이에 찍힌 것이 많다. 그래서 25m 안에 길이 여럿이면 가장 넓은 길을 고른다(노상 주차장은 큰길 쪽에 있다).
export function curbStrips(roads: Road[], z: XY, half: number, reach = 40): Strip[] {
  let o = nearestOnRoads(roads, z, reach);
  if (!o) return [];
  for (let r = 0; r < roads.length; r++) {
    if (widthOf(roads[r]) <= widthOf(roads[o.road])) continue;
    const n = nearestOnRoads([roads[r]], z, 25);
    if (n) o = { ...n, road: r };
  }
  const road = roads[o.road], total = pathLength(road.pts);
  let at = 0;
  for (let i = 1; i < o.seg; i++) at += dist(road.pts[i - 1], road.pts[i]);
  at += dist(road.pts[o.seg - 1], o.p);
  const mid = cut(road.pts, Math.max(0, at - half), Math.min(total, at + half));
  if (mid.length < 2 || pathLength(mid) < 4) return [];
  const W = widthOf(road), w = stripWidth(W), lat = curbOffset(W), only = curbSide(road);
  return (only ? [only] : [1, -1]).map(sgn => ({ line: offsetLine(mid, sgn * lat), half: w / 2, poly: ribbon(mid, w / 2, sgn * lat) }));
}
// 차를 세워 보일 자리: 띠의 가운데 절반에서 원점(가게)에 가장 가까운 점. 띠의 끝에 걸치지 않아 차가 금지 구역 안에 있는 것이 보인다
export function bestOn(strips: Strip[]): XY | null {
  let best: XY | null = null, far = Infinity;
  for (const s of strips) {
    const L = pathLength(s.line), part = cut(s.line, L * 0.25, L * 0.75);
    for (let i = 1; i < part.length; i++) { const m = project([0, 0], part[i - 1], part[i]); if (m.d < far) { far = m.d; best = m.q; } }
  }
  return best;
}
// 그 자리에 세운 차가 띠에 걸리는가
export function onBand(b: Band, p: XY, tol = 0.9) {
  return b.strips.some(s => distToLine(p, s.line) <= s.half + tol);
}

// 갔다가 그대로 되돌아오는 짧은 곁가지(most m까지)를 뺀다. 걷는 길에 뭉친 점처럼 보인다
export function unspur(pts: XY[], most = 25): XY[] {
  const out: XY[] = [];
  for (const p of pts) {
    out.push(p);
    while (out.length >= 3) {
      const [a, b, c] = out.slice(-3) as [XY, XY, XY], u = [b[0] - a[0], b[1] - a[1]] as XY, v = [c[0] - b[0], c[1] - b[1]] as XY, lu = Math.hypot(...u), lv = Math.hypot(...v);
      if (lu > 0.3 && lv > 0.3 && (u[0] * v[0] + u[1] * v[1]) / (lu * lv) > -0.94) break;
      if (lu > 0.3 && lv > 0.3 && Math.min(lu, lv) > most) break;
      out.splice(-2, 1);
    }
  }
  return out;
}
// 가운데에서 r 안에 드는 도막만 남긴다. 선이 나갔다가 다시 들어오면 도막이 여럿이다
export function within(line: XY[], r: number, [cx, cy]: XY = [0, 0]): XY[][] {
  const out: XY[][] = []; let now: XY[] = [];
  const end = () => { if (now.length > 1) out.push(now); now = []; };
  for (let i = 1; i < line.length; i++) {
    const [x1, y1] = line[i - 1], [x2, y2] = line[i], dx = x2 - x1, dy = y2 - y1, a = dx * dx + dy * dy; if (!a) continue;
    const b = (x1 - cx) * dx + (y1 - cy) * dy, c = (x1 - cx) ** 2 + (y1 - cy) ** 2 - r * r, q = b * b - a * c;
    const t0 = q > 0 ? Math.max(0, (-b - Math.sqrt(q)) / a) : 1, t1 = q > 0 ? Math.min(1, (-b + Math.sqrt(q)) / a) : 0;
    if (t1 <= t0) { end(); continue; }
    if (t0 > 0) end();
    if (!now.length) now.push([x1 + dx * t0, y1 + dy * t0]);
    now.push([x1 + dx * t1, y1 + dy * t1]);
    if (t1 < 1) end();
  }
  end();
  return out.filter(p => pathLength(p) >= 5);                              // 토막으로 보이는 짧은 것은 뺀다
}

// 그 선이 그려진 길 위나 길가에 있는가. 지도에 길이 없는 땅(단지 안, 새로 난 길)의 황색선은 빈 땅을 가로지르는 줄로 보여 그리지 않는다
export function onPaved(roads: Road[], pts: XY[]): boolean {
  let on = 0, all = 0;
  for (let i = 1; i < pts.length; i++) for (const t of [0.17, 0.5, 0.83]) {
    const p: XY = [pts[i - 1]![0] + (pts[i]![0] - pts[i - 1]![0]) * t, pts[i - 1]![1] + (pts[i]![1] - pts[i - 1]![1]) * t], n = nearestOnRoads(roads, p, 16); all++;
    if (n && Math.hypot(p[0] - n.p[0], p[1] - n.p[1]) <= widthOf(roads[n.road]!) / 2 + 4) on++;
  }
  return !all || on / all >= 0.5;
}

// 길을 따라 대략 그은 선(주정차 금지 구간)을 가까운 길의 양쪽 길가에 붙인다. 자료의 선은 길 가운데를 따라가서, 그대로 그리면 길 한복판에 놓인다.
// 선 위의 점을 step 미터마다 찍어, reach 안에서 나란히 가는 길마다 그 점을 길 가운데에 내린다. 길마다 이어서 내려앉은 구간을 양쪽 길가로 옮긴다.
// 가운데가 나뉜 큰길은 바깥쪽 길가에만 붙인다.
export function snapToCurbs(roads: Road[], line: XY[], reach = 12, step = 6): XY[][] {
  const L = pathLength(line);
  if (L < 1 || !roads.length) return [];
  const hits = new Map<number, { i: number; s: number }[]>();     // 길 번호 -> 찍은 점의 차례와 그 점이 내려앉은 자리(길의 처음부터 잰 미터)
  const n = Math.max(1, Math.ceil(L / step));
  for (let i = 0; i <= n; i++) {
    const at = along(line, (L * i) / n), ux = Math.cos(at.dir), uy = Math.sin(at.dir), p = at.p;
    for (let r = 0; r < roads.length; r++) {
      const b = boxOf(roads[r]);
      if (Math.hypot(Math.max(b[0] - p[0], 0, p[0] - b[2]), Math.max(b[1] - p[1], 0, p[1] - b[3])) > reach) continue;
      const pts = roads[r].pts;
      let best = Infinity, s = 0, run = 0, par = 0;
      for (let k = 1; k < pts.length; k++) {
        const len = dist(pts[k - 1], pts[k]), m = project(p, pts[k - 1], pts[k]);
        if (m.d < best) { best = m.d; s = run + len * m.t; par = len ? Math.abs(((pts[k][0] - pts[k - 1][0]) * ux + (pts[k][1] - pts[k - 1][1]) * uy) / len) : 0; }
        run += len;
      }
      if (best > reach || par < 0.8) continue;                     // 멀거나, 나란하지 않은 길(가로지르는 길)
      const list = hits.get(r);
      if (list) list.push({ i, s }); else hits.set(r, [{ i, s }]);
    }
  }
  const out: XY[][] = [];
  for (const [r, list] of hits) {
    const road = roads[r], off = widthOf(road) / 2 - 0.2, only = curbSide(road);
    let from = 0;
    for (let k = 1; k <= list.length; k++) {
      if (k < list.length && list[k].i === list[k - 1].i + 1) continue;
      const part = list.slice(from, k); from = k;
      if (part.length < 2) continue;
      const s0 = Math.min(...part.map(h => h.s)), s1 = Math.max(...part.map(h => h.s));
      if (s1 - s0 < 3) continue;
      const mid = cut(road.pts, s0, s1);
      if (mid.length < 2) continue;
      for (const sgn of only ? [only] : [1, -1]) out.push(offsetLine(mid, sgn * off));
    }
  }
  return out;
}
