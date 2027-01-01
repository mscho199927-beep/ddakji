// AI가 추천한 가게. 주소의 slug는 GenRank.com의 가게 slug와 같다. 빌드 때 HTML로 만든다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import StoreView from '@/components/StoreView';
import { Ld } from '@/components/ui';
import { plainSlug, site } from '@/lib/data';
import { LINE_NAME, LINE_RULE, lineAmount } from '@/lib/curb';
import { ZONE_NAME } from '@/lib/fines';
import { ogStore, share } from '@/lib/share';
import { absolute } from '@/lib/links';
import { fromPage } from '@/lib/storeData';
import type { StorePage } from '@/lib/site';
import { LEAF_NAME } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(site().stores).map(slug => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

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

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = site().stores[plainSlug((await params).slug)];
  if (!s) return {};
  const where = s.where || s.region.name, kind = LEAF_NAME[s.leaf] ?? '';
  const title = `${s.name} 앞에 차를 세우면: ${headOf(s)}`;
  const description = `${where} ${s.name}(${kind}). AI ${s.total}곳 중 ${s.ai}곳이 추천한 가게. ${verdictOf(s)} 출처 GenRank.com, ${s.week} 측정.`;
  return share(title, description, `/e/${encodeURIComponent(s.slug)}/`, ogStore(s), title);      // 제목, 설명, 주소, 공유 그림
}

export default async function Page({ params }: Props) {
  const d = site();
  const s = d.stores[plainSlug((await params).slug)];
  if (!s) notFound();
  const geo = s.place ? { geo: { '@type': 'GeoCoordinates', latitude: s.place.lat, longitude: s.place.lng }, address: { '@type': 'PostalAddress', addressCountry: 'KR', addressRegion: s.where || s.region.name } } : {};
  return (<>
    <StoreView data={fromPage(s, d.models, d.shopsAsOf)} />
    <Ld data={{ '@type': s.leaf === 'places-cafes' ? 'CafeOrCoffeeShop' : 'Restaurant', name: s.name, url: absolute(`/e/${encodeURIComponent(s.slug)}/`), ...geo }} />
  </>);
}
