'use client';
// 질문 하나에 AI가 추천한 가게 목록. 고를 수 있는 것은 하나다: 전체를 볼지, 가게 둘레에 금지 구역이 없는 곳만 볼지.
import { useState } from 'react';
import type { QPage } from '@/lib/site';
import { StoreRow } from './ui';

export default function QList({ q }: { q: QPage }) {
  const [clear, setClear] = useState(false);
  const free = q.stores.filter(s => s.door === 0);
  const stores = clear ? free : q.stores;
  return (
    <>
      <h1 className="h-ask" aria-live="polite">{clear ? <>가게 둘레에 금지 구역이<br />안 보이는 {free.length}곳</> : <>AI가 추천한 {q.stores.length}곳</>}</h1>
      <p className="lead">가게를 누르면 그 앞에 차를 대도 되는지 보여 드려요.</p>
      <div className="pills gap" role="group" aria-label="걸러 보기">
        <button className="pill" aria-pressed={!clear} onClick={() => setClear(false)}>전체 {q.stores.length}</button>
        <button className="pill" aria-pressed={clear} onClick={() => setClear(true)}>금지 구역 안 보이는 곳 {free.length}</button>
      </div>
      <ul className="rows gap">{stores.map(s => <StoreRow key={s.slug} s={s} total={q.models.length} />)}</ul>
      {clear && !free.length && <p className="sub gap">위치를 정한 가게 가운데 그런 곳이 없어요.</p>}
    </>
  );
}
