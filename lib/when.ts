// 약속 날짜와 시간. 같은 자리라도 언제 가느냐에 따라 값이 달라진다.
//   어린이 보호구역 과태료는 8~20시에만 세 배이고, 주차장은 평일·토요일·공휴일마다 여닫는 시간이 다르다.
// 날짜는 한국 시간의 글자(2027-01-02)로만 다룬다. 기기의 시간대가 달라도 같은 값이 나온다.
import type { Cond } from './fines';

export type When = { day: string; hour: number };            // day: 2027-01-02, hour: 0~23
export type DayKind = 'week' | 'sat' | 'hol';

const H = 3600000;
const p2 = (n: number) => String(n).padStart(2, '0');
const ms = (day: string) => Date.parse(`${day}T00:00:00Z`);
export function kst(now = Date.now()): When { const t = new Date(now + 9 * H).toISOString(); return { day: t.slice(0, 10), hour: +t.slice(11, 13) }; }
export const addDays = (day: string, n: number) => new Date(ms(day) + n * 24 * H).toISOString().slice(0, 10);
const dow = (day: string) => new Date(ms(day)).getUTCDay();   // 0은 일요일
const DOW = ['일', '월', '화', '수', '목', '금', '토'];

// 공휴일. 주차장이 여닫는 시간을 볼 때만 쓴다. 일요일은 표에 없어도 공휴일로 본다.
const HOLIDAYS = new Set(['2027-01-01', '2027-02-06', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-05', '2027-05-13', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-09', '2027-10-11', '2027-12-25', '2027-12-27']);
export const dayKind = (day: string): DayKind => (HOLIDAYS.has(day) || dow(day) === 0 ? 'hol' : dow(day) === 6 ? 'sat' : 'week');
export const KIND_NAME: Record<DayKind, string> = { week: '평일', sat: '토요일', hol: '일·공휴일' };

export const firstWhen = (today: string): When => ({ day: addDays(today, 1), hour: 19 });       // 처음 값: 내일 저녁 7시. 전날 밤에 여는 화면이다
export function hourText(h: number) {
  const n = h % 12 || 12;
  return h < 1 ? '밤 12시' : h < 6 ? `새벽 ${n}시` : h < 11 ? `아침 ${n}시` : h < 12 ? '오전 11시' : h < 13 ? '낮 12시' : h < 18 ? `오후 ${n}시` : h < 22 ? `저녁 ${n}시` : `밤 ${n}시`;
}
export const dateText = (day: string) => `${+day.slice(5, 7)}월 ${+day.slice(8, 10)}일(${DOW[dow(day)]})`;
export const dayText = (day: string, today: string) => (day === today ? '오늘' : day === addDays(today, 1) ? '내일' : dateText(day));
export const dayWord = (day: string, today: string) => (day === today ? '오늘' : day === addDays(today, 1) ? '내일' : '그날');       // 제목에 넣는 짧은 말. 날짜는 지도 위의 단추에 적혀 있다
export const whenText = (w: When, today: string) => `${dayText(w.day, today)} ${hourText(w.hour)}`;

// 바로 고르는 네 가지. 내일이 토요일이면 나머지 둘은 일요일로 한다.
export function quickWhens(today: string): { label: string; when: When }[] {
  const next = addDays(today, 1), sun = dow(next) === 6, far = addDays(today, sun ? 2 : ((6 - dow(today) + 7) % 7) || 7), name = sun ? '일요일' : '토요일';
  return [{ label: '내일 점심', when: { day: next, hour: 12 } }, { label: '내일 저녁', when: { day: next, hour: 19 } }, { label: `${name} 점심`, when: { day: far, hour: 12 } }, { label: `${name} 저녁`, when: { day: far, hour: 19 } }];
}

// 주소에 붙이는 꼴: ?d=2027-01-02T19
export const formatWhen = (w: When) => `${w.day}T${p2(w.hour)}`;
export function parseWhen(s: string | null | undefined): When | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2})/.exec(s ?? '');
  return m && Number.isFinite(ms(m[1])) && +m[2] < 24 ? { day: m[1], hour: +m[2] } : null;
}

// 그 시간의 과태료 조건. 차종과 머무는 시간은 사람이 고른 것을 그대로 둔다.
export const condAt = (c: Cond, w: When): Cond => ({ ...c, time: w.hour >= 8 && w.hour < 20 ? 'day' : 'night' });

// 알림: 약속 전날 저녁 8시. 이미 지났으면 약속 두 시간 전.
export function remind(w: When, now = Date.now()): { at: Date; text: string } {
  const eve = Date.parse(`${addDays(w.day, -1)}T20:00:00+09:00`);
  return eve > now ? { at: new Date(eve), text: '전날 저녁 8시' } : { at: new Date(Date.parse(`${w.day}T${p2(w.hour)}:00:00+09:00`) - 2 * H), text: '가기 두 시간 전' };
}

// 주차장이 그 시간에 여는가. hours는 "09:00~19:00". open이 null이면 자료에 시간이 없다. 시작과 끝이 같으면 그날은 운영하지 않는다.
export function openAt(hours: string, hour: number): { open: boolean | null; text: string } {
  const m = /^(\d{2}):(\d{2})~(\d{2}):(\d{2})$/.exec(hours);
  if (!m) return { open: null, text: '' };
  const a = +m[1] * 60 + +m[2], b = +m[3] * 60 + +m[4], t = hour * 60;
  if (a === b) return { open: false, text: '운영하지 않는 날' };
  if ((b - a + 1440) % 1440 >= 1380) return { open: true, text: '하루 종일' };
  return { open: a < b ? t >= a && t < b : t >= a || t < b, text: `${m[1]}:${m[2]}~${m[3]}:${m[4]}` };
}
// 토요일과 공휴일의 시간이 평일과 다른 주차장만 담은 표(lots-weekend.json). 값은 [토요일, 공휴일]이고 평일과 같으면 빈 글자다.
export type Weekend = Record<string, [string, string]>;
type LotLike = { p: [number, number]; n: string; hours: string };
export const weekendKey = (l: Pick<LotLike, 'p' | 'n'>) => `${l.p[0]},${l.p[1]}|${l.n}`;
export function hoursOn(l: LotLike, kind: DayKind, table: Weekend | null): string {
  const e = kind === 'week' ? undefined : table?.[weekendKey(l)];
  return (e && (kind === 'sat' ? e[0] : e[1])) || l.hours;
}
// 그 시간에 여는 가장 가까운 주차장. 연 곳이 없으면 가장 가까운 곳을 닫힌 채로 알려 준다.
export function lotFor<T extends LotLike>(lots: T[], w: When, table: Weekend | null): { lot: T; open: boolean | null; text: string } | null {
  const kind = dayKind(w.day), all = lots.map(lot => ({ lot, ...openAt(hoursOn(lot, kind, table), w.hour) }));
  return all.find(o => o.open !== false) ?? all[0] ?? null;
}
// 주차장이 여닫는 시간을 한 마디로: "하루 종일 열어요", "토요일 09:00~15:00에 열어요", "저녁 7시에는 닫혀 있어요 (평일 09:00~19:00)"
export function hoursText(o: { open: boolean | null; text: string }, w: When): string {
  const day = KIND_NAME[dayKind(w.day)];
  if (o.open === null) return '';
  if (o.text === '하루 종일') return '하루 종일 열어요';
  if (o.text === '운영하지 않는 날') return `${day}에는 운영하지 않아요`;
  return o.open ? `${day} ${o.text}에 열어요` : `${hourText(w.hour)}에는 닫혀 있어요 (${day}\u00a0${o.text})`;      // 괄호 안에서 줄이 갈라지지 않게 붙인다
}
