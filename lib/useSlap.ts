'use client';
// 내려치기를 듣는다. 딱지가 화면에 보이는 동안만 듣는다.
//   안드로이드는 움직임 값이 바로 오므로 묻지 않고 켠다. 아이폰은 허락이 있어야 오므로, 딱지 아래의 [휴대폰을 탁 내려쳐도 돼요]를 눌렀을 때 묻는다.
import { useCallback, useEffect, useRef, useState } from 'react';
import { makeSlap, still } from './slap';

export type SlapState = 'wait' | 'no' | 'ask' | 'on';                                   // 살펴보는 중 / 못 읽는 기기 / 허락을 받아야 함 / 듣는 중
type Ask = { requestPermission?: () => Promise<string> };
const asker = () => (DeviceMotionEvent as unknown as Ask).requestPermission;

export function useSlap(live: boolean, onSlap: (power: number) => void) {
  const [state, setState] = useState<SlapState>('wait'), cb = useRef(onSlap);
  cb.current = onSlap;

  useEffect(() => {
    if (typeof DeviceMotionEvent === 'undefined' || !matchMedia('(pointer: coarse)').matches) { setState('no'); return; }
    const first = (e: DeviceMotionEvent) => { if (e.accelerationIncludingGravity?.x != null) { stop(); setState('on'); } };
    const wait = setTimeout(() => setState(asker() ? 'ask' : 'no'), 700);               // 0.7초 동안 값이 안 오면 허락이 필요하거나 센서가 없는 기기다
    const stop = () => { clearTimeout(wait); removeEventListener('devicemotion', first); };
    addEventListener('devicemotion', first);
    return stop;
  }, []);

  useEffect(() => {
    if (state !== 'on' || !live) return;
    const slap = makeSlap(), low = { x: 0, y: 0, z: 0 };
    let started = false;
    const on = (e: DeviceMotionEvent) => {
      const g = e.accelerationIncludingGravity, a = e.acceleration;
      if (g?.x == null || g.y == null || g.z == null || document.hidden) return;
      const all = { x: g.x, y: g.y, z: g.z };
      if (!started) { Object.assign(low, all); started = true; }
      for (const k of ['x', 'y', 'z'] as const) low[k] += (all[k] - low[k]) * 0.04;     // 가속도를 따로 주지 않는 기기는 천천히 변하는 값을 중력으로 본다
      const own = a?.x == null ? { x: all.x - low.x, y: all.y - low.y, z: all.z - low.z } : { x: a.x, y: a.y ?? 0, z: a.z ?? 0 };
      const power = slap.feed(e.timeStamp || performance.now(), own, all);
      if (power || slap.speed() > 0.6) still.until = performance.now() + 700;
      if (power) cb.current(power);
    };
    addEventListener('devicemotion', on);
    return () => removeEventListener('devicemotion', on);
  }, [state, live]);

  const ask = useCallback(async () => {
    const ok = await asker()?.call(DeviceMotionEvent).then(r => r === 'granted', () => false);
    setState(ok ? 'on' : 'no');
    return !!ok;
  }, []);
  return { state, ask };
}
