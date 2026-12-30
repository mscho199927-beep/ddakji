// 판정: 구역 안, 30m 안, 없음, 위치의 기준에 따른 말
import { describe, expect, it } from 'vitest';
import { cellsAround, meters, offset, tileOf, type LngLat } from '@/lib/geo';
import { band, carAt, doorOf, hitsAt, lotName, lotsNear, unpack, type Zone } from '@/lib/judge';

const here: LngLat = [127.0276, 37.4979];
const at = (dx: number, dy: number) => offset(here, dx, dy);

describe('거리', () => {
  it('동쪽 100m는 100m로 잰다', () => { expect(meters(here, at(100, 0))).toBeCloseTo(100, 0); });
  it('점 둘레의 칸은 한두 개다', () => {
    const keys = cellsAround(here, 600);
    expect(keys).toContain(tileOf(...here).join('/'));
    expect(keys.length).toBeLessThanOrEqual(4);
  });
});

describe('문 앞 판정', () => {
  const zones: Zone[] = [{ k: 'bus', p: at(25, 0), n: '정류소' }, { k: 'hydrant', p: at(0, 60) }, { k: 'school', p: at(0, -90), n: '초등학교' }];
  it('버스정류소는 점에서 10m까지가 구역이다. 25m 떨어져 있으면 틈은 15m', () => {
    const d = doorOf(here, zones);
    expect(d.sure?.k).toBe('bus');
    expect(Math.round(d.sure!.gap)).toBe(15);
  });
  it('30m 안에 1분 구역이 없으면 어린이 보호구역일 수 있는 곳만 값이 된다', () => {
    const d = doorOf(here, zones.filter(z => z.k !== 'bus'));
    expect(d.sure).toBeNull();
    expect(d.hit?.k).toBe('school');
  });
  it('아무것도 없으면 값이 없다', () => { expect(doorOf(here, [{ k: 'bus', p: at(200, 0) }]).hit).toBeNull(); });
  it('150m 안의 구역을 가까운 순으로 준다', () => { expect(hitsAt(here, zones, 150).map(h => h.k)).toEqual(['school', 'bus', 'hydrant']); });
});

describe('차가 선 자리', () => {
  const zones: Zone[] = [{ k: 'bus', p: at(0, 0) }, { k: 'hydrant', p: at(3, 0) }, { k: 'school', p: at(0, 50) }];
  it('구역 안이면 금액이 큰 1분 구역이 붙는다', () => { expect(carAt(at(2, 0), zones)?.k).toBe('hydrant'); });
  it('버스정류소 10m 안', () => { expect(carAt(at(-8, 0), zones)?.k).toBe('bus'); });
  it('1분 구역 밖이고 보호구역 반경 안이면 보호구역일 수 있음', () => { expect(carAt(at(0, 40), zones)?.k).toBe('school'); });
  it('어느 구역에도 들지 않으면 값이 없다', () => { expect(carAt(at(300, 0), zones)).toBeNull(); });
});

describe('위치의 기준에 따른 말', () => {
  it('건물 기준인 가게에는 "문 앞"이라고 쓰지 않는다', () => {
    expect(band(0, 'building')).toBe('이 건물 둘레');
    expect(band(25, 'building')).not.toContain('문 앞');
  });
  it('문을 찍은 가게는 15m 안이면 문 앞, 30m 안이면 문에서 30m 안', () => {
    expect(band(10, 'door')).toBe('문 앞');
    expect(band(25, 'door')).toBe('문에서 30m 안');
  });
});

describe('묶음 조각과 주차장', () => {
  it('조각을 풀어 구역과 주차장으로 나눈다', () => {
    const g = unpack([{ asOf: { bus: '2026-11-09' }, bus: [[127, 37, '가']], cross: [[127, 37]], hydrant: [], school: [], lot: [[127.001, 37, '시범', 1, 2300, '00:00~23:59']] }, undefined]);
    expect(g.zones.length).toBe(2);
    expect(lotsNear([127, 37], g.lots)[0].n).toBe('시범');
    expect(lotName('시범')).toBe('시범 주차장');
    expect(lotName('외동전통시장 노상주차장')).toBe('외동전통시장 노상주차장');
  });
});
