// 업종. GenRank.com의 업종(leaf) 하나에 속한 지역별 질문 목록.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Back } from '@/components/Back';
import { Icon, ListSource, Notice, Row, SourceLine } from '@/components/ui';
import { plainSlug, site } from '@/lib/data';
import { fullRegion, regionGroups } from '@/lib/groups';
import { ogLeaf, share } from '@/lib/share';
import { qPath } from '@/lib/links';
import { LEAF_NAME } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return site().leaves.map(l => ({ key: l.key }));
}
type Props = { params: Promise<{ key: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const d = site(), key = plainSlug((await params).key), f = d.facts.byLeaf[key];
  if (!f) return {};
  const name = LEAF_NAME[key] ?? key;
  const title = `AI가 추천한 ${name} ${f.stores.toLocaleString()}곳, 그 앞의 과태료`;
  const description = `AI에게 지역별 ${name}을 물은 질문 ${f.questions}개의 답 ${f.answers}편. 주차를 말한 답은 ${f.park}편, 주정차 금지를 말한 답은 ${f.ban}편. 위치를 정한 ${f.placed.toLocaleString()}곳 가운데 ${f.near.toLocaleString()}곳은 건물 둘레에 1분 단속 구역이 있습니다. 출처 GenRank.com, ${d.week} 측정.`;
  return share(title, description, `/c/${key}/`, ogLeaf(key), title);
}

export default async function Page({ params }: Props) {
  const d = site(), key = plainSlug((await params).key), f = d.facts.byLeaf[key];
  if (!f) notFound();
  const name = LEAF_NAME[key] ?? key;
  // 시·도 차례로 늘어놓고, 구 이름만으로는 어디인지 모르니 시·도를 함께 적는다
  const order = regionGroups(d.regions).flatMap(g => [...(g.whole ? [g.whole.slug] : []), ...g.parts.map(p => p.slug)]), regions = new Map(d.regions.map(r => [r.slug, r]));
  const qs = Object.values(d.qs).filter(q => q.leaf === key).sort((a, b) => order.indexOf(a.region.slug) - order.indexOf(b.region.slug));
  return (
    <main className="page">
      <div className="top"><Back /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <p className="who"><b>AI가 추천한 {name}</b><span>전국 {f.stores.toLocaleString()}곳</span></p>
      <h1 className="h-ask">어느 지역으로 가세요?</h1>
      <ListSource week={d.week} label="추천 가게 수" />
      <ul className="rows gap">
        {qs.map(q => <Row key={q.slug} href={qPath(q.slug)} title={regions.has(q.region.slug) ? fullRegion(regions.get(q.region.slug)!) : q.region.name} sub={`추천 가게 ${q.stores.length}곳`} />)}
      </ul>
      <SourceLine week={d.week} note={`질문 ${f.questions}개에 AI가 추천한 ${f.answers.toLocaleString()}번 가운데 ${f.park}번은 주차를 말했고, 주차 금지 구역을 알려 준 것은 ${f.ban}번이에요`} />
      <Notice>업종은 GenRank.com이 지역 질문을 나눈 묶음입니다. <a href={`https://www.genrank.com/ko-kr/c/${key}`} target="_blank" rel="noopener">GenRank.com에서 이 업종 보기</a></Notice>
    </main>
  );
}
