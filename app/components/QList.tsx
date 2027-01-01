'use client';
// 한 지역에서 AI가 추천한 가게 목록. 값을 아는 가게를 먼저 보여 주고, 위치를 아직 못 찾은 가게는 아래에 접어 둔다.
// 고르는 것은 업종 하나이고, 가게 둘레에 금지 구역이 안 보이는 곳만 걸러 볼 수 있다. 그런 곳이 없으면 거르는 칸도 없다.
// 업종을 바꾸면 그 업종의 질문 화면으로 옮겨 간다(뒤로 가기에는 쌓이지 않는다).
import Link from 'next/link';
import { useState } from 'react';
import { LINE_NAME } from '@/lib/curb';
import { ZONE_NAME } from '@/lib/fines';
import { qPath } from '@/lib/links';
import type { QPage, StoreLine } from '@/lib/site';
import { LEAF_NAME } from '@/lib/types';
import { Icon, StoreRow } from './ui';

// 이름 아래에 그 값이 붙는 까닭과 동네를 적는다. 시와 구는 제목에 있다
const why = (s: StoreLine) => [s.kind ? ZONE_NAME[s.kind] : s.curb ? LINE_NAME[s.curb] : '금지 구역 안 보임', s.where.split(' ').at(-1)].filter(Boolean).join(' · ');

export default function QList({ q, leaves, place }: { q: QPage; leaves: { slug: string; leaf: string }[]; place: string }) {
  const [clear, setClear] = useState(false);
  const found = q.stores.filter(s => s.door !== null), lost = q.stores.filter(s => s.door === null), free = found.filter(s => s.door === 0 && !s.curb);
  return (
    <>
      <h1 className="h-ask">{place}에서<br />AI가 추천한 {LEAF_NAME[q.leaf] ?? q.leaf} {q.stores.length}곳</h1>
      <p className="lead">딱지에 적힌 값이 그 가게 앞에 세우면 붙는 과태료예요.</p>
      {leaves.length > 1 && (
        <nav className="pills scroll gap" aria-label="업종">
          {leaves.map(l => <Link key={l.slug} className="pill" href={qPath(l.slug)} replace scroll={false} aria-current={l.slug === q.slug ? 'true' : undefined}>{LEAF_NAME[l.leaf] ?? l.leaf}</Link>)}
        </nav>
      )}
      {free.length > 0 && free.length < found.length
        ? <button className="tick" aria-pressed={clear} onClick={() => setClear(v => !v)}><i><Icon name="check" size={14} /></i>금지 구역이 안 보이는 곳만 보기 <span>{free.length}곳</span></button>
        : <div className="gap" />}
      <ul className="rows">{(clear ? free : found).map(s => <StoreRow key={s.slug} s={s} total={q.models.length} sub={why(s)} />)}</ul>
      {lost.length > 0 && !clear && (
        <details className="fold" open={!found.length}>
          <summary className="fold-head"><span><b>위치를 아직 못 찾은 가게 {lost.length}곳</b><small>누르면 지도에서 자리를 골라 값을 볼 수 있어요</small></span><Icon name="down" size={20} /></summary>
          <ul className="rows">{lost.map(s => <StoreRow key={s.slug} s={s} total={q.models.length} plain />)}</ul>
        </details>
      )}
      <Link className="more" href="/search/"><span>찾는 가게가 없으면 이름으로 직접 찾기</span><Icon name="right" size={18} /></Link>
      <p className="dim gap">AI {q.models.length}곳에 “{q.text}”라고 물은 답이에요.</p>
    </>
  );
}
