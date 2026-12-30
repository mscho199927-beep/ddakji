'use client';
// 한 지역에서 AI가 추천한 가게 목록. 고르는 것은 업종 하나이고, 가게 둘레에 금지 구역이 안 보이는 곳만 걸러 볼 수 있다.
// 업종을 바꾸면 그 업종의 질문 화면으로 옮겨 간다(뒤로 가기에는 쌓이지 않는다).
import Link from 'next/link';
import { useState } from 'react';
import { qPath } from '@/lib/links';
import type { QPage } from '@/lib/site';
import { LEAF_NAME } from '@/lib/types';
import { Icon, StoreRow } from './ui';

export default function QList({ q, leaves }: { q: QPage; leaves: { slug: string; leaf: string }[] }) {
  const [clear, setClear] = useState(false);
  const free = q.stores.filter(s => s.door === 0 && !s.curb);
  const stores = clear ? free : q.stores;
  const name = LEAF_NAME[q.leaf] ?? q.leaf;
  return (
    <>
      <h1 className="h-ask" aria-live="polite">AI가 추천한 {name} {stores.length}곳</h1>
      <p className="lead">가게를 누르면 그 앞에 차를 대도 되는지 보여 드려요.</p>
      {leaves.length > 1 && (
        <nav className="pills scroll gap" aria-label="업종">
          {leaves.map(l => <Link key={l.slug} className="pill" href={qPath(l.slug)} replace scroll={false} aria-current={l.slug === q.slug ? 'true' : undefined}>{LEAF_NAME[l.leaf] ?? l.leaf}</Link>)}
        </nav>
      )}
      <button className="tick" aria-pressed={clear} onClick={() => setClear(v => !v)}><i><Icon name="check" size={14} /></i>금지 구역이 안 보이는 곳만 보기 <span>{free.length}곳</span></button>
      <ul className="rows">{stores.map(s => <StoreRow key={s.slug} s={s} total={q.models.length} />)}</ul>
      {clear && !free.length && <p className="sub gap">위치를 정한 가게 가운데 그런 곳이 없어요.</p>}
      <Link className="more" href="/search/"><span>찾는 가게가 없으면 이름으로 직접 찾기</span><Icon name="right" size={18} /></Link>
    </>
  );
}
