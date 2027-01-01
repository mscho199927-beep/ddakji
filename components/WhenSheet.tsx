'use client';
// 언제 가세요? 하나만 묻는다. 고르면 딱지의 값과 댈 곳이 그 시간의 것으로 바뀌고, 그대로 캘린더에 담을 수 있다.
import { useEffect, useRef } from 'react';
import { remind, formatWhen, parseWhen, quickWhens, whenText, type When } from '@/lib/when';
import type { Verdict } from '@/lib/verdict';
import { Icon } from './ui';

export default function WhenSheet({ when, today, now, v, spot, cal, name, onPick, onKeep, onClose }: {
  when: When; today: string; now: number; v: Verdict; spot: string; cal: { google: string; ics: string }; name: string;
  onPick: (w: When) => void; onKeep: () => void; onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const had = document.activeElement as HTMLElement | null, key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    box.current?.focus(); document.body.style.overflow = 'hidden'; addEventListener('keydown', key);
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', key); had?.focus(); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const value = formatWhen(when), text = whenText(when, today);
  return (
    <div className="low" onClick={onClose}>
      <div className="low-in" role="dialog" aria-modal="true" aria-label="가는 때 고르기" ref={box} tabIndex={-1} onClick={e => e.stopPropagation()}>
        <div className="low-head"><h2 className="h-read">언제 가세요?</h2><button onClick={onClose} aria-label="닫기"><Icon name="close" /></button></div>
        <div className="low-quick">{quickWhens(today).map(o => <button key={o.label} className="pill" aria-pressed={formatWhen(o.when) === value} onClick={() => onPick(o.when)}>{o.label}</button>)}</div>
        <label className="low-pick"><span>다른 때</span><input type="datetime-local" step={3600} value={`${value}:00`} onChange={e => { const w = parseWhen(e.target.value); if (w) onPick(w); }} /></label>
        <p className="low-sum" aria-live="polite"><b>{text}</b><span>{v.won ? `${v.title}, ${v.tone === 'maybe' ? '구역 안이면 ' : ''}${v.won}만 원` : v.title}</span>{spot && <span>{spot}</span>}</p>
        <p className="label">{remind(when, now).text}에 이 딱지를 다시 알려 드려요</p>
        <div className="low-cal">
          <a className="btn" href={cal.google} target="_blank" rel="noopener" onClick={onKeep}>구글 캘린더에 담기</a>
          <a className="pill" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(cal.ics)}`} download={`${name}.ics`} onClick={onKeep}>아이폰·다른 캘린더에 담기</a>
        </div>
      </div>
    </div>
  );
}
