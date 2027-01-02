// 지도 위의 가게 이름표와 까닭 표시를 놓을 자리를 고른다. 화면의 px로 셈한다.
// 실제 지도(DoorMap)와 첫 화면의 밑그림(tools/scene.ts)이 함께 써서, 밑그림 위에 지도가 떠도 둘이 같은 자리에 온다.
export type P = [x: number, y: number];
export type Box = { left: number; right: number; top: number; bottom: number };
export type Body = { a: P; b: P; r: number };                            // 차: 앞뒤의 둥근 끝의 가운데와 굵기의 절반

export const NAME_H = 32, GAP = 12;                                      // 이름표의 높이, 가게 점에서 이름표까지
export const APART = 26;                                                 // 까닭 표시 하나가 들어갈 만큼
export const PIN = 13, TIP = PIN * Math.SQRT2;                           // 까닭 표시(꼬리 달린 동그라미)의 반지름, 가운데에서 꼬리 끝까지

export const bodyOf = (at: P, head: P, len: number, fat = 0.23): Body => { const r = len * fat, h = len / 2 - r; return { a: [at[0] + head[0] * h, at[1] + head[1] * h], b: [at[0] - head[0] * h, at[1] - head[1] * h], r }; };
export const cross = (a: Box, b: Box, pad = 0) => a.left < b.right + pad && a.right > b.left - pad && a.top < b.bottom + pad && a.bottom > b.top - pad;
export const around = ([x, y]: P, w: number, h = w): Box => ({ left: x - w / 2, right: x + w / 2, top: y - h / 2, bottom: y + h / 2 });
// 점에서 차의 겉까지, 상자에서 차의 겉까지. 겹치면 0보다 작다
const along = (c: Body, t: number): P => [c.a[0] + (c.b[0] - c.a[0]) * t, c.a[1] + (c.b[1] - c.a[1]) * t];
function far(p: P, c: Body) { const dx = c.b[0] - c.a[0], dy = c.b[1] - c.a[1], n = dx * dx + dy * dy, t = n ? Math.max(0, Math.min(1, ((p[0] - c.a[0]) * dx + (p[1] - c.a[1]) * dy) / n)) : 0, q = along(c, t); return Math.hypot(p[0] - q[0], p[1] - q[1]) - c.r; }
const boxFar = (b: Box, c: Body) => Math.min(...[0, 0.25, 0.5, 0.75, 1].map(t => { const [x, y] = along(c, t); return Math.hypot(Math.max(b.left - x, 0, x - b.right), Math.max(b.top - y, 0, y - b.bottom)); })) - c.r;

type Rule = { car: Body | null; free?: (b: Box) => boolean; cost?: (b: Box) => number };      // free: 놓아도 되는 자리인가(단추와 딱지에 가리지 않는가), cost: 걷는 길을 얼마나 덮는가
// 이름표의 가운데(가게 점에서 몇 px). 점 위, 차의 반대쪽 옆, 점 아래, 차 쪽 옆의 차례로 보고, 걷는 길을 가장 덜 덮는 곳에 놓는다
// spot이 있으면 그 시설을 가리키는 까닭 표시까지 깨끗이 놓이는 자리를 먼저 고른다. 점에 붙은 자리에서는 까닭 표시와 겹치면 한 칸(APART) 떨어진 자리까지 본다
export function nameSpot(dot: P, w: number, rule: Rule, spot: P | null = null): P {
  const { car, free, cost } = rule, up = GAP + NAME_H / 2, side = GAP + w / 2, lean = w / 2 - 12, away = car && (car.a[0] + car.b[0]) / 2 < dot[0] ? 1 : -1;
  const ring = (d: number): P[] => [[0, -up - d], [away * (side + d), 0], [0, up + d], [-away * (side + d), 0], [away * lean, -up - d], [away * lean, up + d]], tries = [...ring(0), ...(spot ? ring(APART) : [])];
  const good = tries.map((t, i) => { const b = around([dot[0] + t[0], dot[1] + t[1]], w, NAME_H); return { t, b, n: (cost?.(b) ?? 0) * 10 + i, ok: (!car || boxFar(b, car) > 3) && (free?.(b) ?? true) }; }).filter(o => o.ok).sort((p, q) => p.n - q.n);
  return (spot && good.find(o => pinSpot(spot, rule, [o.b, around(dot, 14)]).clear)?.t) || (good[0]?.t ?? tries[0]!);
}
// 까닭 표시: 꼬리 끝을 그 시설의 자리에 두고, 몸은 차의 바깥쪽으로 눕힌다. 차나 이름표를 덮으면 조금씩 돌린다. at은 동그라미의 가운데, turn은 꼬리가 가리키는 쪽(도), clear는 아무것도 덮지 않는가
export function pinSpot(spot: P, { car, free }: Rule, avoid: Box[] = []): { at: P; turn: number; clear: boolean } {
  const mid: P = car ? along(car, 0.5) : [spot[0], spot[1] + 1], base = Math.hypot(spot[0] - mid[0], spot[1] - mid[1]) > 2 ? Math.atan2(spot[1] - mid[1], spot[0] - mid[0]) : -Math.PI / 2;
  let first: { at: P; turn: number; clear: boolean } | null = null;
  for (const d of [0, 20, -20, 40, -40, 60, -60, 80, -80, 100, -100, 125, -125, 150, -150, 180]) {
    const t = base + (d * Math.PI) / 180, u: P = [Math.cos(t), Math.sin(t)]; let out = 0;
    if (car) while (out < 40 && far([spot[0] + u[0] * out, spot[1] + u[1] * out], car) < 0) out++;          // 시설이 차 그림 밑에 깔렸으면 꼬리 끝을 차의 가장자리까지 낸다
    const at: P = [spot[0] + u[0] * (out + TIP), spot[1] + u[1] * (out + TIP)], b = around(at, PIN * 2), one = { at, turn: (t * 180) / Math.PI + 180, clear: false };
    first ??= one;
    if ((!car || far(at, car) >= PIN - 1) && !avoid.some(o => cross(b, o, 2)) && (free?.(b) ?? true)) return { ...one, clear: true };
  }
  return first!;
}
// 가게 점을 [0, 0]에 두고 이름표, 차, 까닭 표시를 모두 놓은 모습. box는 그 전체가 차지하는 자리다. 지도의 가운데를 여기에 맞춘다
export function arrange(w: number, car: Body, spot: P | null) {
  const name = nameSpot([0, 0], w, { car }, spot), tag = around(name, w, NAME_H), dot = around([0, 0], 14), pin = spot && pinSpot(spot, { car }, [tag, dot]);
  const all = [tag, dot, around(car.a, car.r * 2), around(car.b, car.r * 2), ...(pin ? [around(pin.at, PIN * 2)] : [])];
  return { name, pin, box: { left: Math.min(...all.map(b => b.left)), right: Math.max(...all.map(b => b.right)), top: Math.min(...all.map(b => b.top)), bottom: Math.max(...all.map(b => b.bottom)) } };
}

// 가게와 댈 주차장을 함께 보일 때의 배율(px/m)과 가게 점의 자리(px). 차와 가게에 이름표를 위, 아래, 옆으로 붙여 보고, 지도 위의 단추와 딱지에 가리지 않으면서 가장 가까이 볼 수 있는 모습을 고른다.
//   way: 가게(0, 0)에서 주차장까지의 길(m. 동쪽과 북쪽이 +), 끝점이 차가 선 자리. free: 이름표와 길을 놓아도 되는 자리, most: 이보다 가까이 보지 않는 배율
export const SIDES = ['', 'right', 'left', 'down'] as const;              // 차에 붙는 이름표의 자리. 빈 글자는 위
export type Both = { k: number; shop: P; tag: (typeof SIDES)[number]; name: P };
export function frameBoth(way: P[], tag: P, name: number, free: Box, most: number, car = 24): Both | null {
  const W = free.right - free.left, H = free.bottom - free.top, [cx, cy] = way[way.length - 1]!, up = car * 0.5 + 8, side = car * 0.75 + 8, xs = way.map(p => p[0]), ys = way.map(p => -p[1]);
  const at = (b: Box, x: number, y: number): Box => ({ left: b.left + x, right: b.right + x, top: b.top + y, bottom: b.bottom + y }), join = (a: Box, b: Box): Box => ({ left: Math.min(a.left, b.left), right: Math.max(a.right, b.right), top: Math.min(a.top, b.top), bottom: Math.max(a.bottom, b.bottom) });
  // 한 방향의 배율 한계: 차 쪽의 끝, 가게 쪽의 끝, 길의 끝이 모두 room 안에 들어야 한다. 저마다 [px, m]이라 자리는 px + m*k 다
  const limit = (lo: P[], hi: P[], room: number) => Math.min(...lo.flatMap(l => hi.map(h => { const px = h[0] - l[0], m = h[1] - l[1]; return m > 1e-6 ? (room - px) / m : px > room ? -1 : Infinity; })));
  const dot = around([0, 0], 14), body = around([0, 0], car + 4), names: P[] = [[0, -(GAP + NAME_H / 2)], [GAP + name / 2, 0], [-(GAP + name / 2), 0], [0, GAP + NAME_H / 2]];
  let best: (Both & { score: number }) | null = null;
  for (const t of SIDES) for (const n of names) {
    const tb = at(around([0, 0], tag[0], tag[1]), t === 'right' ? side + tag[0] / 2 : t === 'left' ? -side - tag[0] / 2 : 0, t === '' ? -up - tag[1] / 2 : t === 'down' ? up + tag[1] / 2 : 0), c = join(body, tb), nb = around(n, name, NAME_H), s = join(dot, nb);
    const k = Math.min(most, limit([[c.left, cx], [s.left, 0], [-6, Math.min(...xs)]], [[c.right, cx], [s.right, 0], [6, Math.max(...xs)]], W), limit([[c.top, -cy], [s.top, 0], [-6, Math.min(...ys)]], [[c.bottom, -cy], [s.bottom, 0], [6, Math.max(...ys)]], H));
    if (!(k > 0)) continue;
    const x = cx * k, y = -cy * k, T = at(tb, x, y);
    if (cross(T, nb, 4) || cross(T, dot, 2) || cross(at(body, x, y), nb, 2)) continue;
    const over = way.filter((_, i) => i > 0 && i < way.length - 1).filter(p => { const q = around([p[0] * k, -p[1] * k], 6); return cross(q, T) || cross(q, nb); }).length / way.length;      // 이름표가 길을 얼마나 덮는가
    const all = join(join(at(c, x, y), s), { left: Math.min(...xs) * k - 6, right: Math.max(...xs) * k + 6, top: Math.min(...ys) * k - 6, bottom: Math.max(...ys) * k + 6 }), score = k * (1 - 0.6 * over);
    if (!best || score > best.score * 1.02) best = { k, tag: t, name: n, score, shop: [(free.left + free.right) / 2 - (all.left + all.right) / 2, (free.top + free.bottom) / 2 - (all.top + all.bottom) / 2] };
  }
  return best && { k: best.k, shop: best.shop, tag: best.tag, name: best.name };
}
