// 길 위의 계산: 가장 가까운 길, 길을 따라가는 경로, 금지 구역 띠
import { describe, expect, it } from 'vitest';
import { along, bandFor, buildGraph, link, nearestOnRoads, onBand, pathLength, ribbon, route, smooth, type Road, type XY } from '@/lib/roads';

const road = (cls: string, ...pts: XY[]): Road => ({ pts, cls });
// 동서로 난 큰길(y=0)과, 가운데(x=50)에서 북쪽으로 올라가는 골목. 큰길에는 그 자리에 꼭짓점이 없다.
const tee = [road('primary', [0, 0], [100, 0]), road('minor', [50, 0], [50, 80])];
const area = (poly: XY[]) => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;

describe('가장 가까운 길', () => {
  it('길 옆의 점은 길 위로 내린다', () => {
    const n = nearestOnRoads(tee, [20, 6])!;
    expect(n.p).toEqual([20, 0]); expect(n.d).toBeCloseTo(6); expect(n.road).toBe(0);
  });
  it('너무 멀면 없다고 한다', () => { expect(nearestOnRoads(tee, [20, 60], 25)).toBeNull(); });
});

describe('길 잇기', () => {
  it('골목이 큰길에 닿는 자리에 꼭짓점을 넣는다', () => {
    const linked = link(tee);
    expect(linked[0].pts).toEqual([[0, 0], [50, 0], [100, 0]]);
  });
  it('가운데끼리 엇갈리는 두 길도 만나게 한다', () => {
    const linked = link([road('minor', [0, 0], [100, 0]), road('minor', [40, -30], [40, 30])]);
    expect(linked[0].pts).toContainEqual([40, 0]); expect(linked[1].pts).toContainEqual([40, 0]);
  });
  it('다리는 아래 길과 만나지 않는다', () => {
    const linked = link([road('minor', [0, 0], [100, 0]), { pts: [[40, -30], [40, 30]], cls: 'primary', lift: true }]);
    expect(linked[0].pts).toHaveLength(2);
  });
});

describe('길 따라 가기', () => {
  const linked = link(tee), g = buildGraph(linked);
  it('골목에서 큰길로 모퉁이를 돌아 간다', () => {
    const a = nearestOnRoads(linked, [50, 60])!, b = nearestOnRoads(linked, [90, 0])!;
    const pts = route(g, a, b)!;
    expect(pts).toEqual([[50, 60], [50, 0], [90, 0]]);
    expect(pathLength(pts)).toBeCloseTo(100);
  });
  it('같은 선분 위면 곧장 간다', () => {
    const a = nearestOnRoads(linked, [10, 0])!, b = nearestOnRoads(linked, [30, 0])!;
    expect(route(g, a, b)).toEqual([[10, 0], [30, 0]]);
  });
  it('이어지지 않은 길로는 가지 못한다', () => {
    const apart = link([...tee, road('minor', [300, 300], [400, 300])]), g2 = buildGraph(apart);
    expect(route(g2, nearestOnRoads(apart, [10, 0])!, nearestOnRoads(apart, [350, 300])!)).toBeNull();
  });
  it('타일 경계에서 1m쯤 어긋난 길도 이어진 것으로 본다', () => {
    const split = link([road('minor', [0, 0], [50, 0]), road('minor', [50.6, 0.4], [100, 0])]), g2 = buildGraph(split);
    expect(route(g2, nearestOnRoads(split, [10, 0])!, nearestOnRoads(split, [90, 0])!)).not.toBeNull();
  });
  it('모퉁이를 둥글게 깎아도 처음과 끝은 그대로다', () => {
    const s = smooth([[50, 60], [50, 0], [90, 0]]);
    expect(s[0]).toEqual([50, 60]); expect(s[s.length - 1]).toEqual([90, 0]); expect(s.length).toBeGreaterThan(3);
    expect(pathLength(s)).toBeLessThan(100);
  });
  it('길을 따라 간 거리만큼의 자리와 방향을 준다', () => {
    const at = along([[50, 60], [50, 0], [90, 0]], 70);
    expect(at.p[0]).toBeCloseTo(60); expect(at.p[1]).toBeCloseTo(0); expect(at.dir).toBeCloseTo(0);
  });
});

describe('금지 구역 띠', () => {
  it('횡단보도는 길 전체를 앞뒤 5m 덮는다', () => {
    const b = bandFor(tee, [30, 2], 5, true)!;
    expect(pathLength(b.line)).toBeCloseTo(10);
    expect(area(b.poly)).toBeCloseTo(10 * 20, 0);                    // 큰길 폭 20m
    expect(b.mid).toEqual([30, 0]);
  });
  it('정류소는 넓은 길에서 그쪽 차로만 덮는다', () => {
    const b = bandFor(tee, [30, 9], 10, false)!;                     // 길의 북쪽 가
    expect(area(b.poly)).toBeCloseTo(20 * 10, 0);
    expect(b.mid[1]).toBeCloseTo(5);
    expect(Math.min(...b.poly.map(p => p[1]))).toBeCloseTo(0);
  });
  it('좁은 길은 전체를 덮는다', () => {
    const b = bandFor(tee, [53, 40], 5, false)!;
    expect(area(b.poly)).toBeCloseTo(10 * 7.5, 0);
  });
  it('길 끝에서는 남은 만큼만 덮는다', () => { expect(pathLength(bandFor(tee, [2, 1], 10, true)!.line)).toBeCloseTo(12); });
  it('가까운 길이 없으면 띠를 만들지 않는다', () => { expect(bandFor(tee, [20, 60], 5, true)).toBeNull(); });
  it('차가 띠 위에 섰는지 본다', () => {
    const b = bandFor(tee, [30, 2], 5, true)!;
    expect(onBand(b, [33, 0])).toBe(true); expect(onBand(b, [45, 0])).toBe(false);
  });
  it('띠는 닫힌 다각형이다', () => { const r = ribbon([[0, 0], [10, 0]], 2); expect(r[0]).toEqual(r[r.length - 1]); expect(area(r)).toBeCloseTo(40); });
});
