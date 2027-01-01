// 좌표 계산. 가게 주변 수백 미터만 다루므로 평면으로 어림한다.
export type LngLat = [number, number];
const MY = 110540;                                    // 위도 1도의 미터
const mx = (lat: number) => 111320 * Math.cos((lat * Math.PI) / 180);   // 그 위도에서 경도 1도의 미터

export function meters(a: LngLat, b: LngLat) {
  return Math.hypot((a[0] - b[0]) * mx((a[1] + b[1]) / 2), (a[1] - b[1]) * MY);
}

// 기준점에서 동쪽 dx, 북쪽 dy 미터 떨어진 점
export function offset(p: LngLat, dx: number, dy: number): LngLat {
  return [p[0] + dx / mx(p[1]), p[1] + dy / MY];
}

// 기준점을 원점으로 한 미터 좌표와 그 반대
export function toXY(o: LngLat, p: LngLat): [number, number] {
  return [(p[0] - o[0]) * mx(o[1]), (p[1] - o[1]) * MY];
}
export function fromXY(o: LngLat, x: number, y: number): LngLat {
  return [o[0] + x / mx(o[1]), o[1] + y / MY];
}

// 지도 타일 격자의 칸. grid.pack의 열쇠가 "x/y"다.
export const GRID_Z = 12;
export function tileOf(lng: number, lat: number, z = GRID_Z): [number, number] {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
}

// 점에서 radius 미터 안에 걸치는 칸의 열쇠들. 보통 한두 개다.
export function cellsAround(p: LngLat, radius: number): string[] {
  const keys = new Set<string>();
  for (const dx of [-radius, 0, radius]) for (const dy of [-radius, 0, radius]) {
    const [x, y] = tileOf(...offset(p, dx, dy));
    keys.add(`${x}/${y}`);
  }
  return [...keys];
}

// 반경 r 미터인 원을 다각형으로
export function circle(p: LngLat, r: number, steps = 32): LngLat[] {
  const ring: LngLat[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    ring.push(offset(p, Math.cos(t) * r, Math.sin(t) * r));
  }
  return ring;
}

// 선분 ab 위에서 p에 가장 가까운 점 (미터 좌표)
export function nearestOnSegment(p: [number, number], a: [number, number], b: [number, number]): [number, number, number] {
  const vx = b[0] - a[0], vy = b[1] - a[1], len = vx * vx + vy * vy;
  const t = len ? Math.max(0, Math.min(1, ((p[0] - a[0]) * vx + (p[1] - a[1]) * vy) / len)) : 0;
  const x = a[0] + vx * t, y = a[1] + vy * t;
  return [x, y, Math.hypot(p[0] - x, p[1] - y)];
}

// 걸어서 걸리는 분. 1분에 67m로 어림한다.
export const walkMin = (m: number) => Math.max(1, Math.round(m / 67));
