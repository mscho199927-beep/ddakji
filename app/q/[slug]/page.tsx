// 한 지역, 한 업종의 AI 추천 가게 목록. 주소의 slug는 GenRank.com의 질문 slug와 같다.
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import QScreen from '@/components/QScreen';
import { plainSlug, site } from '@/lib/data';
import { questionHead } from '@/lib/heads';

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(site().qs).map(slug => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const q = site().qs[plainSlug((await params).slug)];
  return q ? questionHead(q) : {};
}

export default async function Page({ params }: Props) {
  const d = site(), q = d.qs[plainSlug((await params).slug)];
  if (!q) notFound();
  return <QScreen q={q} region={d.regions.find(r => r.slug === q.region.slug)} week={d.week} />;
}
