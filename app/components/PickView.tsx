'use client';
// 지도에서 직접 고르기. 지역을 고르면 지도가 그 동네로 가고, 가운데 십자를 가게 자리에 맞춘 뒤 '여기로 보기'를 누른다.
// 이 화면에서만 지도 끌어 옮기기와 확대를 켠다.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { DEFAULT_COND } from '@/lib/fines';
import type { LngLat } from '@/lib/geo';
import { shopPath } from '@/lib/links';
import { packJson } from '@/lib/pack';
import type { Regions } from '@/lib/types';
import { Icon } from './ui';

const DoorMap = dynamic(() => import('./DoorMap'), { ssr: false });
type Dongs = Record<string, [string, number, number, number][]>;

export default function PickView() {
  const router = useRouter();
  const [regions, setRegions] = useState<Regions | null>(null);
  const [dongs, setDongs] = useState<Dongs | null>(null);
  const [sido, setSido] = useState('');
  const [sgg, setSgg] = useState(0);
  const [center, setCenter] = useState<LngLat | null>(null);
  const [at, setAt] = useState<LngLat | null>(null);
  const [name, setName] = useState('');
  const [fail, setFail] = useState(false);
  useEffect(() => {
    packJson<Regions>('regions.json').then(setRegions).catch(() => setFail(true));
    packJson<Dongs>('dongs.json').then(setDongs).catch(() => undefined);
    setName(new URLSearchParams(location.search).get('n') ?? '');
  }, []);
  const sggs = regions?.sido.find(s => s.name === sido)?.sgg ?? [];
  const go = (p: LngLat) => { setCenter(p); setAt(p); };
  return (
    <main className="page page-store">
      <div className="top"><Link href="/search/" aria-label="가게 찾기로"><Icon name="back" /></Link><span /></div>
      <h1 className="h-store">지도에서 자리 고르기</h1>
      <p className="lead">{name ? `“${name}”의 자리를 ` : '가게 자리를 '}지도 가운데 십자에 맞추고 ‘여기로 보기’를 눌러 주세요.</p>
      <div className="pills gap">
        <select className="pill" value={sido} onChange={e => { setSido(e.target.value); setSgg(0); }} aria-label="시도"><option value="">시도</option>{regions?.sido.map(s => <option key={s.name}>{s.name}</option>)}</select>
        <select className="pill" value={sgg} onChange={e => { const g = sggs.find(x => x.code === +e.target.value); setSgg(+e.target.value); if (g) go([g.lng, g.lat]); }} aria-label="시군구"><option value={0}>시군구</option>{sggs.map(g => <option key={g.code} value={g.code}>{g.name}</option>)}</select>
        <select className="pill" value="" onChange={e => { const d = dongs?.[sgg]?.find(x => x[0] === e.target.value); if (d) go([d[1], d[2]]); }} aria-label="동" disabled={!sgg}><option value="">동</option>{(dongs?.[sgg] ?? []).map(d => <option key={d[0]}>{d[0]}</option>)}</select>
      </div>
      {fail && <p className="sub gap">지역 목록을 불러오지 못했어요.</p>}
      {center ? (
        <div className="map-wrap" style={{ height: 'min(110vw, 500px)', touchAction: 'none' }}>
          <DoorMap key={`${center[0]},${center[1]}`} free center={center} name="고를 자리" zones={[]} lots={[]} cond={DEFAULT_COND} tilt={false} car={null} onMove={setAt} onFail={() => setFail(true)} />
          <span className="cross" aria-hidden="true" />
        </div>
      ) : <div className="box"><b>먼저 지역을 골라 주세요.</b><p className="sub">시도와 시군구를 고르면 지도가 그 동네로 갑니다.</p></div>}
      <div className="fixed"><div>
        <button className="btn" disabled={!at} style={{ opacity: at ? 1 : 0.4 }} onClick={() => at && router.push(shopPath(name || '고른 자리', +at[0].toFixed(5), +at[1].toFixed(5), sgg || undefined) + '&p=1')}>여기로 보기</button>
      </div></div>
    </main>
  );
}
