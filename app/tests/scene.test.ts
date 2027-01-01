// 첫 화면 지도의 밑그림: 차가 금지 구역의 길가에 서는가, 길을 따라 달려오는가, 이름표와 까닭 표시가 차를 가리지 않는가
import { describe, expect, it } from 'vitest';
import { fromXY, toXY, type LngLat } from '../lib/geo';
import { C } from '../lib/look';
import { HOME as VIEW } from '../lib/look';
import { drawScene, type Around } from '../../tools/scene';

const center: LngLat = [126.99, 37.56], at = (x: number, y: number) => fromXY(center, x, y);
const road = (pts: [number, number][], cls = 'minor') => ({ lines: [pts], rings: [], props: { class: cls } });
const house = (x: number, y: number) => ({ lines: [], rings: [[[x - 5, y - 5], [x + 5, y - 5], [x + 5, y + 5], [x - 5, y + 5], [x - 5, y - 5]]] as [number, number][][], props: {} });
const town = (more: Partial<Around> = {}): Around => ({
  center, name: '가게', slug: 'shop', zones: [{ k: 'hydrant', p: at(12, -6) }], lots: [], lines: [{ k: 2, pts: [at(-60, -16), at(60, -16)] }], hit: { k: 'hydrant', p: at(12, -6) },
  layers: { transportation: [road([[-200, -12], [-60, -12], [60, -12], [200, -12]]), road([[40, -200], [40, -12], [40, 200]], 'secondary')], building: [house(0, 0), house(-30, 8)], park: [], water: [] }, ...more,
});
const xy = (t: string) => { const m = /translate\(calc\(var\(--u\)\*(-?[\d.]+)\),calc\(var\(--u\)\*(-?[\d.]+)\)\)/.exec(t)!; return [+m[1]!, +m[2]!] as const; };

describe('첫 화면 지도의 밑그림', () => {
  const s = drawScene(town())!;
  it('차는 소방시설 앞 길가에, 길과 나란히 선다', () => {
    const [x, y] = toXY(center, s.stand.at);
    expect(Math.abs(x - 12)).toBeLessThan(13); expect(y).toBeGreaterThan(-12); expect(y).toBeLessThan(-8.25);
    expect(Math.abs(Math.sin(s.stand.dir))).toBeLessThan(0.01);
  });
  it('길을 따라 30m 넘게 달려와 선 자리에서 끝난다', () => {
    const steps = [...s.steps.matchAll(/%\{transform:([^}]+)\}/g)].map(m => m[1]!), a = xy(steps[0]!), b = xy(steps.at(-1)!);
    expect(steps.length).toBe(31); expect(steps.at(-1)).toBe(s.pose); expect(Math.hypot(a[0] - b[0], a[1] - b[1]) / (236 / (VIEW * 2))).toBeGreaterThan(26);
  });
  it('가게 이름표와 까닭 표시는 차와 서로를 가리지 않고, 위의 단추와 아래의 딱지 사이에 있다', () => {
    const [cx, cy] = xy(s.pose), nx = s.dot[0] + s.name[0], ny = s.dot[1] + s.name[1], wx = s.why[0] + s.why[2], wy = s.why[1] + s.why[3];
    expect(Math.abs(nx - cx) > 25 + 20 || Math.abs(ny - cy) > 16 + 10).toBe(true);
    expect(Math.hypot(wx - cx, wy - cy)).toBeGreaterThan(18);
    for (const y of [ny - 16, wy - 16]) expect(y).toBeGreaterThan(-118 + 50);
    for (const y of [ny + 16, wy + 16]) expect(y).toBeLessThan(118);
  });
  it('길, 건물, 가게가 든 건물, 빨간 띠, 황색선이 지도와 같은 색으로 들어 있다', () => { for (const c of [C.road, C.edge, C.roof, C.shop, C.zone, C.curb]) expect(s.svg).toContain(`"${c}"`); expect(s.svg).not.toMatch(/NaN|undefined|Infinity/); });
  it('길가에 설 자리가 없으면 그리지 않는다', () => { expect(drawScene(town({ hit: null }))).toBeNull(); expect(drawScene(town({ layers: { transportation: [], building: [], park: [], water: [] } }))).toBeNull(); });
});
