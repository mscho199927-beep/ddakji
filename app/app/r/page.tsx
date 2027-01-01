// AI 추천 가게 고르기 1: 어느 지역인가
import type { Metadata } from 'next';
import Link from 'next/link';
import { Back } from '@/components/Back';
import { Icon, ListSource, Row, SourceLine } from '@/components/ui';
import { site } from '@/lib/data';
import { regionGroups } from '@/lib/groups';
import { rPath } from '@/lib/links';
import { ogHome, share } from '@/lib/share';

export const metadata: Metadata = share(
  '어느 지역으로 가세요?',
  'AI가 맛집과 카페를 추천한 지역 75곳. 지역을 고르면 AI가 추천한 가게와 그 앞에 차를 대도 되는지를 봅니다. 출처 GenRank.com.',
  '/r/', ogHome, 'AI가 추천한 가게를 지역별로',
);

export default function Page() {
  const d = site(), groups = regionGroups(d.regions);
  const count = (n: number) => `AI 추천 가게 ${n.toLocaleString()}곳`;
  return (
    <main className="page">
      <div className="top"><Back /><Link href="/search/" aria-label="가게 이름으로 찾기"><Icon name="search" /></Link></div>
      <h1 className="h-ask">어느 지역으로 가세요?</h1>
      <p className="lead">AI가 추천한 가게를 지역별로 모았어요.</p>
      <ListSource week={d.week} label="추천 가게 수" />
      <div className="folds gap">
        {groups.map(g => {
          if (!g.parts.length && g.whole) return <ul className="rows solo" key={g.key}><Row href={rPath(g.whole.slug)} title={g.key} sub={count(g.whole.stores)} /></ul>;
          return (
            <details className="fold" key={g.key}>
              <summary className="fold-head"><span><b>{g.key}</b><small>{g.parts.length + (g.whole ? 1 : 0)}곳</small></span><Icon name="down" size={20} /></summary>
              <ul className="rows">
                {g.whole && <Row href={rPath(g.whole.slug)} title={`${g.key} 전체`} sub={count(g.whole.stores)} />}
                {g.parts.map(r => <Row key={r.slug} href={rPath(r.slug)} title={r.name} sub={count(r.stores)} />)}
              </ul>
            </details>
          );
        })}
      </div>
      <SourceLine regions week={d.week} note="GenRank.com이 질문을 측정하는 지역입니다" />
    </main>
  );
}
