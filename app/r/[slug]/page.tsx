// 한 지역의 AI 추천 가게. 맛집 질문의 목록부터 보여 주고, 업종을 바꾸면 그 질문 화면(/q/…)으로 간다.
// GenRank.com이 질문을 측정하는 지역 하나다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QScreen from '@/components/QScreen';
import { plainSlug, site } from '@/lib/data';
import { regionHead } from '@/lib/heads';

export const dynamicParams = false;
export function generateStaticParams() {
  return site().regions.map(r => ({ slug: r.slug }));
}
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = plainSlug((await params).slug), r = site().regions.find(x => x.slug === slug);
  return r ? regionHead(r) : {};
}

export default async function Page({ params }: Props) {
  const d = site(), slug = plainSlug((await params).slug);
  const r = d.regions.find(x => x.slug === slug);
  const first = r?.qs.find(x => x.leaf === 'places-dining') ?? r?.qs[0];
  const q = first && d.qs[first.slug];
  if (!r || !q) notFound();
  return <QScreen q={q} region={r} week={d.week} />;
}
