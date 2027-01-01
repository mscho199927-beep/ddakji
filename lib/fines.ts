// 금액표. 주정차 위반 과태료를 만 원 단위로 적는다.
// 기준: 도로교통법 시행령의 과태료 표. 어린이 보호구역 금액은 2021-05-11부터 적용된 값이다.
// 금액이 바뀌면 이 파일만 고친다.
export type ZoneKind = 'bus' | 'cross' | 'hydrant' | 'school';
export type Cond = { vehicle: 'car' | 'van'; time: 'day' | 'night'; stay: 'short' | 'long' };

export const FINES_AS_OF = '2021-05-11';
export const DEFAULT_COND: Cond = { vehicle: 'car', time: 'day', stay: 'short' };

// 소방시설 둘레 8만 원은 빨간 선이나 금지 표지가 있는 곳의 금액이고, 없는 곳은 4만 원이다. 자료에 표지가 있는지가 없어서 화면에 조건을 함께 적는다(verdict.ts).
const BASE: Record<ZoneKind, number> = { bus: 4, cross: 4, hydrant: 8, school: 12 };   // 승용차, 8~20시, 2시간 안

export function amount(kind: ZoneKind, c: Cond = DEFAULT_COND): number {
  let v = kind === 'school' && c.time === 'night' ? 4 : BASE[kind];   // 어린이 보호구역 가중은 8~20시에만
  if (c.vehicle === 'van') v += 1;
  if (c.stay === 'long') v += 1;                                       // 같은 자리에 2시간 넘게
  return v;
}

// 판정에 쓰는 반경(미터). 법의 기준과 같은 값에서 시작한다.
export const RADIUS: Record<ZoneKind, number> = { bus: 10, cross: 5, hydrant: 5, school: 100 };

export const ZONE_NAME: Record<ZoneKind, string> = {
  bus: '버스정류소',
  cross: '횡단보도',
  hydrant: '소방시설',
  school: '어린이 보호구역',
};

// 사람 말로 쓴 사유
export const ZONE_WHY: Record<ZoneKind, string> = {
  bus: '버스정류소 10m 안',
  cross: '횡단보도 위와 그 둘레',
  hydrant: '소방시설 5m 안',
  school: '어린이 보호구역 근처',
};

// 한 문장으로 쓴 규칙. 답 화면의 설명 줄에 쓴다.
export const ZONE_RULE: Record<ZoneKind, string> = {
  bus: '버스정류소 10m 안은 1분만 세워도 신고 대상이에요.',
  cross: '횡단보도 위와 그 앞뒤는 1분만 세워도 신고 대상이에요.',
  hydrant: '소방시설 5m 안은 1분만 세워도 신고 대상이에요.',
  school: '어린이 보호구역은 낮 시간에 과태료가 세 배예요.',
};

export function condText(c: Cond): string {
  return `${c.vehicle === 'car' ? '승용차' : '승합차'} · ${c.time === 'day' ? '8~20시' : '20~8시'} · ${c.stay === 'short' ? '2시간 안' : '2시간 넘게'} 기준`;
}

// 1분만 서 있어도 사진 신고로 과태료가 나오는 구역. 어린이 보호구역은 경계 자료가 없어 따로 다룬다.
export const ONE_MINUTE: ZoneKind[] = ['bus', 'cross', 'hydrant'];
