'use client';
// 한 지역에서 AI가 추천한 가게 목록. 값을 아는 가게를 먼저 보여 주고, 위치를 아직 못 찾은 가게는 아래에 접어 둔다.
// 고르는 것은 업종 하나이고, AI가 말한 차례와 주차장이 싼 차례를 오갈 수 있다. 가게 둘레에 금지 구역이 안 보이는 곳이 섞여 있으면 그런 곳만 걸러 본다.
// 업종을 바꾸면 그 업종의 질문 화면으로 옮겨 간다(뒤로 가기에는 쌓이지 않는다).
import Link from 'next/link';
import { useState } from 'react';
import { qPath } from '@/lib/links';
import type { QPage, StoreLine } from '@/lib/site';
import { LEAF_NAME } from '@/lib/types';
import { Icon, LIST_KEY, ListSource, StoreRow } from './ui';

// 주차장 2시간 요금이 싼 차례, 같으면 가까운 차례. 요금을 모르는 곳, 주차장 자료가 없는 곳은 그 뒤에 둔다
const price = (s: StoreLine) => (s.lot ? (s.lot[1] ?? 1e6) * 100 + s.lot[0] : 1e9);

export default function QList({ q, leaves, place }: { q: QPage; leaves: { slug: string; leaf: string }[]; place: string }) {
  const [clear, setClear] = useState(false), [cheap, setCheap] = useState(false);
  const found = q.stores.filter(s => s.door !== null), lost = q.stores.filter(s => s.door === null), free = found.filter(s => s.door === 0 && !s.curb);
  const shown = clear ? free : found, rows = cheap ? [...shown].sort((a, b) => price(a) - price(b)) : shown;
  return (
    <>
      <h1 className="h-ask">{place}에서<br />AI가 추천한 {LEAF_NAME[q.leaf] ?? q.leaf} {q.stores.length}곳</h1>
      <p className="sub key">{LIST_KEY}</p>
      <ListSource question={q} week={q.week} label="최근 4주 추천 수" />
      {leaves.length > 1 && (
        <nav className="pills scroll gap" aria-label="업종">
          {leaves.map(l => <Link key={l.slug} className="pill" href={qPath(l.slug)} replace scroll={false} aria-current={l.slug === q.slug ? 'true' : undefined}>{LEAF_NAME[l.leaf] ?? l.leaf}</Link>)}
        </nav>
      )}
      <div className="sorts">
        {found.some(s => s.lot) && <span role="group" aria-label="늘어놓는 차례"><button aria-pressed={!cheap} onClick={() => setCheap(false)}>AI가 많이 말한 순</button><button aria-pressed={cheap} onClick={() => setCheap(true)}>주차장 싼 순</button></span>}
        {free.length > 0 && free.length < found.length && <button className="tick" aria-pressed={clear} onClick={() => setClear(v => !v)}><i><Icon name="check" size={14} /></i>‘없음’만 보기</button>}
      </div>
      <ul className="rows">{rows.map(s => <StoreRow key={s.slug} s={s} sub={s.where.split(' ').at(-1)} often />)}</ul>
      {lost.length > 0 && !clear && (
        <details className="fold" open={!found.length}>
          <summary className="fold-head"><span><b>위치를 아직 못 찾은 가게 {lost.length}곳</b><small>누르면 지도에서 자리를 골라 값을 볼 수 있어요</small></span><Icon name="down" size={20} /></summary>
          <ul className="rows">{lost.map(s => <StoreRow key={s.slug} s={s} plain />)}</ul>
        </details>
      )}
      <Link className="more" href="/search/"><span>찾는 가게가 없으면 이름으로 직접 찾기</span><Icon name="right" size={18} /></Link>
    </>
  );
}
