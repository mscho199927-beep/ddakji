// 한 지역의 AI 추천 가게. 맛집 질문의 목록부터 보여 주고, 업종을 바꾸면 그 질문 화면(/q/…)으로 간다.
// GenRank.com이 질문을 측정하는 지역 하나다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QScreen from '@/components/QScreen';
import { plainSlug, site } from '@/lib/data';
import { fullRegion } from '@/lib/groups';
import { ogRegion, share } from '@/lib/share';

export const dynamicParams = false;
export function generateStaticParams() {
  return site().regions.map(r => ({ slug: r.slug }));
}
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = plainSlug((await params).slug);
  const r = site().regions.find(x => x.slug === slug);
  if (!r) return {};
  const title = `${fullRegion(r)}에서 AI가 추천한 가게 ${r.stores}곳, 그 앞에 차를 대도 될까`;
  const description = `${fullRegion(r)} 맛집·카페 질문에 AI가 추천한 가게 ${r.stores}곳 가운데 위치를 정한 ${r.placed}곳을 보니 ${r.near}곳은 건물 30m 안에 1분 단속 구역이 있습니다. 출처 GenRank.com, ${site().week} 측정.`;
  return share(title, description, `/r/${r.slug}/`, ogRegion(r.slug), `${fullRegion(r)}에서 AI가 추천한 가게 ${r.stores}곳`);
}

export default async function Page({ params }: Props) {
  const d = site(), slug = plainSlug((await params).slug);
  const r = d.regions.find(x => x.slug === slug);
  const first = r?.qs.find(x => x.leaf === 'places-dining') ?? r?.qs[0];
  const q = first && d.qs[first.slug];
  if (!r || !q) notFound();
  return <QScreen q={q} region={r} week={d.week} />;
}
