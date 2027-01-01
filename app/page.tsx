// 첫 화면. 열자마자 답 하나가 나온다: AI가 추천한 가게 한 곳과, 그 앞에 차를 대면 붙는 딱지.
//   위에서부터 오늘의 딱지, 내 가게를 넣는 칸 하나, 이번 주 딱지 값, 그 근거, 다시 열 때.
//   판정과 원본 링크, 근거는 모두 빌드 때 HTML에 들어간다. 지도는 그 뒤에 얹는다. 자세한 근거는 접어 두고 누를 때만 편다.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import Link from 'next/link';
import HomeTicket from '@/components/HomeTicket';
import MineLink from '@/components/MineLink';
import { Icon, Ld, Logo, NewTab, Notice, Row, SourceLine, SumSource, Ticket } from '@/components/ui';
import { scene, site } from '@/lib/data';
import { absolute, genrankEntity, genrankQuestion, rPath } from '@/lib/links';
import { SAY } from '@/lib/load';
import type { FrontRow } from '@/lib/site';
import { fromPage } from '@/lib/storeData';
import { bigWon } from '@/lib/text';
import { addDays } from '@/lib/when';

export const metadata: Metadata = { alternates: { canonical: '/' } };

const n = (x: number) => x.toLocaleString();
const tens = (part: number) => ['한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'][Math.max(0, Math.round(part * 10) - 1)];            // 0.73 -> 열 곳 중 "일곱" 곳
// 휴대폰에서 먼저 보이는 색, 글꼴, 여백, 폭마다 바뀌는 배치. 첫 화면은 꾸밈 파일을 기다리지 않도록 HTML 맨 앞(head)에 넣는다.
const css = () => readFileSync(join(process.cwd(), 'app', 'globals.css'), 'utf8');
// 숫자 옆의 원본 링크: 그 가게와 그 질문의 GenRank.com 페이지, 그리고 측정 날짜
const Gen = ({ s, week }: { s: FrontRow; week: string }) => (
  <p className="wk-src">
    <a href={genrankEntity(s.slug)} target="_blank" rel="noopener">GenRank.com: AI {s.ai}곳 {s.m4}번 추천<NewTab /></a> · <a href={genrankQuestion(s.q.slug)} target="_blank" rel="noopener" title={s.q.text} aria-label={`GenRank.com에서 “${s.q.text}” 질문 보기`}>질문</a> · <time dateTime={week}>{+week.slice(5, 7)}/{+week.slice(8, 10)}</time> 측정
  </p>
);
// 딱지 한 줄. say가 있으면 AI가 그 가게를 추천하며 한 말을 함께 적는다
const WeekRow = ({ s, week }: { s: FrontRow; week: string }) => (
  <li className="row wk-row">
    <Link href={`/e/${encodeURIComponent(s.slug)}/`} className="row-main"><Ticket door={s.won} /><span className="row-text"><b>{s.name}</b><small>{s.where} · {s.why}</small></span><Icon name="right" size={18} /></Link>
    {s.say && <p className="said-q">추천하며 한 말 “{s.say}”</p>}
    <Gen s={s} week={week} />
  </li>
);

export default function Home() {
  const d = site(), f = d.facts, t = d.front, one = d.stores[t.slug], { svg, ...drawn } = scene(t.slug) ?? { svg: '' };          // svg: 오늘의 가게 둘레를 진짜 길로 그려 둔 그림
  const bar = (x: number) => ({ width: `${Math.max(x ? 1.5 : 0, (x / f.answers) * 100).toFixed(1)}%` });
  const bill = f.bill, last = d.weekFacts[d.weeks.filter(w => w < d.week).at(-1) ?? '']?.bill;
  const gap = bill && last ? bill.most - last.most : 0;                                    // 지난주와의 차이. 지난주 자료가 있을 때만 적는다
  return (<>
    <style href="phone" precedence="first">{css()}</style>
    <main className="page page-home">
      <div className="top"><Logo /><MineLink /></div>

      <HomeTicket data={fromPage(one, d.models, d.shopsAsOf)} first={{ day: addDays(t.day, 1), hour: t.hour }} builtDay={t.day} weekend={t.weekend} scene={'slug' in drawn ? drawn : null} />

      <section className="ask" aria-label="내가 갈 가게">
        <Link href="/search/" className="search"><Icon name="search" size={20} /><span>내가 갈 가게는 얼마일까요?</span></Link>
        <p className="pills scroll tries">{t.tries.map(s => <Link key={s.slug} className="pill" href={`/e/${encodeURIComponent(s.slug)}/`}>{s.name} <b>{s.won ? `${s.won}만 원` : '없음'}</b></Link>)}</p>
      </section>

      <section className="wk">
        <h2 className="h-sec">이번 주 딱지 값</h2>
        {bill && <p className="wk-sum"><small>많게는</small>{bigWon(bill.most)}</p>}
        <p className="sub">AI {f.models.length}곳이 추천한 가게 {n(f.near)}곳 앞에 한 번씩 세웠을 때예요.{gap !== 0 && ` 지난주보다 ${bigWon(Math.abs(gap))} ${gap > 0 ? '늘었어요' : '줄었어요'}.`}</p>
        <SumSource week={d.week} />
        <ul className="rows">{t.rows.slice(0, 3).map(s => <WeekRow key={s.slug} s={s} week={d.week} />)}</ul>
        <details className="fold wk-more">
          <summary className="fold-head"><span><b>세 곳 더 보기</b></span><Icon name="down" size={20} /></summary>
          <ul className="rows">{t.rows.slice(3).map(s => <WeekRow key={s.slug} s={s} week={d.week} />)}</ul>
          <Link className="more" href={`/w/${d.week}/`}><span>이번 주 딱지 모두 보기</span><Icon name="right" size={18} /></Link>
        </details>
      </section>

      <section className="find">
        <h2 className="h-sec">서울에서 AI가 추천한 가게<br />열 곳 중 {tens(f.seoul.near / f.seoul.placed)} 곳 앞은 딱지 자리예요</h2>
        <p className="sub">{n(f.seoul.placed)}곳 중 {n(f.seoul.near)}곳은 건물 30m 안에 1분만 세워도 신고되는 자리가 있어요. 그런데 AI는 추천하며 주차를 {n(f.park)}번 말했지만 과태료는 {f.ban ? `${f.ban}번뿐이었어요` : '한 번도 말하지 않았어요'}.</p>
        <ul className="find-bars">
          <li><span>맛집·카페를 물어 받은 답</span><b>{n(f.answers)}편</b><i style={bar(f.answers)} /></li>
          <li><span>그중 주차를 말한 답</span><b>{n(f.park)}편</b><i style={bar(f.park)} /></li>
          <li className="zero"><span>그중 주정차 금지나 과태료를 말한 답</span><b>{n(f.ban)}편</b><i style={bar(f.ban)} /></li>
        </ul>
        <SumSource week={d.week} />
        <details className="fold said">
          <summary className="fold-head"><span><b>‘주차돼요’라던 가게 앞의 딱지</b><small>그 말만 믿고 가게 앞에 대면</small></span><Icon name="down" size={20} /></summary>
          <ul className="rows">{t.said.map(s => <WeekRow key={s.slug} s={s} week={d.week} />)}</ul>
        </details>
        <details className="fold">
          <summary className="fold-head"><span><b>어떻게 셌나요</b><small>물은 질문, 센 낱말, 더한 방법</small></span><Icon name="down" size={20} /></summary>
          <div className="how">
            <p>GenRank.com이 매주 맛집·카페 질문 {n(f.questions)}개를 AI {f.models.length}곳({f.models.join(', ')})에 물은 답 {n(f.answers)}편을 API로 받아 셌어요. 질문에서 주차를 묻지는 않았어요.</p>
            <SumSource week={d.week} />
            <p>답에 ‘주차’, ‘발레’, ‘파킹’이 있으면 주차를 말한 답으로, ‘주정차’, ‘과태료’, ‘단속’, ‘불법 주차’, ‘견인’이 있으면 금지를 말한 답으로 셌어요.</p>
            <p>딱지 값은 AI가 추천한 가게 가운데 전국 상가 자료에서 위치를 정한 곳만 더했어요. 건물 30m 안에 버스정류소나 횡단보도가 있으면 4만 원, 소방시설이 있으면 8만 원이에요. 소방시설 자료는 서울에만 있어서 다른 지역은 실제보다 적게 잡혀요.{bill && ` 소방시설에 빨간 선이나 표지가 없으면 4만 원이라, 적게는 ${bigWon(bill.least)}이에요.`}</p>
            <SumSource week={d.week} />
            <p><Link href="/method/"><u>판정 기준 모두 보기</u></Link></p>
          </div>
        </details>
      </section>

      <section className="again">
        <h2 className="h-sec">약속이 생길 때마다 열어 보세요</h2>
        <ul className="rows">
          <li className="row"><span className="row-main"><Icon name="calendar" /><span className="row-text"><b>약속에 담으면 전날 저녁 8시에 알려 드려요</b><small>다시 열면 그 가게의 딱지부터 보여요</small></span></span></li>
          <li className="row"><Link href="/r/" className="row-main"><Icon name="pin" /><span className="row-text"><b>우리 동네 딱지가 날마다 새로 붙어요</b><small>동네를 한 번만 고르면 돼요</small></span><Icon name="right" size={18} /></Link></li>
          <li className="row"><Link href={`/w/${d.week}/`} className="row-main"><Icon name="swap" /><span className="row-text"><b>딱지 값은 매주 바뀌어요</b><small>GenRank.com이 일요일마다 AI에게 새로 물어봐요</small></span></Link></li>
          <li className="row"><Link href="/saved/" className="row-main"><Icon name="ticket" /><span className="row-text"><b>넘긴 딱지는 내 것이 돼요</b><small>휴대폰을 탁 내려쳐도 넘어가고, 덜 내는 돈이 쌓여요</small></span></Link></li>
        </ul>
      </section>

      <details className="fold help">
        <summary className="fold-head"><span><b>지도나 자료가 안 나올 때</b><small>화면에 나오는 말과 이어서 할 수 있는 일</small></span><Icon name="down" size={20} /></summary>
        <div className="how">
          <p><b>지도가 늦으면</b> “{SAY.mapSlow}”<br />딱지는 그동안에도 넘길 수 있어요.</p>
          <p><b>지도를 못 받으면</b> “{SAY.mapFail} {SAY.mapFailMore}”<br />[{SAY.again}]를 누르면 다시 받아요.</p>
          <p><b>찾는 가게가 없으면</b> “{SAY.none('○○')}”<br />지역을 골라 다시 찾거나 지도에서 자리를 고를 수 있어요.</p>
          <p><b>GenRank.com의 새 측정이 늦으면</b> “{SAY.stale(d.week)}”</p>
        </div>
      </details>

      <ul className="rows menu">
        <Row href={rPath(one.region.slug)} title={`${one.region.name}에서 AI가 추천한 가게 더 보기`} />
        <Row href="/method/" title="딱지 값은 어떻게 계산하나요" />
      </ul>

      <SourceLine regions week={d.week} note="AI 추천 가게는 GenRank.com이 매주 측정한 자료입니다" />
      <Notice>과태료는 기준 금액이에요. 실제 부과는 현장의 표지와 단속 기관의 판단을 따릅니다. 딱지는 미리 보는 그림이고 실제 고지서가 아닙니다. 단속을 피하는 방법은 알려 주지 않습니다. 지도 © OpenStreetMap 기여자, OpenFreeMap.</Notice>
      {svg && <svg width="0" height="0" className="sr" aria-hidden="true"><defs><g id="first-map" dangerouslySetInnerHTML={{ __html: svg }} /></defs></svg>}
      <Ld data={{ '@type': 'WebSite', name: '딱지 값', url: absolute('/'), inLanguage: 'ko', description: 'AI가 추천한 맛집 앞에 차를 대면 붙을 주차 딱지를 약속 전날 밤에 미리 끊어 친구에게 보내는 사이트' }} />
    </main>
  </>);
}
