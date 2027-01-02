'use client';
// 아래에서 올라오는 창. 한 번에 하나만 묻는다. 바깥을 누르거나 Esc를 누르면 닫히고, 닫히면 누르던 자리로 돌아간다.
import { useEffect, useRef, type ReactNode } from 'react';
import { Icon } from './ui';

export default function Low({ ask, label, onClose, children }: { ask: string; label: string; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const had = document.activeElement as HTMLElement | null, key = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    box.current?.focus(); document.body.style.overflow = 'hidden'; addEventListener('keydown', key);
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', key); had?.focus(); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="low" onClick={onClose}>
      <div className="low-in" role="dialog" aria-modal="true" aria-label={label} ref={box} tabIndex={-1} onClick={e => e.stopPropagation()}>
        <div className="low-head"><h2 className="h-read">{ask}</h2><button onClick={onClose} aria-label="닫기"><Icon name="close" /></button></div>
        {children}
      </div>
    </div>
  );
}
