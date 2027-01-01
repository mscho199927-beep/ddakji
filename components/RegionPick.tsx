'use client';
// 첫 화면의 지역 고르기. 시도를 누르면 그 안의 지역을 묻는 화면이 뜬다. 지역이 하나뿐인 시도는 바로 그 지역으로 간다.
// 지역은 GenRank.com이 맛집·카페 질문을 측정하는 곳들이다.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import type { RegionGroup } from '@/lib/groups';
import { rPath } from '@/lib/links';
import { Icon, ListSource } from './ui';

const count = (n: number) => `AI 추천 가게 ${n.toLocaleString()}곳`;

export default function RegionPick({ groups, week }: { groups: RegionGroup[]; week: string }) {
  const [open, setOpen] = useState<RegionGroup | null>(null);
  useEffect(() => { document.body.style.overflow = open ? 'hidden' : ''; return () => { document.body.style.overflow = ''; }; }, [open]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(null); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [open]);
  return (<>
    <ul className="pills chips">
      {groups.map(g => {
        const only = !g.parts.length && g.whole ? { slug: g.whole.slug, label: g.key } : g.parts.length === 1 && !g.whole ? { slug: g.parts[0].slug, label: `${g.key} ${g.parts[0].name.replace(/시$/, '')}` } : null;
        return <li key={g.key}>{only ? <Link className="pill" href={rPath(only.slug)}>{only.label}</Link> : <button className="pill" aria-haspopup="dialog" onClick={() => setOpen(g)}>{g.key}</button>}</li>;
      })}
    </ul>
    {open && (
      <div className="sheet" role="dialog" aria-modal="true" aria-label={`${open.key} 지역 고르기`}>
        <div className="sheet-in">
          <div className="top"><button onClick={() => setOpen(null)} aria-label="뒤로"><Icon name="back" /></button><span /></div>
          <h2 className="h-ask">{open.key} 어디로 가세요?</h2>
          <ListSource week={week} label="추천 가게 수" />
          <ul className="rows gap">
            {open.whole && <li className="row"><Link className="row-main" href={rPath(open.whole.slug)}><span className="row-text"><b>{open.key} 전체</b><small>{count(open.whole.stores)}</small></span><Icon name="right" size={18} /></Link></li>}
            {open.parts.map(r => <li className="row" key={r.slug}><Link className="row-main" href={rPath(r.slug)}><span className="row-text"><b>{r.name}</b><small>{count(r.stores)}</small></span><Icon name="right" size={18} /></Link></li>)}
          </ul>
        </div>
      </div>
    )}
  </>);
}
