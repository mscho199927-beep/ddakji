import { describe, expect, it } from 'vitest';
import { DEFAULT_COND, amount } from '@/lib/fines';
import { addDays, condAt, dayKind, dayText, firstWhen, formatWhen, hourText, hoursOn, hoursText, kst, lotFor, openAt, parseWhen, quickWhens, remind, weekendKey, whenText } from '@/lib/when';

const lot = (n: string, hours: string) => ({ p: [127, 37.5] as [number, number], n, hours });

describe('약속 날짜와 시간', () => {
  it('한국 시간의 오늘을 쓴다', () => {
    expect(kst(Date.parse('2026-12-31T15:30:00Z'))).toEqual({ day: '2027-01-01', hour: 0 });
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });
  it('처음 값은 내일 저녁 7시다', () => { expect(whenText(firstWhen('2026-12-31'), '2026-12-31')).toBe('내일 저녁 7시'); });
  it('날짜와 시간을 사람 말로 적는다', () => {
    expect(dayText('2027-01-02', '2026-12-31')).toBe('1월 2일(토)');
    expect([0, 3, 9, 11, 12, 15, 19, 23].map(hourText)).toEqual(['밤 12시', '새벽 3시', '아침 9시', '오전 11시', '낮 12시', '오후 3시', '저녁 7시', '밤 11시']);
  });
  it('일요일과 공휴일을 가른다', () => { expect([dayKind('2026-12-31'), dayKind('2027-01-01'), dayKind('2027-01-02'), dayKind('2027-01-03')]).toEqual(['week', 'hol', 'sat', 'hol']); });
  it('바로 고르는 네 가지. 내일이 토요일이면 일요일을 함께 준다', () => {
    expect(quickWhens('2026-12-31').map(o => o.when.day)).toEqual(['2027-01-01', '2027-01-01', '2027-01-02', '2027-01-02']);
    expect(quickWhens('2027-01-01').map(o => o.label)).toEqual(['내일 점심', '내일 저녁', '일요일 점심', '일요일 저녁']);
    expect(quickWhens('2027-01-02')[2].when.day).toBe('2027-01-09');
  });
  it('주소에 붙였다가 다시 읽는다', () => {
    expect(parseWhen(formatWhen({ day: '2027-01-02', hour: 9 }))).toEqual({ day: '2027-01-02', hour: 9 });
    expect([parseWhen(null), parseWhen('내일'), parseWhen('2027-01-02T99')]).toEqual([null, null, null]);
  });
  it('밤에는 어린이 보호구역이 일반 금액이다', () => {
    expect(amount('school', condAt(DEFAULT_COND, { day: '2027-01-04', hour: 19 }))).toBe(12);
    expect(amount('school', condAt(DEFAULT_COND, { day: '2027-01-04', hour: 20 }))).toBe(4);
  });
  it('전날 저녁 8시에 알리고, 이미 지났으면 두 시간 전에 알린다', () => {
    const w = { day: '2027-01-02', hour: 19 };
    expect(remind(w, Date.parse('2027-01-01T09:00:00+09:00')).at.toISOString()).toBe('2027-01-01T11:00:00.000Z');
    expect(remind(w, Date.parse('2027-01-01T22:00:00+09:00'))).toEqual({ at: new Date('2027-01-02T17:00:00+09:00'), text: '가기 두 시간 전' });
  });
});

describe('그 시간에 여는 주차장', () => {
  it('여닫는 시간을 읽는다', () => {
    expect(openAt('09:00~19:00', 18).open).toBe(true);
    expect(openAt('09:00~19:00', 19).open).toBe(false);
    expect(openAt('00:00~23:59', 3)).toEqual({ open: true, text: '하루 종일' });
    expect(openAt('00:00~00:00', 12)).toEqual({ open: false, text: '운영하지 않는 날' });
    expect(openAt('18:00~08:00', 23).open).toBe(true);
    expect(openAt('~', 12).open).toBeNull();
  });
  it('토요일과 공휴일에는 그날의 시간을 쓴다', () => {
    const l = lot('을지로', '09:00~19:00'), table = { [weekendKey(l)]: ['09:00~15:00', ''] as [string, string] };
    expect([hoursOn(l, 'week', table), hoursOn(l, 'sat', table), hoursOn(l, 'hol', table)]).toEqual(['09:00~19:00', '09:00~15:00', '09:00~19:00']);
  });
  it('가까운 곳이 닫혀 있으면 여는 곳을 고르고, 모두 닫혀 있으면 가까운 곳을 닫힌 채로 알려 준다', () => {
    const near = lot('가까운 곳', '09:00~18:00'), far = lot('먼 곳', '00:00~23:59'), w = { day: '2027-01-04', hour: 19 };
    expect(lotFor([near, far], w, null)?.lot.n).toBe('먼 곳');
    const shut = lotFor([near], w, null)!;
    expect(shut.open).toBe(false);
    expect(hoursText(shut, w)).toBe('저녁 7시에는 닫혀 있어요 (평일\u00a009:00~18:00)');
    expect(lotFor([], w, null)).toBeNull();
  });
});
