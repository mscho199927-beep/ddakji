'use client';
// 답 화면. "이 가게 앞에 차를 대도 되는가"를 한 줄로 답하고, 지도에서 차를 옮겨 보게 하고, 대신 댈 곳을 알려 준다.
// AI가 한 말, 주변 금지 구역, 주차장 목록, 조건, 캘린더는 접어 두고 누를 때만 편다.
// AI가 추천한 가게(/e/, /s/?e=)와 그 밖의 가게(/s/?n=)가 같은 화면을 쓴다.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { LINE_NAME, LINE_RULE, lineAmount, nearCurb, type CurbKind, type CurbLine } from '@/lib/curb';
import { DEFAULT_COND, ZONE_NAME, ZONE_RULE, ZONE_WHY, amount, condText, type Cond, type ZoneKind } from '@/lib/fines';
import { meters, walkMin, type LngLat } from '@/lib/geo';
import { LOT_RADIUS, MAP_RADIUS, NEAR, doorOf, hitsAt, lotName, lotsNear, type Lot, type Zone } from '@/lib/judge';
import { absolute, calendar, kakaoMap, kakaoRoute, qPath } from '@/lib/links';
import { addRecent, getCond, getPin, isSaved, setCond as saveCond, setPin, toggleStore } from '@/lib/local';
import { gridAround, linesAround } from '@/lib/pack';
import type { StoreLine, StorePage } from '@/lib/site';
import { md } from '@/lib/text';
import { LEAF_NAME, type Cand, type Cover, type Pos } from '@/lib/types';
import { Back } from './Back';
import type { CarInfo, MapApi } from './DoorMap';
import { Icon, Notice, SourceLine, StoreRow, ZONE_ICON } from './ui';

const DoorMap = dynamic(() => import('./DoorMap'), { ssr: false });

export type StoreData = {
  key: string; name: string; sub: string; path: string;
  center: LngLat | null; how: 'door' | 'addr' | 'name' | 'shop' | 'pick' | null; big: boolean;
  zones: Zone[]; lots: (Lot & { d: number })[]; cover: Cover[string] | null; asOf: Record<string, string>;
  shopsAsOf: string; cands: Cand[];
  curb?: CurbKind | 0; curbWhen?: string;               // 빌드 때 셈해 둔 가게 옆 길가의 황색선(또는 금지 구간과 그 금지 시간). 황색선을 받기 전의 첫 화면에 쓴다
  ai: null | Pick<StorePage, 'slug' | 'ai' | 'total' | 'm4' | 't4' | 'week' | 'from4' | 'qs' | 'naver' | 'mates'> & { models: { id: string; name: string }[] };
  near?: StoreLine[];
};
type Sec = 'ai' | 'zones' | 'lots' | 'cond' | 'cal';

const KIND_ORDER: ZoneKind[] = ['bus', 'cross', 'hydrant', 'school'];
const NO_LINES: CurbLine[] = [];
const feeText = (fee: number | null) => (fee === null ? '요금 확인 안 됨' : fee === 0 ? '무료' : `2시간 ${fee.toLocaleString()}원`);
const yymm = (d: string) => (d ? `${d.slice(0, 4)}년 ${+d.slice(5, 7)}월` : '');
const old = (d: string) => !!d && Date.now() - Date.parse(d) > 365 * 86400000;

export default function StoreView({ data }: { data: StoreData }) {
  const [cond, setCondState] = useState<Cond>(DEFAULT_COND);
  const [open, setOpen] = useState<Sec | null>(null);
  const [tilt, setTilt] = useState(false);
  const [sensor, setSensor] = useState(false);
  const [pin, setPinState] = useState<LngLat | null>(null);
  const [pinning, setPinning] = useState(false);
  const [mapFail, setMapFail] = useState(false);
  const [mapKey, setMapKey] = useState(0);
  const [saved, setSaved] = useState(false);
  const [said, setSaid] = useState('');
  const [carSay, setCarSay] = useState('');
  const [moved, setMoved] = useState(false);
  const [day, setDay] = useState('');
  const [stale, setStale] = useState(false);
  const [grid, setGrid] = useState<{ at: LngLat; zones: Zone[]; lots: (Lot & { d: number })[]; asOf: Record<string, string> } | null>(null);
  const [wide, setWide] = useState<{ at: LngLat; zones: Zone[]; lots: (Lot & { d: number })[] } | null>(null);   // 지도에 그릴 것: 옮겨 볼 수 있는 범위 전체의 금지 구역과 주차장
  const [curbs, setCurbs] = useState<{ at: LngLat; lines: CurbLine[]; asOf: string; src: string[] } | null>(null);   // 길가의 황색선과 금지 구간. 자료가 있는 지역에서만 온다
  const api = useRef<MapApi | null>(null);
  const mapBox = useRef<HTMLDivElement>(null);
  const wantLot = useRef(false);

  const center = pin ?? data.center;
  const pos: Pos | null = center ? (pin || data.how === 'door' ? 'door' : 'building') : null;

  // 기기에 둔 조건과 문 자리, 주소에 적힌 상태를 읽는다
  useEffect(() => {
    setCondState(getCond()); setSaved(isSaved(data.key));
    const p = getPin(data.key); if (p) setPinState(p);
    const q = new URLSearchParams(location.search);
    if (q.get('view') === 'tilt') setTilt(true);
    if (q.get('view') === 'card') setOpen('cal');
    if (q.get('demo') === 'nomap') setMapFail(true);
    if (q.get('demo') === 'stale') setStale(true);
    wantLot.current = q.get('spot') === 'lot';
    const t = new Date(Date.now() + 86400000); setDay(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`);
  }, [data.key]);

  // 빌드 때 넣어 둔 구역은 원래 자리 둘레의 것이다. 자리가 바뀌었거나 없으면 묶음 파일에서 받는다.
  const fromProps = !!data.center && !!center && meters(center, data.center) < 40 && (data.zones.length > 0 || data.lots.length > 0 || !!data.cover);
  useEffect(() => {
    if (!center || fromProps) { setGrid(null); return; }
    let dead = false;
    gridAround(center, LOT_RADIUS).then(g => {
      if (dead) return;
      setGrid({ at: center, zones: hitsAt(center, g.zones, MAP_RADIUS).map(h => ({ k: h.k, p: h.p, n: h.n })), lots: lotsNear(center, g.lots).map(l => ({ ...l, d: Math.round(l.d) })), asOf: g.asOf });
    }).catch(() => { if (!dead) setGrid({ at: center, zones: [], lots: [], asOf: {} }); });
    return () => { dead = true; };
  }, [center?.[0], center?.[1], fromProps]);   // eslint-disable-line react-hooks/exhaustive-deps
  const zones = fromProps ? data.zones : grid?.zones ?? [];
  const lots = fromProps ? data.lots : grid?.lots ?? [];
  const asOf = fromProps ? data.asOf : grid?.asOf ?? {};
  const cover: Cover[string] | null = fromProps ? data.cover : grid ? Object.fromEntries(Object.keys(grid.asOf).map(k => [k, 1])) : null;
  const loading = !!center && !fromProps && !grid;
  // 지도는 가게 둘레 150m보다 넓게 옮겨 볼 수 있다. 그 범위(가장 가까운 주차장까지는 들어가게, 450~750m)의 금지 구역과 주차장을 묶음 파일에서 받아 지도에 모두 그린다.
  const range = Math.min(750, Math.max(450, (lots[0]?.d ?? 0) + 150));
  useEffect(() => {
    if (!center) { setWide(null); return; }
    let dead = false;
    gridAround(center, range).then(g => {
      if (dead) return;
      setWide({ at: center, zones: hitsAt(center, g.zones, range).map(h => ({ k: h.k, p: h.p, n: h.n })), lots: lotsNear(center, g.lots, range, 60).map(l => ({ ...l, d: Math.round(l.d) })) });
    }).catch(() => undefined);
    return () => { dead = true; };
  }, [center?.[0], center?.[1], range]);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!center) { setCurbs(null); return; }
    let dead = false;
    linesAround(center, range).then(r => { if (!dead) setCurbs({ at: center, ...r }); });
    return () => { dead = true; };
  }, [center?.[0], center?.[1], range]);   // eslint-disable-line react-hooks/exhaustive-deps
  const mapLines = curbs && center && curbs.at[0] === center[0] && curbs.at[1] === center[1] ? curbs.lines : NO_LINES;
  const here = !!wide && !!center && wide.at[0] === center[0] && wide.at[1] === center[1];
  const mapZones = here ? wide!.zones : zones, mapLots = here && wide!.lots.length >= lots.length ? wide!.lots : lots;

  const door = useMemo(() => (center ? doorOf(center, zones) : null), [center, zones]);
  const doorHit = door?.hit ?? null;
  const list = useMemo(() => (center ? hitsAt(center, zones, MAP_RADIUS) : []), [center, zones]);
  const best = lots[0] ?? null;
  const missing = cover ? KIND_ORDER.filter(k => !cover[k]) : [];
  const fine = doorHit ? amount(doorHit.k, cond) : 0;
  const where = pos === 'door' ? (doorHit && doorHit.gap > 15 ? '가게 문에서 30m 안' : '가게 문 앞') : '가게 건물 둘레';
  // 1분 단속 구역이 없을 때는 가게 옆 길가(15m 안)의 황색선을 답으로 삼는다. 목록의 딱지와 같은 셈이다.
  // 황색선을 받기 전에는 빌드 때 셈해 둔 값을 쓴다(가게 자리를 옮기지 않았을 때만).
  const linesHere = !!curbs && !!center && curbs.at[0] === center[0] && curbs.at[1] === center[1];
  const curbNear = useMemo(() => (center && linesHere ? nearCurb(center, curbs!.lines) : undefined), [center, linesHere, curbs]);   // undefined: 아직 받지 못함, null: 받았는데 없음
  const doorLine: CurbKind | 0 = doorHit || !center ? 0 : curbNear !== undefined ? curbNear?.k ?? 0 : fromProps ? data.curb ?? 0 : 0;
  const doorWhen = curbNear !== undefined ? curbNear?.when : data.curbWhen;
  const lineFine = lineAmount(cond);
  const curbName = doorLine === 3 ? (pos === 'door' ? '가게 문 앞 길은' : '가게 옆 길은') : pos === 'door' ? '가게 문 앞 길가에' : '가게 옆 길가에';

  useEffect(() => { if (center) addRecent({ key: data.key, name: data.name, path: data.path, where: data.sub, door: doorHit ? fine : loading ? null : doorLine ? lineFine : 0, at: Date.now() }); }, [data.key, !!center, doorHit?.k, loading, doorLine]);   // eslint-disable-line react-hooks/exhaustive-deps

  // 한 줄 답
  const head: [string, string] = !center ? ['가게 위치를', '아직 찾지 못했어요']
    : loading ? ['가게 둘레를', '살펴보는 중이에요']
    : doorLine === 3 ? [curbName, '주정차 금지 구간이에요']
    : doorLine ? [curbName, `${LINE_NAME[doorLine]}이 있어요`]
    : !doorHit ? [`${where} 30m 안에`, '금지 구역이 안 보여요']
    : doorHit.k === 'school' ? ['가게 근처에', '어린이 보호구역이 있어요']
    : [`${where}에`, `과태료 ${fine}만 원 자리가 있어요`];
  const why = !center || loading ? ''
    : doorLine === 2 ? `황색 실선 길가는 주정차 금지예요. 세우면 과태료 ${lineFine}만 원이에요. 표지판에 허용 시간이 적혀 있으면 그 시간에는 세울 수 있어요.`
    : doorLine === 1 ? `황색 점선 길가는 주차 금지예요. 5분 안에 떠나는 정차만 되고, 주차하면 과태료 ${lineFine}만 원이에요.`
    : doorLine === 3 ? `${doorWhen ? `${doorWhen}에 ` : ''}세우면 과태료 ${lineFine}만 원이에요. 금지 시간은 현장의 표지판이 먼저예요.`
    : !doorHit ? `${missing.length ? `${missing.map(k => ZONE_NAME[k]).join(', ')} 자료는 이 지역에 없어요. ` : ''}자료에 없는 금지 구역도 있으니 표지와 노면 표시를 확인하세요.`
    : doorHit.k === 'school' ? `가게 앞이 구역 안이면 과태료가 ${fine}만 원이에요. 표지판과 노면 표시로 확인하세요.`
    : ZONE_RULE[doorHit.k];
  const short = doorLine === 3 ? `${curbName} 주정차 금지 구간${doorWhen ? `(${doorWhen})` : ''}, 과태료 ${lineFine}만 원` : doorLine ? `${curbName} ${LINE_NAME[doorLine]}(${LINE_RULE[doorLine]}), 과태료 ${lineFine}만 원` : !doorHit ? (center ? '가까운 금지 구역 없음' : '위치 확인 안 됨') : doorHit.k === 'school' ? `근처에 어린이 보호구역, 구역 안이면 과태료 ${fine}만 원` : `${where} ${ZONE_NAME[doorHit.k]} 구역, 과태료 ${fine}만 원`;

  const changeCond = (c: Cond) => { setCondState(c); saveCond(c); };
  const save = () => { const on = toggleStore({ key: data.key, name: data.name, path: data.path, where: data.sub, door: doorHit ? fine : center ? (doorLine ? lineFine : 0) : null, at: Date.now() }); setSaved(on); setSaid(on ? '저장했어요' : '저장을 풀었어요'); };
  const share = async () => {
    const url = absolute(data.path), text = `${data.name} 가기 전에: ${doorHit ? short : '주차할 곳 보기'}`;
    try { if (navigator.share) await navigator.share({ title: data.name, text, url }); else { await navigator.clipboard.writeText(url); setSaid('주소를 복사했어요'); } } catch { /* 닫으면 그만둔다 */ }
  };
  const askSensor = async () => {
    if (sensor) { setSensor(false); return; }
    const E = typeof DeviceOrientationEvent !== 'undefined' ? (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }) : null;
    if (!E || matchMedia('(prefers-reduced-motion: reduce)').matches) { setTilt(true); return; }                  // 기울기를 읽지 못하는 기기에서는 입체로만 바꾼다
    try { if (E.requestPermission && (await E.requestPermission()) !== 'granted') { setTilt(true); return; } setSensor(true); setTilt(true); } catch { setTilt(true); }
  };
  const toMap = () => mapBox.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const pinHere = (p: LngLat) => { setPin(data.key, p); setPinState(p); setPinning(false); setMoved(false); setCarSay(''); setSaid('가게 위치를 바꿨어요. 이 기기에만 저장돼요'); };
  const unpin = () => { setPin(data.key, null); setPinState(null); setMoved(false); setCarSay(''); };
  const startPin = () => { setPinning(true); setSaid('지도에서 가게 문 자리를 눌러 주세요'); toMap(); };
  const onCar = (c: CarInfo) => {
    setMoved(true);
    setCarSay(c.zone === 'school' ? `여기는 어린이 보호구역 근처예요. 구역 안이면 과태료 ${amount('school', cond)}만 원` : c.zone ? `여기에 세우면 ${ZONE_WHY[c.zone]}, 예상 과태료 ${amount(c.zone, cond)}만 원` : c.lot ? `여기는 ${lotName(c.lot.n)}, ${feeText(c.lot.fee)}`
      : c.line === 3 ? `여기는 주정차 금지 구간이에요${c.when ? `(${c.when})` : ''}. 세우면 과태료 ${lineAmount(cond)}만 원`
      : c.line === 2 ? `여기는 황색 실선 길가예요. 주정차 금지, 과태료 ${lineAmount(cond)}만 원` : c.line === 1 ? `여기는 황색 점선 길가예요. 5분 안에 떠나는 정차만 되고, 주차하면 과태료 ${lineAmount(cond)}만 원`
      : c.lined ? '여기는 공공 자료에 있는 금지 구역이 아니고, 이 길가에는 황색선도 없어요. 표지판은 따로 확인하세요' : '여기는 공공 자료에 있는 금지 구역이 아니에요. 황색 실선인지, 표지판은 따로 확인하세요');
  };
  const showLot = (l: Lot) => { api.current?.driveTo(l.p); toMap(); };
  const when = day ? new Date(new Date(day + 'T20:00:00').getTime() - 86400000) : new Date();
  const calLinks = calendar(`${data.name} 가는 날: ${best ? `${lotName(best.n)}에 대기` : '주차할 곳 확인'}`, doorHit ? `${short}.` : '가게 앞 금지 구역을 확인하세요.', absolute(data.path), when);
  const modelName = (id: string) => data.ai?.models.find(m => m.id === id)?.name ?? id;
  const posText = pin ? '내가 찍은 문 자리 기준이에요' : data.how === 'door' ? '문 위치를 확인한 가게예요' : data.how === 'addr' ? 'AI가 알려 준 주소의 건물 기준이에요' : data.how === 'pick' ? '지도에서 고른 자리 기준이에요' : center ? `건물 기준이에요 · 상가정보 ${yymm(data.shopsAsOf)}` : '';
  const flip = (s: Sec) => () => setOpen(o => (o === s ? null : s));

  return (
    <main className="page page-store">
      <div className="top">
        <Back />
        <button onClick={save} aria-pressed={saved} aria-label={saved ? '저장 풀기' : '저장'}><Icon name={saved ? 'check' : 'bookmark'} /></button>
      </div>
      {stale && data.ai && <div className="box"><p><b>지난주({md(data.ai.week)}) 자료예요.</b> 이번 주 측정이 올라오면 바뀝니다.</p><button className="pill" onClick={() => location.reload()}>다시 받기</button></div>}

      <header className="answer">
        <p className="who"><b>{data.name}</b><span>{data.ai ? `AI ${data.ai.total}곳 중 ${data.ai.ai}곳 추천 · ` : ''}{data.sub}</span></p>
        <h1 className="h-ask">{head[0]}<br />{head[1]}</h1>
        {why && <p className="lead">{why}</p>}
      </header>

      {!center ? (
        <section className="state">
          {data.cands.length > 0 ? (<>
            <p className="label">이름이 같은 가게가 {data.cands.length}곳 있어요. 어느 곳인가요?</p>
            <ul className="rows">
              {data.cands.map(c => (
                <li className="row" key={`${c.name}${c.lng}`}><button className="row-main" onClick={() => pinHere([c.lng, c.lat])}><span className="row-text"><b>{c.name}</b><small>{c.dong}</small></span><Icon name="right" size={18} /></button></li>
              ))}
            </ul>
          </>) : <p className="lead">상가정보에서 같은 이름의 가게를 찾지 못했어요. 지도에서 자리를 직접 고르면 그 둘레를 보여 드려요.</p>}
          {data.ai?.naver && <p className="gap"><a className="pill" href={data.ai.naver} target="_blank" rel="noopener">네이버 지도에서 위치 보기 <Icon name="arrow" size={16} /></a></p>}
        </section>
      ) : (<>
        <div className="map-wrap" ref={mapBox}>
          {mapFail ? (
            <div className="map-fail"><p><b>지도를 불러오지 못했어요.</b><br />금지 구역과 주차장은 아래에서 볼 수 있어요.</p><button className="pill" onClick={() => { setMapFail(false); setMapKey(k => k + 1); }}>다시 불러오기</button></div>
          ) : (<>
            <DoorMap key={mapKey} center={center} name={data.name} zones={mapZones} lots={mapLots} lines={mapLines} range={range} cond={cond} tilt={tilt} sensor={sensor} onCar={onCar} api={a => { api.current = a; }}
              onReady={() => { if (wantLot.current && lots[0]) { wantLot.current = false; api.current?.driveTo(lots[0].p); } }} pin={pin} pinning={pinning} onPin={pinHere} onFail={() => setMapFail(true)} />
            <div className="map-ui l"><div className="seg" role="group" aria-label="지도 보기">
              <button aria-pressed={!tilt} onClick={() => { setSensor(false); setTilt(false); }}>평면</button>
              <button aria-pressed={tilt} onClick={() => { setSensor(false); setTilt(true); }}>입체</button>
            </div></div>
            <div className="map-ui r tilt-only"><button className="chip" aria-pressed={sensor} onClick={askSensor}><Icon name="cube" size={18} />{sensor ? '세워 보는 중' : '휴대폰 세워 보기'}</button></div>
            {(pinning || !moved) && <p className="map-hint">{pinning ? '가게 문 자리를 눌러 주세요' : '지도를 누르면 차가 그리로 가요'}</p>}
          </>)}
        </div>
        <p className="legend"><span><i className="dot z" />빨간 띠는 1분만 세워도 신고되는 길가</span>{mapLines.length > 0 && <span><i className="dot y" />노란 선은 주정차 금지(점선은 주차 금지)</span>}<span><i className="dot p" />초록은 주차장</span>{zones.some(z => z.k === 'school') && <span><i className="dot s" />점선 안은 어린이 보호구역 근처</span>}</p>
        <p className="sr" aria-live="polite">{carSay}</p>

        {data.big && !pin && <button className="nudge" onClick={startPin}><span><b>가게가 많은 큰 건물이에요</b><small>문 자리를 찍으면 더 정확해져요</small></span><Icon name="right" size={18} /></button>}

        <section className="alt">
          <p className="label">대신 여기에 대세요</p>
          {best ? (<>
            <h2 className="h-read">{lotName(best.n)}</h2>
            <p className="sub">걸어서 {walkMin(best.d)}분 · {feeText(best.fee)} · {best.pub ? '공영' : '민영'}{best.street ? ' · 길가에 대는 노상 주차장' : ''}</p>
            {!mapFail && <button className="pill gap" onClick={() => showLot(best)}><Icon name="car" size={18} />차를 여기로 보내 보기</button>}
          </>) : loading ? <p className="sub">주차장을 찾는 중이에요</p> : (<>
            <h2 className="h-read">가까운 주차장 자료가 없어요</h2>
            <p className="sub">{cover && !cover.lot ? '이 지역은 주차장 자료가 올라와 있지 않아요.' : '600m 안에 공공 자료에 있는 주차장이 없어요.'}</p>
          </>)}
        </section>
      </>)}

      <div className="folds">
        {data.ai ? (
          <Fold title={`AI ${data.ai.total}곳 중 ${data.ai.ai}곳이 추천한 가게예요`} sub={data.ai.m4 ? `최근 4주 동안 ${data.ai.m4}번 추천했어요 · AI가 한 말 보기` : 'AI가 한 말 보기'} open={open === 'ai'} toggle={flip('ai')}>
            {data.ai.qs.map(q => (
              <div key={q.slug}>
                <p className="sub gap">질문 <Link href={qPath(q.slug)}><u>“{q.text}”</u></Link></p>
                {q.by.map(b => (
                  <div className="quote" key={b.model}><b>{modelName(b.model)}</b><small>{b.rank}번째로 추천</small>{b.say && <p>“{b.say}”</p>}</div>
                ))}
                {q.park.length > 0 && <div className="box"><b>AI가 주차에 대해 한 말</b>{q.park.map((s, i) => <p className="sub" key={i}>“{s}”</p>)}<p className="dim gap">주차 금지 구역이나 과태료는 알려 주지 않았어요.</p></div>}
                <SourceLine entity={data.ai!.slug} question={q.slug} week={data.ai!.week} note="AI가 말한 순서이고 품질 순위가 아닙니다" />
              </div>
            ))}
            {data.ai.mates.length > 0 && (<>
              <p className="label gap">같은 질문에서 AI가 함께 추천한 가게</p>
              <ul className="rows">{data.ai.mates.map(m => <StoreRow key={m.slug} s={m} total={data.ai!.total} />)}</ul>
            </>)}
          </Fold>
        ) : (
          <Fold title="근처에서 AI가 추천한 가게" sub="이 가게는 AI 추천 목록에 없어요" open={open === 'ai'} toggle={flip('ai')}>
            <ul className="rows">{(data.near ?? []).map(m => <StoreRow key={m.slug} s={m} />)}</ul>
            {!data.near?.length && <p className="sub gap">가까운 곳에 AI가 추천한 가게가 없어요.</p>}
          </Fold>
        )}

        {center && (<>
          <Fold title={`주변 금지 구역 ${list.length}곳`} sub={list.length ? [...new Set(list.map(h => ZONE_NAME[h.k]))].join(' · ') : '150m 안에 자료에 있는 곳이 없어요'} open={open === 'zones'} toggle={flip('zones')}>
            <ul className="items">
              {list.slice(0, 12).map((h, i) => (
                <li key={i}>
                  <span className="ic"><Icon name={ZONE_ICON[h.k]} size={20} /></span>
                  <span><b>{ZONE_NAME[h.k]}{h.n ? ` · ${h.n}` : ''}</b><small>{h.k === 'school' ? '구역 안인지는 표지판으로 확인' : h.gap <= NEAR ? `${where} 30m 안` : '가게에서 150m 안'}{h.k === 'school' && cond.time === 'night' ? ' · 20~8시는 일반 금액' : ''}</small></span>
                  <span className="end">{amount(h.k, cond)}만 원</span>
                </li>
              ))}
              {!list.length && !loading && <li><span><b>150m 안에 자료에 있는 금지 구역이 없어요</b><small>교차로 모퉁이 5m 안과 인도 위는 자료가 없어도 금지예요.</small></span></li>}
            </ul>
            {missing.map(k => <p className="dim gap" key={k}>{ZONE_NAME[k]}: 이 지역은 자료 없음</p>)}
            <p className="dim gap">{KIND_ORDER.filter(k => asOf[k]).map(k => `${ZONE_NAME[k]} ${asOf[k]}${old(asOf[k]) ? ' (오래된 자료)' : ''}`).join(' · ')}{Object.keys(asOf).length ? ' 기준' : ''}</p>
            <p className="dim gap">{!mapLines.length ? '이 지역은 황색선 자료가 없어요. 길가의 황색 실선·점선은 현장에서 확인하세요.'
              : mapLines.some(l => l.k !== 3) ? `지도의 노란 선은 길가의 황색선이에요(서울시 차선 자료${curbs?.asOf ? ` ${yymm(curbs.asOf)}` : ''} 기준). 그 뒤에 새로 그었거나 지운 선은 빠져 있어요.`
              : `지도의 노란 선은 ${curbs?.src.join(', ') || '지자체'}가 지정한 주정차 금지 구간이에요${curbs?.asOf ? `(${yymm(curbs.asOf)} 기준)` : ''}. 길을 따라 그은 자료라 가까운 길의 양쪽 길가에 붙여 그렸어요. 그 밖의 길가는 황색 실선인지 현장에서 확인하세요.`}</p>
          </Fold>

          <Fold title={`주변 주차장 ${lots.length}곳`} sub={best ? `가장 가까운 곳은 걸어서 ${walkMin(best.d)}분` : '600m 안에 자료에 있는 곳이 없어요'} open={open === 'lots'} toggle={flip('lots')}>
            <ul className="items">
              {lots.map(l => (
                <li key={`${l.n}${l.d}`}>
                  <span className="ic"><Icon name="parking" size={20} /></span>
                  <span><b>{lotName(l.n)}</b><small>{l.pub ? '공영' : '민영'}{l.street ? ' 노상' : ''} · {feeText(l.fee)} · 걸어서 {walkMin(l.d)}분{l.hours && l.hours !== '~' ? ` · 평일 ${l.hours}` : ''}</small></span>
                  <a className="end" href={kakaoRoute(lotName(l.n), l.p[0], l.p[1])} target="_blank" rel="noopener">길찾기</a>
                </li>
              ))}
              {!lots.length && <li><span><b>자료에 있는 주차장이 없어요</b><small>공공데이터포털의 전국주차장정보표준데이터에 올라온 주차장만 나와요.</small></span></li>}
            </ul>
            {asOf.lot && <p className="dim gap">주차장 자료 {asOf.lot} 기준. 요금과 운영 시간은 바뀔 수 있어요.</p>}
          </Fold>

          <Fold title="조건 바꾸기" sub={condText(cond)} open={open === 'cond'} toggle={flip('cond')}>
            <div className="cond-set">
              <Seg label="차종" value={cond.vehicle} set={v => changeCond({ ...cond, vehicle: v })} options={[['car', '승용차'], ['van', '승합차']]} />
              <Seg label="시간대" value={cond.time} set={v => changeCond({ ...cond, time: v })} options={[['day', '8~20시'], ['night', '20~8시']]} />
              <Seg label="머무는 시간" value={cond.stay} set={v => changeCond({ ...cond, stay: v })} options={[['short', '2시간 안'], ['long', '2시간 넘게']]} />
            </div>
          </Fold>
        </>)}

        <Fold title="가는 날 캘린더에 넣기" sub="전날 저녁에 이 화면을 다시 알려 줘요" open={open === 'cal'} toggle={flip('cal')}>
          <p className="sub">{data.name} · {short}{best ? ` · 댈 곳 ${lotName(best.n)}(${feeText(best.fee)})` : ''}</p>
          <p className="gap"><label className="sub">가는 날 <input type="date" className="pill" value={day} onChange={e => setDay(e.target.value)} /></label></p>
          <p className="pills gap">
            <a className="pill" href={calLinks.google} target="_blank" rel="noopener">구글 캘린더에 담기</a>
            <a className="pill" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(calLinks.ics)}`} download={`${data.name}.ics`}>.ics 파일 받기</a>
          </p>
        </Fold>

        <button className="fold-head" onClick={share}><span><b>같이 가는 사람에게 보내기</b></span><Icon name="share" size={20} /></button>
        {center && (pin
          ? <button className="fold-head" onClick={unpin}><span><b>내가 찍은 문 자리 지우기</b><small>{posText}</small></span><Icon name="close" size={20} /></button>
          : <button className="fold-head" onClick={startPin}><span><b>가게 위치가 다른가요?</b><small>{posText}</small></span><Icon name="right" size={20} /></button>)}
      </div>
      <p className="dim gap" role="status">{said}</p>

      {data.ai && <SourceLine entity={data.ai.slug} week={data.ai.week} note="AI 추천은 GenRank.com이 매주 측정한 자료입니다" />}
      <Notice>과태료는 도로교통법 시행령의 기준 금액이에요. 실제 부과는 현장의 표지와 노면 표시, 단속 기관의 판단을 따릅니다. 교차로 모퉁이와 인도 위는 자료가 없어도 금지입니다. <Link href="/method/"><u>판정 기준</u></Link></Notice>
      {!data.ai && <Notice>가게 위치는 소상공인시장진흥공단 상가(상권)정보 {yymm(data.shopsAsOf)} 기준입니다. 문을 닫았거나 옮긴 가게가 섞여 있을 수 있습니다.</Notice>}

      <div className="fixed"><div>
        {best ? <a className="btn" href={kakaoRoute(lotName(best.n), best.p[0], best.p[1])} target="_blank" rel="noopener">주차장 길찾기</a>
          : center ? <a className="btn" href={kakaoMap(data.name, center[0], center[1])} target="_blank" rel="noopener">카카오맵에서 주변 주차장 찾기</a>
          : <Link className="btn" href={`/pick/?n=${encodeURIComponent(data.name)}${data.ai ? `&e=${encodeURIComponent(data.ai.slug)}` : ''}`}>지도에서 자리 직접 고르기</Link>}
      </div></div>
    </main>
  );
}

function Fold({ title, sub, open, toggle, children }: { title: string; sub?: string; open: boolean; toggle: () => void; children: React.ReactNode }) {
  return (
    <section className="fold">
      <button className="fold-head" aria-expanded={open} onClick={toggle}><span><b>{title}</b>{sub && <small>{sub}</small>}</span><Icon name="down" size={20} /></button>
      <div className="fold-body" hidden={!open}>{children}</div>
    </section>
  );
}
function Seg<T extends string>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="pills" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} className="pill" aria-pressed={value === v} onClick={() => set(v)}>{text}</button>)}
    </div>
  );
}
