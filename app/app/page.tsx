// 첫 화면. AI가 추천한 맛집·카페가 먼저다. 묻는 것은 하나: 어디서 찾을까.
//   내 주변에서 찾거나, 지역을 고르면 그 지역에서 AI가 추천한 가게와 가게 앞의 과태료 자리를 보여 준다.
//   찾는 가게가 따로 있으면 이름으로 직접 찾는다(전국 가게).
import type { Metadata } from 'next';
import Link from 'next/link';
import NearPicks from '@/components/NearPicks';
import RegionPick from '@/components/RegionPick';
import { Icon, Ld, Logo, Notice, Row, SourceLine } from '@/components/ui';
import { site } from '@/lib/data';
import { regionGroups } from '@/lib/groups';
import { absolute } from '@/lib/links';

export const metadata: Metadata = { alternates: { canonical: '/' } };

export default function Home() {
  const d = site(), f = d.facts;
  const one = Math.max(2, Math.round(f.placed / Math.max(1, f.near)));      // 과태료 자리가 있는 가게는 몇 곳 중 한 곳꼴인가
  return (
    <main className="page">
      <div className="top"><Logo /><Link href="/saved/" aria-label="저장한 가게"><Icon name="bookmark" /></Link></div>

      <h1 className="h-big">AI가 추천한 맛집,<br />앞에 차 대도 될까요?</h1>
      <p className="lead">이번 주 AI {f.models.length}곳이 추천한 맛집·카페 {f.stores.toLocaleString()}곳. 가게 앞에 차를 대도 되는지 미리 알려 드려요.</p>

      <NearPicks total={f.models.length} />

      <section className="where">
        <h2 className="label">지역으로 찾기</h2>
        <RegionPick groups={regionGroups(d.regions)} />
      </section>

      <section className="where">
        <h2 className="label">찾는 가게가 따로 있나요?</h2>
        <Link href="/search/" className="search" role="search"><Icon name="search" size={20} /><span>가게 이름으로 직접 찾기</span></Link>
      </section>

      <ul className="rows menu">
        <Row href={`/w/${d.week}/`} title={`AI 추천 가게 ${one}곳 중 1곳 앞에 과태료 자리`} sub="이번 주 AI 추천 가게를 모두 살펴봤어요" />
        <Row href="/method/" title="딱지 값은 어떻게 계산하나요" />
      </ul>

      <SourceLine regions week={d.week} note="AI 추천 가게는 GenRank.com이 매주 측정한 자료입니다" />
      <Notice>과태료는 기준 금액이에요. 실제 부과는 현장의 표지와 단속 기관의 판단을 따릅니다. 딱지 값은 단속을 피하는 방법을 알려 주지 않습니다.</Notice>
      <Ld data={{ '@type': 'WebSite', name: '딱지 값', url: absolute('/'), inLanguage: 'ko', description: 'AI가 추천한 맛집·카페 앞에 차를 대도 되는지, 과태료가 얼마인지 가기 전에 알려 주는 사이트' }} />
    </main>
  );
}
