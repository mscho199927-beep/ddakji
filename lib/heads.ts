// 쪽마다 다른 제목, 설명, 주소, 공유 그림. 가게(/e/…), 카테고리(/c/…), 질문(/q/…), 지역(/r/…) 쪽이 저마다 그 쪽의 자료로 짓는다.
import { LINE_NAME, LINE_RULE, lineAmount } from './curb';
import { site } from './data';
import { ZONE_NAME } from './fines';
import { fullRegion } from './groups';
import { ogLeaf, ogQuestion, ogRegion, ogStore, share } from './share';
import type { Facts, QPage, RegionPage, StorePage } from './site';
import { LEAF_NAME } from './types';

const enc = encodeURIComponent;
type Head = [title: string, text: string, image: string];
type Leaf = Facts['byLeaf'][string] & { key: string; name: string };
// 쪽의 종류마다 제목, 설명, 공유 그림. 제목은 그 쪽에서 바로 아는 것부터 적는다
const HEADS: { 가게: (s: StorePage) => Head; 카테고리: (c: Leaf) => Head; 질문: (q: QPage) => Head; 지역: (r: RegionPage) => Head } = {
  가게: s => [`${s.name} 앞에 차를 세우면: ${headOf(s)}`, storeText(s), ogStore(s)],
  카테고리: c => [`AI가 추천한 ${c.name} ${c.stores.toLocaleString()}곳, 그 앞의 과태료`, leafText(c), ogLeaf(c.key)],
  질문: q => [`“${q.text}”에 AI가 추천한 가게 ${q.stores.length}곳, 그 앞에 차를 대도 될까`, questionText(q), ogQuestion(q.slug)],
  지역: r => [`${fullRegion(r)}에서 AI가 추천한 가게 ${r.stores}곳, 그 앞에 차를 대도 될까`, regionText(r), ogRegion(r.slug)],
};
const at = (path: string, [title, text, image]: Head) => share(title, text, path, image);
export const storeHead = (s: StorePage) => at(`/e/${enc(s.slug)}/`, HEADS.가게(s));
export const leafHead = (key: string, f: Facts['byLeaf'][string]) => at(`/c/${key}/`, HEADS.카테고리({ key, name: LEAF_NAME[key] ?? key, ...f }));
export const questionHead = (q: QPage) => at(`/q/${enc(q.slug)}/`, HEADS.질문(q));
export const regionHead = (r: RegionPage) => at(`/r/${r.slug}/`, HEADS.지역(r));

// 제목 뒤에 붙는 말과 설명에 들어가는 판정. 1분 단속 구역이 없을 때만 가게 옆 길가의 황색선을 말한다
const curbOf = (s: StorePage) => (s.door.amount === 0 ? s.door.curb : undefined);
function headOf(s: StorePage) {
  const curb = curbOf(s);
  if (s.door.amount) return s.door.kind === 'school' ? '근처에 어린이 보호구역' : `과태료 ${s.door.amount}만 원 구역`;
  return curb === 3 ? '주정차 금지 구간' : curb ? `${LINE_NAME[curb]} 길가, ${LINE_RULE[curb]}` : s.door.amount === 0 ? '가까운 금지 구역 없음' : '위치 확인 안 됨';
}
function verdictOf(s: StorePage) {
  const curb = curbOf(s), { amount, kind, when } = s.door, lot = s.lots[0] ? ` 가까운 주차장은 ${s.lots[0].n}.` : '';
  const what = amount === null ? '가게 위치를 아직 확인하지 못했어요'
    : amount > 0 && kind ? (kind === 'school' ? `근처에 어린이 보호구역이 있고 구역 안이면 과태료 ${amount}만 원` : `건물 둘레에 ${ZONE_NAME[kind]} 구역, 예상 과태료 ${amount}만 원`)
    : curb === 3 ? `가게 옆 길이 주정차 금지 구간${when ? `(${when})` : ''}, 과태료 ${lineAmount()}만 원`
    : curb ? `가게 옆 길가에 ${LINE_NAME[curb]}(${LINE_RULE[curb]}), 과태료 ${lineAmount()}만 원` : '건물 둘레 30m 안에 자료에 있는 금지 구역 없음';
  return `${what}.${lot}`;
}

const storeText = (s: StorePage) => `${s.where || s.region.name} ${s.name}(${LEAF_NAME[s.leaf] ?? ''}). ${verdictOf(s)} AI ${s.total}곳 중 ${s.ai}곳이 추천했지만 ${s.qs.some(q => q.by.some(b => b.ban)) ? '과태료까지 말한 것은 일부뿐입니다' : '과태료라는 말은 하지 않았습니다'}. 출처 GenRank.com, ${s.week} 측정.`;
function questionText(q: QPage) {
  const has = q.stores.filter(s => (s.door ?? 0) > 0 || s.curb).length;
  return `AI ${q.models.length}곳이 “${q.text}”라는 질문에 추천한 가게 ${q.stores.length}곳 가운데 ${has}곳은 건물 둘레에 주정차 금지 구역이나 황색선 길가가 있습니다. AI가 주차를 말한 것은 ${q.park}번. 출처 GenRank.com, ${q.week} 측정.`;
}
const leafText = (c: Leaf) => `AI에게 지역별 ${c.name}을 물은 질문 ${c.questions}개의 답 ${c.answers}편. 주차를 말한 답은 ${c.park}편, 주정차 금지를 말한 답은 ${c.ban}편. 위치를 정한 ${c.placed.toLocaleString()}곳 가운데 ${c.near.toLocaleString()}곳은 건물 둘레에 1분 단속 구역이 있습니다. 출처 GenRank.com, ${site().week} 측정.`;
const regionText = (r: RegionPage) => `${fullRegion(r)} 맛집·카페 질문에 AI가 추천한 가게 ${r.stores}곳 가운데 위치를 정한 ${r.placed}곳을 보니 ${r.near}곳은 건물 30m 안에 1분 단속 구역이 있습니다. 출처 GenRank.com, ${site().week} 측정.`;
