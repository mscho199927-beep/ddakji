'use client';
// 가는 때. 처음 값은 빌드 때 정한 것(내일)이고, 화면이 뜨면 이 기기의 오늘로 다시 셈한다. 주소에 ?d=2027-01-02T19 가 있으면 그것을 쓴다.
import { useEffect, useState } from 'react';
import { siteJson } from './pack';
import { addDays, dayKind, kst, parseWhen, type Weekend, type When } from './when';

export function useAppoint(first: When | null, builtDay: string, seed: Weekend | null = null) {
  const [now, setNow] = useState(() => Date.parse(`${builtDay}T04:10:00+09:00`));
  const [when, setWhen] = useState<When | null>(first);
  const [table, setTable] = useState<Weekend | null>(seed);          // 토요일과 공휴일의 시간이 다른 주차장. 평일이면 받지 않는다
  const [full, setFull] = useState(false);
  useEffect(() => {
    const t = Date.now(), asked = parseWhen(new URLSearchParams(location.search).get('d'));
    setNow(t);
    setWhen(w => asked ?? (w && first && w.day === first.day ? { day: addDays(kst(t).day, 1), hour: w.hour } : w));
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  const kind = when ? dayKind(when.day) : 'week';
  useEffect(() => {
    if (kind === 'week' || full) return;
    let dead = false;
    siteJson<Weekend>('lots-weekend.json').then(t => { if (!dead) { setTable(t); setFull(true); } }).catch(() => undefined);
    return () => { dead = true; };
  }, [kind, full]);
  return { now, today: kst(now).day, when, setWhen, table };
}
