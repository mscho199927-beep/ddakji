// 업종. GenRank.com의 업종(leaf) 하나에 속한 지역별 질문 목록.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon, Notice, SourceLine, TabBar } from '@/components/ui';
import { plainSlug, site } from '@/lib/data';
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
  const title = `AI가 권한 ${name} ${f.stores.toLocaleString()}곳, 그 앞의 과태료`;
  const description = `AI에게 지역별 ${name}을 물은 질문 ${f.questions}개의 답 ${f.answers}편. 주차를 말한 답은 ${f.park}편, 주정차 금지를 말한 답은 ${f.ban}편. 위치를 정한 ${f.placed.toLocaleString()}곳 가운데 ${f.near.toLocaleString()}곳은 건물 둘레에 1분 단속 구역이 있습니다. 출처 GenRank.com, ${d.week} 측정.`;
  return { title, description, alternates: { canonical: `./c/${key}/` }, openGraph: { title, description } };
}

export default async function Page({ params }: Props) {
  const d = site(), key = plainSlug((await params).key), f = d.facts.byLeaf[key];
  if (!f) notFound();
  const name = LEAF_NAME[key] ?? key;
  const qs = Object.values(d.qs).filter(q => q.leaf === key);
  return (
    <main className="page">
      <div className="top"><Link href="/" aria-label="첫 화면으로"><Icon name="back" /></Link><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <p className="sub">업종</p>
      <h1 className="h-big">AI가 권한 {name} {f.stores.toLocaleString()}곳</h1>
      <p className="lead">질문 {f.questions}개에 AI가 한 답 {f.answers.toLocaleString()}편 가운데 {f.park}편이 주차를 말했고, 주정차 금지나 과태료를 말한 답은 {f.ban}편이에요. 위치를 정한 {f.placed.toLocaleString()}곳 가운데 {f.near.toLocaleString()}곳은 건물 30m 안에 1분 단속 구역이 있어요.</p>
      <SourceLine week={d.week} note="딱지 값이 센 값입니다" />
      <p className="gap"><a className="pill" href={`https://www.genrank.com/ko-kr/c/${key}`} target="_blank" rel="noopener">GenRank.com에서 이 업종 보기 <Icon name="arrow" size={16} /></a></p>
      <h2 className="h-sec">지역별 질문</h2>
      <ul className="rows">
        {qs.map(q => {
          const has = q.stores.filter(s => (s.door ?? 0) > 0).length;
          return <li className="row" key={q.slug}><Link className="row-main" href={qPath(q.slug)}><span className="row-text"><b>“{q.text}”</b><small>AI가 말한 가게 {q.stores.length}곳 · 값이 있는 곳 {has}곳</small></span></Link><Icon name="right" size={18} /></li>;
        })}
      </ul>
      <Notice>업종은 GenRank.com이 지역 질문을 나눈 묶음입니다. 딱지 값은 음식 쪽 여섯 업종을 받습니다.</Notice>
      <TabBar at="/r/" />
    </main>
  );
}
