// 질문. 주소의 slug는 GenRank.com의 질문 slug와 같다.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import QList from '@/components/QList';
import { Icon, Notice, SourceLine, TabBar } from '@/components/ui';
import { plainSlug, site } from '@/lib/data';
import { cPath, rPath } from '@/lib/links';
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
  const title = `“${q.text}”에 AI가 말한 가게 ${q.stores.length}곳, 그 앞의 과태료`;
  const description = `AI ${q.models.length}곳이 “${q.text}”에 답하며 말한 가게 ${q.stores.length}곳 가운데 ${has}곳은 건물 둘레에 주정차 금지 구역이 있습니다. 주차를 말한 답 ${q.park}편. 출처 GenRank.com, ${q.week} 측정.`;
  return { title, description, alternates: { canonical: `./q/${encodeURIComponent(q.slug)}/` }, openGraph: { title, description } };
}

export default async function Page({ params }: Props) {
  const q = site().qs[plainSlug((await params).slug)];
  if (!q) notFound();
  return (
    <main className="page">
      <div className="top"><Link href={rPath(q.region.slug)} aria-label={`${q.region.name}으로`}><Icon name="back" /></Link><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <p className="sub">AI에게 물은 질문 · <Link href={rPath(q.region.slug)}><u>{q.region.name}</u></Link> · <Link href={cPath(q.leaf)}><u>{LEAF_NAME[q.leaf] ?? q.leaf}</u></Link></p>
      <p className="h-read gap">“{q.text}”</p>
      <QList q={q} />
      <div className="box">
        <b>AI {q.models.length}곳의 답 {q.answers.length}편 가운데 {q.park}편이 주차를 말했어요.</b>
        <p className="sub">주정차 금지 구역이나 과태료를 말한 답은 {q.answers.filter(a => a.ban).length}편이에요.</p>
      </div>
      <SourceLine question={q.slug} week={q.week} note="가게의 순서는 AI가 답에서 말한 순서입니다" />
      <Notice>‘값’은 가게 건물에서 30m 안에 있는 버스정류소·횡단보도·소방시설 구역의 과태료 기준 금액입니다(승용차, 8~20시, 2시간 안). 위치는 상가정보의 건물 좌표로 맞췄습니다.</Notice>
      <TabBar at="/r/" />
    </main>
  );
}
