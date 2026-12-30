import { describe, expect, it } from 'vitest';
import { cellOrigin, lineAmount, lineCell, lineCellsAround, nearLine, packLine, unpackCell, type CurbLine, type LineCell } from '@/lib/curb';
import { meters, offset, type LngLat } from '@/lib/geo';
import { simplify, tmToLngLat } from '../../tools/shp';

describe('황색선 묶음', () => {
  const pts: LngLat[] = [[126.990512, 37.566301], [126.990918, 37.566322], [126.991405, 37.566149]];
  it('담았다가 풀면 10cm 안에서 같다', () => {
    const [x, y] = lineCell(...pts[0]);
    const cell: LineCell = { src: ['서울특별시'], asOf: '2021-07-30', l: [packLine(2, pts, x, y), packLine(1, [...pts].reverse(), x, y)] };
    const back = unpackCell(`${x}/${y}`, cell);
    expect(back.map(l => l.k)).toEqual([2, 1]);
    back[0].pts.forEach((p, i) => expect(meters(p, pts[i])).toBeLessThan(0.1));
    back[1].pts.forEach((p, i) => expect(meters(p, pts[pts.length - 1 - i])).toBeLessThan(0.1));
  });
  it('칸의 모서리는 그 칸 안의 점보다 왼쪽 위다', () => {
    const [x, y] = lineCell(...pts[0]), [ox, oy] = cellOrigin(x, y);
    expect(ox / 1e6).toBeLessThanOrEqual(pts[0][0]);
    expect(oy / 1e6).toBeGreaterThanOrEqual(pts[0][1]);
    expect(lineCell(ox / 1e6 + 1e-5, oy / 1e6 - 1e-5)).toEqual([x, y]);
  });
  it('둘레의 칸은 점이 든 칸을 꼭 담고, 750m에서도 아홉 칸을 넘지 않는다', () => {
    const [x, y] = lineCell(...pts[0]);
    for (const r of [150, 450, 750]) {
      const keys = lineCellsAround(pts[0], r);
      expect(keys).toContain(`${x}/${y}`);
      expect(keys.length).toBeLessThanOrEqual(9);
    }
  });
  it('과태료는 승용차 4만 원에서 시작한다', () => {
    expect(lineAmount()).toBe(4);
    expect(lineAmount({ vehicle: 'van', time: 'day', stay: 'long' })).toBe(6);
  });
});

describe('가게 옆 길가의 황색선', () => {
  const shop: LngLat = [126.99, 37.566];
  const at = (k: 1 | 2, dy: number): CurbLine => ({ k, pts: [offset(shop, -40, dy), offset(shop, 40, dy)] });      // 가게에서 북쪽으로 dy 미터 떨어진 동서 방향의 선
  it('15m 안에 선이 없으면 0', () => {
    expect(nearLine(shop, [])).toBe(0);
    expect(nearLine(shop, [at(2, 16), at(1, -20)])).toBe(0);
  });
  it('점선만 있으면 점선, 실선이 함께 있으면 실선', () => {
    expect(nearLine(shop, [at(1, 9)])).toBe(1);
    expect(nearLine(shop, [at(1, 4), at(2, 14)])).toBe(2);
    expect(nearLine(shop, [at(2, 14), at(1, 4)])).toBe(2);
  });
  it('선의 끝에서 벗어난 자리는 세지 않는다', () => {
    const away: CurbLine = { k: 2, pts: [offset(shop, 30, 5), offset(shop, 90, 5)] };
    expect(nearLine(shop, [away])).toBe(0);
    expect(nearLine(shop, [away], 31)).toBe(2);
  });
});

describe('공간정보 파일 읽기', () => {
  it('중부원점 평면 좌표를 경도·위도로 바꾼다', () => {          // 기준값은 PROJ(EPSG:5186 -> 4326)로 셈한 것
    const cases: [number, number, number, number][] = [[200000, 600000, 127, 38], [198000, 551000, 126.977364397, 37.558525785], [216461, 565991.4, 127.186639305, 37.693450798], [150000, 450000, 126.440851659, 36.647138399]];
    for (const [x, y, lng, lat] of cases) {
      const [a, b] = tmToLngLat(x, y);
      expect(Math.abs(a - lng)).toBeLessThan(1e-8);
      expect(Math.abs(b - lat)).toBeLessThan(1e-8);
    }
  });
  it('곧은 선의 가운데 점은 지우고 꺾이는 점은 남긴다', () => {
    expect(simplify([[0, 0], [5, 0.1], [10, 0], [10, 8]], 0.3)).toEqual([[0, 0], [10, 0], [10, 8]]);
    expect(simplify([[0, 0], [5, 2], [10, 0]], 0.3)).toHaveLength(3);
  });
});
