'use client';
// 딱지 한 장. 앞면은 세우면 붙는 값과 이유, 뒷면은 대신 댈 곳이다. 누르면 뒤집힌다.
// 첫 화면과 받은 딱지(/e/…/?sent=1)가 함께 쓴다. 모양은 public/phone.css 에 있다.
import { walkMin } from '@/lib/geo';
import { lotName, type Lot } from '@/lib/judge';
import { SAY } from '@/lib/load';
import type { Verdict } from '@/lib/verdict';
import { hoursText, type When } from '@/lib/when';
import { Icon } from './ui';

export type Alt = { lot: Lot & { d: number }; open: boolean | null; text: string } | null;
export const feeText = (fee: number | null) => (fee === null ? '요금 확인 안 됨' : fee === 0 ? '무료' : `2시간 ${fee.toLocaleString()}원`);

export default function BigTicket({ v, alt, when, back, onFlip, hit = 0, noLot }: { v: Verdict; alt: Alt; when: When | null; back: boolean; onFlip: () => void; hit?: number; noLot?: boolean }) {
  const hours = alt && when ? hoursText(alt, when) : '';
  const turn = (label: string, on: boolean) => <button className="tk-turn" onClick={e => { e.stopPropagation(); onFlip(); }} tabIndex={on ? 0 : -1}>{label}<Icon name="swap" size={16} /></button>;
  return (
    <div className={`tk tk-${v.tone}${back ? ' back' : ''}`} onClick={onFlip}>
      <div className="tk-in" key={hit} data-hit={hit || undefined}>
        <section className="tk-face tk-front" aria-hidden={back} aria-label="미리 보는 딱지">
          <p className="tk-stub">{v.won ? <><small>{v.tone === 'maybe' ? '구역 안이면' : '세우면'}</small><b>{v.won}<i>만 원</i></b></> : <b className="tk-word">{v.tone === 'none' ? '없음' : v.tone === 'ask' ? '?' : '…'}</b>}</p>
          <div className="tk-body">
            <h2>{v.title}</h2>
            <p>{v.rule}{v.note && <><br />{v.note}</>}</p>
            {turn('뒤집어서 댈 곳 보기', !back)}
          </div>
        </section>
        <section className="tk-face tk-back" aria-hidden={!back} aria-label="대신 댈 곳">
          <p className="tk-stub"><b className="tk-p">P</b>{alt && <small>걸어서 {walkMin(alt.lot.d)}분</small>}</p>
          <div className="tk-body">
            <h2>{alt ? lotName(alt.lot.n) : '가까운 주차장 자료가 없어요'}</h2>
            <p>{alt ? [alt.open === false ? '' : feeText(alt.lot.fee), hours].filter(Boolean).join(' · ') : noLot ? SAY.noLotData : SAY.noLot}</p>
            {turn('딱지 다시 보기', back)}
          </div>
        </section>
      </div>
    </div>
  );
}
