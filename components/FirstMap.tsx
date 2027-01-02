'use client';
// 첫 화면 지도의 밑그림. 빌드할 때 오늘의 가게 둘레의 진짜 길과 건물로 그려 둔 그림(tools/scene.ts)이라, 지도를 받기 전에도 지도를 못 그리는 브라우저에서도 가게 앞 골목이 보인다.
// 길과 건물의 그림(#first-map)은 글보다 앞에 끼어 글을 늦추지 않게 쪽의 맨 아래에 있다.
// 차가 길을 따라 달려와 서고 까닭 표시가 붙는 것은 꾸밈 코드의 움직임이라 스크립트를 기다리지 않는다. 다 서면 onPark를 부르고, 실제 지도가 같은 자리에 겹쳐 뜬다.
import { useEffect, useRef, type CSSProperties } from 'react';
import { CAR } from '@/lib/look';
import type { Scene } from '@/lib/site';
import { whyIcon } from './MiniMap';

const u = (v: number, px = 0) => `calc(var(--u) * ${v}${px ? ` + ${px}px` : ''})`;                   // 지도와 함께 커지는 자리에 늘 같은 크기의 px를 더한다
export type Drawn = Omit<Scene, 'svg'>;
export default function FirstMap({ s, name, why, won, back, onPark }: { s: Drawn; name: string; why: string; won: number; back: boolean; onPark: () => void }) {
  const car = useRef<HTMLSpanElement>(null), icon = whyIcon(why), [x, y] = s.dot;
  useEffect(() => {                                                                        // 화면이 늦게 깨어나 차가 벌써 서 있을 수도 있어서, 움직임이 끝났는지를 물어본다
    let dead = false;
    Promise.all((car.current?.getAnimations?.() ?? []).map(a => a.finished)).catch(() => undefined).then(() => { if (!dead) onPark(); });
    return () => { dead = true; };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className="fm">
      {!back && <p className="sr">{`지도 그림. ${name} 앞 길가에 파란 차가 서 있고, 둘레의 금지 구역(${why})이 빨갛게 칠해져 있어요. 그 위에 노란 ${won}만 원 딱지가 한 장 얹혀 있어요.`}</p>}
      <style>{`@keyframes fm-drive{${s.steps}}`}</style>
      <svg viewBox="-260 -118 520 448" aria-hidden="true"><use href="#first-map" /></svg>
      <i className="fm-dot" aria-hidden="true" style={{ left: u(x), top: u(y) }} />
      <b className="fm-name" aria-hidden="true" style={{ left: u(x, s.name[0]), top: u(y, s.name[1]) }}>{name}</b>
      <span ref={car} className="fm-car" aria-hidden="true" style={{ transform: s.pose, height: u(s.car) }} dangerouslySetInnerHTML={{ __html: CAR }} />
      {icon && <span className="fm-why" aria-hidden="true" style={{ left: u(s.why[0], s.why[2]), top: u(s.why[1], s.why[3]), '--turn': `${Math.round((Math.atan2(-s.why[3], -s.why[2]) * 180) / Math.PI - 45)}deg` } as CSSProperties}><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: icon }} /></span>}
    </div>
  );
}
