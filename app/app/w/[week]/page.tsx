// 측정 주. 그 주의 숫자와 가게 목록. 지난 주도 저장본으로 다시 본다.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Icon, Notice, SourceLine, StoreRow, TabBar } from '@/components/ui';
import { site } from '@/lib/data';
import { md } from '@/lib/text';
import { LEAF_NAME } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(site().weekFacts).map(week => ({ week }));
}
type Props = { params: Promise<{ week: string }> };
const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { week } = await params, f = site().weekFacts[week];
  if (!f) return {};
  const title = `${md(week)} 주: AI 답 ${f.answers.toLocaleString()}편 가운데 주정차 금지를 말한 답 ${f.ban}편`;
  const description = `${week} 측정. AI ${f.models.length}곳의 답 ${f.answers.toLocaleString()}편 가운데 ${f.park}편이 주차를 말했고 금지·과태료를 말한 답은 ${f.ban}편. AI가 말한 가게 ${f.stores.toLocaleString()}곳 가운데 위치를 정한 ${f.placed.toLocaleString()}곳, 그중 ${f.near.toLocaleString()}곳은 건물 둘레에 1분 단속 구역. 출처 GenRank.com.`;
  return { title, description, alternates: { canonical: `./w/${week}/` }, openGraph: { title, description } };
}

export default async function Page({ params }: Props) {
  const d = site(), { week } = await params, f = d.weekFacts[week];
  if (!f) notFound();
  const total = f.models.length;
  return (
    <main className="page">
      <div className="top"><Link href="/" aria-label="첫 화면으로"><Icon name="back" /></Link><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <p className="sub">측정 주 {week}{week === d.week ? ' · 이번 주' : ' · 지난 주 저장본'}</p>
      <h1 className="h-big">AI 답 {f.answers.toLocaleString()}편 가운데 주정차 금지를 말한 답은 {f.ban}편이에요</h1>
      <p className="lead">주차를 말한 답은 {f.park.toLocaleString()}편({pc(f.park, f.answers)}%)이에요. AI {total}곳({f.models.join(', ')})에 질문 {f.questions}개를 물었습니다.</p>
      <SourceLine week={week} note="딱지 값이 센 값입니다" />

      <div className="fact gap">
        <strong>AI가 말한 가게 {f.stores.toLocaleString()}곳 가운데 {f.placed.toLocaleString()}곳의 위치를 정했어요</strong>
        <p>그 가운데 {f.near.toLocaleString()}곳({pc(f.near, f.placed)}%)은 건물 30m 안에 1분 단속 구역이 있어요. 버스정류소 {f.nearByKind.bus ?? 0}곳, 횡단보도 {f.nearByKind.cross ?? 0}곳, 소방시설 {f.nearByKind.hydrant ?? 0}곳. 서울만 보면 {f.seoul.placed.toLocaleString()}곳 가운데 {f.seoul.near.toLocaleString()}곳({pc(f.seoul.near, f.seoul.placed)}%)입니다.</p>
      </div>
      <div className="fact">
        <strong>AI 한 곳만 말한 가게가 {f.manyCount.one.toLocaleString()}곳, 넷 이상이 말한 가게는 {f.manyCount.ai4}곳이에요</strong>
        <p>AI {total}곳이 모두 같은 가게를 말하는 일은 드뭅니다.</p>
      </div>
      <div className="text">
      <table className="nums">
        <tbody>
          <tr><th>업종</th><th>질문</th><th>주차 언급</th><th>가게</th><th>1분 구역</th></tr>
          {Object.entries(f.byLeaf).map(([k, v]) => <tr key={k}><td>{LEAF_NAME[k] ?? k}</td><td>{v.questions}</td><td>{v.park}/{v.answers}</td><td>{v.stores.toLocaleString()}</td><td>{v.near}/{v.placed}</td></tr>)}
        </tbody>
      </table>
      <p className="small">주차 언급은 주차를 말한 답과 전체 답, 1분 구역은 건물 30m 안에 1분 단속 구역이 있는 가게와 위치를 정한 가게의 수예요. 한 가게가 여러 업종의 질문에 나오면 업종마다 셉니다.</p>
      </div>

      {f.parkSaid.list.length > 0 && (<>
        <h2 className="h-sec">AI가 주차를 말했는데 건물 둘레에 1분 구역이 있는 가게</h2>
        <p className="sub">주차를 말한 가게 {f.parkSaid.stores}곳 가운데 위치를 정한 {f.parkSaid.placed}곳을 세었고, {f.parkSaid.near}곳이 여기에 듭니다.</p>
        <ul className="rows gap">{f.parkSaid.list.map(s => <StoreRow key={s.slug} s={s} total={total} />)}</ul>
      </>)}
      <h2 className="h-sec">AI 여럿이 함께 말한 가게</h2>
      <ul className="rows">{f.many.map(s => <StoreRow key={s.slug} s={s} total={total} />)}</ul>
      <h2 className="h-sec">이번 주에 새로 나온 가게</h2>
      <p className="sub">최근 4주 가운데 이 주에만 나온 가게예요.</p>
      <ul className="rows gap">{f.fresh.map(s => <StoreRow key={s.slug} s={s} total={total} />)}</ul>

      {d.weeks.length > 1 && (<>
        <h2 className="h-sec">저장된 측정 주</h2>
        <div className="pills">{d.weeks.filter(w => d.weekFacts[w]).map(w => <Link key={w} href={`/w/${w}/`} className="pill" aria-current={w === week ? 'true' : undefined}>{w}</Link>)}</div>
      </>)}
      <Notice>숫자는 GenRank.com이 그 주에 측정한 답을 딱지 값이 공공 자료와 맞춰 센 값입니다. 세는 방법은 <Link href="/method/#count">안내</Link>에 있습니다.</Notice>
      <TabBar at="/" />
    </main>
  );
}
