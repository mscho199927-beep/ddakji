'use client';
// 딱지 한 장. 노란 앞면은 세우면 붙는 과태료와 이유, 초록 뒷면은 제대로 댔을 때 내는 값이다. [딱지 넘기기]를 누르거나, 딱지치기처럼 휴대폰을 탁 내려치면 넘어간다.
//   비싼 딱지일수록 무거워서 세게 쳐야 한다(lib/slap.ts). 덜 세게 치면 들썩이기만 하고, 한 번 들썩인 딱지는 다음에 가볍게 쳐도 넘어간다.
//   뒷면은 처음 넘길 때 만든다. 넘기기 전에는 얼마로 바뀌는지 어디에도 적혀 있지 않다.
//   딱지 위의 단추는 하나뿐이다. 쳐서 넘겨도 된다는 말은 딱지 아래의 한 줄(HitHint)에 둔다.
// 첫 화면과 받은 딱지(/e/…/?sent=1)가 함께 쓴다. 모양과 움직임은 app/globals.css 에 있다.
import { useEffect, useRef, useState, type CSSProperties, type RefObject } from 'react';
import { walkMin } from '@/lib/geo';
import { lotShort, type Lot } from '@/lib/judge';
import { knock } from '@/lib/knock';
import { SAY } from '@/lib/load';
import { SLAP, weightOf } from '@/lib/slap';
import { useSlap, type SlapState } from '@/lib/useSlap';
import type { Verdict } from '@/lib/verdict';
import { hoursText, type When } from '@/lib/when';
import { ICONS } from './icons';
import { whyIcon } from './MiniMap';

export type Alt = { lot: Lot & { d: number }; open: boolean | null; text: string } | null;
const nb = (s: string) => s.replace(/만 원/g, '만\u00a0원');                                  // 좁은 화면에서 "4만 / 원"으로 갈라지지 않게 붙인다
export const feeText = (fee: number | null) => (fee === null ? '요금 확인 안 됨' : fee === 0 ? '무료' : `2시간 ${fee.toLocaleString()}원`);

type Fly = { n: number; hit: number; to: 'over' | 'under' | 'hop'; high: number };       // 넘어가는 중 / 되넘어오는 중 / 들썩임, 뜨는 높이(px)
type Props = {
  v: Verdict; alt: Alt; when: When | null; back: boolean;
  onFlip: (power?: number) => void;                                                       // power: 친 빠르기(m/s). 눌러서 넘겼으면 없다
  hit?: number; noLot?: boolean;
  press?: RefObject<(() => void) | null>;                                                 // 딱지가 화면 밖으로 지나갔을 때 아래의 큰 단추로도 넘길 수 있게 내어 준다
  memo?: string;                                                                          // 받은 딱지에 적는 약속 시간. 받은 딱지는 넘기는 큰 단추가 화면 아래에 따로 있어, 딱지 안의 단추 자리에 이것을 적는다
  onSlap?: (s: Slap) => void;                                                             // 휴대폰이 움직임을 읽는지 알린다. 딱지 아래의 한 줄이 받아 적는다
};
export type Slap = { state: SlapState; ask: () => void };

// 주차장 이름과 걷는 시간을 한 줄에. 이름이 길면 이름의 끝만 줄이고 걷는 시간은 남긴다
export const LotWalk = ({ name, walk }: { name: string; walk: string }) => <span className="pair"><span className="one">{name}</span><span> · {walk}</span></span>;

// 딱지 아래의 한 줄. 휴대폰이 움직임을 읽으면 쳐서도 넘어간다고 적는다. 아이폰은 허락이 있어야 읽으므로, 이 말을 눌렀을 때만 묻는다(딱지를 넘길 때 물으면 묻는 창이 뒷면을 가린다)
export function HitHint({ slap, rest }: { slap: Slap | null; rest: string }) {
  const say = '휴대폰을 탁 내려쳐도 돼요';
  return <>넘기면 댈 곳이 나와요.{' '}{slap?.state === 'on' ? say : slap?.state === 'ask' ? <button className="tk-ask" onClick={slap.ask}>{say}</button> : rest}</>;
}

export default function BigTicket({ v, alt, when, back, onFlip, hit = 0, noLot, press, memo, onSlap }: Props) {
  const [fly, setFly] = useState<Fly | null>(null), [tell, setTell] = useState(''), [seen, setSeen] = useState(true), [turned, setTurned] = useState(false);
  const box = useRef<HTMLDivElement>(null), loose = useRef(false);
  const hours = alt && when ? hoursText(alt, when) : '';
  // 넘긴 면: 떼는 조각에는 2시간 요금, 본문에는 주차장 이름과 걷는 시간, 여는 시간. 얼마나 덜 내는지는 화면의 제목이 말한다
  //   앞면과 높이가 같게 이름은 한 줄(길면 끝을 줄인다), 설명은 두 줄만 적는다
  const fee = alt && alt.open !== false ? alt.lot.fee : null, walk = alt ? `걸어서 ${walkMin(alt.lot.d)}분` : '';
  const first = !alt ? (noLot ? SAY.noLotData : SAY.noLot) : fee !== null ? walk : alt.open === false ? '' : feeText(null);
  const air = fly?.hit === hit ? fly : null;                                              // 차가 새로 와서 딱지를 찍으면 앞의 움직임은 잊는다

  useEffect(() => {
    if (!box.current) return;
    const eye = new IntersectionObserver(e => setSeen(e[0]!.isIntersecting), { threshold: 0.6 });
    eye.observe(box.current);
    return () => eye.disconnect();
  }, []);

  const move = (to: Fly['to'], power: number) => setFly(f => ({ n: (f?.n ?? 0) + 1, hit, to, high: Math.round(26 + 34 * Math.min(3, power)) }));
  const flip = (power?: number) => { setTell(''); setTurned(true); loose.current = false; move(back ? 'under' : 'over', power ?? 1.6); onFlip(power); };
  const slap = useSlap(seen, power => {
    knock(power, v.won);
    if (power >= (back || loose.current ? SLAP.swing : weightOf(v.won))) return flip(power);
    loose.current = true; setTell('들썩! 한 번 더'); move('hop', power);
  });
  const push = () => flip();                                                              // 누르면 언제나 넘어간다
  useEffect(() => { if (press) press.current = push; });
  useEffect(() => { onSlap?.({ state: slap.state, ask: () => { slap.ask().then(ok => setTell(ok ? '이제 탁 쳐 보세요' : '')); } }); }, [slap.state]);   // eslint-disable-line react-hooks/exhaustive-deps

  const icon = whyIcon(v.title), paper = <><i className="tk-edge" aria-hidden="true" /><i className="tk-paper" aria-hidden="true" /></>;     // paper: 떼는 줄의 위아래가 반달로 뚫린 종이. 뚫린 자리로 지도가 비친다
  const turn = (label: string, on: boolean) => <button className="tk-turn" onClick={e => { e.stopPropagation(); push(); }} tabIndex={on ? 0 : -1}><span>{label}</span></button>;
  const tear = <svg className="tk-tear" aria-hidden="true"><line x1="1" y1="0" x2="1" y2="100%" /></svg>;
  return (
    <div ref={box} className={`tk tk-${v.tone}${back ? ' back' : ''}`} onClick={push} data-slap={slap.state}>
      <i className="tk-dust" key={`dust${air?.n}`} data-on={air && air.to !== 'hop' ? '' : undefined} aria-hidden="true" />
      <div className="tk-in" key={`${hit}:${air?.n ?? 0}`} data-hit={(!air && hit) || undefined} data-air={air?.to} style={air ? { '--high': `${air.high}px` } as CSSProperties : undefined}>
        <section className="tk-face tk-front" aria-hidden={back} aria-label="미리 보는 딱지">
          {paper}{tear}
          <p className="tk-stub">{v.won ? <><small>{v.tone === 'maybe' ? '구역 안이면' : v.most ? '세우면 최대' : '세우면'}</small><b>{v.won}<i>만 원</i></b></> : <b className="tk-word">{v.tone === 'none' ? '없음' : v.tone === 'ask' ? '?' : '…'}</b>}</p>
          <div className="tk-body">
            <h2>{icon && <i className="tk-why"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} /></i>}{v.title}</h2>
            <p>{nb(v.rule)}{v.note && <><br />{nb(v.note).split('·표지').flatMap((t, i) => (i ? [<i key={i} className="wide">·표지</i>, t] : [t]))}</>}</p>
            <div className="tk-foot">{memo ? <span className="tk-memo"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS.clock }} />{memo}</span> : turn('딱지 넘기기', !back)}{tell && <small>{tell}</small>}</div>
          </div>
        </section>
        {(turned || back) && <section className="tk-face tk-back" aria-hidden={!back} aria-label="넘긴 딱지">
          {paper}{tear}
          <p className="tk-stub">{fee !== null ? <><small>2시간에</small><b className={fee >= 10000 ? 'tk-fee long' : 'tk-fee'}>{fee.toLocaleString()}<i>원</i></b></> : <><b className="tk-p">P</b>{walk && <small>{walk}</small>}</>}</p>
          <div className="tk-body">
            <h2><span className="one">{alt ? lotShort(alt.lot.n) : '가까운 주차장 자료가 없어요'}</span></h2>
            <p>{first}{first && hours && <br />}{hours}</p>
            <div className="tk-foot">{turn('앞면 보기', back)}{tell && <small>{tell}</small>}</div>
          </div>
        </section>}
      </div>
    </div>
  );
}
