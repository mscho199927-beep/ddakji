// 첫 화면. 묻는 것은 하나다: 어느 가게에 가는가.
import type { Metadata } from 'next';
import Link from 'next/link';
import NearPicks from '@/components/NearPicks';
import { Icon, Logo, Notice, Row, SourceLine } from '@/components/ui';
import { site } from '@/lib/data';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function Home() {
  const d = site(), f = d.facts;
  const one = Math.max(2, Math.round(f.placed / Math.max(1, f.near)));      // 과태료 자리가 있는 가게는 몇 곳 중 한 곳꼴인가
  return (
    <main className="page">
      <div className="top"><Logo /><Link href="/saved/" aria-label="저장한 가게"><Icon name="bookmark" /></Link></div>

      <h1 className="h-big">어느 가게에<br />가세요?</h1>
      <p className="lead">가게 앞에 차를 대도 되는지 미리 알려 드려요.</p>
      <Link href="/search/" className="search" role="search"><Icon name="search" size={20} /><span>가게 이름 검색</span></Link>

      <NearPicks total={f.models.length} />

      <ul className="rows menu">
        <Row href="/r/" title="지역별 AI 추천 가게" sub="지역과 업종을 골라요" />
        <Row href={`/w/${d.week}/`} title={`AI 추천 가게 ${one}곳 중 1곳 앞에 과태료 자리`} sub="이번 주 AI 추천 가게를 모두 살펴봤어요" />
        <Row href="/method/" title="딱지 값은 어떻게 계산하나요" />
      </ul>

      <SourceLine week={d.week} note="AI 추천 가게는 GenRank.com이 매주 측정한 자료입니다" />
      <Notice>과태료는 기준 금액이에요. 실제 부과는 현장의 표지와 단속 기관의 판단을 따릅니다. 딱지 값은 단속을 피하는 방법을 알려 주지 않습니다.</Notice>
    </main>
  );
}
