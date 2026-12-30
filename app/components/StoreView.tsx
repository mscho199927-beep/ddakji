'use client';
// 가게 화면. AI가 권한 가게(/e/, /s/?e=)와 그 밖의 가게(/s/?n=)가 같은 화면을 쓴다.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { DEFAULT_COND, ONE_MINUTE, ZONE_NAME, ZONE_WHY, amount, condText, type Cond, type ZoneKind } from '@/lib/fines';
import { meters, walkMin, type LngLat } from '@/lib/geo';
import { LOT_RADIUS, MAP_RADIUS, NEAR, band, carAt, doorOf, hitsAt, lotName, lotsNear, type Lot, type Zone } from '@/lib/judge';
import { absolute, calendar, kakaoMap, kakaoRoute, qPath } from '@/lib/links';
import { getCond, getPin, isSaved, setCond as saveCond, setLast, setPin, toggleStore } from '@/lib/local';
import { gridAround } from '@/lib/pack';
import type { StoreLine, StorePage } from '@/lib/site';
import { md } from '@/lib/text';
import { LEAF_NAME, type Cand, type Cover, type Pos } from '@/lib/types';
import { Icon, Notice, SourceLine, StoreRow, ZONE_ICON } from './ui';

const DoorMap = dynamic(() => import('./DoorMap'), { ssr: false });

export type StoreData = {
  key: string; name: string; sub: string; path: string;
  center: LngLat | null; how: 'door' | 'addr' | 'name' | 'shop' | 'pick' | null; big: boolean;
  zones: Zone[]; lots: (Lot & { d: number })[]; cover: Cover[string] | null; asOf: Record<string, string>;
  shopsAsOf: string; cands: Cand[];
  ai: null | Pick<StorePage, 'slug' | 'ai' | 'total' | 'm4' | 't4' | 'week' | 'from4' | 'qs' | 'naver' | 'mates'> & { models: { id: string; name: string }[] };
  near?: StoreLine[];
};

const KIND_ORDER: ZoneKind[] = ['bus', 'cross', 'hydrant', 'school'];
const feeText = (fee: number | null) => (fee === null ? '요금 확인 안 됨' : fee === 0 ? '무료' : `2시간 ${fee.toLocaleString()}원`);
const yymm = (d: string) => (d ? `${d.slice(0, 4)}년 ${+d.slice(5, 7)}월` : '');
const old = (d: string) => !!d && Date.now() - Date.parse(d) > 365 * 86400000;

export default function StoreView({ data }: { data: StoreData }) {
  const [cond, setCondState] = useState<Cond>(DEFAULT_COND);
  const [openCond, setOpenCond] = useState(false);
  const [tilt, setTilt] = useState(false);
  const [sensor, setSensor] = useState(false);
  const [car, setCar] = useState<LngLat | null>(null);
  const [pin, setPinState] = useState<LngLat | null>(null);
  const [pinning, setPinning] = useState(false);
  const [tab, setTab] = useState<'zones' | 'lots' | 'ai'>('zones');
  const [mapFail, setMapFail] = useState(false);
  const [mapKey, setMapKey] = useState(0);
  const [saved, setSaved] = useState(false);
  const [said, setSaid] = useState('');
  const [cal, setCal] = useState(false);
  const [day, setDay] = useState('');
  const [card, setCard] = useState(false);
  const [stale, setStale] = useState(false);
  const [grid, setGrid] = useState<{ at: LngLat; zones: Zone[]; lots: (Lot & { d: number })[]; asOf: Record<string, string> } | null>(null);

  const center = pin ?? data.center;
  const pos: Pos | null = center ? (pin || data.how === 'door' ? 'door' : 'building') : null;

  // 기기에 둔 조건과 문 자리, 주소에 적힌 상태를 읽는다
  useEffect(() => {
    setCondState(getCond()); setSaved(isSaved(data.key));
    const p = getPin(data.key); if (p) setPinState(p);
    const q = new URLSearchParams(location.search);
    if (q.get('view') === 'tilt') setTilt(true);
    if (q.get('view') === 'card') { setCard(true); setCal(true); }
    if (q.get('demo') === 'nomap') setMapFail(true);
    if (q.get('demo') === 'stale') setStale(true);
    if (q.get('spot') === 'lot' && data.lots[0]) setCar(data.lots[0].p);
    const t = new Date(Date.now() + 86400000); setDay(`${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`);
  }, [data.key, data.lots]);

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

  useEffect(() => { if (center) setLast({ key: data.key, name: data.name, path: data.path, where: data.sub, at: Date.now() }); }, [data.key]);   // eslint-disable-line react-hooks/exhaustive-deps

  const door = useMemo(() => (center ? doorOf(center, zones) : null), [center, zones]);
  const doorHit = door?.hit ?? null;
  const carHit = car ? carAt(car, zones, cond) : null;
  const carLot = car && !carHit ? lots.find(l => meters(car, l.p) <= 14) ?? null : null;
  const around = pos ? band(0, pos) : '';
  const list = useMemo(() => (center ? hitsAt(center, zones, MAP_RADIUS) : []), [center, zones]);

  const changeCond = (c: Cond) => { setCondState(c); saveCond(c); };
  const save = () => { const on = toggleStore({ key: data.key, name: data.name, path: data.path, where: data.sub, door: doorHit ? amount(doorHit.k, cond) : center ? 0 : null, at: Date.now() }); setSaved(on); setSaid(on ? '저장했어요' : '저장을 풀었어요'); };
  const share = async () => {
    const url = absolute(data.path), text = `${data.name} 가기 전에: ${doorHit ? `${around} ${ZONE_NAME[doorHit.k]} 구역, 과태료 ${amount(doorHit.k, cond)}만 원` : '주차할 곳 보기'}`;
    try { if (navigator.share) await navigator.share({ title: data.name, text, url }); else { await navigator.clipboard.writeText(url); setSaid('주소를 복사했어요'); } } catch { /* 닫으면 그만둔다 */ }
  };
  const askSensor = async () => {
    if (sensor) { setSensor(false); return; }
    const E = typeof DeviceOrientationEvent !== 'undefined' ? (DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }) : null;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const mobile = matchMedia('(pointer: coarse)').matches;
    if (!E || reduced || !mobile) { setTilt(t => !t); return; }                   // 센서가 없으면 같은 단추가 [입체]와 같은 일을 한다
    try { if (E.requestPermission && (await E.requestPermission()) !== 'granted') { setTilt(true); return; } setSensor(true); setTilt(true); } catch { setTilt(true); }
  };
  const pinHere = (p: LngLat) => { setPin(data.key, p); setPinState(p); setPinning(false); setCar(null); setSaid('문 자리를 바꿨어요. 이 기기에만 저장돼요'); };
  const unpin = () => { setPin(data.key, null); setPinState(null); setCar(null); };
  const best = lots[0] ?? null;
  const when = day ? new Date(new Date(day + 'T20:00:00').getTime() - 86400000) : new Date();
  const calLinks = calendar(`${data.name} 가는 날: ${best ? `${lotName(best.n)}에 대기` : '주차할 곳 확인'}`, doorHit ? `${around} ${ZONE_NAME[doorHit.k]} 구역이 있어요. 예상 과태료 ${amount(doorHit.k, cond)}만 원.` : '가게 앞 금지 구역을 확인하세요.', absolute(data.path), when);
  const modelName = (id: string) => data.ai?.models.find(m => m.id === id)?.name ?? id;
  const posText = pin ? '내가 찍은 문 자리 기준' : data.how === 'door' ? '문 위치 확인함' : data.how === 'addr' ? 'AI 답에 적힌 주소의 건물 기준' : data.how === 'pick' ? '지도에서 고른 자리 기준' : center ? `건물 기준 · 상가정보 ${yymm(data.shopsAsOf)}` : '';
  const missing = cover ? KIND_ORDER.filter(k => !cover[k]) : [];

  return (
    <main className="page page-store">
      <div className="top">
        <Link href="/" aria-label="첫 화면으로"><Icon name="back" /></Link>
        <button onClick={save} aria-pressed={saved} aria-label={saved ? '저장 풀기' : '저장'}><Icon name={saved ? 'check' : 'bookmark'} /></button>
      </div>
      {stale && data.ai && <div className="box"><b>지난주({md(data.ai.week)}) 자료예요.</b> 이번 주 측정이 올라오면 바뀝니다. <button className="pill gap" onClick={() => location.reload()}>다시 받기</button></div>}

      <header className="store-head">
        <h1 className="h-store">{data.name}</h1>
        <p className="sub">{data.sub}</p>
        {posText && <p className="dim">{posText}</p>}
      </header>

      {data.ai ? (
        <a className="ai-line" href="#ai" onClick={() => setTab('ai')}>
          <span>AI {data.ai.total}곳 중 {data.ai.ai}곳이 말했어요{data.ai.t4 ? ` · 최근 4주 답 ${data.ai.t4}편 중 ${data.ai.m4}편` : ''}</span><Icon name="right" size={18} />
        </a>
      ) : <p className="ai-line"><span>AI 답에는 아직 없는 가게예요</span></p>}

      {!center ? (
        <section className="state">
          <h2 className="h-read">문 앞을 아직 확인하지 못했어요</h2>
          {data.cands.length > 0 ? (<>
            <p className="sub">이름이 같거나 비슷한 가게가 {data.cands.length}곳 있어요. 맞는 곳을 고르면 이 기기에만 기억해요.</p>
            <ul className="rows gap">
              {data.cands.map(c => (
                <li className="row" key={`${c.name}${c.lng}`}><button className="row-main" onClick={() => pinHere([c.lng, c.lat])}><span className="row-text"><b>{c.name}</b><small>{c.dong}</small></span></button><Icon name="right" size={18} /></li>
              ))}
            </ul>
          </>) : <p className="sub">상가정보에서 같은 이름의 가게를 찾지 못했어요. 지도에서 자리를 직접 고르면 그 둘레를 볼 수 있어요.</p>}
          {data.ai?.naver && <p className="gap"><a className="pill" href={data.ai.naver} target="_blank" rel="noopener">AI 답이 인용한 네이버 지도에서 보기 <Icon name="arrow" size={16} /></a></p>}
        </section>
      ) : (<>
        <div className="map-wrap">
          {mapFail ? (
            <div className="map-fail"><p><b>지도를 불러오지 못했어요.</b><br />과태료 자리와 주차장은 아래 목록에서 볼 수 있어요.</p><button className="pill" onClick={() => { setMapFail(false); setMapKey(k => k + 1); }}>다시 불러오기</button></div>
          ) : (<>
            <DoorMap key={mapKey} center={center} name={data.name} zones={zones} lots={lots} cond={cond} tilt={tilt} sensor={sensor} car={car} onCar={setCar} pin={pin} pinning={pinning} onPin={pinHere} onFail={() => setMapFail(true)} />
            <div className="map-ui l"><div className="seg" role="group" aria-label="지도 보기">
              <button aria-pressed={!tilt} onClick={() => { setSensor(false); setTilt(false); }}>평면</button>
              <button aria-pressed={tilt} onClick={() => { setSensor(false); setTilt(true); }}>입체</button>
            </div></div>
            <div className="map-ui r"><button className="chip" aria-pressed={sensor} onClick={askSensor}><Icon name="cube" size={18} />{sensor ? '세워 보는 중' : '세워 보기'}</button></div>
            <p className="map-hint">{pinning ? '지도를 눌러 문 자리를 찍어 주세요' : '차를 끌어 보세요'}</p>
          </>)}
        </div>

        {data.big && !pin && <div className="box"><b>큰 건물이에요. 문 자리를 찍어 주세요.</b> 가게가 30곳 넘게 든 건물이라 이 좌표가 문 자리라고 보기 어려워요. <button className="pill gap" onClick={() => setPinning(true)}>문 자리 찍기</button></div>}

        <section className="read" aria-live="polite">
          {car && carHit ? (<>
            <div><small>여기에 세우면</small><h2 className="h-read">{carHit.k === 'school' ? '어린이 보호구역일 수 있어요' : ZONE_WHY[carHit.k]}</h2><p>{carHit.k === 'school' ? '노면 표시를 확인하세요. 맞다면 과태료가 세 배예요.' : '1분만 서 있어도 신고 대상이에요'}</p></div>
            <Stamp key={`${carHit.k}${amount(carHit.k, cond)}`} top="예상 과태료" value={`${amount(carHit.k, cond)}만 원`} />
          </>) : car && carLot ? (<>
            <div><small>여기에 대면</small><h2 className="h-read">{lotName(carLot.n)}</h2><p>{feeText(carLot.fee)} · 가게까지 걸어서 {walkMin(carLot.d)}분</p></div>
            <Stamp off top="주차장" value={carLot.fee === 0 ? '무료' : carLot.fee === null ? '확인' : `${carLot.fee.toLocaleString()}원`} />
          </>) : car ? (<>
            <div><small>여기에 세우면</small><h2 className="h-read">값을 매길 근거가 없어요</h2><p>대도 된다는 뜻은 아니에요. 표지와 노면 표시를 확인하세요.</p></div>
            <Stamp off top="이 자리" value="근거 없음" />
          </>) : loading ? (
            <div><h2 className="h-read">이 둘레의 금지 구역을 불러오는 중이에요</h2></div>
          ) : doorHit ? (<>
            <div><small>{data.name}</small><h2 className="h-read">{around}에 {ZONE_NAME[doorHit.k]}{doorHit.k === 'school' ? '일 수 있는 곳이' : ' 구역이'} 있어요</h2><p>{pos === 'building' ? '건물 기준이에요. 문 자리를 찍으면 더 정확해져요.' : ZONE_WHY[doorHit.k]}</p></div>
            <Stamp top="예상 과태료" value={`${amount(doorHit.k, cond)}만 원`} />
          </>) : (<>
            <div><small>{data.name}</small><h2 className="h-read">가까운 금지 구역 없음</h2><p>{around} 30m 안에 자료에 있는 금지 구역이 없어요.{missing.length ? ` ${missing.map(k => ZONE_NAME[k]).join(', ')}은 이 지역 자료가 없어요.` : ''}</p></div>
            <Stamp off top={pos === 'door' ? '문 앞' : '건물 둘레'} value="없음" />
          </>)}
        </section>

        <div className="cond"><span>{condText(cond)}</span><button onClick={() => setOpenCond(o => !o)} aria-expanded={openCond}>조건 바꾸기</button></div>
        {openCond && (
          <div className="cond-set">
            <Seg label="차종" value={cond.vehicle} set={v => changeCond({ ...cond, vehicle: v })} options={[['car', '승용차'], ['van', '승합차']]} />
            <Seg label="시간대" value={cond.time} set={v => changeCond({ ...cond, time: v })} options={[['day', '8~20시'], ['night', '20~8시']]} />
            <Seg label="머무는 시간" value={cond.stay} set={v => changeCond({ ...cond, stay: v })} options={[['short', '2시간 안'], ['long', '2시간 넘게']]} />
          </div>
        )}
      </>)}

      <div className="todo">
        <button className="pill" onClick={() => setCal(c => !c)} aria-expanded={cal}><Icon name="calendar" size={18} />캘린더</button>
        <button className="pill" onClick={share}><Icon name="share" size={18} />보내기</button>
        <button className="pill" onClick={save} aria-pressed={saved}><Icon name="bookmark" size={18} />{saved ? '저장됨' : '저장'}</button>
      </div>
      <p className="dim gap" role="status">{said}</p>
      {cal && (
        <div className="box">
          <b>{card ? '출발 전 한 장' : '가는 날을 캘린더에 담기'}</b>
          <p className="sub">{data.name} · {doorHit ? `${around} ${ZONE_NAME[doorHit.k]} ${amount(doorHit.k, cond)}만 원` : center ? '가까운 금지 구역 없음' : '위치 확인 안 됨'}{best ? ` · 댈 곳 ${lotName(best.n)}(${feeText(best.fee)})` : ''}</p>
          <p className="gap"><label className="sub">가는 날 <input type="date" className="pill" value={day} onChange={e => setDay(e.target.value)} /></label></p>
          <p className="pills gap">
            <a className="pill" href={calLinks.google} target="_blank" rel="noopener">구글 캘린더에 담기</a>
            <a className="pill" href={`data:text/calendar;charset=utf-8,${encodeURIComponent(calLinks.ics)}`} download={`${data.name}.ics`}>.ics 파일 받기</a>
          </p>
          <p className="dim gap">전날 저녁 8시에 알리고, 일정의 링크가 이 화면을 다시 엽니다.</p>
        </div>
      )}

      <div className="tabs" role="tablist" id="ai">
        <button role="tab" aria-selected={tab === 'zones'} onClick={() => setTab('zones')}>과태료 자리</button>
        <button role="tab" aria-selected={tab === 'lots'} onClick={() => setTab('lots')}>주차장</button>
        <button role="tab" aria-selected={tab === 'ai'} onClick={() => setTab('ai')}>{data.ai ? 'AI 답변' : '근처 AI 추천'}</button>
      </div>

      <section role="tabpanel" hidden={tab !== 'zones'}>
        {!center ? <p className="sub gap">위치를 정하면 그 둘레의 금지 구역을 보여 드려요.</p> : (<>
          <ul className="items">
            {list.slice(0, 12).map((h, i) => (
              <li key={i}>
                <span className="ic"><Icon name={ZONE_ICON[h.k]} size={20} /></span>
                <span><b>{ZONE_NAME[h.k]}{h.n ? ` · ${h.n}` : ''}</b><small>{h.gap <= NEAR ? (h.k === 'school' ? '어린이 보호구역일 수 있어요. 노면 표시를 확인하세요' : `${around} 30m 안`) : '가게에서 150m 안'}{h.k === 'school' && cond.time === 'night' ? ' · 20~8시는 일반 금액' : ''}</small></span>
                <span className="end">{amount(h.k, cond)}만 원</span>
              </li>
            ))}
            {!list.length && !loading && <li><span><b>150m 안에 자료에 있는 금지 구역이 없어요</b><small>교차로 모퉁이 5m 안과 인도 위는 자료가 없어요. 어디서나 금지입니다.</small></span></li>}
          </ul>
          {missing.map(k => <p className="dim gap" key={k}>{ZONE_NAME[k]}: 이 지역은 자료 없음</p>)}
          <p className="dim gap">{KIND_ORDER.filter(k => asOf[k]).map(k => `${ZONE_NAME[k]} ${asOf[k]}${old(asOf[k]) ? ' (오래된 자료)' : ''}`).join(' · ')}{Object.keys(asOf).length ? ' 기준' : ''}</p>
        </>)}
      </section>

      <section role="tabpanel" hidden={tab !== 'lots'}>
        <ul className="items">
          {lots.map(l => (
            <li key={`${l.n}${l.d}`}>
              <span className="ic"><Icon name="parking" size={20} /></span>
              <span><b>{lotName(l.n)}</b><small>{l.pub ? '공영' : '민영'} · {feeText(l.fee)} · 걸어서 {walkMin(l.d)}분{l.hours && l.hours !== '~' ? ` · 평일 ${l.hours}` : ''}</small></span>
              <a className="end" href={kakaoRoute(lotName(l.n), l.p[0], l.p[1])} target="_blank" rel="noopener">길찾기</a>
            </li>
          ))}
          {!lots.length && <li><span><b>{center ? (cover && !cover.lot ? '이 지역은 주차장 자료가 없어요' : '600m 안에 자료에 있는 주차장이 없어요') : '위치를 정하면 가까운 주차장을 보여 드려요'}</b><small>공공데이터포털의 전국주차장정보표준데이터에 올라온 주차장만 나와요.</small></span></li>}
        </ul>
        {asOf.lot && <p className="dim gap">주차장 자료 {asOf.lot} 기준. 요금과 운영 시간은 바뀔 수 있어요.</p>}
      </section>

      <section role="tabpanel" hidden={tab !== 'ai'}>
        {data.ai ? (<>
          <p className="gap"><b>AI {data.ai.total}곳 가운데 {data.ai.ai}곳이 이 가게를 말했어요.</b></p>
          {data.ai.qs.map(q => (
            <div key={q.slug}>
              <p className="sub gap">질문 <Link href={qPath(q.slug)}><u>“{q.text}”</u></Link> · {LEAF_NAME[q.leaf] ?? q.leaf}</p>
              {q.by.map(b => (
                <div className="quote" key={b.model}><b>{modelName(b.model)}</b><small>답에서 {b.rank}번째로 말함</small>{b.say && <p>“{b.say}”</p>}</div>
              ))}
              {q.park.length > 0 && <div className="box"><b>이 가게를 말하며 주차를 말한 구절</b>{q.park.map((s, i) => <p className="sub" key={i}>“{s}”</p>)}<p className="dim gap">AI 답에는 주정차 금지 구역이나 과태료 이야기가 없었어요.</p></div>}
              <SourceLine entity={data.ai!.slug} question={q.slug} week={data.ai!.week} note="AI가 답에서 말한 순서이고 품질 순위가 아닙니다" />
            </div>
          ))}
          {data.ai.naver && <p className="gap"><a className="pill" href={data.ai.naver} target="_blank" rel="noopener">AI 답이 인용한 네이버 지도 <Icon name="arrow" size={16} /></a></p>}
          {data.ai.mates.length > 0 && (<>
            <h2 className="h-sec">같은 질문에서 AI가 함께 말한 가게</h2>
            <ul className="rows">{data.ai.mates.map(m => <StoreRow key={m.slug} s={m} total={data.ai!.total} />)}</ul>
          </>)}
        </>) : (<>
          <ul className="rows gap">{(data.near ?? []).map(m => <StoreRow key={m.slug} s={m} />)}</ul>
          {!data.near?.length && <p className="sub gap">가까운 곳에 AI가 권한 가게가 없어요.</p>}
        </>)}
      </section>

      <Notice>과태료는 도로교통법 시행령의 기준 금액이고, 실제 부과는 현장의 표지와 노면 표시, 단속 기관의 판단을 따릅니다. 이 화면에 없는 금지 구역도 있습니다. 교차로 모퉁이와 인도 위는 자료가 없어도 금지입니다.</Notice>
      {!data.ai && <Notice>가게 위치는 소상공인시장진흥공단 상가(상권)정보 {yymm(data.shopsAsOf)} 기준입니다. 문을 닫았거나 옮긴 가게가 섞여 있을 수 있습니다.</Notice>}
      {center && <p className="notice">{pin ? <button onClick={unpin}><u>내가 찍은 문 자리 지우기</u></button> : <button onClick={() => { setPinning(true); setSaid('지도를 눌러 문 자리를 찍어 주세요'); }}><u>가게 위치가 다른가요?</u></button>} · <Link href="/method/"><u>판정 기준 보기</u></Link></p>}

      <div className="fixed"><div>
        {best ? <a className="btn" href={kakaoRoute(lotName(best.n), best.p[0], best.p[1])} target="_blank" rel="noopener">{lotName(best.n)} 길찾기</a>
          : center ? <a className="btn" href={kakaoMap(data.name, center[0], center[1])} target="_blank" rel="noopener">카카오맵에서 주변 주차장 찾기</a>
          : <Link className="btn" href={`/pick/?n=${encodeURIComponent(data.name)}${data.ai ? `&e=${encodeURIComponent(data.ai.slug)}` : ''}`}>지도에서 자리 직접 고르기</Link>}
      </div></div>
    </main>
  );
}

function Stamp({ top, value, off }: { top: string; value: string; off?: boolean }) {
  return (
    <div className={`stamp in${off ? ' off' : ''}`}>
      <svg viewBox="0 0 56 42" aria-hidden="true"><path d="M8 1.5h40A6.5 6.5 0 0 1 54.5 8v7a6 6 0 0 0 0 12v7a6.5 6.5 0 0 1-6.5 6.5H8A6.5 6.5 0 0 1 1.5 34v-7a6 6 0 0 0 0-12V8A6.5 6.5 0 0 1 8 1.5z" vectorEffect="non-scaling-stroke" /></svg>
      <small>{top}</small><b>{value}</b>
    </div>
  );
}
function Seg<T extends string>({ label, value, set, options }: { label: string; value: T; set: (v: T) => void; options: [T, string][] }) {
  return (
    <div className="pills" role="group" aria-label={label}>
      {options.map(([v, text]) => <button key={v} className="pill" aria-pressed={value === v} onClick={() => set(v)}>{text}</button>)}
    </div>
  );
}

