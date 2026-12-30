// 길가의 황색선(노면 표시). 굽는 스크립트와 화면이 이 파일 하나를 함께 쓴다.
//   1: 황색 점선 = 주차 금지(5분 안에 떠나는 정차는 된다)
//   2: 황색 실선·복선 = 주차와 정차 모두 금지(실선은 표지판에 적힌 시간에만 허용하기도 한다)
// 자료가 있는 곳은 지도에 노란 선으로 그린다. 지금은 서울시 차선 자료뿐이다.
import { DEFAULT_COND, type Cond } from './fines';
import { nearestOnSegment, toXY, type LngLat } from './geo';

export type CurbKind = 1 | 2;
export type CurbLine = { k: CurbKind; pts: LngLat[] };
// lines.pack 조각. 선 하나는 [종류, x0, y0, dx, dy, ...]: 칸의 왼쪽 위 모서리에서 잰 첫 점과, 앞 점에서 잰 다음 점들(단위는 100만분의 1도)
export type LineCell = { src: string[]; asOf: string; l: number[][] };
export type LinesMeta = { asOf: string; lines: number; park: number; stop: number; km: number; cells: number; sources: { name: string; title: string; asOf: string; lines: number }[] };

export const LINE_NEAR = 15;                 // 가게에서 이만큼 안에 황색선이 있으면 '가게 옆 길가에 황색선이 있다'고 한다
export const LINE_Z = 14;                    // 칸의 크기: 지도 타일 확대 14 (서울에서 한 변이 1.9km쯤)
export const LINE_PIECE = 150;               // 긴 선은 이 길이(m)로 잘라 담는다. 칸을 고를 때 이만큼 넉넉히 잡는다
const UNIT = 1e6;

export function lineCell(lng: number, lat: number): [number, number] {
  const n = 2 ** LINE_Z, r = (lat * Math.PI) / 180;
  return [Math.floor(((lng + 180) / 360) * n), Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n)];
}
// 칸의 왼쪽 위 모서리. 굽는 쪽과 푸는 쪽이 같은 정수를 쓰도록 여기서만 셈한다.
export function cellOrigin(x: number, y: number): [number, number] {
  const n = 2 ** LINE_Z;
  return [Math.round((x / n * 360 - 180) * UNIT), Math.round((Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180 / Math.PI) * UNIT)];
}
export function packLine(k: CurbKind, pts: LngLat[], x: number, y: number): number[] {
  const [ox, oy] = cellOrigin(x, y), out: number[] = [k];
  let px = ox, py = oy;
  for (const [lng, lat] of pts) { const qx = Math.round(lng * UNIT), qy = Math.round(lat * UNIT); out.push(qx - px, qy - py); px = qx; py = qy; }
  return out;
}
export function unpackCell(key: string, c: LineCell | undefined): CurbLine[] {
  if (!c) return [];
  const [x, y] = key.split('/').map(Number), [ox, oy] = cellOrigin(x, y);
  return c.l.map(row => {
    const pts: LngLat[] = [];
    let px = ox, py = oy;
    for (let i = 1; i + 1 < row.length; i += 2) { px += row[i]; py += row[i + 1]; pts.push([px / UNIT, py / UNIT]); }
    return { k: row[0] as CurbKind, pts };
  });
}
// 점에서 radius 미터 안에 걸치는 칸의 열쇠들
export function lineCellsAround(p: LngLat, radius: number): string[] {
  const R = radius + LINE_PIECE, dLat = R / 110540, dLng = R / (111320 * Math.cos((p[1] * Math.PI) / 180));
  const [x0, y0] = lineCell(p[0] - dLng, p[1] + dLat), [x1, y1] = lineCell(p[0] + dLng, p[1] - dLat);
  const keys: string[] = [];
  for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) keys.push(`${x}/${y}`);
  return keys;
}

// 가게 옆 길가의 황색선. 가게 자리에서 within 미터 안에 실선이 있으면 실선(2), 점선만 있으면 점선(1), 없으면 0.
// 빌드 스크립트(목록의 딱지)와 가게 화면(한 줄 답)이 같은 셈을 쓴다.
export function nearLine(p: LngLat, lines: CurbLine[], within = LINE_NEAR): CurbKind | 0 {
  let found: CurbKind | 0 = 0;
  for (const l of lines) {
    if (l.k <= found) continue;
    const pts = l.pts.map(q => toXY(p, q));
    for (let i = 1; i < pts.length; i++) {
      if (nearestOnSegment([0, 0], pts[i - 1], pts[i])[2] <= within) { found = l.k; break; }
    }
    if (found === 2) break;
  }
  return found;
}

// 황색선 구간에 세웠을 때의 과태료(만 원). 일반 주정차 위반 금액이다: 승용차 4만 원, 승합차와 2시간 넘게는 1만 원씩 더.
export function lineAmount(c: Cond = DEFAULT_COND): number {
  return 4 + (c.vehicle === 'van' ? 1 : 0) + (c.stay === 'long' ? 1 : 0);
}
export const LINE_NAME: Record<CurbKind, string> = { 1: '황색 점선', 2: '황색 실선' };
export const LINE_RULE: Record<CurbKind, string> = { 1: '주차 금지', 2: '주정차 금지' };
