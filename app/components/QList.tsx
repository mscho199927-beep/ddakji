'use client';
// 질문 화면의 가게 목록. AI를 고르면 그 AI가 말한 가게만 남고 제목 문장도 그 AI 기준으로 바뀐다.
// AI끼리 견주는 숫자는 만들지 않는다. 거르기로만 쓴다.
import { useState } from 'react';
import type { QPage } from '@/lib/site';
import { StoreRow } from './ui';

const GROUPS: { label: string; test: (door: number | null) => boolean }[] = [
  { label: '12만 원', test: d => d !== null && d >= 12 },
  { label: '8만 원', test: d => d !== null && d >= 8 && d < 12 },
  { label: '4만 원', test: d => d !== null && d > 0 && d < 8 },
  { label: '가까운 금지 구역 없음', test: d => d === 0 },
  { label: '위치 확인 안 됨', test: d => d === null },
];

export default function QList({ q }: { q: QPage }) {
  const [model, setModel] = useState<string | null>(null);
  const stores = model ? q.stores.filter(s => s.models.includes(model)) : q.stores;
  const placed = stores.filter(s => s.door !== null), has = placed.filter(s => (s.door ?? 0) > 0);
  const who = model ? q.models.find(m => m.id === model)?.name ?? 'AI' : `AI ${q.models.length}곳`;
  const pct = (n: number) => (stores.length ? (n / stores.length) * 100 : 0);
  return (
    <>
      <h1 className="h-big" aria-live="polite">{who}이 말한 가게 {stores.length}곳 가운데 {has.length}곳은 건물 둘레에 값이 있어요</h1>
      <div className="bar" role="img" aria-label={`값이 있는 곳 ${has.length}, 없는 곳 ${placed.length - has.length}, 위치 확인 안 된 곳 ${stores.length - placed.length}`}>
        <i style={{ width: `${pct(has.length)}%` }} /><i style={{ width: `${pct(placed.length - has.length)}%` }} />
      </div>
      <p className="legend"><span>값 있음 {has.length}</span><span>가까운 금지 구역 없음 {placed.length - has.length}</span><span>위치 확인 안 됨 {stores.length - placed.length}</span></p>
      <div className="pills pills-scroll gap" role="group" aria-label="AI별로 걸러 보기">
        <button className="pill" aria-pressed={model === null} onClick={() => setModel(null)}>전체</button>
        {q.models.map(m => <button key={m.id} className="pill" aria-pressed={model === m.id} onClick={() => setModel(m.id)}>{m.name}</button>)}
      </div>
      {GROUPS.map(g => {
        const list = stores.filter(s => g.test(s.door));
        return list.length ? (
          <section key={g.label}>
            <h2 className="h-sec">{g.label} <span className="dim">{list.length}곳</span></h2>
            <ul className="rows">{list.map(s => <StoreRow key={s.slug} s={s} total={q.models.length} />)}</ul>
          </section>
        ) : null;
      })}
    </>
  );
}
