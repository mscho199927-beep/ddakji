'use client';
// 딱지 한 장. 노란 앞면은 세우면 붙는 과태료와 이유, 초록 뒷면은 제대로 댔을 때 내는 값이다. [딱지 넘기기]를 누르거나, 딱지치기처럼 휴대폰을 탁 내려치면 넘어간다.
//   단속원이 딱지를 떼어 주듯, 앞면의 오른쪽을 옆으로 당기면 당긴 만큼 절취선이 위에서부터 벌어지고, 다 당기고 놓으면 뜯겨 친구에게 간다(onTear). 아래의 [친구에게 딱지 보내기]를 눌러도 똑같이 뜯긴다.
//   비싼 딱지일수록 무거워서 세게 쳐야 한다(lib/slap.ts). 덜 세게 치면 들썩이기만 하고, 한 번 들썩인 딱지는 다음에 가볍게 쳐도 넘어간다.
//   뒷면은 처음 넘길 때 만든다. 넘기기 전에는 얼마로 바뀌는지 어디에도 적혀 있지 않다.
//   딱지 위에는 [딱지 넘기기]와, 뜯는 쪽을 가리키는 작은 [당겨서 뜯기 →]만 둔다(눌러도 뜯긴다). 쳐서 넘겨도 된다는 말은 딱지 아래의 한 줄(HitHint)에 둔다.
//   맨 윗줄은 받는 이다. 이 가게를 추천하면서 과태료라는 말은 하지 않은 AI의 이름이 적힌다(lib/ai.ts).
// 첫 화면과 받은 딱지(/e/…/?sent=1)가 함께 쓴다. 모양과 움직임은 app/globals.css 에 있다.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from 'react';
import { walkMin } from '@/lib/geo';
import { lotShort, type Lot } from '@/lib/judge';
import { knock, rip, tick } from '@/lib/knock';
import { SAY } from '@/lib/load';
import { SLAP, weightOf } from '@/lib/slap';
import { nb } from '@/lib/text';
import { useSlap, type SlapState } from '@/lib/useSlap';
import type { Verdict } from '@/lib/verdict';
import { hoursText, type When } from '@/lib/when';
import { ICONS } from './icons';
import { whyIcon } from './MiniMap';
import { Icon } from './ui';

export type Alt = { lot: Lot & { d: number }; open: boolean | null; text: string } | null;
export const feeText = (fee: number | null) => (fee === null ? '요금 확인 안 됨' : fee === 0 ? '무료' : `2시간 ${fee.toLocaleString()}원`);

type Fly = { n: number; hit: number; to: 'over' | 'under' | 'hop'; high: number };       // 넘어가는 중 / 되넘어오는 중 / 들썩임, 뜨는 높이(px)
type Props = {
  v: Verdict; alt: Alt; when: When | null; back: boolean;
  onFlip: (power?: number) => void;                                                       // power: 친 빠르기(m/s). 눌러서 넘겼으면 없다
  hit?: number; noLot?: boolean;
  to?: string;                                                                            // 받는 이. AI가 추천한 가게의 딱지에만 있다
  press?: RefObject<(() => void) | null>;                                                 // 딱지가 화면 밖으로 지나갔을 때 아래의 큰 단추로도 넘길 수 있게 내어 준다
  memo?: string;                                                                          // 받은 딱지에 적는 약속 시간. 받은 딱지는 넘기는 큰 단추가 화면 아래에 따로 있어, 딱지 안의 단추 자리에 이것을 적는다
  onSlap?: (s: Slap) => void;                                                             // 휴대폰이 움직임을 읽는지 알린다. 딱지 아래의 한 줄이 받아 적는다
  onTear?: () => void;                                                                    // 옆으로 당겨 뜯었을 때 부른다. 없으면 뜯기지 않는다(받은 딱지)
  tear?: RefObject<(() => void) | null>;                                                  // 아래의 [친구에게 딱지 보내기]를 눌렀을 때도 뜯기는 모습을 보이게 내어 준다
};
const PULL = 84, TEETH = 9;                                                               // 이만큼(px) 당기면 다 벌어진다. 벌어지는 동안 점선이 한 마디씩 끊기는 느낌을 준다
export type Slap = { state: SlapState; ask: () => void; turned: boolean };                // turned: 한 번이라도 넘겨 보았는가

// 받는 이가 셋이 넘으면 좁은 휴대폰에서는 첫 이름과 수만 적어 한 줄에 둔다: "GPT-6 · Gemini 외 4곳" -> "GPT-6 외 5곳"
function names(to: string) {
  const m = /^(.+?)( · .+) 외 (\d+)곳$/.exec(to);
  return m ? <>{m[1]}<i className="wide">{m[2]}</i> 외 <i className="wide">{m[3]}</i><i className="slim" data-n={+m[3]! + 1} aria-hidden="true" />곳</> : to;
}

// 딱지 아래의 한 줄. 처음에는 넘기면 나오는 주차장이 얼마나 가까운지만 적는다(near). 무엇을 누르고 어떻게 뜯는지는 딱지와 단추가 스스로 말한다(점선의 '절취선', 오른쪽 아래의 '당겨서 뜯기', 처음 한 번 슬쩍 벌어지는 모습). 한 번 넘겨 본 뒤에는, 휴대폰이 움직임을 읽으면 쳐서도 넘어간다고 적는다.
//   아이폰은 허락이 있어야 움직임을 읽으므로, 이 말을 눌렀을 때만 묻는다(딱지를 넘길 때 물으면 묻는 창이 뒷면을 가린다)
export const nearSay = (alt: Alt, none: string) => (!alt ? none : alt.open === false ? `걸어서 ${walkMin(alt.lot.d)}분 거리 주차장은 그 시간에 닫아요.` : `넘기면 걸어서 ${walkMin(alt.lot.d)}분 거리 주차장과 길찾기가 나와요.`);
export function HitHint({ slap, rest, near }: { slap: Slap | null; rest: string; near?: string }) {
  const say = '휴대폰을 탁 내려쳐도 돼요';
  if (near && !slap?.turned) return <>{near}</>;
  return <>넘기면 댈 곳이 나와요.{slap && ' '}{slap?.state === 'on' ? `${say}.` : slap?.state === 'ask' ? <><button className="tk-ask" onClick={slap.ask}>{say}</button>.</> : slap && rest}</>;
}

export default function BigTicket({ v, alt, when, back, onFlip, hit = 0, noLot, to, press, memo, onSlap, onTear, tear }: Props) {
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
  const push = () => { if (!grip.current?.on) flip(); };                                  // 누르면 언제나 넘어간다. 당기다 놓은 손가락은 누른 것으로 치지 않는다
  useEffect(() => { if (press) press.current = push; if (tear) tear.current = () => off(0); });
  useEffect(() => { onSlap?.({ state: slap.state, turned, ask: () => { slap.ask().then(ok => setTell(ok ? '이제 탁 쳐 보세요' : '')); } }); }, [slap.state, turned]);   // eslint-disable-line react-hooks/exhaustive-deps

  // 당겨 뜯기. 위아래로 움직이는 손가락은 화면을 넘기는 것이라 놓아주고, 오른쪽으로 당길 때만 따라간다
  const grip = useRef<{ id: number; x: number; y: number; on: boolean; at: number } | null>(null), right = useRef<HTMLDivElement>(null);
  const pull = (at: number) => { right.current?.style.setProperty('--pull', String(at)); };
  const off = (from: number) => {                                                         // 뜯긴 조각은 오른쪽 위로 날아가고, 빈자리에는 다음 장이 나온다
    pull(0); rip();
    if (!back && !matchMedia('(prefers-reduced-motion: reduce)').matches) right.current?.animate([
      { transform: `rotate(${from * 9}deg)`, easing: 'ease-in' }, { transform: 'translate(36px, -14px) rotate(15deg)', offset: 0.12, easing: 'ease-in' },
      { transform: 'translate(110vw, -44vh) rotate(38deg)', opacity: 1, offset: 0.44 }, { transform: 'translateY(-10px)', opacity: 0, offset: 0.441 },
      { transform: 'translateY(-10px)', opacity: 0, offset: 0.64, easing: 'ease-out' }, { transform: 'none', opacity: 1 }], { duration: 1400 });
  };
  const hold = (e: PointerEvent<HTMLDivElement>) => { grip.current = onTear && !back && v.tone !== 'wait' && e.isPrimary && !e.button ? { id: e.pointerId, x: e.clientX, y: e.clientY, on: false, at: 0 } : null; };
  const drag = (e: PointerEvent<HTMLDivElement>) => {
    const g = grip.current, x = e.clientX - (g?.x ?? 0), y = Math.abs(e.clientY - (g?.y ?? 0));
    if (!g || g.id !== e.pointerId) return;
    if (!g.on) { if (y > 10 && y > x) grip.current = null; if (x < 8 || y > x) return; g.on = true; e.currentTarget.setPointerCapture(e.pointerId); e.currentTarget.toggleAttribute('data-held', true); }
    const at = Math.min(1, Math.max(0, (x - 8) / PULL));
    if (Math.floor(at * TEETH) !== Math.floor(g.at * TEETH)) tick(); // 점선이 한 칸 끊길 때마다 5ms 떨린다
    if (at === 1 !== (g.at === 1)) setTell(at === 1 ? '놓으면 친구에게' : '');
    g.at = at; pull(at);
  };
  const drop = (e: PointerEvent<HTMLDivElement>) => {
    const g = grip.current; if (!g || g.id !== e.pointerId || !g.on) return;
    e.currentTarget.toggleAttribute('data-held', false); setTell('');
    if (e.type === 'pointerup' && g.at === 1) { off(1); onTear?.(); } // 뜯겨 친구에게 간다
    else pull(0); // 도로 붙는다
    setTimeout(() => { if (grip.current === g) grip.current = null; });                     // 손을 뗀 뒤에 따라오는 click 은 넘기지 않는다
  };

  const cut = (!!onTear && v.tone !== 'wait') || undefined;                                // 뜯을 수 있는 딱지에만 진짜 딱지처럼 점선에 '절취선'이라고 찍혀 있다. 글자는 왼쪽 절반과 오른쪽 절반을 두 조각에 나누어 그려, 뜯으면 함께 갈라진다
  const icon = whyIcon(v.title), paper = <><i className="tk-edge" aria-hidden="true" /><i className="tk-paper" aria-hidden="true" /></>;     // paper: 떼는 줄의 위아래가 반달로 뚫린 종이. 뚫린 자리로 지도가 비친다
  const turn = (label: string, on: boolean) => <button className="tk-turn" onClick={e => { e.stopPropagation(); push(); }} tabIndex={on ? 0 : -1}><span>{label}</span></button>;
  const line = <svg className="tk-tear" aria-hidden="true"><line x1="1" y1="0" x2="1" y2="100%" /></svg>, teeth = <svg className="tk-teeth" aria-hidden="true"><line x1="3" y1="0" x2="3" y2="100%" /></svg>;     // line: 점선, teeth: 벌어졌을 때 보이는 톱니
  return (
    <div ref={box} className={`tk tk-${v.tone}${back ? ' back' : ''}`} onClick={push} onPointerDown={hold} onPointerMove={drag} onPointerUp={drop} onPointerCancel={drop} data-slap={slap.state} data-peek={(onTear && !turned && v.tone === 'fine') || undefined}>
      <i className="tk-dust" key={`dust${air?.n}`} data-on={air && air.to !== 'hop' ? '' : undefined} aria-hidden="true" />
      <div className="tk-in" key={`${hit}:${air?.n ?? 0}`} data-hit={(!air && hit) || undefined} data-air={air?.to} style={air ? { '--high': `${air.high}px` } as CSSProperties : undefined}>
        <section className="tk-face tk-front" aria-hidden={back} aria-label="미리 보는 딱지" data-cut={cut}>
          <div className="tk-l">{paper}{teeth}
          <p className="tk-stub">{v.won ? <><small>{v.tone === 'maybe' ? '구역 안이면' : v.most ? '세우면 최대' : '세우면'}</small><b>{v.won}<i>만 원</i></b></> : <b className="tk-word">{v.tone === 'none' ? '없음' : v.tone === 'ask' ? '?' : '…'}</b>}</p></div>
          <div className="tk-r" ref={right}>{paper}{teeth}{line}{cut && <span className="tk-cut" aria-hidden="true">절취선</span>}<div className="tk-body">
            {to && <p className="tk-to"><span>받는 이</span> <b>{names(to)}</b></p>}
            <h2>{icon && <i className="tk-why"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} /></i>}{v.title}</h2>
            {to ? <p>{nb(v.brief ?? v.rule)}</p> : <p>{nb(v.rule)}{v.note && <><br />{nb(v.note).split('·표지').flatMap((t, i) => (i ? [<i key={i} className="wide">·표지</i>, t] : [t]))}</>}</p>}
            <div className="tk-foot">{memo ? <span className="tk-memo"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS.clock }} />{memo}</span> : turn('딱지 넘기기', !back)}{cut ? <button className="tk-pull" onClick={e => { e.stopPropagation(); if (!grip.current?.on) { off(0); onTear?.(); } }} tabIndex={back ? -1 : 0}>{tell || <>당겨서 뜯기<Icon name="arrow" size={14} /></>}</button> : tell && <small>{tell}</small>}</div>
          </div></div>
        </section>
        {(turned || back) && <section className="tk-face tk-back" aria-hidden={!back} aria-label="넘긴 딱지">
          <div className="tk-l">{paper}<p className="tk-stub">{fee !== null ? <><small>2시간에</small><b className={fee >= 10000 ? 'tk-fee long' : 'tk-fee'}>{fee.toLocaleString()}<i>원</i></b></> : <><b className="tk-p">P</b>{walk && <small>{walk}</small>}</>}</p></div>
          <div className="tk-r">{paper}{line}<div className="tk-body">
            <h2><span className="one">{alt ? lotShort(alt.lot.n) : '가까운 주차장 자료가 없어요'}</span></h2>
            <p>{first}{first && hours && <br />}{hours}</p>
            <div className="tk-foot">{turn('앞면 보기', back)}{tell && <small>{tell}</small>}</div>
          </div></div>
        </section>}
      </div>
    </div>
  );
}
