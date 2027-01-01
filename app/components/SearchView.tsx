'use client';
// 가게 찾기. 묻는 것은 하나(가게 이름)이고, 답은 목록 하나다. AI가 추천한 가게가 위에, 그 밖의 전국 가게가 아래에 온다.
// 치는 동안 화면이 흔들리지 않게, 입력이 멈춘 뒤에 목록을 한 번만 바꾼다. 찾는 동안에는 같은 높이의 빈 줄(스켈레톤)과 '찾는 중' 표시를 보여 준다.
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import type { RegionGroup } from '@/lib/groups';
import { rPath, shopPath } from '@/lib/links';
import { SAY, watch } from '@/lib/load';
import { addRecentRegion, getRecentRegions, getRecents, type SavedStore } from '@/lib/local';
import { findRegion, loadBase, searchAi, searchAreas, searchInRegion, searchPrefix, withoutAi, type Base, type ShopHit } from '@/lib/search';
import type { StoreLine } from '@/lib/site';
import type { Area } from '@/lib/types';
import { Back } from './Back';
import NearPicks from './NearPicks';
import RegionPick from './RegionPick';
import { Icon, ListSource, Notice, SourceLine, StoreRow, Ticket } from './ui';

type Region = { codes: number[]; name: string };
type Result = { q: string; areas: Area[]; ai: StoreLine[]; shops: ShopHit[]; state: 'ok' | 'many' | 'fail'; where?: string; askSido?: string };
const EXAMPLES = ['성심당', '스타벅스 수원역'];

export default function SearchView({ week, total: models, groups }: { week: string; total: number; groups: RegionGroup[] }) {
  const [base, setBase] = useState<Base | null>(null);
  const [fail, setFail] = useState(false);
  const [slow, setSlow] = useState(false);
  const [q, setQ] = useState('');
  const [region, setRegion] = useState<Region | null>(null);
  const [others, setOthers] = useState(false);
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheet, setSheet] = useState<{ sido: string | null } | null>(null);
  const [recents, setRecents] = useState<SavedStore[]>([]);
  const [recentRegions, setRecentRegions] = useState<{ code: number; name: string }[]>([]);
  const seq = useRef(0);

  const load = () => { setFail(false); setSlow(false); watch(loadBase(), () => setSlow(true)).then(setBase).catch(() => setFail(true)).finally(() => setSlow(false)); };
  useEffect(() => { load(); setRecents(getRecents()); setRecentRegions(getRecentRegions()); const p = new URLSearchParams(location.search).get('q'); if (p) setQ(p); }, []);
  useEffect(() => { document.body.style.overflow = sheet ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [sheet]);

  useEffect(() => {
    const text = q.trim(), mine = ++seq.current;
    if (!base || text.length < 2) { setRes(null); setBusy(false); return; }
    setBusy(true);
    const timer = setTimeout(async () => {
      const ai = searchAi(base, text), areas = searchAreas(base.areas, text);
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
        setRes({ q: text, areas, ai, shops: withoutAi(base, hits, ai), state: many ? 'many' : 'ok', where, askSido: found.sido });
      } catch { if (mine === seq.current) setRes({ q: text, areas, ai, shops: [], state: 'fail' }); }
      if (mine === seq.current) setBusy(false);
    }, 240);
    return () => clearTimeout(timer);
  }, [base, q, region, others]);   // eslint-disable-line react-hooks/exhaustive-deps

  const choose = (code: number) => { if (!base) return; const name = base.sggName.get(code) ?? ''; setRegion({ codes: [code], name }); addRecentRegion({ code, name }); setRecentRegions(getRecentRegions()); setSheet(null); };
  const sggOf = (name: string) => base?.regions.sido.find(s => s.name === name)?.sgg ?? [];
  const typed = q.trim().length >= 2;
  const total = res ? res.areas.length + res.ai.length + res.shops.length : 0, shopsN = res ? res.ai.length + res.shops.length : 0;
  const waiting = typed && !fail && (busy || !base);
  const caption = fail ? SAY.listFail : slow ? SAY.listSlow : !typed ? (base ? '가게 이름을 두 글자 이상 쳐 주세요' : '가게 목록을 준비하는 중이에요')
    : waiting || !res ? SAY.listWait : res.state === 'fail' ? SAY.listFail : res.state === 'many' && !total ? '가게가 너무 많아요. 지역을 골라 주세요'
    : res.askSido && !region ? `${res.askSido}의 어느 구인지 고르면 더 잘 찾아요` : total && !shopsN ? '동네를 골라 보세요' : total ? `이름으로 찾은 가게 ${shopsN}곳${res.shops.length >= 60 ? ' 이상' : ''}${res.where ? ` · ${res.where}` : ''}` : '찾은 가게가 없어요';

  return (
    <main className="page page-search">
      <div className="top"><Back /><span /></div>
      <h1 className="h-ask">어느 가게에 가세요?</h1>
      <label className="search">
        <Icon name="search" size={20} />
        <input autoFocus type="search" enterKeyHint="search" placeholder="가게나 동네 이름" value={q} onChange={e => setQ(e.target.value)} aria-label="가게나 동네 이름" />
        {waiting && <span className="spin" aria-hidden="true" />}
        {q && <button onClick={() => setQ('')} aria-label="지우기" className="clear"><Icon name="close" size={18} /></button>}
      </label>
      <div className="hint-line">
        <p aria-live="polite">{caption}</p>
        {typed && base && (region
          ? <button onClick={() => setRegion(null)}>{region.name} <Icon name="close" size={14} /></button>
          : <button onClick={() => setSheet({ sido: res?.askSido ?? null })}>지역 고르기</button>)}
      </div>

      <div className="results" aria-busy={waiting}>
        {fail && <button className="pill" onClick={load}>{SAY.again}</button>}
        {waiting && (
          <ul className="rows skel" aria-hidden="true">
            {[[46, 64], [62, 48], [38, 58], [54, 40], [44, 52], [58, 46]].map(([a, b], i) => (
              <li className="row" key={i}><span className="row-main"><span className="row-text"><i className="sk" style={{ width: `${a}%` }} /><i className="sk sk-s" style={{ width: `${b}%` }} /></span></span></li>
            ))}
          </ul>
        )}
        {!typed && !fail && (recents.length > 0 ? (<>
          <p className="label">최근 본 가게</p>
          <ul className="rows">
            {recents.map(r => (
              <li className="row" key={r.key}><Link className="row-main" href={r.path}><Ticket door={r.door ?? null} /><span className="row-text"><b>{r.name}</b><small>{r.where}</small></span><Icon name="right" size={18} /></Link></li>
            ))}
          </ul>
        </>) : (<>
          <p className="label">이렇게 찾아보세요</p>
          <p className="pills">{EXAMPLES.map(t => <button key={t} className="pill" onClick={() => setQ(t)}>{t}</button>)}</p>
        </>))}
        {!typed && !fail && (<>
          <NearPicks total={models} week={week} />
          <p className="label gap">AI 추천 가게를 지역으로 고르기</p>
          <RegionPick groups={groups} />
        </>)}

        {typed && res && !waiting && (<>
          {res.ai.length > 0 && <p className="sub">딱지는 가게 앞에 세우면 붙는 과태료예요.{res.ai.some(s => s.door === 0 && !s.curb) && <><br />‘없음’은 금지 구역이 안 보이는 곳이에요.</>}</p>}
          {res.areas.length + res.ai.length > 0 && <ListSource week={week} />}
          <ul className="rows">
            {res.areas.map(([slug, name, stores]) => (
              <li className="row" key={slug}><Link className="row-main" href={rPath(slug)}><span className="row-text"><b>{name} 전체 보기</b><small>AI가 추천한 가게 {stores.toLocaleString()}곳</small></span><Icon name="right" size={18} /></Link></li>
            ))}
            {res.ai.map(s => <StoreRow key={s.slug} s={s} total={base?.index.models ?? 6} />)}
            {res.shops.map(h => (
              <li className="row" key={`${h.name}${h.lng}${h.lat}`}>
                <Link className="row-main" href={shopPath(h.name, h.lng, h.lat, h.sgg) + `&c=${encodeURIComponent(h.cat)}&d=${encodeURIComponent(h.dong)}${h.big ? '&b=1' : ''}`}>
                  <span className="row-text"><b>{h.name}</b><small>{[h.cat, `${h.where} ${h.dong}`].filter(Boolean).join(' · ')}</small></span>
                  <Icon name="right" size={18} />
                </Link>
              </li>
            ))}
          </ul>
          {res.state !== 'fail' && !total && (
            <div className="state">
              <p className="h-read">{SAY.none(res.q)}</p>
              <p className="sub">{SAY.noneMore}</p>
              <ul className="rows gap">
                <li className="row"><button className="row-main" onClick={() => setSheet({ sido: null })}><span className="row-text"><b>지역을 골라서 찾기</b></span><Icon name="right" size={18} /></button></li>
                <li className="row"><Link className="row-main" href={`/pick/?n=${encodeURIComponent(res.q)}`}><span className="row-text"><b>지도에서 자리 직접 고르기</b></span><Icon name="right" size={18} /></Link></li>
              </ul>
            </div>
          )}
          {res.state === 'fail' && <button className="pill" onClick={() => setQ(v => v + ' ')}>{SAY.again}</button>}
          {region && res.state === 'ok' && !others && <button className="more" onClick={() => setOthers(true)}><span>음식점 말고 다른 업종도 찾기</span><Icon name="right" size={18} /></button>}
          {res.shops.length > 0 && <Notice>가게 위치는 상가정보 {base?.regions.asOf.slice(0, 4)}년 {Number(base?.regions.asOf.slice(5, 7))}월 기준이에요. 검색어는 이 기기 밖으로 나가지 않습니다.</Notice>}
        </>)}
      </div>
      <SourceLine week={week} note="AI 추천은 GenRank.com이 매주 측정한 자료이고, 전국 가게는 소상공인시장진흥공단 상가정보입니다" />

      {sheet && base && (
        <div className="sheet" role="dialog" aria-modal="true" aria-label="지역 고르기">
          <div className="sheet-in">
            <div className="top">
              <button onClick={() => setSheet(sheet.sido ? { sido: null } : null)} aria-label="뒤로"><Icon name="back" /></button>
              <button onClick={() => setSheet(null)} aria-label="닫기"><Icon name="close" /></button>
            </div>
            <h2 className="h-ask">{sheet.sido ? `${sheet.sido}의 어디인가요?` : '어느 지역인가요?'}</h2>
            {!sheet.sido && recentRegions.length > 0 && <p className="pills gap">{recentRegions.map(r => <button key={r.code} className="pill" onClick={() => choose(r.code)}>{r.name}</button>)}</p>}
            <ul className="rows gap">
              {!sheet.sido
                ? base.regions.sido.map(s => <li className="row" key={s.name}><button className="row-main" onClick={() => setSheet({ sido: s.name })}><span className="row-text"><b>{s.name}</b></span><Icon name="right" size={18} /></button></li>)
                : sggOf(sheet.sido).map(g => <li className="row" key={g.code}><button className="row-main" onClick={() => choose(g.code)}><span className="row-text"><b>{g.name}</b></span></button></li>)}
            </ul>
          </div>
        </div>
      )}
    </main>
  );
}
