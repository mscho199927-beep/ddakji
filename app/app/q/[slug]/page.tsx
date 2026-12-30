// AI 추천 가게 고르기 3: 그 질문에 AI가 추천한 가게 목록. 주소의 slug는 GenRank.com의 질문 slug와 같다.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Back } from '@/components/Back';
import QList from '@/components/QList';
import { Icon, Notice, SourceLine } from '@/components/ui';
import { plainSlug, site } from '@/lib/data';
import { rPath } from '@/lib/links';
import { LEAF_NAME } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(site().qs).map(slug => ({ slug }));
}
type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const q = site().qs[plainSlug((await params).slug)];
  if (!q) return {};
  const has = q.stores.filter(s => (s.door ?? 0) > 0).length;
  const title = `“${q.text}”에 AI가 추천한 가게 ${q.stores.length}곳, 그 앞에 차를 대도 될까`;
  const description = `AI ${q.models.length}곳이 “${q.text}”라는 질문에 추천한 가게 ${q.stores.length}곳 가운데 ${has}곳은 건물 둘레에 주정차 금지 구역이 있습니다. AI가 주차를 말한 것은 ${q.park}번. 출처 GenRank.com, ${q.week} 측정.`;
  return { title, description, alternates: { canonical: `/q/${encodeURIComponent(q.slug)}/` }, openGraph: { title, description } };
}

export default async function Page({ params }: Props) {
  const q = site().qs[plainSlug((await params).slug)];
  if (!q) notFound();
  return (
    <main className="page">
      <div className="top"><Back to={rPath(q.region.slug)} /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <p className="who"><b>{q.region.name} {LEAF_NAME[q.leaf] ?? q.leaf}</b><span>AI에게 “{q.text}”라고 물었어요</span></p>
      <QList q={q} />
      <SourceLine question={q.slug} week={q.week} note={`AI ${q.models.length}곳이 추천한 ${q.answers.length}번 가운데 ${q.park}번은 주차를 말했고, 주차 금지 구역을 알려 준 것은 ${q.answers.filter(a => a.ban).length}번이에요. 가게 순서는 AI가 말한 순서예요`} />
      <Notice>딱지에 적힌 값은 가게 건물에서 30m 안에 있는 버스정류소·횡단보도·소방시설 구역의 과태료 기준 금액이에요(승용차, 8~20시, 2시간 안). <Link href="/method/"><u>판정 기준</u></Link></Notice>
    </main>
  );
}
