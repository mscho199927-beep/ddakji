'use client';
// 가게 찾기. 위 묶음은 AI가 권한 가게, 아래 묶음은 전국 가게(상가정보)다.
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { shopPath } from '@/lib/links';
import { addRecentRegion, getRecentRegions } from '@/lib/local';
import { findRegion, loadBase, searchAi, searchInRegion, searchPrefix, withoutAi, type Base, type ShopHit } from '@/lib/search';
import type { StoreLine } from '@/lib/site';
import { Icon, Notice, StoreRow } from './ui';

type Region = { codes: number[]; name: string };

export default function SearchView() {
  const [base, setBase] = useState<Base | null>(null);
  const [fail, setFail] = useState(false);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState<Region | null>(null);
  const [picking, setPicking] = useState(false);
  const [sido, setSido] = useState('');
  const [others, setOthers] = useState(false);
  const [shops, setShops] = useState<{ hits: ShopHit[]; state: 'idle' | 'loading' | 'ok' | 'many' | 'fail'; where?: string; askSido?: string }>({ hits: [], state: 'idle' });
  const [recent, setRecent] = useState<{ code: number; name: string }[]>([]);
  const seq = useRef(0);

  const load = () => { setFail(false); loadBase().then(setBase).catch(() => setFail(true)); };
  useEffect(() => { load(); setRecent(getRecentRegions()); const p = new URLSearchParams(location.search).get('q'); if (p) setQ(p); }, []);

  const ai: StoreLine[] = useMemo(() => (base && q.trim() ? searchAi(base, q.trim()) : []), [base, q]);

  useEffect(() => {
    const text = q.trim();
    if (!base || text.length < 2) { setShops({ hits: [], state: 'idle' }); return; }
    const mine = ++seq.current;
    const timer = setTimeout(async () => {
      setShops(s => ({ ...s, state: 'loading' }));
      try {
        const found = region ? { codes: region.codes, rest: text.split(/\s+/), sido: undefined } : findRegion(base, text);
        let hits: ShopHit[] = [], many = false, where: string | undefined;
        if (found.codes.length && found.rest.length) {
          hits = await searchInRegion(base, found.codes, found.rest, others);
          where = region?.name ?? [...new Set(found.codes.map(c => base.sggName.get(c)))].slice(0, 3).join(', ');
        }
        if (!region && hits.length < 60) {                       // 지역 낱말이 있어도 앞부분 검색을 함께 해 본다. "수원왕갈비통닭" 같은 상호가 있다
          const p = await searchPrefix(base, text);
          hits = [...hits, ...p.hits.filter(h => !hits.some(x => x.name === h.name && x.lng === h.lng))];
          many = p.tooMany && !hits.length;
        }
        if (mine !== seq.current) return;
        setShops({ hits: withoutAi(base, hits, ai), state: many ? 'many' : 'ok', where, askSido: found.sido });
      } catch { if (mine === seq.current) setShops({ hits: [], state: 'fail' }); }
    }, 220);
    return () => clearTimeout(timer);
  }, [base, q, region, others]);   // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (code: number) => { if (!base) return; const name = base.sggName.get(code) ?? ''; setRegion({ codes: [code], name }); addRecentRegion({ code, name }); setRecent(getRecentRegions()); setPicking(false); };
  const sggOf = (name: string) => base?.regions.sido.find(s => s.name === name)?.sgg ?? [];

  return (
    <main className="page">
      <div className="top"><Link href="/" aria-label="첫 화면으로"><Icon name="back" /></Link><span /></div>
      <h1 className="sr">가게 찾기</h1>
      <label className="search" style={{ marginTop: 0 }}>
        <Icon name="search" size={20} />
        <input autoFocus type="search" enterKeyHint="search" placeholder="가게 이름 검색" value={q} onChange={e => setQ(e.target.value)} aria-label="가게 이름" />
        {q && <button onClick={() => setQ('')} aria-label="지우기" style={{ minWidth: 44, minHeight: 44, marginRight: -12 }}><Icon name="close" size={18} /></button>}
      </label>

      <div className="pills pills-scroll gap" role="group" aria-label="지역">
        {region && <button className="pill on" onClick={() => setRegion(null)}>{region.name} <Icon name="close" size={14} /></button>}
        {recent.filter(r => !region?.codes.includes(r.code)).map(r => <button key={r.code} className="pill" onClick={() => choose(r.code)}>{r.name}</button>)}
        <button className="pill" onClick={() => setPicking(p => !p)} aria-expanded={picking}>지역 고르기 <Icon name="down" size={14} /></button>
      </div>
      {(picking || shops.askSido) && base && (
        <div className="box">
          <b>{shops.askSido && !picking ? `${shops.askSido}의 어느 구인가요?` : '지역을 골라 주세요'}</b>
          <p className="pills gap">
            <select className="pill" value={shops.askSido && !sido ? shops.askSido : sido} onChange={e => setSido(e.target.value)} aria-label="시도">
              <option value="">시도</option>{base.regions.sido.map(s => <option key={s.name} value={s.name}>{s.name}</option>)}
            </select>
            <select className="pill" value="" onChange={e => e.target.value && choose(+e.target.value)} aria-label="시군구">
              <option value="">시군구</option>{sggOf(shops.askSido && !sido ? shops.askSido : sido).map(g => <option key={g.code} value={g.code}>{g.name}</option>)}
            </select>
          </p>
        </div>
      )}

      {fail && <section className="state"><h2 className="h-read">가게 목록을 불러오지 못했어요</h2><button className="pill gap" onClick={load}>다시 불러오기</button></section>}
      {!q.trim() && !fail && <section className="state"><p className="sub">가게 이름을 두 글자 이상 쳐 보세요. “스타벅스 수원역”처럼 지점까지 치거나, 지역을 고르면 이름 일부로도 찾아요.</p></section>}

      {ai.length > 0 && (<>
        <h2 className="h-sec">AI가 권한 가게 <span className="dim">{ai.length}곳</span></h2>
        <ul className="rows">{ai.map(s => <StoreRow key={s.slug} s={s} total={base?.index.models ?? 6} />)}</ul>
      </>)}

      {q.trim().length >= 2 && (<>
        <h2 className="h-sec">전국 가게 {shops.state === 'ok' && <span className="dim">{shops.hits.length}{shops.hits.length >= 60 ? '곳 넘게' : '곳'}{shops.where ? ` · ${shops.where}` : ''}</span>}</h2>
        {shops.state === 'loading' && <p className="sub">찾는 중이에요</p>}
        {shops.state === 'fail' && <div className="state"><p><b>가게 목록을 불러오지 못했어요.</b></p><button className="pill gap" onClick={() => setQ(v => v + ' ')}>다시 불러오기</button></div>}
        {shops.state === 'many' && <div className="state"><p><b>가게가 너무 많아요. 지역을 골라 주세요.</b></p><button className="pill gap" onClick={() => setPicking(true)}>지역 고르기</button></div>}
        {shops.state === 'ok' && shops.hits.length === 0 && (
          <div className="state">
            <p><b>이 이름으로 시작하는 가게를 찾지 못했어요.</b></p>
            <p className="sub">이름을 줄여 보거나, 지역을 골라 이름 일부로 찾아보세요. 자료에 없는 가게는 지도에서 자리를 직접 고를 수 있어요.</p>
            <p className="pills gap"><button className="pill" onClick={() => setPicking(true)}>지역 고르기</button><Link className="pill" href={`/pick/?n=${encodeURIComponent(q.trim())}`}>지도에서 직접 고르기</Link></p>
          </div>
        )}
        <ul className="rows">
          {shops.hits.map(h => (
            <li className="row" key={`${h.name}${h.lng}${h.lat}`}>
              <Link className="row-main" href={shopPath(h.name, h.lng, h.lat, h.sgg) + `&c=${encodeURIComponent(h.cat)}&d=${encodeURIComponent(h.dong)}${h.big ? '&b=1' : ''}`}>
                <span className="row-text"><b>{h.name}</b><small>{[h.cat, `${h.where} ${h.dong}`].filter(Boolean).join(' · ')}</small></span>
              </Link>
              <Icon name="right" size={18} />
            </li>
          ))}
        </ul>
        {region && shops.state === 'ok' && !others && <button className="more" style={{ width: '100%' }} onClick={() => setOthers(true)}><span>음식점 말고 다른 업종도 찾기</span><Icon name="right" size={18} /></button>}
        {shops.state === 'ok' && shops.hits.length > 0 && <Notice>상가정보 {base?.regions.asOf.slice(0, 4)}년 {Number(base?.regions.asOf.slice(5, 7))}월 기준 · 문을 닫았거나 옮긴 가게가 섞여 있을 수 있어요. 검색어는 이 기기 밖으로 나가지 않습니다.</Notice>}
      </>)}
    </main>
  );
}
