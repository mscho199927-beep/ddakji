// 사람이 지도에서 차를 옮겨 세운 자리가 어떤 곳인지 한 줄로 말한다. 지도 위의 말풍선에는 값만 적고, 까닭은 딱지 아래의 이 줄에 적는다.
import type { CarInfo } from '@/components/DoorMap';
import { lineAmount } from './curb';
import { ZONE_WHY, amount, type Cond } from './fines';
import { lotName } from './judge';
import { nb } from './text';

const feeOf = (fee: number | null) => (fee === null ? '요금은 현장에서 확인하세요' : fee === 0 ? '무료예요' : `2시간 ${fee.toLocaleString()}원이에요`);
export function carText(c: CarInfo, cond: Cond): string {
  const line = lineAmount(cond);
  return nb(c.lot ? `${lotName(c.lot.n)}, ${feeOf(c.lot.fee)}.`
    : c.zone === 'school' ? `어린이 보호구역 근처예요. 구역 안이면 ${amount(c.zone, cond)}만 원이에요.`
    : c.zone ? `여기는 ${ZONE_WHY[c.zone]}, 1분만 세워도 ${amount(c.zone, cond)}만 원이에요.`
    : c.line === 3 ? `주정차 금지 구간이에요${c.when ? `(${c.when})` : ''}. 세우면 ${line}만 원이에요.`
    : c.line === 2 ? `황색 실선 길가라 세우면 ${line}만 원이에요.`
    : c.line === 1 ? `황색 점선이라 5분 안 정차만 돼요. 주차하면 ${line}만 원.`
    : c.lined ? '금지 구역도 황색선도 없어요. 표지판은 확인하세요.' : '금지 구역이 아니에요. 황색 실선인지는 확인하세요.');
}
