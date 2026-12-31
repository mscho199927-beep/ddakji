'use client';
// 저장. 저장한 가게와 지역은 이 기기에만 있다.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { rPath } from '@/lib/links';
import { getRegions, getStores, toggleRegion, toggleStore, type SavedRegion, type SavedStore } from '@/lib/local';
import { dateText, hourText } from '@/lib/when';
import { Icon, Ticket } from './ui';

export default function SavedView({ week }: { week: string }) {
  const [stores, setStores] = useState<SavedStore[]>([]);
  const [regions, setRegions] = useState<SavedRegion[]>([]);
  const [ready, setReady] = useState(false);
  const refresh = () => { setStores(getStores()); setRegions(getRegions()); };
  useEffect(() => { refresh(); setReady(true); }, []);
  return (
    <>
      <h2 className="h-sec">가게 {stores.length > 0 && <span className="dim">{stores.length}곳</span>}</h2>
      {ready && !stores.length && <p className="sub">가게 화면에서 저장하거나 약속에 담으면 여기에 모여요. 가입 없이 이 기기에만 저장됩니다.</p>}
      <ul className="rows">
        {stores.map(s => (
          <li className="row" key={s.key}>
            <Link className="row-main" href={s.path}><Ticket door={s.door ?? null} /><span className="row-text"><b>{s.name}</b><small>{s.day ? `${dateText(s.day)} ${hourText(s.hour ?? 19)} 약속` : s.where}</small></span></Link>
            <button onClick={() => { toggleStore(s); refresh(); }} aria-label={`${s.name} 저장 풀기`} style={{ minWidth: 44, minHeight: 44 }}><Icon name="close" size={18} /></button>
          </li>
        ))}
      </ul>
      <h2 className="h-sec">지역 {regions.length > 0 && <span className="dim">{regions.length}곳</span>}</h2>
      {ready && !regions.length && <p className="sub">지역 화면에서 ‘이 지역 저장’을 누르면 여기에 모여요.</p>}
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
