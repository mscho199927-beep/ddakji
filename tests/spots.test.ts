// 지도 위의 이름표와 까닭 표시: 차와 서로를 가리지 않고, 점과의 사이가 늘 같고, 꼬리가 시설을 가리키는가
import { describe, expect, it } from 'vitest';
import { GAP, NAME_H, PIN, TIP, around, arrange, bodyOf, cross, frameBoth, nameSpot, pinSpot, type Box, type P } from '../lib/spots';

const turn = (deg: number): P => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)];
const cars = [0, 30, 60, 90, 120, 150].flatMap(d => ([[26, 6], [-22, 10], [4, 30], [-6, -28], [30, -20]] as P[]).map(at => ({ at, car: bodyOf(at, turn(d), 40) })));
const inside = (b: Box, c: ReturnType<typeof bodyOf>) => [0, 0.5, 1].some(t => { const x = c.a[0] + (c.b[0] - c.a[0]) * t, y = c.a[1] + (c.b[1] - c.a[1]) * t; return x > b.left && x < b.right && y > b.top && y < b.bottom; });

describe('지도 위의 이름표와 까닭 표시', () => {
  it('이름표는 차를 덮지 않고, 점에서 늘 같은 만큼 떨어진다', () => {
    for (const { car } of cars) for (const w of [60, 96, 130]) {
      const [x, y] = nameSpot([0, 0], w, { car }), b = around([x, y], w, NAME_H);
      expect(inside(b, car)).toBe(false);
      expect(Math.max(Math.abs(y) - NAME_H / 2, Math.abs(x) - w / 2)).toBeCloseTo(GAP, 5);
    }
  });
  it('차가 위쪽에 서 있으면 이름표를 옆이나 아래로 옮긴다', () => { const [, y] = nameSpot([0, 0], 96, { car: bodyOf([0, -26], [1, 0], 40) }); expect(y).toBeGreaterThan(-GAP); });
  it('걷는 길을 덜 덮는 쪽을 고른다', () => { const [, y] = nameSpot([0, 0], 96, { car: null, cost: b => (b.top < -10 ? 5 : 0) }); expect(y).toBeGreaterThanOrEqual(0); });
  it('단추에 가리는 자리에는 놓지 않는다', () => { const [, y] = nameSpot([0, 0], 96, { car: null, free: b => b.top > -20 }); expect(y).toBeGreaterThanOrEqual(0); });
  it('까닭 표시의 꼬리 끝은 시설의 자리에 닿고, 몸은 차와 이름표를 덮지 않는다', () => {
    for (const { at, car } of cars) for (const d of [0, 90, 180, 270]) {
      const u = turn(d), spot: P = [at[0] + u[0] * 24, at[1] + u[1] * 24], tag = around(nameSpot([0, 0], 96, { car }, spot), 96, NAME_H), pin = pinSpot(spot, { car }, [tag]), way = turn(pin.turn);
      expect(Math.hypot(pin.at[0] + way[0] * TIP - spot[0], pin.at[1] + way[1] * TIP - spot[1])).toBeLessThan(0.01);
      expect(inside(around(pin.at, PIN), car)).toBe(false);
      expect(cross(around(pin.at, PIN * 2), tag)).toBe(false);
    }
  });
  it('모두를 담는 네모는 이름표, 차, 까닭 표시를 품는다', () => {
    const { box, name, pin } = arrange(96, cars[0]!.car, [50, 6]);
    for (const b of [around(name, 96, NAME_H), around(pin!.at, PIN * 2)]) { expect(box.left).toBeLessThanOrEqual(b.left); expect(box.right).toBeGreaterThanOrEqual(b.right); expect(box.top).toBeLessThanOrEqual(b.top); expect(box.bottom).toBeGreaterThanOrEqual(b.bottom); }
  });
});

describe('가게와 댈 주차장을 함께 보이기', () => {
  const ways: P[][] = [[0, 45, 90, 135, 180, 225, 270, 315].map(d => turn(d))].flatMap(us => us.flatMap(u => [60, 180, 380].map(far => [[0, 0], [u[0] * far, 0], [u[0] * far, u[1] * far]] as P[])));
  const frees: [string, Box][] = [['360x640', { left: 10, right: 350, top: 10, bottom: 164 }], ['390x664', { left: 10, right: 380, top: 10, bottom: 164 }], ['390x844', { left: 10, right: 380, top: 52, bottom: 228 }]];
  for (const [size, free] of frees) it(`${size}에서 이름표 둘과 길이 모두 빈자리 안에 들고 서로 겹치지 않는다`, () => {
    for (const way of ways) for (const w of [60, 96, 150]) {
      const tag: P = [76, 36], f = frameBoth(way, tag, w, free, 6)!; expect(f).not.toBeNull();
      const [x, y] = [f.shop[0] + way.at(-1)![0] * f.k, f.shop[1] - way.at(-1)![1] * f.k], up = 20 + tag[1] / 2, side = 26 + tag[0] / 2;
      const t = around([x + (f.tag === 'right' ? side : f.tag === 'left' ? -side : 0), y + (f.tag === '' ? -up : f.tag === 'down' ? up : 0)], tag[0], tag[1]), n = around([f.shop[0] + f.name[0], f.shop[1] + f.name[1]], w, NAME_H);
      for (const b of [t, n, around([x, y], 24), ...way.map(p => around([f.shop[0] + p[0] * f.k, f.shop[1] - p[1] * f.k], 8))]) { expect(b.left).toBeGreaterThanOrEqual(free.left - 0.01); expect(b.right).toBeLessThanOrEqual(free.right + 0.01); expect(b.top).toBeGreaterThanOrEqual(free.top - 0.01); expect(b.bottom).toBeLessThanOrEqual(free.bottom + 0.01); }
      expect(cross(t, n)).toBe(false); expect(f.k).toBeLessThanOrEqual(6);
    }
  });
});
