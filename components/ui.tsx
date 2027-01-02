// 여러 화면이 함께 쓰는 작은 조각들: 아이콘, 로고, 딱지 표식, 출처 줄, 가게 한 줄.
import { Fragment, type ReactNode } from 'react';
import Link from 'next/link';
import { LINE_NAME, LINE_RULE, lineAmount, type CurbKind, type CurbLine } from '@/lib/curb';
import type { ZoneKind } from '@/lib/fines';
import { toXY, type LngLat } from '@/lib/geo';
import { NEARBY } from '@/lib/look';
import { SAY } from '@/lib/load';
import { GENRANK, GENRANK_REGIONS, genrankEntity, genrankPlace, genrankQuestion, genrankRegional, storePath } from '@/lib/links';
import { within } from '@/lib/roads';
import type { StoreLine } from '@/lib/site';
import { ICONS, type IconName } from './icons';

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
  );
}

// 가운뎃점으로 잇는 짧은 말들. 말 하나는 중간에서 갈라지지 않고, 점은 말과 말 사이에만 보인다(app/globals.css의 .dots 안에 쓴다)
export const Dots = ({ of }: { of: ReactNode[] }) => <>{of.filter(Boolean).map((x, i) => <span key={i}>{i > 0 && <i className="mid"> · </i>}{x}</span>)}</>;
// 쉼표로 늘어놓는 이름들. 이름 하나가 두 줄로 갈라지지 않는다
export const Names = ({ of }: { of: string[] }) => <>{of.map((x, i) => <Fragment key={x}>{i > 0 && ', '}<span className="keep">{x}</span></Fragment>)}</>;

export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" role="img" aria-label="딱지 값">
      <g transform="rotate(-10 16 16)">
        <path d="M7 8.5h18a3 3 0 0 1 3 3v2.3a2.2 2.2 0 0 0 0 4.4v2.3a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3v-2.3a2.2 2.2 0 0 0 0-4.4v-2.3a3 3 0 0 1 3-3z" fill="#FFD91C" stroke="#0E0E10" strokeWidth="2" strokeLinejoin="round" />
        <path d="M11.6 12.7l2 6.6 2.4-5.4 2.4 5.4 2-6.6" fill="none" stroke="#0E0E10" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M10.2 15.7h11.6" fill="none" stroke="#0E0E10" strokeWidth="1.8" strokeLinecap="round" />
      </g>
    </svg>
  );
}
export function Logo() {
  return (
    <Link href="/" className="logo" aria-label="딱지 값 첫 화면">
      <LogoMark />
      <span>딱지 값</span>
    </Link>
  );
}

// 가게 목록 앞머리의 딱지. 값이 있으면 노랑에 "4만", 없으면 회색에 "없음", 위치를 아직 못 찾았으면 점선에 "?"
// maybe: 근처에 어린이 보호구역이 있을 뿐 가게 앞이 구역 안인지는 모르는 가게. 점선 테두리로 구별한다.
// curb: 1분 단속 구역은 없지만 가게 옆 길가에 황색선이 있는 가게. 황색선 길가의 과태료를 적는다.
const SHAPE = 'M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z';
// 열 곳 가운데 몇 곳 앞이 딱지 자리인지, 딱지 열 장으로 보인다
export const Tens = ({ on }: { on: number }) => (
  <svg className="tens" viewBox="0 0 680 42" role="img" aria-label={`열 곳 가운데 ${on}곳`}>
    {Array.from({ length: 10 }, (_, i) => <path key={i} className={i < on ? 'on' : undefined} transform={`translate(${(i * 69.3).toFixed(1)} 0)`} d={SHAPE} />)}
  </svg>
);
export function Ticket({ door, small, maybe, curb, turned }: { door: number | null; small?: boolean; maybe?: boolean; curb?: CurbKind; turned?: boolean }) {     // turned: 넘겨서 내 것이 된 딱지는 초록이다
  const line = door === 0 && curb ? lineAmount() : 0;
  const kind = door === null ? 'ask' : door > 0 ? (maybe ? 'maybe' : door > 5 ? 'has' : 'low') : line ? 'low' : 'none';            // 4만 원 자리는 옅은 노랑이라 8만 원 자리와 훑어만 봐도 다르다
  const label = door === null ? '?' : door > 0 ? `${door}만` : line ? `${line}만` : '없음';
  const say = door === null ? '위치 확인 안 됨' : door > 0 ? (maybe ? `근처에 어린이 보호구역. 구역 안이면 과태료 ${door}만 원` : `예상 과태료 ${door}만 원`) : line && curb === 3 ? `가게 옆 길이 주정차 금지 구간. 과태료 ${line}만 원` : line && curb ? `가게 옆 길가에 ${LINE_NAME[curb]}(${LINE_RULE[curb]}). 과태료 ${line}만 원` : '가까운 금지 구역 없음';
  return (
    <span className={`ticket ticket-${kind}${small ? ' ticket-small' : ''}${turned ? ' ticket-turned' : ''}`} role="img" aria-label={say}>
      <svg width="56" height="42" viewBox="0 0 56 42" aria-hidden="true">
        <path d={SHAPE} />
      </svg>
      <b>{label}</b>
    </span>
  );
}

// 출처 줄. GenRank.com에서 온 값 곁에 둔다. 목록이 아니라 그 가게, 그 질문의 원본으로 보낸다.
// place는 [업종, 지역]이고 그 지역의 순위로, regions는 지역 지수 목록으로 보낸다.
// 새 창으로 열리는 원본 링크라는 것을 화면 읽기 프로그램에도 알린다
export const NewTab = () => <i className="sr"> 원본 보기(새 창)</i>;
// 제목 아래의 한 줄: 추천 수(그 가게의 원본으로 가는 링크)와 측정 날짜. 물어본 질문과 AI가 한 말은 가게 화면의 접은 줄에 있다
type Named = { slug: string; ai: number; m4: number; week: string };
export function Origin({ of: s }: { of: Named }) {
  return <p className="tdy-src own dots"><Dots of={[<a href={genrankEntity(s.slug)} target="_blank" rel="noopener">{`GenRank.com: AI ${s.ai}곳이 `}<i className="wide">4주 동안 </i>{`${s.m4}번 추천`}<NewTab /></a>, <time dateTime={s.week}>{s.week} 측정</time>]} /></p>;
}

// 합친 숫자 바로 아래의 원본 링크: 그 숫자를 센 지역 질문들의 GenRank.com 목록과 측정 날짜
export function SumSource({ week }: { week: string }) {
  return <p className="sum-src dots"><Dots of={[<>원본 GenRank.com: <a href={genrankRegional('places-dining')} target="_blank" rel="noopener">지역별 식당<NewTab /></a></>, <a href={genrankRegional('places-cafes')} target="_blank" rel="noopener">지역별 카페<NewTab /></a>, <><time dateTime={week}>{week}</time> 측정</>]} /></p>;
}

// 목록의 제목 바로 아래에 두는 원본 링크. 추천 수가 나온 GenRank.com의 그 질문이나 지역 목록과 측정 날짜
export function ListSource({ question, week, label }: { question?: { slug: string; text: string }; week: string; label?: string }) {
  return (
    <p className="tdy-src dots"><Dots of={[<>{label ?? 'AI 추천 수'}: <a href={question ? genrankQuestion(question.slug) : GENRANK_REGIONS} target="_blank" rel="noopener">GenRank.com <i>{question ? `“${question.text}”` : '지역별 목록'}</i><NewTab /></a></>, <time dateTime={week}>{week} 측정</time>]} /></p>
  );
}

export function SourceLine({ entity, question, place, regions, week, note }: { entity?: string; question?: string; place?: [leaf: string, region: string]; regions?: boolean; week: string; note?: string }) {
  return (
    <p className="source dots">
      <Dots of={[<>출처 <a href={GENRANK} target="_blank" rel="noopener">GenRank.com<NewTab /></a></>, entity && <a href={genrankEntity(entity)} target="_blank" rel="noopener">이 가게<NewTab /></a>, question && <a href={genrankQuestion(question)} target="_blank" rel="noopener">이 질문<NewTab /></a>,
        place && <a href={genrankPlace(...place)} target="_blank" rel="noopener">이 지역 순위<NewTab /></a>, regions && <a href={GENRANK_REGIONS} target="_blank" rel="noopener">지역 지수<NewTab /></a>, <><time dateTime={week}>{week}</time> 측정</>]} />
      {note && <span className="full">{note}</span>}
    </p>
  );
}

// 딱지를 받은 AI가 추천할 때 한 말과, 받고 나서 한 말(data/replies.json). here: 그 가게의 화면이면 가게 이름을 링크로 달지 않는다
type Replied = { slug: string; name: string; model: string; before: string; q: string; week: string; short: string[] };
// 옮긴 말 바로 아래에 두는 원본 링크: 그 가게와 그 질문의 GenRank.com 페이지, 그 말을 한 날짜
export const SaidSource = ({ r }: { r: Replied }) => <Dots of={[<>GenRank.com: <a href={genrankEntity(r.slug)} target="_blank" rel="noopener">{r.name}<NewTab /></a></>, <a href={genrankQuestion(r.q)} target="_blank" rel="noopener">질문<NewTab /></a>, <><time dateTime={r.week}>{+r.week.slice(5, 7)}/{+r.week.slice(8, 10)}</time> 측정</>]} />;
export function Reply({ r, here }: { r: Replied; here?: boolean }) {
  return (
    <div className="reply">
      <dl>
        <div><dt>추천할 때</dt><dd>“{r.before}…”<small className="dots"><SaidSource r={r} /></small></dd></div>
        <div><dt>딱지 받고</dt><dd>“{r.short.join(' … ')}”</dd></div>
      </dl>
      <p className="by"><small>{r.model}에 {here ? '이 가게' : <Link href={`/e/${encodeURIComponent(r.slug)}/`}>{r.name}</Link>} 딱지를 세 번 보내<br />세 번 다 다른 <Link href="/method/#reply">사과문</Link>을 받았어요.</small></p>
    </div>
  );
}

// 지도의 색이 무엇인지 한 줄로. 처음 보이는 범위에 있는 것만 적는다
export const curbsNear = (center: LngLat | null, lines: CurbLine[]) => (center ? [...new Set(lines.filter(l => within(l.pts.map(q => toXY(center, q)), NEARBY).length).map(l => l.k))] : []);
export function Legend({ curbs, lot, back, school }: { curbs: CurbKind[]; lot?: boolean; back?: boolean; school?: boolean }) {
  return (
    <p className="legend">
      {back ? <><span><i className="dot p" />댈 주차장</span><span><i className="dot g" />가게까지 걷는 길</span></>
        : <><span><i className="dot z" />1분만 세워도 신고</span>{curbs.some(k => k !== 1) && <span><i className="dot y" />주정차 금지</span>}{curbs.includes(1) && <span><i className="dot y dash" />주차 금지</span>}{lot && <span><i className="dot p" />주차장</span>}</>}
      {school && <span><i className="dot s" />어린이 보호구역 근처</span>}
    </p>
  );
}

export const ZONE_ICON: Record<ZoneKind, IconName> = { bus: 'bus', cross: 'cross', hydrant: 'hydrant', school: 'school' };

// 목록 읽는 법 한 줄. 줄의 왼쪽과 오른쪽 값이 무엇인지 적는다
export const LIST_KEY = '딱지는 가게 앞 과태료, P는 가까운 주차장 2시간 값이에요.';

// 가게 한 줄. 앞머리의 딱지가 그 가게 둘레의 값이다. plain: 위치를 못 찾은 가게끼리 모은 목록에서는 딱지를 뺀다
// 줄 끝에는 가게마다 다른 값, 곧 가까운 주차장의 2시간 요금과 걷는 시간을 크게 적는다. 자료가 없으면 없다고 적는다
// 줄 어디를 눌러도 가게로 가고, 추천 수만은 그 수가 나온 GenRank.com의 가게 페이지로 간다
// often: 목록이 '많이 말한 순'이면 그 차례의 까닭인 4주 동안의 횟수까지 적는다
export function StoreRow({ s, sub, plain, often }: { s: StoreLine; sub?: string; plain?: boolean; often?: boolean }) {
  const lot = s.lot;
  return (
    <li className="row">
      <div className="row-main">
        {!plain && <Ticket door={s.door} maybe={s.kind === 'school'} curb={s.curb} />}
        <span className="row-text">
          <Link href={storePath(s)} className="row-go"><b>{s.name}</b></Link>
          <small className="dots"><Dots of={[sub ?? s.where, <a href={genrankEntity(s.slug)} target="_blank" rel="noopener" title={`GenRank.com에서 ${s.name} 보기`}>AI {s.ai}곳{often && <i className="wide">이 {s.m4}번</i>} 추천</a>]} /></small>
        </span>
        {lot ? <span className="row-end"><b><i>P</i>{lot[1] === null ? '요금 확인' : lot[1] ? `${lot[1].toLocaleString()}원` : '무료'}</b><small>걸어서 {lot[0]}분</small></span>
          : lot === null ? <span className="row-end none"><b><i>P</i>자료 없음</b></span> : <Icon name="right" size={18} />}
      </div>
    </li>
  );
}

// 다른 화면으로 가는 한 줄
export function Row({ href, title, sub }: { href: string; title: string; sub?: string }) {
  return (
    <li className="row">
      <Link href={href} className="row-main">
        <span className="row-text"><b>{title}</b>{sub && <small>{sub}</small>}</span>
        <Icon name="right" size={18} />
      </Link>
    </li>
  );
}

// 검색엔진과 AI 검색이 읽는 구조화 자료(JSON-LD)
export function Ld({ data }: { data: Record<string, unknown> }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify({ '@context': 'https://schema.org', ...data }).replace(/</g, '\\u003c') }} />;
}

// 안 될 때 화면에 나오는 말 한 줄. again을 주면 [다시 불러오기]가 붙는다. 말은 lib/load.ts 에 모아 두었다
export function Say({ text, more, again, on = 'old' }: { text: string; more?: string; again?: () => void; on?: 'old' | 'net' }) {
  if (again) return <div className="net-fail" role="alert"><span><b>{text}</b> {more}</span><button className="pill" onClick={again}>{SAY.again}</button></div>;
  return <p className={on} role="status">{text}</p>;
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <p className="notice">{children}</p>;
}
