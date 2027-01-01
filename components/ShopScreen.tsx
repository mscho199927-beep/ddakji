'use client';
// /s/ 는 주소의 값을 읽어 브라우저에서 그린다.
//   ?e={slug}                         정적 페이지가 없는 AI 추천 가게
//   ?n=이름&x=경도&y=위도&g=시군구     그 밖의 가게, 지도에서 직접 고른 자리
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { SAY, watch } from '@/lib/load';
import { loadAiStore, loadShop } from '@/lib/storeData';
import StoreView, { type StoreData } from './StoreView';
import { Back } from './Back';

export default function ShopScreen() {
  const [data, setData] = useState<StoreData | null | undefined>(undefined);
  const [tries, setTries] = useState(0);
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(location.search), e = q.get('e');
    let dead = false;
    watch(e ? loadAiStore(e) : loadShop(q), () => setSlow(true)).then(d => { if (!dead) { setData(d); if (d) document.title = `${d.name} 앞에 차를 세우면 · 딱지 값`; } }).catch(() => { if (!dead) setData(null); });
    return () => { dead = true; };
  }, [tries]);
  if (data) return <StoreView data={data} />;
  return (
    <main className="page">
      <div className="top"><Back /><span /></div>
      <section className="state">
        {data === undefined ? <><h1 className="h-read">가게를 불러오는 중이에요</h1><p className="sub" role="status" hidden={!slow}>연결이 느려 조금 걸려요.</p></> : (<>
          <h1 className="h-read">가게를 찾지 못했어요</h1>
          <p className="sub">주소가 바뀌었거나 자료를 받지 못했어요.</p>
          <p className="pills gap"><button className="pill" onClick={() => { setData(undefined); setSlow(false); setTries(t => t + 1); }}>{SAY.again}</button><Link className="pill" href="/search/">가게 찾기</Link></p>
        </>)}
      </section>
    </main>
  );
}
