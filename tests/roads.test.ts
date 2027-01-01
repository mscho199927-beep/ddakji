// 길 위의 계산: 가장 가까운 길, 길을 따라가는 경로, 금지 구역 띠
import { describe, expect, it } from 'vitest';
import { along, bandFor, buildGraph, curbOffset, curbStrips, cut, distToLine, link, nearestOnRoads, offsetLine, onBand, pathLength, ribbon, route, smooth, snapToCurbs, spread, stripWidth, unspur, widthOf, type Road, type XY } from '@/lib/roads';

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
  it('한 번에 센 거리가 자리마다 길을 찾아 잰 것과 같다', () => {
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const mesh: Road[] = [];
    for (let i = 0; i < 9; i++) { const v = i * 40 + rnd() * 18; mesh.push(road('minor', [-5, v], [180, v + rnd() * 12], [345, v]), road('minor', [v, -5], [v + rnd() * 9, 170], [v, 345])); }
    const roads = link(mesh), net = buildGraph(roads), to = nearestOnRoads(roads, [171, 166])!, far = spread(net, to);
    for (let i = 0; i < 60; i++) {
      const from = nearestOnRoads(roads, [rnd() * 340, rnd() * 340])!, way = route(net, from, to)!;
      expect(Math.abs(far(from) - pathLength(way))).toBeLessThan(3);                       // 1.2m 안의 꼭짓점을 한 마디로 묶으므로 모퉁이마다 조금 다를 수 있다
    }
    const apart = link([...tee, road('minor', [300, 300], [400, 300])]);
    expect(spread(buildGraph(apart), nearestOnRoads(apart, [10, 0])!)(nearestOnRoads(apart, [350, 300])!)).toBe(Infinity);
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
  it('횡단보도는 길 전체를 앞뒤 5m 덮고 줄무늬가 있다', () => {
    const b = bandFor(tee, [30, 2], 5, true)!;
    expect(b.strips).toHaveLength(1);
    expect(pathLength(b.strips[0].line)).toBeCloseTo(10);
    expect(area(b.strips[0].poly)).toBeCloseTo(10 * 20, 0);                    // 큰길 폭 20m
    expect(b.mid).toEqual([30, 0]);
    expect(b.bars.length).toBeGreaterThan(10);
  });
  it('정류소는 넓은 길에서 그쪽 길가에만 붙는다', () => {
    const b = bandFor(tee, [30, 12], 10, false)!;                               // 길의 북쪽 인도
    expect(b.strips).toHaveLength(1);
    const ys = b.strips[0].poly.map(p => p[1]);
    expect(Math.max(...ys)).toBeCloseTo(10); expect(Math.min(...ys)).toBeCloseTo(10 - stripWidth(20));   // 길가에서 안쪽으로 띠 폭만큼
    expect(pathLength(b.strips[0].line)).toBeGreaterThan(19);                  // 앞뒤 10m에 가깝다
    expect(b.mid[1]).toBeCloseTo(curbOffset(20));
  });
  it('길 가운데에 찍힌 소방시설은 양쪽 길가에 붙는다', () => {
    const b = bandFor(tee, [50, 40], 5, false)!;                                // 골목 한가운데
    expect(b.strips).toHaveLength(2);
    const xs = b.strips.map(s => s.line[0][0]).sort((p, q) => p - q);
    expect(xs[0]).toBeCloseTo(50 - curbOffset(7.5)); expect(xs[1]).toBeCloseTo(50 + curbOffset(7.5));
  });
  it('골목 인도에 있는 소방시설은 그쪽에만 붙는다', () => {
    const b = bandFor(tee, [54.5, 40], 5, false)!;                              // 골목(폭 7.5m)의 동쪽 가
    expect(b.strips).toHaveLength(1);
    expect(b.strips[0].line[0][0]).toBeGreaterThan(50);
  });
  it('아주 좁은 길에서는 건너편에도 짧게 붙는다', () => {
    const lane = [road('service', [0, 0], [0, 60])];                            // 폭 5m
    const b = bandFor(lane, [3.2, 30], 5, false)!;
    expect(b.strips).toHaveLength(2);
    expect(pathLength(b.strips[1].line)).toBeLessThan(pathLength(b.strips[0].line));
  });
  it('가운데가 나뉜 큰길의 한쪽 차로에서는 바깥쪽 길가에만 붙는다', () => {
    const east: Road[] = [{ pts: [[0, 0], [100, 0]], cls: 'primary', one: 1 }];   // 동쪽으로 달리는 차로. 오른쪽(남쪽)이 길가, 왼쪽(북쪽)이 분리대
    expect(widthOf(east[0])).toBeCloseTo(12);
    const curb = bandFor(east, [30, -7], 5, false)!;
    expect(curb.strips).toHaveLength(1); expect(curb.strips[0].line[0][1]).toBeCloseTo(-curbOffset(12));
    expect(bandFor(east, [30, 4], 5, false)!.strips).toHaveLength(0);              // 분리대 쪽 시설
    expect(bandFor([{ pts: [[0, 0], [100, 0]], cls: 'minor', one: 1 }], [30, 4.5], 5, false)!.strips).toHaveLength(1);   // 일방통행 골목은 그대로
  });
  it('길 끝에서는 남은 만큼만 덮는다', () => { expect(pathLength(bandFor(tee, [2, 1], 10, true)!.strips[0].line)).toBeCloseTo(12); });
  it('가까운 길이 없으면 띠를 만들지 않는다', () => { expect(bandFor(tee, [20, 60], 5, true)).toBeNull(); });
  it('띠가 붙은 길가에 세운 차만 걸린다', () => {
    const b = bandFor(tee, [30, 12], 10, false)!;                               // 북쪽 길가의 정류소
    expect(onBand(b, [30, curbOffset(20)])).toBe(true);
    expect(onBand(b, [38, curbOffset(20)])).toBe(true);
    expect(onBand(b, [30, -curbOffset(20)])).toBe(false);                       // 건너편 길가
    expect(onBand(b, [45, curbOffset(20)])).toBe(false);                        // 10m 밖
    const c = bandFor(tee, [30, 2], 5, true)!;                                  // 횡단보도는 어느 쪽이든
    expect(onBand(c, [30, curbOffset(20)])).toBe(true); expect(onBand(c, [30, -curbOffset(20)])).toBe(true);
  });
  it('노상 주차장은 가까운 길의 양쪽 길가를 따라간다', () => {
    const lane = curbStrips(tee, [30, 1], 20);
    expect(lane).toHaveLength(2);
    expect(pathLength(lane[0].line)).toBeCloseTo(40);
    expect(lane.map(s => Math.round(s.line[0][1] * 10) / 10).sort((p, q) => p - q)).toEqual([-curbOffset(20), curbOffset(20)]);
    expect(curbStrips(tee, [5, 60], 20)).toHaveLength(0);
    const corner = curbStrips(tee, [52, 12], 20);                                // 골목에 더 가깝지만 큰길도 25m 안이다
    expect(corner[0].half).toBeCloseTo(1.2); expect(Math.abs(corner[0].line[0][1])).toBeCloseTo(curbOffset(20));                       // 가까운 길이 없다
    expect(curbStrips([{ pts: [[0, 0], [100, 0]], cls: 'primary', one: 1 }], [30, 1], 20)).toHaveLength(1);
  });
  it('띠는 닫힌 다각형이다', () => { const r = ribbon([[0, 0], [10, 0]], 2); expect(r[0]).toEqual(r[r.length - 1]); expect(area(r)).toBeCloseTo(40); });
  it('줄을 옆으로 옮기고 토막 낸다', () => {
    expect(offsetLine([[0, 0], [10, 0]], 2)).toEqual([[0, 2], [10, 2]]);
    expect(cut([[0, 0], [10, 0], [10, 10]], 4, 14)).toEqual([[4, 0], [10, 0], [10, 4]]);
    expect(distToLine([5, 3], [[0, 0], [10, 0]])).toBeCloseTo(3);
  });
  it('길 가운데를 따라 그은 금지 구간을 양쪽 길가에 붙인다', () => {
    const road: Road[] = [{ pts: [[0, 0], [100, 0]], cls: 'minor' }, { pts: [[50, 0], [50, 80]], cls: 'minor' }];     // 동서 골목과, 거기서 북쪽으로 뻗은 골목
    const got = snapToCurbs(road, [[10, 2], [90, 3]]);                             // 동서 골목을 따라 2~3m 어긋나게 그은 선
    expect(got).toHaveLength(2);
    expect(got.map(l => Math.round(l[0][1] * 100) / 100).sort((p, q) => p - q)).toEqual([-(7.5 / 2 - 0.2), 7.5 / 2 - 0.2]);
    for (const l of got) { expect(l[0][0]).toBeCloseTo(10, 0); expect(l[l.length - 1][0]).toBeCloseTo(90, 0); }
    expect(got.every(l => l.every(q => Math.abs(q[0] - 50) > 3 || Math.abs(q[1]) < 4))).toBe(true);     // 가로지르는 골목에는 붙지 않는다
  });
  it('금지 구간이 길에서 멀면 붙이지 않고, 가운데가 나뉜 큰길은 바깥쪽 길가에만 붙인다', () => {
    expect(snapToCurbs([{ pts: [[0, 0], [100, 0]], cls: 'minor' }], [[10, 20], [90, 20]])).toHaveLength(0);
    const half = snapToCurbs([{ pts: [[0, 0], [100, 0]], cls: 'primary', one: 1 }], [[10, 1], [90, 1]]);
    expect(half).toHaveLength(1);
    expect(half[0][0][1]).toBeCloseTo(-(20 * 0.6 / 2 - 0.2));                       // 달리는 방향의 오른쪽
  });
});

describe('걷는 길 다듬기', () => {
  it('갔다가 되돌아오는 짧은 곁가지는 빼고, 꺾이는 길은 그대로 둔다', () => {
    expect(unspur([[0, 0], [30, 0], [42, 0], [30, 0], [30, 50]])).toEqual([[0, 0], [30, 0], [30, 50]]);
    expect(unspur([[0, 0], [30, 0], [30, 20], [60, 20]])).toHaveLength(4);
    expect(unspur([[0, 0], [60, 0], [0, 2]])).toHaveLength(3);                       // 긴 길을 되돌아오는 것은 남긴다
  });
});
