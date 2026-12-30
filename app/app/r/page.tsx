// AI 추천 가게 고르기 1: 어느 지역인가
import type { Metadata } from 'next';
import Link from 'next/link';
import { Back } from '@/components/Back';
import { Icon, Row, SourceLine } from '@/components/ui';
import { site } from '@/lib/data';
import { rPath } from '@/lib/links';
import { shortSido } from '@/lib/regions';

export const metadata: Metadata = {
  title: '어느 지역으로 가세요?',
  description: 'AI가 맛집과 카페를 추천한 지역 75곳. 지역을 고르면 AI가 추천한 가게와 그 앞에 차를 대도 되는지를 봅니다. 출처 GenRank.com.',
  alternates: { canonical: '/r/' },
};

export default function Page() {
  const d = site();
  // 시도마다 한 묶음. 광역시는 시 전체를 묻는 질문과 구별 질문이 함께 있다
  const groups = new Map<string, { whole?: (typeof d.regions)[number]; parts: typeof d.regions }>();
  for (const r of d.regions) {
    const key = shortSido(r.parent ?? r.name), g = groups.get(key) ?? { parts: [] };
    if (r.parent) g.parts.push(r); else g.whole = r;
    groups.set(key, g);
  }
  const first = ['서울', '경기'];
  const order = [...groups.keys()].sort((a, b) => (first.includes(a) ? first.indexOf(a) : 9) - (first.includes(b) ? first.indexOf(b) : 9) || a.localeCompare(b, 'ko'));
  const count = (n: number) => `AI 추천 가게 ${n.toLocaleString()}곳`;
  return (
    <main className="page">
      <div className="top"><Back /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <h1 className="h-ask">어느 지역으로 가세요?</h1>
      <p className="lead">AI가 추천한 가게를 지역별로 모았어요.</p>
      <div className="folds gap-l">
        {order.map(k => {
          const g = groups.get(k)!;
          if (!g.parts.length && g.whole) return <ul className="rows solo" key={k}><Row href={rPath(g.whole.slug)} title={k} sub={count(g.whole.stores)} /></ul>;
          return (
            <details className="fold" key={k}>
              <summary className="fold-head"><span><b>{k}</b><small>{g.parts.length + (g.whole ? 1 : 0)}곳</small></span><Icon name="down" size={20} /></summary>
              <ul className="rows">
                {g.whole && <Row href={rPath(g.whole.slug)} title={`${k} 전체`} sub={count(g.whole.stores)} />}
                {g.parts.map(r => <Row key={r.slug} href={rPath(r.slug)} title={r.name} sub={count(r.stores)} />)}
              </ul>
            </details>
          );
        })}
      </div>
      <SourceLine week={d.week} note="GenRank.com이 질문을 측정하는 지역입니다" />
    </main>
  );
}
