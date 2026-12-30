'use client';
// 첫 화면의 "내 주변 AI 추천 가게". 묻는 것은 하나(내 위치)이고, 허락하면 가까운 곳에서 AI가 많이 추천한 가게 다섯 곳을 보여 준다.
// 위치는 이 기기 안에서 거리 계산에만 쓴다. AI 추천 가게 목록(ai-index.json)을 통째로 받아 기기에서 고르므로 위치가 밖으로 나가지 않는다.
import { useEffect, useState } from 'react';
import { meters, type LngLat } from '@/lib/geo';
import { getNear, setNear } from '@/lib/local';
import { siteJson } from '@/lib/pack';
import type { StoreLine } from '@/lib/site';
import { lineOf } from '@/lib/storeData';
import type { AiIndex } from '@/lib/types';
import { Icon, StoreRow } from './ui';

type Pick = StoreLine & { d: number };
type View = { kind: 'idle' | 'busy' | 'denied' | 'fail' } | { kind: 'ok'; picks: Pick[]; within: number };
const RINGS = [1500, 3000, 6000, 12000, 25000, 50000, 100000];      // 가게가 다섯 곳 모일 때까지 범위를 넓힌다
const far = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)}m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)}km`);

// 가까운 범위 안에서 AI가 많이 추천한 차례, 같으면 가까운 차례
export function pickNear(index: AiIndex, me: LngLat, n = 5): { picks: Pick[]; within: number } {
  const all: { row: AiIndex['stores'][number]; d: number }[] = [];
  for (const row of index.stores) if (row[8] !== null && row[9] !== null) all.push({ row, d: meters(me, [row[8], row[9]]) });
  const within = RINGS.find(r => all.filter(o => o.d <= r).length >= n) ?? Infinity;
  const picks = all.filter(o => o.d <= within).sort((a, b) => b.row[4] - a.row[4] || a.d - b.d).slice(0, n).map(o => ({ ...lineOf(o.row), d: o.d }));
  return { picks, within };
}

export default function NearPicks({ total }: { total: number }) {
  const [view, setView] = useState<View>({ kind: 'idle' });

  const show = async (me: LngLat) => {
    try { const index = await siteJson<AiIndex>('ai-index.json'); setView({ kind: 'ok', ...pickNear(index, me) }); }
    catch { setView(v => (v.kind === 'ok' ? v : { kind: 'fail' })); }
  };
  const locate = () => {
    if (!('geolocation' in navigator)) { setView({ kind: 'fail' }); return; }
    setView(v => (v.kind === 'ok' ? v : { kind: 'busy' }));
    navigator.geolocation.getCurrentPosition(
      pos => { const me: LngLat = [+pos.coords.longitude.toFixed(3), +pos.coords.latitude.toFixed(3)]; setNear(me); show(me); },   // 100m쯤으로 뭉뚱그려 이 기기에만 적어 둔다
      err => setView(v => (v.kind === 'ok' ? v : { kind: err.code === 1 ? 'denied' : 'fail' })),
      { enableHighAccuracy: false, timeout: 9000, maximumAge: 300000 },
    );
  };
  useEffect(() => {
    const saved = getNear();
    if (saved) { setView({ kind: 'busy' }); show(saved.p); }
    // 이미 위치를 허락해 둔 기기에서는 묻지 않고 새로 잡는다
    navigator.permissions?.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') locate(); }).catch(() => undefined);
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  if (view.kind === 'ok') return (
    <section className="near">
      <div className="near-head">
        <p className="label">{view.within <= 6000 ? '내 주변 AI 추천 가게' : '가까운 AI 추천 가게'}</p>
        <button onClick={locate} aria-label="내 위치 다시 잡기"><Icon name="locate" size={18} />다시 잡기</button>
      </div>
      <ul className="rows">{view.picks.map(s => <StoreRow key={s.slug} s={s} total={total} sub={far(s.d)} />)}</ul>
    </section>
  );
  return (
    <section className="near">
      <p className="label">내 주변에서 AI가 추천한 가게</p>
      {view.kind === 'busy' ? (
        <ul className="rows skel" aria-label="가까운 가게를 찾는 중이에요">
          {[[44, 60], [58, 46], [40, 54]].map(([a, b], i) => <li className="row" key={i}><span className="row-main"><span className="row-text"><i className="sk" style={{ width: `${a}%` }} /><i className="sk sk-s" style={{ width: `${b}%` }} /></span></span></li>)}
        </ul>
      ) : (<>
        <button className="near-ask" onClick={locate}><Icon name="locate" size={20} />{view.kind === 'idle' ? '내 위치로 찾기' : '다시 찾기'}</button>
        <p className="dim near-note" role="status">
          {view.kind === 'denied' ? '위치를 쓸 수 없어요. 브라우저에서 위치를 허용하거나 아래 ‘지역별 AI 추천 가게’에서 골라 주세요.' : view.kind === 'fail' ? '위치를 찾지 못했어요. 다시 해 보거나 아래 ‘지역별 AI 추천 가게’에서 골라 주세요.' : '위치는 이 기기 안에서 거리 계산에만 써요.'}
        </p>
      </>)}
    </section>
  );
}
