// 금액: 차종, 시간대, 머무는 시간 조합마다 설계서 8.2의 값이 나오는지
import { describe, expect, it } from 'vitest';
import { amount, condText, type Cond } from '@/lib/fines';

const c = (vehicle: Cond['vehicle'], time: Cond['time'], stay: Cond['stay']): Cond => ({ vehicle, time, stay });

describe('과태료 금액(만 원)', () => {
  it('승용차, 8~20시, 2시간 안', () => {
    expect(amount('bus', c('car', 'day', 'short'))).toBe(4);
    expect(amount('cross', c('car', 'day', 'short'))).toBe(4);
    expect(amount('hydrant', c('car', 'day', 'short'))).toBe(8);
    expect(amount('school', c('car', 'day', 'short'))).toBe(12);
  });
  it('승합차는 1만 원을 더한다', () => {
    expect(amount('bus', c('van', 'day', 'short'))).toBe(5);
    expect(amount('hydrant', c('van', 'day', 'short'))).toBe(9);
    expect(amount('school', c('van', 'day', 'short'))).toBe(13);
  });
  it('2시간 넘게 세우면 1만 원을 더한다', () => {
    expect(amount('cross', c('car', 'day', 'long'))).toBe(5);
    expect(amount('hydrant', c('van', 'day', 'long'))).toBe(10);
    expect(amount('school', c('van', 'day', 'long'))).toBe(14);
  });
  it('어린이 보호구역은 8~20시 밖에는 일반 금액이다', () => {
    expect(amount('school', c('car', 'night', 'short'))).toBe(4);
    expect(amount('school', c('van', 'night', 'long'))).toBe(6);
    expect(amount('hydrant', c('car', 'night', 'short'))).toBe(8);
  });
  it('조건을 글로 적는다', () => {
    expect(condText(c('car', 'day', 'short'))).toBe('승용차 · 8~20시 · 2시간 안 기준');
  });
});
