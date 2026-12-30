// AI가 답에 쓴 가게 이름을 상가정보의 상호와 견줄 수 있게 다듬는다.
import { norm } from '../app/lib/text';

export const NOT_BRANCH = ['반점', '상점', '주점', '서점', '과자점', '제과점', '정육점', '백화점', '분식점', '음식점', '전문점', '판매점', '매점', '다과점', '잡화점', '대리점', '할인점', '편의점', '면세점', '양과점', '식육점', '만두점', '국수점'];
export const GENERIC = ['커피로스터스', '로스터스', '로스터리', '로스터즈', 'roasters', '베이커리', 'bakery', '카페', '커피', 'cafe', 'coffee', '레스토랑', 'restaurant', '식당', '직영점', '본점', '본관'];
export const CAFE_LIKE = new Set(['카페', '빵/도넛', '아이스크림/빙수', '떡/한과', '토스트/샌드위치/샐러드', '그 외 기타 간이 음식점']);

// 이름 -> 몸통, 지점 꼬리말, 괄호 안의 말
export function parse(name: string) {
  const hint = [...name.matchAll(/[(\[]([^)\]]*)[)\]]/g)].map(m => m[1]).join(' ');
  const toks = name.replace(/\s*[(\[][^)\]]*[)\]]\s*/g, ' ').trim().split(/\s+/);
  const branch: string[] = [];
  while (toks.length > 1) {
    const t = toks[toks.length - 1];
    const isBranch = ['본점', '직영점', '본관', '별관', '신관'].includes(t) || (t.length >= 2 && t.endsWith('점') && !NOT_BRANCH.some(x => t.endsWith(x)));
    if (isBranch) branch.unshift(toks.pop()!);
    else if (branch.length && ['본점', '직영점'].includes(branch[0]) && t.length <= 4 && toks.length > 1) { branch.unshift(toks.pop()!); break; }   // "스위디 전포 본점"의 '전포'
    else break;
  }
  return { base: toks.join(' '), branch: branch.join(' '), hint };
}
// 군말(카페, 커피, 식당 …)과 지역 이름을 앞뒤에서 뗀 꼴
export function core(name: string, places: string[]) {
  let s = norm(name.replace(/[(\[][^)\]]*[)\]]/g, ' '));
  for (let again = true; again; ) {
    again = false;
    for (const g of [...GENERIC, ...places]) {
      if (g.length < 2) continue;
      if (s.endsWith(g) && s.length - g.length >= 2) { s = s.slice(0, -g.length); again = true; }
      else if (s.startsWith(g) && s.length - g.length >= 2) { s = s.slice(g.length); again = true; }
    }
  }
  return s;
}
export const hintTokens = (s: string) => s.split(/[\s,]+/).map(t => norm(t.replace(/(본점|직영점|지점|점)$/, ''))).map(t => t.replace(/(동|구|군|시|읍|면|리|마을)$/, '') || t).filter(t => t.length >= 2);
