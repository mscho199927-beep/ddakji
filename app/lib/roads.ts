// 길 위에서 하는 계산: 가장 가까운 길, 길을 따라가는 경로, 금지 구역을 길 따라 그리는 띠.
// 좌표는 모두 가게를 원점으로 한 미터다(x는 동쪽, y는 북쪽).
export type XY = [number, number];
export type Road = { pts: XY[]; cls: string; lift?: boolean };          // lift: 다리나 굴. 겹쳐 보여도 다른 길과 만나지 않는다
export type OnRoad = { p: XY; road: number; seg: number; t: number; d: number };   // seg번째 꼭짓점으로 끝나는 선분 위, t는 0~1

// 길의 폭(m). 지도에 그리는 폭과 띠의 폭이 함께 쓴다.
export const ROAD_WIDTH: Record<string, number> = { motorway: 24, trunk: 22, primary: 20, secondary: 15, tertiary: 11, minor: 7.5, service: 5, track: 4 };
export const widthOf = (cls: string) => ROAD_WIDTH[cls] ?? 7.5;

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

export function nearestOnRoads(roads: Road[], p: XY, maxD = Infinity): OnRoad | null {
  let best: OnRoad | null = null;
  for (let r = 0; r < roads.length; r++) {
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

// 길 위의 두 점 사이를 길을 따라가는 가장 짧은 꺾은선. 이어진 길이 없으면 null.
export function route(g: Graph, a: OnRoad, b: OnRoad): XY[] | null {
  if (a.road === b.road && a.seg === b.seg) return [a.p, b.p];
  const N = g.nodes.length, S = N, T = N + 1;
  const ends = (o: OnRoad): [number, number][] => {
    const u = g.ids[o.road][o.seg - 1], v = g.ids[o.road][o.seg];
    return [[u, dist(o.p, g.nodes[u])], [v, dist(o.p, g.nodes[v])]];
  };
  const out = ends(a), into = new Map<number, number>();
  for (const [n, w] of ends(b)) into.set(n, Math.min(w, into.get(n) ?? Infinity));
  const best = new Float64Array(N + 2).fill(Infinity), prev = new Int32Array(N + 2).fill(-1);
  const heap: [number, number][] = [[0, S]];                          // [거리, 마디]. 작은 것이 위로 오는 더미
  best[S] = 0;
  const push = (it: [number, number]) => {
    heap.push(it);
    for (let i = heap.length - 1; i > 0;) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ;) {
        const l = i * 2 + 1, r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]]; i = m;
      }
    }
    return top;
  };
  while (heap.length) {
    const [d, u] = pop();
    if (d > best[u]) continue;
    if (u === T) break;
    const edges: [number, number][] = u === S ? out : g.adj[u];
    for (const [v, w] of edges) if (d + w < best[v]) { best[v] = d + w; prev[v] = u; push([d + w, v]); }
    const w = u === S ? undefined : into.get(u);
    if (w !== undefined && d + w < best[T]) { best[T] = d + w; prev[T] = u; push([d + w, T]); }
  }
  if (!Number.isFinite(best[T])) return null;
  const pts: XY[] = [b.p];
  for (let u = prev[T]; u !== -1 && u !== S; u = prev[u]) pts.push(g.nodes[u]);
  pts.push(a.p);
  pts.reverse();
  return pts.filter((p, i) => i === 0 || dist(p, pts[i - 1]) > 0.05);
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
export function ribbon(line: XY[], half: number, shift = 0): XY[] {
  const n = line.length, left: XY[] = [], right: XY[] = [];
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
    left.push([line[i][0] + nx * (shift + half), line[i][1] + ny * (shift + half)]);
    right.push([line[i][0] + nx * (shift - half), line[i][1] + ny * (shift - half)]);
  }
  const poly = [...left, ...right.reverse()];
  poly.push(poly[0]);
  return poly;
}

// 금지 구역 한 곳을 길 위의 띠로 바꾼다. 그 점에서 가장 가까운 길을 따라 앞뒤로 r 미터.
// 횡단보도는 길 전체를 덮고(whole), 정류소와 소방시설은 넓은 길에서 그쪽 차로만 덮는다.
export type Band = { line: XY[]; poly: XY[]; mid: XY; road: number };
export function bandFor(roads: Road[], z: XY, r: number, whole: boolean, reach = 25): Band | null {
  const o = nearestOnRoads(roads, z, reach);
  if (!o) return null;
  const pts = roads[o.road].pts;
  const walk = (from: number, step: 1 | -1) => {
    const got: XY[] = [];
    let left = r, cur = o.p;
    for (let i = from; i >= 0 && i < pts.length && left > 0; i += step) {
      const d = dist(cur, pts[i]);
      if (d >= left) { got.push(lerp(cur, pts[i], left / d)); left = 0; } else { if (d > 0.05) got.push(pts[i]); left -= d; cur = pts[i]; }
    }
    return got;
  };
  const line = [...walk(o.seg - 1, -1).reverse(), o.p, ...walk(o.seg, 1)];
  if (line.length < 2 || pathLength(line) < 1) return null;
  const W = widthOf(roads[o.road].cls), a = pts[o.seg - 1], b = pts[o.seg];
  let half = W / 2, shift = 0;
  if (!whole && W >= 11) {
    const side = Math.sign((b[0] - a[0]) * (z[1] - a[1]) - (b[1] - a[1]) * (z[0] - a[0])) || 1;     // 구역의 점이 길의 왼쪽이면 +1
    half = W / 4; shift = side * (W / 4);
  }
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const mid: XY = [o.p[0] + (-(b[1] - a[1]) / len) * shift, o.p[1] + ((b[0] - a[0]) / len) * shift];
  return { line, poly: ribbon(line, half, shift), mid, road: o.road };
}

// 차가 띠 위에 섰는가. 차는 길 가운데 선에 붙어 다니므로 띠의 가운데 선까지의 거리로 본다.
export function onBand(b: Band, p: XY, tol = 2.5) {
  for (let i = 1; i < b.line.length; i++) if (project(p, b.line[i - 1], b.line[i]).d <= tol) return true;
  return false;
}
