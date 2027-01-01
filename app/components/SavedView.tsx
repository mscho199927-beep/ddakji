'use client';
// 내 딱지와 담아 둔 가게. 넘긴 딱지, 저장한 가게와 지역은 이 기기에만 있다.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { rPath } from '@/lib/links';
import { getRegions, getStores, getWon, toggleRegion, toggleStore, type SavedRegion, type SavedStore, type WonTicket } from '@/lib/local';
import { dateText, hourText } from '@/lib/when';
import { Icon, Ticket } from './ui';

export default function SavedView({ week }: { week: string }) {
  const [stores, setStores] = useState<SavedStore[]>([]);
  const [regions, setRegions] = useState<SavedRegion[]>([]);
  const [won, setWon] = useState<WonTicket[]>([]);
  const [ready, setReady] = useState(false);
  const refresh = () => { setStores(getStores()); setRegions(getRegions()); setWon(getWon()); };
  useEffect(() => { refresh(); setReady(true); }, []);
  return (
    <>
      {won.length > 0 && <p className="wk-sum won-sum"><small>{won.length}장, 모두 넘긴 과태료</small>{won.reduce((n, t) => n + t.won, 0)}만 원</p>}
      {ready && !won.length && <p className="lead">첫 화면의 딱지를 넘기면 여기에 모여요.</p>}
      <ul className="rows won">
        {won.map(t => (
          <li className="row" key={t.key}>
            <Link className="row-main" href={t.path}><Ticket door={t.won} turned /><span className="row-text"><b>{t.name}</b><small>{dateText(t.day)} · {t.won}만 원{t.fee === null ? '' : `이 ${t.fee ? `${t.fee.toLocaleString()}원` : '0원'}으로`}</small></span><Icon name="right" size={18} /></Link>
          </li>
        ))}
      </ul>
      <Link className="more" href="/"><span>{won.length ? '날마다 새 딱지가 붙어요. 오늘의 딱지 보기' : '오늘의 딱지 넘기러 가기'}</span><Icon name="right" size={18} /></Link>
      <h2 className="h-sec">담아 둔 가게 {stores.length > 0 && <span className="dim">{stores.length}곳</span>}</h2>
      {ready && !stores.length && <p className="sub">가게 화면에서 저장하거나 약속에 담으면 여기에 모여요. 가입 없이 이 기기에만 저장됩니다.</p>}
      <ul className="rows">
        {stores.map(s => (
          <li className="row" key={s.key}>
            <Link className="row-main" href={s.path}><Ticket door={s.door ?? null} /><span className="row-text"><b>{s.name}</b><small>{s.day ? `${dateText(s.day)} ${hourText(s.hour ?? 19)} 약속` : s.where}</small></span></Link>
            <button onClick={() => { toggleStore(s); refresh(); }} aria-label={`${s.name} 저장 풀기`} style={{ minWidth: 44, minHeight: 44 }}><Icon name="close" size={18} /></button>
          </li>
        ))}
      </ul>
      <h2 className="h-sec">우리 동네 {regions.length > 0 && <span className="dim">{regions.length}곳</span>}</h2>
      {ready && !regions.length && <p className="sub">동네를 고르면 첫 화면에 날마다 그 동네의 새 딱지가 붙어요. <Link href="/r/"><u>동네 고르기</u></Link></p>}
      <ul className="rows">
        {regions.map(r => (
          <li className="row" key={r.slug}>
            <Link className="row-main" href={rPath(r.slug)}><span className="row-text"><b>{r.name}</b><small>{r.seen < week ? `새 측정(${week})이 올라왔어요` : `${r.seen} 측정까지 봤어요`}</small></span></Link>
            <button onClick={() => { toggleRegion(r); refresh(); }} aria-label={`${r.name} 저장 풀기`} style={{ minWidth: 44, minHeight: 44 }}><Icon name="close" size={18} /></button>
          </li>
        ))}
      </ul>
    </>
  );
}
