// 지역. GenRank.com이 질문을 측정하는 지역 하나.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import RegionSave from '@/components/RegionSave';
import { Icon, Notice, SourceLine, StoreRow, TabBar } from '@/components/ui';
import { plainSlug, site } from '@/lib/data';
import { ZONE_NAME, type ZoneKind } from '@/lib/fines';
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
  const title = `${full(r)}에서 AI가 말한 가게 ${r.stores}곳, 그 앞의 과태료`;
  const description = `${full(r)} 맛집·카페 질문에 AI가 말한 가게 ${r.stores}곳 가운데 위치를 정한 ${r.placed}곳을 보니 ${r.near}곳은 건물 30m 안에 1분 단속 구역이 있습니다. 출처 GenRank.com, ${site().week} 측정.`;
  return { title, description, alternates: { canonical: `./r/${r.slug}/` }, openGraph: { title, description } };
}

export default async function Page({ params }: Props) {
  const d = site(), slug = plainSlug((await params).slug);
  const r = d.regions.find(x => x.slug === slug);
  if (!r) notFound();
  const kinds: ZoneKind[] = ['bus', 'cross', 'hydrant', 'school'];
  const have = kinds.filter(k => r.cover[k]), lack = kinds.filter(k => !r.cover[k]);
  return (
    <main className="page">
      <div className="top"><Link href="/r/" aria-label="지역 목록으로"><Icon name="back" /></Link><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <p className="sub">지역</p>
      <h1 className="h-big">{full(r)}</h1>
      <p className="lead">AI가 말한 가게 {r.stores.toLocaleString()}곳 가운데 위치를 정한 {r.placed.toLocaleString()}곳을 보니, {r.near.toLocaleString()}곳은 건물 30m 안에 1분 단속 구역이 있어요.</p>
      <p className="gap"><RegionSave slug={r.slug} name={full(r)} week={d.week} /></p>
      <SourceLine week={d.week} note="딱지 값이 공공 자료와 맞춰 센 값입니다" />

      <div className="box">
        <b>이 지역에 있는 자료</b>
        <p className="sub">{have.length ? have.map(k => ZONE_NAME[k]).join(', ') : '없음'}{r.cover.lot ? ', 주차장' : ''}</p>
        {lack.length > 0 && <p className="sub">자료 없음: {lack.map(k => ZONE_NAME[k]).join(', ')}. 없는 자료는 값으로 세지 않았어요.</p>}
      </div>

      <h2 className="h-sec">AI에게 물은 질문</h2>
      <ul className="rows">
        {r.qs.map(q => (
          <li className="row" key={q.slug}><Link className="row-main" href={qPath(q.slug)}><span className="row-text"><b>“{q.text}”</b><small>{LEAF_NAME[q.leaf] ?? q.leaf} · AI가 말한 가게 {q.stores}곳</small></span></Link><Icon name="right" size={18} /></li>
        ))}
      </ul>

      {r.top.length > 0 && (<>
        <h2 className="h-sec">건물 둘레의 값이 큰 가게</h2>
        <ul className="rows">{r.top.map(s => <StoreRow key={s.slug} s={s} total={d.models.length} />)}</ul>
      </>)}
      <Notice>값은 가게 건물에서 30m 안에 있는 금지 구역의 과태료 기준 금액입니다. 가게의 잘못이 아니라 그 자리의 규칙입니다.</Notice>
      <TabBar at="/r/" />
    </main>
  );
}
