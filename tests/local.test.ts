import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getWon, winTicket, type WonTicket } from '@/lib/local';

const card = (key: string, won = 8): WonTicket => ({ key, name: `가게 ${key}`, path: `/e/${key}/`, won, fee: 2400, day: '2027-01-01' });

describe('내 딱지', () => {
  beforeEach(() => {
    const box = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v) });
    vi.stubGlobal('window', { dispatchEvent: () => true });
  });
  it('넘긴 딱지는 새것부터 모이고, 모은 장수를 알려 준다', () => {
    expect(winTicket(card('a'))).toBe(1);
    expect(winTicket(card('b', 4))).toBe(2);
    expect(getWon().map(t => t.key)).toEqual(['b', 'a']);
  });
  it('같은 가게의 딱지는 다시 넘겨도 한 장이다', () => {
    winTicket(card('a')); winTicket(card('a'));
    expect(getWon()).toHaveLength(1);
  });
  it('저장 공간을 못 쓰면 0장으로 두고 멈추지 않는다', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('막힘'); }, setItem: () => { throw new Error('막힘'); } });
    expect(winTicket(card('a'))).toBe(0);
  });
});
