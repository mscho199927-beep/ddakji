// 그 주의 딱지 값. 말하려는 것은 하나다: AI가 추천한 가게 몇 곳 중 한 곳 앞에는 과태료 자리가 있는데, AI는 그것을 알려 주지 않는다.
// 큰 숫자 넷으로 보여 주고, 표와 가게 목록은 접어 둔다. 지난 주도 저장본으로 다시 본다.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Back } from '@/components/Back';
import { Icon, Notice, SourceLine, StoreRow, SumSource } from '@/components/ui';
import { site } from '@/lib/data';
import { genrankRegional } from '@/lib/links';
import { ogWeek, share } from '@/lib/share';
import { bigWon, md, nb } from '@/lib/text';
import { LEAF_NAME } from '@/lib/types';

export const dynamicParams = false;
export function generateStaticParams() {
  return Object.keys(site().weekFacts).map(week => ({ week }));
}
type Props = { params: Promise<{ week: string }> };
const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);
const n = (v: number) => v.toLocaleString();
const oneIn = (near: number, placed: number) => Math.max(2, Math.round(placed / Math.max(1, near)));      // 몇 곳 중 한 곳꼴인가
const TICKET = 'M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z';

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { week } = await params, f = site().weekFacts[week];
  if (!f) return {};
  const title = `AI 추천 가게 ${oneIn(f.near, f.placed)}곳 중 1곳 앞에 과태료 자리 · ${md(week)} 주`;
  const description = `${week} 측정. AI ${f.models.length}곳이 추천한 가게 ${n(f.stores)}곳 가운데 위치를 확인한 ${n(f.placed)}곳을 살펴보니 ${n(f.near)}곳은 건물 둘레에 1분만 세워도 신고되는 자리가 있습니다. AI가 추천한 ${n(f.answers)}번 가운데 주차 금지 구역을 알려 준 것은 ${f.ban}번. 출처 GenRank.com.`;
  return share(title, description, `/w/${week}/`, ogWeek(week), title);
}

// 딱지 그림 여러 장. 앞의 hit장만 노랗다.
function Tally({ of, hit }: { of: number; hit: number }) {
  return (
    <p className={`tally${of > 6 ? ' many' : ''}`} role="img" aria-label={`${of}곳 중 ${hit}곳`}>
      {Array.from({ length: of }, (_, i) => <span key={i} className={i < hit ? 'on' : undefined}><svg viewBox="0 0 56 42" aria-hidden="true"><path d={TICKET} /></svg></span>)}
    </p>
  );
}

export default async function Page({ params }: Props) {
  const d = site(), { week } = await params, f = d.weekFacts[week];
  if (!f) notFound();
  const total = f.models.length, one = oneIn(f.near, f.placed);
  const kinds = ([['hydrant', '소방시설'], ['bus', '버스정류소'], ['cross', '횡단보도']] as const).map(([k, name]) => ({ k, name, v: f.nearByKind[k] ?? 0 })).filter(o => o.v > 0).sort((a, b) => b.v - a.v);
  const top = Math.max(1, ...kinds.map(o => o.v));
  const seoul10 = Math.round((f.seoul.near / Math.max(1, f.seoul.placed)) * 10);
  return (
    <main className="page">
      <div className="top"><Back /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <p className="who"><b>{week === d.week ? '이번 주 딱지 값' : '지난 딱지 값'}</b><span>{md(week)} 주</span></p>

      <h1 className="h-big">AI가 추천한 가게<br />{one}곳 중 1곳 앞에<br />과태료 자리가 있어요</h1>
      <Tally of={one} hit={1} />
      <p className="lead">위치를 확인한 {n(f.placed)}곳 가운데 {n(f.near)}곳({pc(f.near, f.placed)}%){'\u2060'}은 건물 30m 안에 1분만 세워도 신고되는 길가가 있어요.{f.bill && ` 그 앞에 한 번씩 세우면 과태료가 많게는 ${nb(bigWon(f.bill.most))}이에요.`}</p>
      <SumSource week={week} />

      <section className="report-sec">
        <h2>{f.ban === 0 ? '그런데 AI는 알려 주지 않아요' : '그런데 AI는 거의 알려 주지 않아요'}</h2>
        <p className="big">{n(f.ban)}번</p>
        <p>AI {total}곳에 맛집·카페를 묻는 질문 {n(f.questions)}개를 해서 추천을 {n(f.answers)}번 받았어요. 그 가운데 주차 금지 구역이나 과태료를 알려 준 횟수예요. 주차 이야기를 한 것은 {n(f.park)}번({pc(f.park, f.answers)}%){'\u2060'}이었어요.</p>
        {f.due && <p>그래서 이 가게 {n(f.due.tickets)}곳의 딱지를 추천한 AI 앞으로 끊었어요. 과태료라는 말을 하기 시작하면 취소하는데, {f.due.freed ? `${n(f.due.freed)}장을 취소했어요` : '아직 취소한 딱지는 없어요'}.</p>}
        <SumSource week={week} />
      </section>

      {kinds.length > 0 && (
        <section className="report-sec">
          <h2>어떤 자리인가요</h2>
          <ul className="bars">
            {kinds.map(o => <li key={o.k}><span className="ic"><Icon name={o.k} size={16} /></span><span>{o.name}</span><span className="bar"><i style={{ width: `${Math.max(4, (o.v / top) * 100)}%` }} /></span><b>{n(o.v)}곳</b></li>)}
          </ul>
          <p>가게에서 가장 가까운 자리로 센 값이에요. 소방시설 5m 안, 버스정류소 10m 안, 횡단보도 위와 그 앞뒤는 1분만 세워도 사진 신고로 과태료가 나와요.</p>
        </section>
      )}

      {f.seoul.placed > 0 && (
        <section className="report-sec">
          <h2>서울만 보면 10곳 중 {seoul10}곳</h2>
          <Tally of={10} hit={seoul10} />
          <p>서울은 소방시설 위치가 공개돼 있어요. 그 자료까지 넣어 보면 서울의 AI 추천 가게 {n(f.seoul.placed)}곳 가운데 {n(f.seoul.near)}곳({pc(f.seoul.near, f.seoul.placed)}%) 앞에 과태료 자리가 있어요. 다른 지역은 소방시설 자료가 없어서 실제보다 적게 잡힌 숫자예요.</p>
          <SumSource week={week} />
        </section>
      )}

      <p className="report-cta"><Link href="/search/" className="btn">내가 갈 가게 확인하기</Link></p>

      <div className="folds">
        <details className="fold">
          <summary className="fold-head"><span><b>업종별로 보기</b><small>{Object.keys(f.byLeaf).map(k => LEAF_NAME[k] ?? k).join(' · ')}</small></span><Icon name="down" size={20} /></summary>
          <div className="fold-body text">
            <table className="nums">
              <tbody>
                <tr><th>업종</th><th>추천 가게</th><th>위치 확인</th><th>과태료 자리</th></tr>
                {Object.entries(f.byLeaf).map(([k, v]) => <tr key={k}><td><a href={genrankRegional(k)} target="_blank" rel="noopener" title={`GenRank.com에서 ${LEAF_NAME[k] ?? k} 질문 보기`}>{LEAF_NAME[k] ?? k}</a></td><td>{n(v.stores)}</td><td>{n(v.placed)}</td><td>{n(v.near)}곳 ({pc(v.near, v.placed)}%)</td></tr>)}
              </tbody>
            </table>
            <p className="small">한 가게가 여러 업종의 질문에 나오면 업종마다 세요. 비율은 위치를 확인한 가게 가운데서 센 값이에요. 업종 이름을 누르면 GenRank.com의 그 업종({week} 측정){'\u2060'}이 열려요.</p>
          </div>
        </details>
        {f.parkSaid.list.length > 0 && (
          <details className="fold">
            <summary className="fold-head"><span><b>AI가 주차 이야기를 했는데 과태료 자리가 있는 가게</b><small>주차를 말한 가게 {n(f.parkSaid.placed)}곳 가운데 {n(f.parkSaid.near)}곳</small></span><Icon name="down" size={20} /></summary>
            <ul className="rows">{f.parkSaid.list.map(s => <StoreRow key={s.slug} s={s} />)}</ul>
          </details>
        )}
        <details className="fold">
          <summary className="fold-head"><span><b>여러 AI가 함께 추천한 가게</b><small>AI {total}곳 중 넷 이상이 추천한 가게는 {n(f.manyCount.ai4)}곳, 한 곳만 추천한 가게는 {n(f.manyCount.one)}곳</small></span><Icon name="down" size={20} /></summary>
          <ul className="rows">{f.many.map(s => <StoreRow key={s.slug} s={s} />)}</ul>
        </details>
        {f.fresh.length > 0 && (
          <details className="fold">
            <summary className="fold-head"><span><b>이번 주에 새로 추천된 가게</b><small>최근 4주 가운데 이 주에만 나온 가게</small></span><Icon name="down" size={20} /></summary>
            <ul className="rows">{f.fresh.map(s => <StoreRow key={s.slug} s={s} />)}</ul>
          </details>
        )}
        {d.weeks.filter(w => d.weekFacts[w]).length > 1 && (
          <details className="fold">
            <summary className="fold-head"><span><b>지난 딱지 값</b><small>저장해 둔 주를 다시 봐요</small></span><Icon name="down" size={20} /></summary>
            <div className="fold-body"><p className="pills">{d.weeks.filter(w => d.weekFacts[w]).map(w => <Link key={w} href={`/w/${w}/`} className="pill" aria-current={w === week ? 'true' : undefined}>{w}</Link>)}</p></div>
          </details>
        )}
      </div>

      <SourceLine week={week} note="AI 추천은 GenRank.com이 측정한 자료이고, 과태료 자리는 딱지 값이 공공 자료와 맞춰 센 값입니다" />
      <Notice>위치를 확인하지 못한 가게 {n(f.stores - f.placed)}곳은 숫자에서 뺐어요. 세는 방법은 <Link href="/method/#count">안내</Link>에 있습니다.</Notice>
    </main>
  );
}
