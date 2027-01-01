// 내려치기를 알아보는지. 휴대폰을 쥔 방향과 기종, 센서가 읽는 끝을 바꿔 가며 손의 움직임을 물리로 흉내 내어 넣는다. 실제 휴대폰의 기록은 아니다.
import { describe, expect, it } from 'vitest';
import { SLAP, makeSlap, weightOf, type Vec } from '@/lib/slap';

type Hand = { tilt?: number; side?: number; clip?: number; ios?: boolean; hz?: number; walk?: number };
const G = 9.81, PI = Math.PI;
// down(t): 땅 쪽으로 붙는 가속도(m/s²). 그 움직임을 휴대폰이 재는 두 값(가속도, 중력을 더한 가속도)으로 바꾼다
function wave(down: (t: number) => number, { tilt = 0.7, side = 0.15, clip = 8, ios = false, hz = 60, walk = 0 }: Hand = {}, long = 3): [number, Vec, Vec][] {
  const rows: [number, Vec, Vec][] = [], n = Math.hypot(side, Math.sin(tilt), Math.cos(tilt)), dir = [side / n, -Math.sin(tilt) / n, -Math.cos(tilt) / n], k = ios ? -1 : 1;
  for (let i = 0; i < long * hz; i++) {
    const t = i / hz, d = down(t) + walk * Math.sin(2 * PI * 1.9 * t), shake = 0.12 * Math.sin(97 * t);
    const up = dir.map(x => -x * G), all = dir.map((x, j) => Math.max(-clip * G, Math.min(clip * G, x * d + up[j]! + shake))), own = all.map((x, j) => x - up[j]!);
    rows.push([t * 1000, { x: k * own[0]!, y: k * own[1]!, z: k * own[2]! }, { x: k * all[0]!, y: k * all[1]!, z: k * all[2]! }]);
  }
  return rows;
}
// 아래로 far(m)를 take초에 내려와 stop초에 멈춘다
const swing = (far: number, take: number, stop: number, at = 1.6) => (t: number) => {
  const v = (2 * far) / (take + stop), u = t - at;
  return u > 0 && u < take ? (v / take) * (PI / 2) * Math.sin((PI * u) / take) : u >= take && u < take + stop ? (-v / stop) * (PI / 2) * Math.sin((PI * (u - take)) / stop) : 0;
};
const hits = (rows: [number, Vec, Vec][]) => { const s = makeSlap(); return rows.map(([t, a, g]) => s.feed(t, a, g)).filter(Boolean); };
const usual = swing(0.32, 0.19, 0.05), light = swing(0.18, 0.19, 0.06);

describe('내려치기', () => {
  it('보통으로 치면 한 번만 알아보고, 12만 원 딱지도 넘어갈 빠르기가 나온다', () => {
    const got = hits(wave(usual));
    expect(got).toHaveLength(1); expect(got[0]).toBeGreaterThan(weightOf(12)); expect(got[0]).toBeLessThan(3.5);
  });
  it('쥔 방향, 센서가 읽는 끝, 재는 횟수가 달라도 알아본다', () => {
    for (const tilt of [0, 0.4, 0.9, 1.3]) for (const clip of [2, 4, 8]) for (const hz of [50, 60, 100]) expect(hits(wave(usual, { tilt, clip, hz })), `기울기 ${tilt}, ${clip}g, ${hz}번`).toHaveLength(1);
  });
  it('아이폰은 부호가 거꾸로지만 같은 값이 나온다', () => { expect(hits(wave(usual, { ios: true }))[0]).toBeCloseTo(hits(wave(usual))[0]!, 6); });
  it('힘을 빼고 툭 떨구듯 쳐도 알아본다', () => {
    const drop = (t: number) => (t > 1.6 && t < 1.78 ? G : t >= 1.78 && t < 1.83 ? -35 : 0);
    for (const hz of [50, 60, 100]) { const got = hits(wave(drop, { hz })); expect(got, `${hz}번`).toHaveLength(1); expect(got[0]).toBeGreaterThan(1.3); }
  });
  it('가속도와 중력이 한 박자 어긋나 들어와도 빠르기가 부풀지 않는다', () => {
    for (const late of [-1, 1]) for (const [down, name] of [[usual, '보통'], [light, '약하게']] as const) {
      const rows = wave(down), slid = rows.map(([t, a], i): [number, Vec, Vec] => [t, a, (rows[i + late] ?? rows[i]!)[2]]), got = hits(slid);
      expect(got, `${name} ${late}`).toHaveLength(1); expect(Math.abs(got[0]! - hits(rows)[0]!), `${name} ${late}`).toBeLessThan(0.1);
    }
  });
  it('손목을 돌리며 쳐도 빠르기가 크게 깎이지 않는다', () => {
    const rows = Array.from({ length: 180 }, (_, i): [number, Vec, Vec] => {
      const t = i / 60, k = Math.max(0, Math.min(1, (t - 1.6) / 0.19)), tilt = 0.9 - 1.05 * (0.5 - 0.5 * Math.cos(PI * k)), d = usual(t), y = -Math.sin(tilt), z = -Math.cos(tilt);
      return [t * 1000, { x: 0, y: y * d, z: z * d }, { x: 0, y: y * d - y * G, z: z * d - z * G }];
    });
    const got = hits(rows); expect(got).toHaveLength(1); expect(got[0]).toBeGreaterThan(hits(wave(usual))[0]! * 0.88);
  });
  it('걸으면서 쳐도 알아본다', () => { expect(hits(wave(usual, { walk: 1.6 }))).toHaveLength(1); });
  it('두 번 치면 두 번 알아본다', () => { const a = usual, b = swing(0.32, 0.19, 0.05, 3.4); expect(hits(wave(t => a(t) + b(t), {}, 5))).toHaveLength(2); });
});

describe('딱지의 무게', () => {
  it('비싼 딱지일수록 세게 쳐야 한다', () => { expect([4, 8, 12].map(weightOf)).toEqual([1.1, 1.4, 1.7]); expect(weightOf(0)).toBe(SLAP.swing); });
  it('약하게 치면 4만 원 딱지는 넘어가고 8만 원 딱지는 들썩이기만 한다', () => {
    const [power] = hits(wave(light));
    expect(power).toBeGreaterThanOrEqual(weightOf(4)); expect(power).toBeLessThan(weightOf(8));
  });
});

describe('치지 않은 것', () => {
  const still = (name: string, down: (t: number) => number, hand?: Hand) => it(name, () => { expect(hits(wave(down, hand))).toHaveLength(0); });
  still('가만히 들고 있기', () => 0);
  still('화면 두드리기', t => [0.5, 0.9, 1.3, 1.7].reduce((s, c) => s + (t > c && t < c + 0.02 ? 7 : t >= c + 0.02 && t < c + 0.05 ? -5 : 0), 0));
  still('들어 올리기', t => (t > 0.8 && t < 1.5 ? -0.35 * ((2 * PI) / 0.49) * Math.sin((2 * PI * (t - 0.8)) / 0.7) : 0));
  still('책상에 내려놓기', t => (t > 1 && t < 1.4 ? 1.5 * Math.sin((PI * (t - 1)) / 0.4) : t >= 1.4 && t < 1.42 ? -20 : 0));
  still('걷기', () => 0, { walk: 3.5 });
  still('떨어뜨리기', t => (t > 1 && t < 1.42 ? G : t >= 1.42 && t < 1.435 ? -280 : 0));
});
