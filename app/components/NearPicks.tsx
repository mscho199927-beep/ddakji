'use client';
// 첫 화면의 "내 주변 AI 추천 가게". 묻는 것은 하나(내 위치)이고, 허락하면 가까운 곳에서 AI가 많이 추천한 가게를 보여 준다.
// 위치는 이 기기 안에서 거리 계산에만 쓴다. AI 추천 가게 목록(ai-index.json)을 통째로 받아 기기에서 고르므로 위치가 밖으로 나가지 않는다.
import { useEffect, useMemo, useState } from 'react';
import { meters, type LngLat } from '@/lib/geo';
import { SAY } from '@/lib/load';
import { getNear, setNear } from '@/lib/local';
import { siteJson } from '@/lib/pack';
import type { StoreLine } from '@/lib/site';
import { lineOf } from '@/lib/storeData';
import type { AiIndex } from '@/lib/types';
import { Icon, ListSource, StoreRow } from './ui';

type Pick = StoreLine & { d: number };
type Kind = 'all' | 'dining' | 'cafe';
type View = { kind: 'idle' | 'busy' | 'denied' | 'fail' } | { kind: 'ok'; index: AiIndex; me: LngLat };
const RINGS = [1500, 3000, 6000, 12000, 25000, 50000, 100000];      // 가게가 모일 때까지 범위를 넓힌다
const FIRST = 5, MORE = 20;
const far = (m: number) => (m < 950 ? `${Math.max(10, Math.round(m / 10) * 10)}m` : `${(m / 1000).toFixed(m < 9950 ? 1 : 0)}km`);
const KINDS: [Kind, string][] = [['all', '전체'], ['dining', '맛집'], ['cafe', '카페']];
// 업종 묶음: 카페가 아니면 모두 맛집(한식·양식·중식·일식 포함)으로 본다
const kindOf = (leaf: string): Kind => (leaf === 'places-cafes' ? 'cafe' : 'dining');

// 가까운 범위 안에서 AI가 많이 추천한 차례, 같으면 가까운 차례
export function pickNear(index: AiIndex, me: LngLat, n = FIRST, kind: Kind = 'all'): { picks: Pick[]; within: number } {
  const all: { row: AiIndex['stores'][number]; d: number }[] = [];
  for (const row of index.stores) {
    if (row[8] === null || row[9] === null) continue;
    if (kind !== 'all' && kindOf(index.leaves[row[3]]?.[0] ?? '') !== kind) continue;
    all.push({ row, d: meters(me, [row[8], row[9]]) });
  }
  const within = RINGS.find(r => all.filter(o => o.d <= r).length >= n) ?? Infinity;
  const picks = all.filter(o => o.d <= within).sort((a, b) => b.row[4] - a.row[4] || a.d - b.d).slice(0, n).map(o => ({ ...lineOf(o.row), d: o.d }));
  return { picks, within };
}

export default function NearPicks({ total, week }: { total: number; week: string }) {
  const [view, setView] = useState<View>({ kind: 'idle' });
  const [kind, setKind] = useState<Kind>('all');
  const [more, setMore] = useState(false);

  const show = async (me: LngLat) => {
    try { const index = await siteJson<AiIndex>('ai-index.json'); setView({ kind: 'ok', index, me }); }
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

  const got = useMemo(() => (view.kind === 'ok' ? pickNear(view.index, view.me, more ? MORE : FIRST, kind) : null), [view, kind, more]);

  if (view.kind === 'ok' && got) return (
    <section className="near">
      <div className="near-head">
        <h2 className="h-read">{got.within <= 6000 ? '내 주변 AI 추천 가게' : '가까운 AI 추천 가게'}</h2>
        <button onClick={locate} aria-label="내 위치 다시 잡기"><Icon name="locate" size={18} />다시 잡기</button>
      </div>
      <div className="pills near-kinds" role="group" aria-label="업종">
        {KINDS.map(([k, label]) => <button key={k} className="pill" aria-pressed={kind === k} onClick={() => { setKind(k); setMore(false); }}>{label}</button>)}
      </div>
      <ListSource week={week} />
      <ul className="rows">{got.picks.map(s => <StoreRow key={s.slug} s={s} total={total} sub={far(s.d)} />)}</ul>
      {!got.picks.length && <p className="sub gap">{SAY.nearNone}</p>}
      {!more && got.picks.length >= FIRST && <button className="more" onClick={() => setMore(true)}><span>더 보기</span><Icon name="down" size={18} /></button>}
    </section>
  );
  return (
    <section className="near">
      {view.kind === 'busy' ? (<>
        <h2 className="h-read">내 주변 AI 추천 가게</h2>
        <ul className="rows skel gap" aria-label={SAY.listWait}>
          {[[44, 60], [58, 46], [40, 54]].map(([a, b], i) => <li className="row" key={i}><span className="row-main"><span className="row-text"><i className="sk" style={{ width: `${a}%` }} /><i className="sk sk-s" style={{ width: `${b}%` }} /></span></span></li>)}
        </ul>
      </>) : (
        <button className="near-go" onClick={locate}><Icon name="locate" size={18} />{view.kind === 'idle' ? '내 주변에서 찾기' : '내 주변에서 다시 찾기'}</button>
      )}
      <p className="dim near-note" role="status" hidden={view.kind !== 'denied'}>{SAY.nearDenied}</p>
      <p className="dim near-note" role="status" hidden={view.kind !== 'fail'}>{SAY.nearFail}</p>
    </section>
  );
}
