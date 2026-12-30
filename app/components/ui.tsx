// 여러 화면이 함께 쓰는 작은 조각들: 아이콘, 로고, 딱지 표식, 출처 줄, 가게 한 줄, 하단 탭.
import Link from 'next/link';
import { ZONE_NAME, type ZoneKind } from '@/lib/fines';
import { GENRANK, genrankEntity, genrankQuestion, storePath } from '@/lib/links';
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

// 가게 목록 앞머리의 딱지. 값이 있으면 노랑에 "4만", 없으면 회색에 "없음", 위치를 모르면 점선에 "?"
export function Ticket({ door, small }: { door: number | null; small?: boolean }) {
  const kind = door === null ? 'ask' : door > 0 ? 'has' : 'none';
  const label = door === null ? '?' : door > 0 ? `${door}만` : '없음';
  const say = door === null ? '위치 확인 안 됨' : door > 0 ? `예상 과태료 ${door}만 원` : '가까운 금지 구역 없음';
  return (
    <span className={`ticket ticket-${kind}${small ? ' ticket-small' : ''}`} role="img" aria-label={say}>
      <svg width="56" height="42" viewBox="0 0 56 42" aria-hidden="true">
        <path d="M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z" />
      </svg>
      <b>{label}</b>
    </span>
  );
}

// 출처 줄. GenRank.com에서 온 값 곁에 둔다. 목록이 아니라 그 가게, 그 질문의 원본으로 보낸다.
export function SourceLine({ entity, question, week, note }: { entity?: string; question?: string; week: string; note?: string }) {
  return (
    <p className="source">
      출처 <a href={GENRANK} target="_blank" rel="noopener">GenRank.com</a>
      {entity && <> · <a href={genrankEntity(entity)} target="_blank" rel="noopener">이 가게</a></>}
      {question && <> · <a href={genrankQuestion(question)} target="_blank" rel="noopener">이 질문</a></>}
      {' · '}<time dateTime={week}>{week}</time> 측정{note ? ` · ${note}` : ''}
    </p>
  );
}

export const ZONE_ICON: Record<ZoneKind, IconName> = { bus: 'bus', cross: 'cross', hydrant: 'hydrant', school: 'school' };

// 가게 한 줄. 줄 전체는 우리 가게 화면으로, 오른쪽의 "AI n곳"은 그 가게의 GenRank.com 페이지로 간다.
export function StoreRow({ s, total = 6, sub }: { s: StoreLine; total?: number; sub?: string }) {
  const why = s.door === null ? (s.cands ? '후보 가운데 고르기' : '위치 확인 안 됨') : s.door > 0 && s.kind ? `${s.pos === 'door' ? '문 앞' : '건물 둘레'} ${ZONE_NAME[s.kind]}` : '가까운 금지 구역 없음';
  return (
    <li className="row">
      <Link href={storePath(s)} className="row-main">
        <Ticket door={s.door} />
        <span className="row-text">
          <b>{s.name}</b>
          <small>{[sub ?? s.where, why].filter(Boolean).join(' · ')}</small>
        </span>
      </Link>
      <a className="row-ai" href={genrankEntity(s.slug)} target="_blank" rel="noopener" aria-label={`AI ${total}곳 중 ${s.ai}곳이 말함. GenRank.com에서 보기`}>
        AI {total}곳 중 <b>{s.ai}곳</b>
      </a>
    </li>
  );
}

const TABS: { href: string; label: string; icon: IconName }[] = [
  { href: '/', label: '홈', icon: 'home' },
  { href: '/r/', label: '지역', icon: 'map' },
  { href: '/saved/', label: '저장', icon: 'bookmark' },
  { href: '/method/', label: '안내', icon: 'info' },
];
export function TabBar({ at }: { at: string }) {
  return (
    <nav className="tabbar" aria-label="주 메뉴">
      {TABS.map(t => (
        <Link key={t.href} href={t.href} aria-current={t.href === at ? 'page' : undefined}>
          <Icon name={t.icon} size={22} />
          <span>{t.label}</span>
        </Link>
      ))}
    </nav>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return <p className="notice">{children}</p>;
}
