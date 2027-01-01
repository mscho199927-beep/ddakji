// 여러 화면이 함께 쓰는 작은 조각들: 아이콘, 로고, 딱지 표식, 출처 줄, 가게 한 줄.
import Link from 'next/link';
import { LINE_NAME, LINE_RULE, lineAmount, type CurbKind } from '@/lib/curb';
import type { ZoneKind } from '@/lib/fines';
import { GENRANK, GENRANK_REGIONS, genrankEntity, genrankPlace, genrankQuestion, storePath } from '@/lib/links';
import type { StoreLine } from '@/lib/site';
import { ICONS, type IconName } from './icons';

export function Icon({ name, size = 24, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: ICONS[name] }} />
  );
}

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

// 가게 목록 앞머리의 딱지. 값이 있으면 노랑에 "4만", 없으면 회색에 "없음", 위치를 아직 못 찾았으면 점선에 "확인 전"
// maybe: 근처에 어린이 보호구역이 있을 뿐 가게 앞이 구역 안인지는 모르는 가게. 점선 테두리로 구별한다.
// curb: 1분 단속 구역은 없지만 가게 옆 길가에 황색선이 있는 가게. 황색선 길가의 과태료를 적는다.
export function Ticket({ door, small, maybe, curb, turned }: { door: number | null; small?: boolean; maybe?: boolean; curb?: CurbKind; turned?: boolean }) {     // turned: 넘겨서 내 것이 된 딱지는 초록이다
  const line = door === 0 && curb ? lineAmount() : 0;
  const kind = door === null ? 'ask' : door > 0 ? (maybe ? 'maybe' : 'has') : line ? 'has' : 'none';
  const label = door === null ? '확인 전' : door > 0 ? `${door}만` : line ? `${line}만` : '없음';
  const say = door === null ? '위치 확인 안 됨' : door > 0 ? (maybe ? `근처에 어린이 보호구역. 구역 안이면 과태료 ${door}만 원` : `예상 과태료 ${door}만 원`) : line && curb === 3 ? `가게 옆 길이 주정차 금지 구간. 과태료 ${line}만 원` : line && curb ? `가게 옆 길가에 ${LINE_NAME[curb]}(${LINE_RULE[curb]}). 과태료 ${line}만 원` : '가까운 금지 구역 없음';
  return (
    <span className={`ticket ticket-${kind}${small ? ' ticket-small' : ''}${turned ? ' ticket-turned' : ''}`} role="img" aria-label={say}>
      <svg width="56" height="42" viewBox="0 0 56 42" aria-hidden="true">
        <path d="M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z" />
      </svg>
      <b>{label}</b>
    </span>
  );
}

// 출처 줄. GenRank.com에서 온 값 곁에 둔다. 목록이 아니라 그 가게, 그 질문의 원본으로 보낸다.
// place는 [업종, 지역]이고 그 지역의 순위로, regions는 지역 지수 목록으로 보낸다.
// 추천 수 바로 옆의 원본 링크. 한 줄에 하나씩: 그 가게와 추천 수, 그 아래에 물어본 질문과 측정 날짜
type Named = { slug: string; ai: number; m4: number; week: string; qs: { slug: string; text: string }[] };
export function Origin({ of: s }: { of: Named }) {
  const q = s.qs[0], dot = '\u00a0· ', week = <time dateTime={s.week}>{s.week} 측정</time>;       // 가운뎃점은 앞말에 붙인다. 줄이 바뀌어도 점으로 시작하는 줄이 없게
  return (
    <p className="tdy-src own">
      <span><a href={genrankEntity(s.slug)} target="_blank" rel="noopener">{`GenRank.com: AI ${s.ai}곳이 4주 동안 ${s.m4}번 추천`}</a>{!q && <>{dot}{week}</>}</span>{' '}
      {q && <span><a href={genrankQuestion(q.slug)} target="_blank" rel="noopener">{`“${q.text}”`}</a>{dot}{week}</span>}
    </p>
  );
}

// 목록의 제목 바로 아래에 두는 원본 링크. 추천 수가 나온 GenRank.com의 그 질문이나 지역 목록과 측정 날짜
export function ListSource({ question, week, label }: { question?: { slug: string; text: string }; week: string; label?: string }) {
  return (
    <p className="tdy-src"><span>{label ?? 'AI 추천 수'}: <a href={question ? genrankQuestion(question.slug) : GENRANK_REGIONS} target="_blank" rel="noopener">GenRank.com <i>{question ? `“${question.text}”` : '지역별 목록'}</i></a>{'\u00a0· '}<time dateTime={week}>{week} 측정</time></span></p>
  );
}

export function SourceLine({ entity, question, place, regions, week, note }: { entity?: string; question?: string; place?: [leaf: string, region: string]; regions?: boolean; week: string; note?: string }) {
  return (
    <p className="source">
      출처 <a href={GENRANK} target="_blank" rel="noopener">GenRank.com</a>
      {entity && <> · <a href={genrankEntity(entity)} target="_blank" rel="noopener">이 가게</a></>}
      {question && <> · <a href={genrankQuestion(question)} target="_blank" rel="noopener">이 질문</a></>}
      {place && <> · <a href={genrankPlace(...place)} target="_blank" rel="noopener">이 지역 순위</a></>}
      {regions && <> · <a href={GENRANK_REGIONS} target="_blank" rel="noopener">지역 지수</a></>}
      {' · '}<time dateTime={week}>{week}</time> 측정{note ? ` · ${note}` : ''}
    </p>
  );
}

export const ZONE_ICON: Record<ZoneKind, IconName> = { bus: 'bus', cross: 'cross', hydrant: 'hydrant', school: 'school' };

// 가게 한 줄. 앞머리의 딱지가 그 가게 둘레의 값이다. plain: 위치를 못 찾은 가게끼리 모은 목록에서는 딱지를 뺀다
// lot: 대신 댈 가까운 주차장까지 걸어서 몇 분, 2시간 요금(원, 모르면 null). 줄 끝에 적는다. null이면 자료가 없다고 적는다
// 줄 어디를 눌러도 가게로 가고, 추천 수만은 그 수가 나온 GenRank.com의 가게 페이지로 간다
export function StoreRow({ s, total = 6, sub, plain, lot }: { s: StoreLine; total?: number; sub?: string; plain?: boolean; lot?: [min: number, fee: number | null] | null }) {
  return (
    <li className="row">
      <div className="row-main">
        {!plain && <Ticket door={s.door} maybe={s.kind === 'school'} curb={s.curb} />}
        <span className="row-text">
          <Link href={storePath(s)} className="row-go"><b>{s.name}</b></Link>
          <small>{(sub ?? s.where) && `${sub ?? s.where} · `}<a href={genrankEntity(s.slug)} target="_blank" rel="noopener" title={`GenRank.com에서 ${s.name} 보기`}>{sub ? `AI ${s.ai}곳 추천` : `AI ${total}곳 중 ${s.ai}곳 추천`}</a></small>
        </span>
        {lot ? <span className="row-end"><b><i>P</i>{lot[1] === null ? '요금 확인' : lot[1] ? `${lot[1].toLocaleString()}원` : '무료'}</b><small>걸어서 {lot[0]}분</small></span>
          : lot === null ? <span className="row-end none"><small>가까운 주차장<br />자료 없음</small></span> : <Icon name="right" size={18} />}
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

export function Notice({ children }: { children: React.ReactNode }) {
  return <p className="notice">{children}</p>;
}
