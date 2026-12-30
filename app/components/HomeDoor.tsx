'use client';
// 첫 화면의 지도. 이번 주에 AI가 많이 말한 가게 한 곳의 둘레를 보여 주고, 차를 끌어 볼 수 있다.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { DEFAULT_COND, ZONE_NAME, ZONE_WHY, amount } from '@/lib/fines';
import type { LngLat } from '@/lib/geo';
import { carAt, type Lot, type Zone } from '@/lib/judge';
import { getLast, type SavedStore } from '@/lib/local';
import { Icon } from './ui';

const DoorMap = dynamic(() => import('./DoorMap'), { ssr: false });

export default function HomeDoor({ name, sub, href, center, zones, lots, door, kind }: { name: string; sub: string; href: string; center: LngLat; zones: Zone[]; lots: (Lot & { d: number })[]; door: number; kind: keyof typeof ZONE_NAME | null }) {
  const [car, setCar] = useState<LngLat | null>(null);
  const [tilt, setTilt] = useState(false);
  const [fail, setFail] = useState(false);
  const [last, setLast] = useState<SavedStore | null>(null);
  useEffect(() => { setLast(getLast()); }, []);
  const hit = car ? carAt(car, zones) : null;
  return (
    <section aria-label={`${name} 둘레 지도`}>
      {last && last.name !== name && <Link href={last.path} className="more gap"><span>지난번에 본 가게 · <b>{last.name}</b></span><Icon name="right" size={18} /></Link>}
      <div className="map-wrap">
        {fail ? <div className="map-fail"><p><b>지도를 불러오지 못했어요.</b><br />아래 가게 목록은 그대로 볼 수 있어요.</p></div> : (<>
          <DoorMap center={center} name={name} zones={zones} lots={lots} cond={DEFAULT_COND} tilt={tilt} car={car} onCar={setCar} onFail={() => setFail(true)} />
          <div className="map-ui l"><div className="seg" role="group" aria-label="지도 보기">
            <button aria-pressed={!tilt} onClick={() => setTilt(false)}>평면</button>
            <button aria-pressed={tilt} onClick={() => setTilt(true)}>입체</button>
          </div></div>
          <p className="map-hint">차를 끌어 보세요</p>
        </>)}
      </div>
      <Link href={href} className="read" aria-live="polite">
        <div>
          <small>{name} · {sub}</small>
          <h2 className="h-read">{hit ? `여기에 세우면 ${hit.k === 'school' ? '어린이 보호구역일 수 있어요' : ZONE_WHY[hit.k]}` : car ? '여기는 값을 매길 근거가 없어요' : kind ? `건물 둘레에 ${ZONE_NAME[kind]} 구역이 있어요` : '가까운 금지 구역 없음'}</h2>
          <p>{hit ? '1분만 서 있어도 신고 대상이에요' : car ? '대도 된다는 뜻은 아니에요' : '차를 끌어 다른 자리의 값을 보세요'} · 이 가게 자세히 보기</p>
        </div>
        <div className={`stamp${hit || (!car && door > 0) ? '' : ' off'}`} key={hit ? hit.k : car ? 'none' : 'door'}>
          <svg viewBox="0 0 56 42" aria-hidden="true"><path d="M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z" vectorEffect="non-scaling-stroke" /></svg>
          <small>{hit || (!car && door > 0) ? '예상 과태료' : '이 자리'}</small><b>{hit ? `${amount(hit.k)}만 원` : car ? '근거 없음' : door > 0 ? `${door}만 원` : '없음'}</b>
        </div>
      </Link>
    </section>
  );
}
