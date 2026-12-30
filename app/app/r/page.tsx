// 지역 목록
import type { Metadata } from 'next';
import Link from 'next/link';
import { Icon, Logo, SourceLine, TabBar } from '@/components/ui';
import { site } from '@/lib/data';
import { rPath } from '@/lib/links';

export const metadata: Metadata = {
  title: '지역으로 찾기',
  description: 'AI가 맛집과 카페를 권한 지역 75곳. 지역마다 AI가 말한 가게 앞의 주정차 금지 구역과 과태료를 봅니다. 출처 GenRank.com.',
  alternates: { canonical: './r/' },
};

export default function Page() {
  const d = site();
  const groups = new Map<string, typeof d.regions>();
  for (const r of d.regions) {
    const g = r.parent ?? (r.level === 'sido' ? '광역시·특별자치시·도' : '그 밖');
    groups.set(g, [...(groups.get(g) ?? []), r]);
  }
  const order = [...groups.keys()].sort((a, b) => (a === '서울특별시' ? -1 : b === '서울특별시' ? 1 : a === '광역시·특별자치시·도' ? -1 : b === '광역시·특별자치시·도' ? 1 : a.localeCompare(b, 'ko')));
  return (
    <main className="page">
      <div className="top"><Logo /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <h1 className="h-big">지역으로 찾기</h1>
      <p className="lead">AI에게 맛집과 카페를 물은 지역 {d.regions.length}곳이에요. 숫자는 AI가 말한 가게 수입니다.</p>
      <SourceLine week={d.week} />
      {order.map(g => (
        <section key={g}>
          <h2 className="h-sec">{g}</h2>
          <div className="grid2">
            {groups.get(g)!.map(r => <Link key={r.slug} href={rPath(r.slug)} className="pill"><span>{r.name}</span><span className="dim">{r.stores}</span></Link>)}
          </div>
        </section>
      ))}
      <TabBar at="/r/" />
    </main>
  );
}
