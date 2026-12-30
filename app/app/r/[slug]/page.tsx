// AI 추천 가게 고르기 2: 그 지역에서 어떤 가게를 찾는가. GenRank.com이 질문을 측정하는 지역 하나다.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Back } from '@/components/Back';
import RegionSave from '@/components/RegionSave';
import { Icon, Notice, Row, SourceLine } from '@/components/ui';
import { plainSlug, site } from '@/lib/data';
import { qPath } from '@/lib/links';
import { LEAF_NAME } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return site().regions.map(r => ({ slug: r.slug }));
}
type Props = { params: Promise<{ slug: string }> };
const full = (r: { name: string; parent: string | null }) => (r.parent ? `${r.parent.replace(/(특별자치시|특별자치도|광역시|특별시)$/, '')} ${r.name}` : r.name);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const slug = plainSlug((await params).slug);
  const r = site().regions.find(x => x.slug === slug);
  if (!r) return {};
  const title = `${full(r)}에서 AI가 추천한 가게 ${r.stores}곳, 그 앞에 차를 대도 될까`;
  const description = `${full(r)} 맛집·카페 질문에 AI가 추천한 가게 ${r.stores}곳 가운데 위치를 정한 ${r.placed}곳을 보니 ${r.near}곳은 건물 30m 안에 1분 단속 구역이 있습니다. 출처 GenRank.com, ${site().week} 측정.`;
  return { title, description, alternates: { canonical: `/r/${r.slug}/` }, openGraph: { title, description } };
}

export default async function Page({ params }: Props) {
  const d = site(), slug = plainSlug((await params).slug);
  const r = d.regions.find(x => x.slug === slug);
  if (!r) notFound();
  return (
    <main className="page">
      <div className="top"><Back to="/r/" /><RegionSave slug={r.slug} name={full(r)} week={d.week} /></div>
      <p className="who"><b>{full(r)}</b></p>
      <h1 className="h-ask">어떤 가게를 찾으세요?</h1>
      <p className="lead">AI에게 물어 추천받은 가게들이에요.</p>
      <ul className="rows gap-l">
        {r.qs.map(q => <Row key={q.slug} href={qPath(q.slug)} title={LEAF_NAME[q.leaf] ?? q.leaf} sub={`“${q.text}” · 추천 가게 ${q.stores}곳`} />)}
      </ul>
      <SourceLine week={d.week} note={`추천 가게 ${r.stores.toLocaleString()}곳 가운데 위치를 정한 ${r.placed.toLocaleString()}곳을 보니 ${r.near.toLocaleString()}곳은 건물 30m 안에 1분 단속 구역이 있어요`} />
      <Notice>값은 가게 건물에서 30m 안에 있는 금지 구역의 과태료 기준 금액입니다. 가게의 잘못이 아니라 그 자리의 규칙입니다. <Link href="/method/"><u>판정 기준</u></Link></Notice>
    </main>
  );
}
