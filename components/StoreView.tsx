'use client';
// 답 화면. 첫 화면과 같은 짜임이다: 얼마인지 한 줄, 지도와 그 위에 얹은 딱지 한 장, 친구에게 보내기. 지도에서 차를 옮겨 볼 수 있고, 그 아래에 대신 댈 곳이 있다.
// AI가 한 말, 주변 금지 구역, 주차장 목록, 조건은 접어 두고 누를 때만 편다.
// AI가 추천한 가게(/e/, /s/?e=)와 그 밖의 가게(/s/?n=)가 같은 화면을 쓴다.
// 주소에 ?sent=1&d=2027-01-02T19 가 붙어 있으면 받은 딱지다. 누가 언제 가는 가게의 딱지인지 먼저 말하고, 딱지를 쳐서 넘기면 값이 바뀌고 댈 곳이 나온다.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { noticeText } from '@/lib/ai';
import { lineAmount, type CurbKind } from '@/lib/curb';
import { carText } from '@/lib/carText';
import { DEFAULT_COND, ONE_MINUTE, ZONE_NAME, amount, condText, type Cond } from '@/lib/fines';
import { meters, walkMin, type LngLat } from '@/lib/geo';
import { MAP_RADIUS, NEAR, hitsAt, lotName, type Lot, type Zone } from '@/lib/judge';
import { leanOk } from '@/lib/lean';
import { NEARBY } from '@/lib/look';
import { absolute, calendar, kakaoMap, kakaoRoute, qPath, sentPath } from '@/lib/links';
import { SAY, SLOW_MS, isStale } from '@/lib/load';
import { addRecent, getCond, getPin, isSaved, keepStore, setCond as saveCond, setPin, toggleStore, winTicket } from '@/lib/local';
import { sendReply, sendTicket, ticketText, TORN } from '@/lib/send';
import type { StoreLine, StorePage } from '@/lib/site';
import { glue, nb } from '@/lib/text';
import { LEAF_NAME, type Cand, type Cover } from '@/lib/types';
import { useAppoint } from '@/lib/useAppoint';
import { heardSay, sentSay, useDue } from '@/lib/useDue';
import { askLines, lotLines, remindText, sentLines } from '@/lib/verdict';
import { KIND_ORDER, useAround } from '@/lib/useAround';
import { condAt, dayWord, firstWhen, formatWhen, hoursText, lotFor, remind, whenText } from '@/lib/when';
import AiSheet from './AiSheet';
import { Back } from './Back';
import BigTicket, { HitHint, feeText, nearSay, type Slap } from './BigTicket';
import type { CarInfo, MapApi } from './DoorMap';
import SendSheet from './SendSheet';
import WhenSheet from './WhenSheet';
import MiniMap from './MiniMap';
import replies from '@/data/replies.json';
import { Dots, Icon, Legend, Logo, Notice, Origin, Reply, Say, SourceLine, StoreRow, ZONE_ICON, curbsNear } from './ui';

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
type Sec = 'ai' | 'zones' | 'lots' | 'cond';
const BUILT = '2027-01-01', FIRST = firstWhen(BUILT);                                                     // 처음 값은 내일 저녁 7시. 화면이 뜨면 이 기기의 내일로 바뀐다

const yymm = (d: string) => (d ? `${d.slice(0, 4)}년 ${+d.slice(5, 7)}월` : '');
const old = (d: string) => !!d && Date.now() - Date.parse(d) > 365 * 86400000;

export default function StoreView({ data }: { data: StoreData }) {
  const [base, setBase] = useState<Cond>(DEFAULT_COND);
  const [open, setOpen] = useState<Sec | null>(null);
  const [tilt, setTilt] = useState(false);
  const [sensor, setSensor] = useState(false);
  const [pin, setPinState] = useState<LngLat | null>(null);
  const [pinning, setPinning] = useState(false);
  const [mapFail, setMapFail] = useState(false);
  const [mapKey, setMapKey] = useState(0);
  const [mapOn, setMapOn] = useState(false);
  const [slow, setSlow] = useState(false);
  const [saved, setSaved] = useState(false);
  const [said, setSaid] = useState('');
  const [carSay, setCarSay] = useState('');
  const [sheet, setSheet] = useState(false), [torn, setTorn] = useState(false), [box, setBox] = useState(false);      // box: 고지서를 보낼 AI를 고르는 중
  const [sent, setSent] = useState(false);
  const [back, setBack] = useState(false);
  const [hit, setHit] = useState(0);                                  // 차가 가게 앞 길가에 와서 선 횟수. 딱지를 다시 찍는다
  const [stale, setStale] = useState(false);
  const [slap, setSlap] = useState<Slap | null>(null);                // 휴대폰이 움직임을 읽는가
  const appoint = useAppoint(FIRST, BUILT), { now, today, when, setWhen, table } = appoint;
  const api = useRef<MapApi | null>(null);
  const mapBox = useRef<HTMLDivElement>(null);
  const wantLot = useRef(false);

  const cond = useMemo(() => (when ? condAt(base, when) : base), [base, when?.day, when?.hour]);      // 가는 때를 정했으면 그 시간의 값으로 본다. 값이 같으면 같은 것을 넘겨 지도가 다시 그리지 않게 한다
  const { center, pos, zones, lots, asOf, cover, loading, range, mapZones, mapLots, mapLines, curbs, doorHit, doorLine, missing, v } = useAround(data, pin, cond);

  // 기기에 둔 조건과 문 자리, 주소에 적힌 상태를 읽는다
  useEffect(() => {
    setBase(getCond()); setSaved(isSaved(data.key));
    const p = getPin(data.key); if (p) setPinState(p);
    const q = new URLSearchParams(location.search);
    if (q.get('view') === 'tilt') setTilt(true);
    if (q.get('view') === 'card') setSheet(true);
    if (q.get('sent')) setSent(true);
    if (q.get('demo') === 'nomap') setMapFail(true);
    setStale(q.get('demo') === 'stale' || (!!data.ai && isStale(data.ai.week)));
    wantLot.current = q.get('spot') === 'lot';
  }, [data.key]);   // eslint-disable-line react-hooks/exhaustive-deps

  // 지도가 3초 넘게 안 뜨면 느리다고 알린다. 15초가 넘으면 지도 부품이 못 불러왔다고 알려 온다.
  useEffect(() => {
    setSlow(false);
    if (!center || mapOn || mapFail) return;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [!!center, mapOn, mapFail, mapKey]);   // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => (center ? hitsAt(center, zones, MAP_RADIUS) : []), [center, zones]);
  // 같은 구역을 한 줄로 모은다: "버스정류소 6곳 · 가게에서 150m 안 · 을지로3가, 을지로3가역12번출구". 가까운 것이 먼저다
  const kinds = useMemo(() => {
    const m = new Map<string, { k: (typeof list)[number]['k']; near: boolean; many: number; names: Set<string> }>();
    for (const h of list) { const near = h.gap <= NEAR, key = `${h.k}|${near}`, one = m.get(key) ?? { k: h.k, near, many: 0, names: new Set<string>() }; one.many++; if (h.n) one.names.add(h.n); m.set(key, one); }
    return [...m.values()].sort((a, b) => +b.near - +a.near);
  }, [list]);
  // 대신 댈 곳: 가는 때를 정했으면 그 시간에 여는 가장 가까운 주차장
  const alt = when ? lotFor(lots, when, table) : lots[0] ? { lot: lots[0], open: null, text: '' } : null;
  const best = alt?.lot ?? null, hours = alt && when ? hoursText(alt, when) : '';
  const where = pos === 'door' ? (doorHit && doorHit.gap > 15 ? '가게 문에서 30m 안' : '가게 문 앞') : '가게 건물 둘레';
  const doorFine = doorHit ? amount(doorHit.k, base) : 0, lineFine = lineAmount(base);

  useEffect(() => { if (center) addRecent({ key: data.key, name: data.name, path: data.path, where: data.sub, door: doorHit ? doorFine : loading ? null : doorLine ? lineFine : 0, at: Date.now() }); }, [data.key, !!center, doorHit?.k, loading, doorLine]);   // eslint-disable-line react-hooks/exhaustive-deps

  const changeCond = (c: Cond) => { setBase(c); saveCond(c); };
  const save = () => { const on = toggleStore({ key: data.key, name: data.name, path: data.path, where: data.sub, door: doorHit ? doorFine : center ? (doorLine ? lineFine : 0) : null, at: Date.now() }); setSaved(on); setSaid(on ? '저장했어요.' : '저장을 풀었어요.'); };
  const lotSay = best ? `${lotName(best.n)}, 걸어서 ${walkMin(best.d)}분` : '';
  const answered = replies.find(r => r.slug === data.ai?.slug);            // 이 가게의 딱지를 먼저 받아 본 AI의 답
  const { due, toAi, billed, put } = useDue(data, v, today, sent);        // due: 받는 이(추천만 하고 과태료라는 말은 하지 않은 AI)
  const card = { name: data.name, v, when: whenText(when ?? firstWhen(today), today), url: absolute(sentPath(data.path, formatWhen(when ?? firstWhen(today)))), ai: !!due?.many };
  const share = async (pulled = false) => { setTorn(false); const r = await sendTicket(card, pulled); if (r === TORN) setTorn(true); else setSaid(r); };
  const reply = async () => setSaid(await sendReply(best ? lotName(best.n) : ''));
  const push = useRef<(() => void) | null>(null), tear = useRef<(() => void) | null>(null), hiding = sent && !back;                                // 받은 딱지는 넘기기 전까지 댈 곳을 감춘다
  const tk = useRef<HTMLDivElement>(null);
  const stand = async () => { if (tilt) { setSensor(false); setTilt(false); } else { setTilt(true); setSensor(await leanOk()); } };       // 휴대폰에서는 세우는 만큼 지도가 더 일어선다
  const turnOver = (power?: number) => {                                                                   // 받은 딱지도 넘기면 내 것이 된다
    const over = !back; setBack(over); setCarSay(''); if (over && best) { setTilt(false); setSensor(false); }      // 댈 곳까지의 길은 평면에서 가게와 함께 보인다
    if (over && v.tone === 'fine') winTicket({ key: data.key, name: data.name, path: data.path, won: v.won, fee: alt && alt.open !== false ? alt.lot.fee : null, day: today, ...(alt && alt.open !== false ? { lot: lotName(alt.lot.n), min: walkMin(alt.lot.d) } : {}), ...(data.ai ? { slug: data.ai.slug, ai: data.ai.ai, week: data.ai.week } : {}) });
    setSaid(!over ? '' : `${power ? `${power.toFixed(1)}m/s로 쳐서 ` : ''}${v.tone === 'fine' ? '내 딱지가 됐어요.' : '넘겼어요.'}${sent ? ' 보낸 사람에게 답해 주세요.' : ''}`);
  };
  const toMap = () => mapBox.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const pinHere = (p: LngLat) => { setPin(data.key, p); setPinState(p); setPinning(false); setCarSay(''); setSaid('가게 위치를 바꿨어요. 이 기기에만 저장돼요.'); };
  const unpin = () => { setPin(data.key, null); setPinState(null); setCarSay(''); };
  const startPin = () => { setPinning(true); setSaid('지도에서 가게 문 자리를 눌러 주세요.'); toMap(); };
  const onCar = (c: CarInfo) => { setCarSay(c.mine ? carText(c, cond) : ''); if (c.mine) setSaid(''); };
  const showLot = (l: Lot) => { if (tilt) { setTilt(false); setSensor(false); } setTimeout(() => api.current?.driveTo(l.p), tilt ? 60 : 0); toMap(); };
  // 딱지를 넘기면 지도의 차가 그 주차장으로 가고, 다시 넘기면 가게 앞으로 돌아온다
  const away = useRef(false), lotAt = back && best ? best.p : null;
  useEffect(() => {
    if (!mapOn || mapFail) return;
    if (lotAt) { away.current = true; api.current?.driveTo(lotAt); }
    else if (away.current) { away.current = false; api.current?.goBack(); }
  }, [lotAt?.[0], lotAt?.[1], mapOn, mapFail]);   // eslint-disable-line react-hooks/exhaustive-deps
  const at = when ?? firstWhen(today);
  const cal = calendar(...remindText(data.name, v, whenText(at, today), (!sent || back) && best && { name: lotName(best.n), min: walkMin(best.d), fee: best.fee }), absolute(data.path), remind(at, now).at, now);
  const keep = () => { keepStore({ key: data.key, name: data.name, path: data.path, where: data.sub, door: v.won, at: Date.now(), day: at.day, hour: at.hour }); setSaved(true); setSaid('이 휴대폰에 담아 뒀어요. 첫 화면을 열면 맨 위에 나와요.'); };
  const modelName = (id: string) => data.ai?.models.find(m => m.id === id)?.name ?? id;
  const posText = pin ? '내가 찍은 문 자리 기준이에요' : data.how === 'door' ? '문 위치를 확인한 가게예요' : data.how === 'addr' ? 'AI가 알려 준 주소의 건물 기준이에요' : data.how === 'pick' ? '지도에서 고른 자리 기준이에요' : center ? `건물 기준이에요 · 상가정보 ${yymm(data.shopsAsOf)}` : '';
  const flip = (s: Sec) => () => setOpen(o => (o === s ? null : s));
  const head = (back && lotLines(alt, v)) || (sent ? sentLines(data.name) : askLines(data.name, v, dayWord(at.day, today)));                     // 딱지를 넘기면 제목도 댈 곳의 값으로 바뀐다

  return (
    <main className="page page-store">
      <div className={center ? 'fit' : undefined}>{/* 제목부터 지도 아래 한 줄까지가 아래의 단추 줄 위에 꼭 맞게 들어온다. 남는 높이는 지도가 쓴다 */}
      <div className="top">
        {sent ? <Logo /> : <Back />}
        <button className="mine" onClick={save} aria-pressed={saved}><Icon name={saved ? 'check' : 'bookmark'} size={20} />{saved ? '저장했어요' : '가게 저장'}</button>
      </div>
      {stale && data.ai && <div className="box"><p>{SAY.stale(data.ai.week)}</p><button className="pill" onClick={() => location.reload()}>{SAY.again}</button></div>}

      <header>
        <h1 className="tdy-h">{nb(head[0])}<br />{nb(head[1])}</h1>
        <p className="tdy-sub">{sent && due ? `추천만 하고 그 말은 쏙 뺀 AI ${due.many}곳 앞으로 끊었대요.` : data.sub}</p>
        {data.ai && <Origin of={data.ai} />}
      </header>

      {center && (<>
        <div className={`tdy-stage${sent ? ' got' : ''}`} ref={mapBox} data-back={back || undefined}>
          <div className={`map-wrap tdy-map${mapOn && !mapFail ? ' live' : ''}`}>
            <MiniMap name={data.name} won={v.tone === 'fine' ? v.won : 0} why={v.title} />
            {!mapFail && <DoorMap key={mapKey} center={center} name={data.name} zones={mapZones} lots={mapLots} lines={mapLines} range={range} cond={cond} tilt={tilt} sensor={sensor} told={back} onCar={onCar} api={a => { api.current = a; }} lift={(tk.current?.offsetHeight ?? 134) + 8}
              onReady={() => { setMapOn(true); if (wantLot.current && lots[0]) { wantLot.current = false; api.current?.driveTo(lots[0].p); } }} pin={pin} pinning={pinning} onPin={pinHere} onFail={() => setMapFail(true)}
              arrive={doorHit && ONE_MINUTE.includes(doorHit.k) ? doorHit.p : null} onArrive={() => setHit(h => h + 1)} />}
            <div className="map-ui l" hidden={sent}><button className="chip" onClick={() => setSheet(true)} aria-haspopup="dialog"><Icon name="clock" size={18} />{whenText(at, today)}</button></div>
            <div className="map-ui r" hidden={!mapOn || mapFail || (back && !!best)}><button className="chip" onClick={stand} aria-pressed={tilt}><Icon name={tilt ? 'flat' : 'cube'} size={18} />{tilt ? '평면으로 보기' : '입체로 보기'}</button></div>
            {pinning ? <p className="map-hint">가게 문 자리를 눌러 주세요</p> : sensor && <p className="map-hint lean">휴대폰을 세워 보세요</p>}
            {slow && <Say text={SAY.mapSlow} on="net" />}
          </div>
          <div ref={tk}><BigTicket v={v} alt={alt} when={at} back={back} onFlip={turnOver} hit={hit} noLot={!!cover && !cover.lot} to={due?.to} press={push} memo={sent ? `${whenText(at, today)} 약속` : undefined} onSlap={setSlap} onTear={sent ? undefined : () => share(true)} tear={tear} /></div>
        </div>
        {mapFail && <Say text={SAY.mapFail} more={SAY.mapFailMore} again={() => { setMapFail(false); setMapOn(false); setMapKey(k => k + 1); }} />}
        <p className="tdy-next" role="status">{said || carSay || (sent && back ? '댈 곳을 정했으면 보낸 사람에게 답해 주세요.' : <HitHint slap={slap} near={sent ? '' : nearSay(alt, loading ? '' : cover && !cover.lot ? SAY.noLotData : SAY.noLot)} rest={sent ? '내 딱지도 돼요.' : mapFail ? '' : '지도를 누르면 차가 그리로 가요.'} />)}</p>
        <Legend curbs={curbsNear(center, mapLines)} lot={mapLots.some(l => meters(center, l.p) < NEARBY)} back={back && !!alt && mapOn && !mapFail} school={zones.some(z => z.k === 'school')} />
        {!sent && answered && <Reply r={answered} here />}
      </>)}
      </div>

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
        {data.big && !pin && <button className="nudge" onClick={startPin}><span><b>가게가 많은 큰 건물이에요</b><small>문 자리를 찍으면 더 정확해져요</small></span><Icon name="right" size={18} /></button>}

        <section className="alt" hidden={hiding}>
          <p className="label">대신 여기에 대세요</p>
          {best ? (<>
            <h2 className="h-read">{lotName(best.n)}</h2>
            <p className="sub dots"><Dots of={[`걸어서 ${walkMin(best.d)}분`, alt?.open !== false && feeText(best.fee), best.pub ? '공영' : '민영', best.street && '길가에 대는 노상 주차장']} />{hours && <span className="full">{hours}</span>}</p>
            {!mapFail && <button className="pill gap" onClick={() => showLot(best)}><Icon name="car" size={18} />차를 여기로 보내 보기</button>}
          </>) : loading ? <p className="sub">주차장을 찾는 중이에요</p> : (<>
            <h2 className="h-read">가까운 주차장 자료가 없어요</h2>
            <p className="sub">{cover && !cover.lot ? SAY.noLotData : SAY.noLot}</p>
          </>)}
        </section>
      </>)}

      <div className="folds">
        {center && !sent && toAi && <button className="fold-head" onClick={() => setSheet(true)} aria-haspopup="dialog"><span><b>약속에 담기</b><small>전날 저녁 8시에 이 딱지를 다시 알려 드려요</small></span><Icon name="calendar" size={20} /></button>}
        {data.ai ? (
          <Fold title="AI가 이 가게를 두고 한 말" sub="어떤 질문에 몇 번째로 추천했는지 봐요" open={open === 'ai'} toggle={flip('ai')}>
            {data.ai.qs.map(q => (
              <div key={q.slug}>
                <p className="sub gap">질문 <Link href={qPath(q.slug)}><u>“{q.text}”</u></Link></p>
                {q.by.map(b => (
                  <div className="quote" key={b.model}><b>{modelName(b.model)}</b><small>{b.rank}번째로 추천</small>{b.say && <p>“{glue(b.say)}”</p>}</div>
                ))}
                {q.park.length > 0 && <div className="box"><b>AI가 주차에 대해 한 말</b>{q.park.map((s, i) => <p className="sub" key={i}>“{s}”</p>)}<p className="dim gap">주차 금지 구역이나 과태료는 알려 주지 않았어요.</p></div>}
                <SourceLine entity={data.ai!.slug} question={q.slug} week={data.ai!.week} note="AI가 말한 순서이고 품질 순위가 아닙니다" />
              </div>
            ))}
            {data.ai.mates.length > 0 && (<>
              <p className="label gap">같은 질문에서 AI가 함께 추천한 가게</p>
              <ul className="rows">{data.ai.mates.map(m => <StoreRow key={m.slug} s={m} />)}</ul>
            </>)}
          </Fold>
        ) : (
          <Fold title="근처에서 AI가 추천한 가게" sub="이 가게는 AI 추천 목록에 없어요" open={open === 'ai'} toggle={flip('ai')}>
            <ul className="rows">{(data.near ?? []).map(m => <StoreRow key={m.slug} s={m} />)}</ul>
            {!data.near?.length && <p className="sub gap">가까운 곳에 AI가 추천한 가게가 없어요.</p>}
          </Fold>
        )}

        {center && (<>
          <Fold title={`주변 금지 구역 ${list.length}곳`} sub={list.length ? [...new Set(list.map(h => ZONE_NAME[h.k]))] : '150m 안에 자료에 있는 곳이 없어요'} open={open === 'zones'} toggle={flip('zones')}>
            <ul className="items">
              {kinds.map((h, i) => (
                <li key={i}>
                  <span className="ic"><Icon name={ZONE_ICON[h.k]} size={20} /></span>
                  <span><b>{ZONE_NAME[h.k]} {h.many}곳</b><small className="dots"><Dots of={[h.near ? `${where} 30m 안` : '가게에서 150m 안', h.names.size > 0 && glue(`${[...h.names].slice(0, 2).join(', ')}${h.names.size > 2 ? ` 외 ${h.names.size - 2}곳` : ''}`)]} />{h.k === 'school' && <span className="full">구역 안인지는 표지판으로 확인하세요{cond.time === 'night' && '. 20~8시는 일반 금액이에요'}</span>}</small></span>
                  <span className="end">{amount(h.k, cond)}만 원</span>
                </li>
              ))}
              {!list.length && !loading && <li><span><b>150m 안에 자료에 있는 금지 구역이 없어요</b><small>교차로 모퉁이 5m 안과 인도 위는 자료가 없어도 금지예요.</small></span></li>}
            </ul>
            {missing.map(k => <p className="dim gap" key={k}>{ZONE_NAME[k]}: 이 지역은 자료 없음</p>)}
            {Object.keys(asOf).length > 0 && <p className="dim gap">자료 기준일: {KIND_ORDER.filter(k => asOf[k]).map((k, i) => <Fragment key={k}>{i > 0 && ', '}<span className="keep">{ZONE_NAME[k]} {asOf[k]}{old(asOf[k]) ? '(오래됨)' : ''}</span></Fragment>)}</p>}
            <p className="dim gap">{!mapLines.length ? '이 지역은 황색선 자료가 없어요. 길가의 황색 실선·점선은 현장에서 확인하세요.'
              : mapLines.some(l => l.k !== 3) ? `지도의 노란 선은 길가의 황색선이에요(서울시 차선 자료${curbs?.asOf ? ` ${yymm(curbs.asOf)}` : ''} 기준). 그 뒤에 새로 그었거나 지운 선은 빠져 있어요.`
              : `지도의 노란 선은 ${curbs?.src.join(', ') || '지자체'}가 지정한 주정차 금지 구간이에요${curbs?.asOf ? `(${yymm(curbs.asOf)} 기준)` : ''}. 길을 따라 그은 자료라 가까운 길의 양쪽 길가에 붙여 그렸어요. 그 밖의 길가는 황색 실선인지 현장에서 확인하세요.`}</p>
          </Fold>

          <Fold title={`주변 주차장 ${lots.length}곳`} sub={best ? `가장 가까운 곳은 걸어서 ${walkMin(best.d)}분` : '600m 안에 자료에 있는 곳이 없어요'} open={open === 'lots'} toggle={flip('lots')}>
            <ul className="items">
              {lots.map(l => (
                <li key={`${l.n}${l.d}`}>
                  <span className="ic"><Icon name="parking" size={20} /></span>
                  <span><b>{lotName(l.n)}</b><small>{l.pub ? '공영' : '민영'}{l.street ? ' 노상' : ''} · {feeText(l.fee)}</small><small className="dots"><Dots of={[`걸어서 ${walkMin(l.d)}분`, l.hours && l.hours !== '~' && `평일 ${l.hours}`]} /></small></span>
                  <a className="end" href={kakaoRoute(lotName(l.n), l.p[0], l.p[1])} target="_blank" rel="noopener">길찾기</a>
                </li>
              ))}
              {!lots.length && <li><span><b>자료에 있는 주차장이 없어요</b><small>공공데이터포털의 전국주차장정보표준데이터에 올라온 주차장만 나와요.</small></span></li>}
            </ul>
            {asOf.lot && <p className="dim gap">주차장 자료 {asOf.lot} 기준. 요금과 운영 시간은 바뀔&nbsp;수 있어요.</p>}
          </Fold>

          <Fold title="조건 바꾸기" sub={condText(cond).split(' · ')} open={open === 'cond'} toggle={flip('cond')}>
            <div className="cond-set">
              <Seg label="차종" value={cond.vehicle} set={v => changeCond({ ...cond, vehicle: v })} options={[['car', '승용차'], ['van', '승합차']]} />
              <Seg label="머무는 시간" value={cond.stay} set={v => changeCond({ ...cond, stay: v })} options={[['short', '2시간 안'], ['long', '2시간 넘게']]} />
            </div>
          </Fold>
        </>)}

        {center && (pin
          ? <button className="fold-head" onClick={unpin}><span><b>내가 찍은 문 자리 지우기</b><small>{posText}</small></span><Icon name="close" size={20} /></button>
          : <button className="fold-head" onClick={startPin}><span><b>가게 위치가 다른가요?</b><small>{posText}</small></span><Icon name="right" size={20} /></button>)}
      </div>

      {data.ai && <SourceLine entity={data.ai.slug} week={data.ai.week} note="AI 추천은 GenRank.com이 매주 측정한 자료입니다" />}
      <Notice>과태료는 도로교통법 시행령의 기준 금액이에요. 실제 부과는 현장의 표지와 노면 표시, 단속 기관의 판단을 따릅니다. 교차로 모퉁이와 인도 위는 자료가 없어도 금지입니다. <Link href="/method/"><u>판정 기준</u></Link></Notice>
      {!data.ai && <Notice>가게 위치는 소상공인시장진흥공단 상가(상권)정보 {yymm(data.shopsAsOf)} 기준입니다. 문을 닫았거나 옮긴 가게가 섞여 있을 수 있습니다.</Notice>}

      {torn && <SendSheet name={data.name} text={ticketText(card)} onSend={() => share()} onClose={() => setTorn(false)} />}
      {box && due && <AiSheet boxes={due.boxes} name={data.name} v={v} text={to => noticeText(to, { name: data.name, where: data.sub.split(' · ').pop() ?? '', v, when: whenText(at, today), week: data.ai!.week })} sent={billed} onSent={to => { put(to, false); setSaid(sentSay(to)); }} onHeard={(to, off) => { put(to, off); setSaid(heardSay(to, off)); setBox(false); setHit(h => h + 1); }} onClose={() => setBox(false)} />}
      {sheet && <WhenSheet when={at} today={today} now={now} v={v} spot={[lotSay, hours]} cal={cal} name={data.name} onPick={setWhen} onKeep={keep} onClose={() => setSheet(false)} />}

      {/* 아래에 붙은 할 일은 첫 화면과 같다: 검은 단추 하나와 옆의 작은 단추. 받은 사람은 딱지부터 넘기고, 그다음에 답한다 */}
      <div className="fixed"><div className={center && !hiding ? 'got-do' : undefined}>
        {!center ? <Link className="btn" href={`/pick/?n=${encodeURIComponent(data.name)}${data.ai ? `&e=${encodeURIComponent(data.ai.slug)}` : ''}`}>지도에서 자리 직접 고르기</Link>
          : hiding ? <button className="btn" onClick={() => { scrollTo({ top: 0, behavior: 'smooth' }); push.current?.(); }}>딱지 넘기기</button>
          : sent ? <button className="btn" onClick={reply}>넘겼다고 답하기</button>
          : <button className="btn" onClick={() => { tear.current?.(); share(); }}>친구에게 보내기</button>}
        {center && !hiding && (back
          ? <a className="btn soft" href={best ? kakaoRoute(lotName(best.n), best.p[0], best.p[1]) : kakaoMap(data.name, center[0], center[1])} target="_blank" rel="noopener">{!best ? '주차장 찾기' : alt?.open === false ? '여기 위치 보기' : '여기로 길찾기'}</a>
          : toAi ? <button className="btn soft" onClick={() => setBox(true)} aria-haspopup="dialog">AI에게 사과받기</button>
          : <button className="btn soft" onClick={() => setSheet(true)} aria-haspopup="dialog">약속에 담기</button>)}
      </div></div>
    </main>
  );
}

function Fold({ title, sub, open, toggle, children }: { title: string; sub?: string | string[]; open: boolean; toggle: () => void; children: React.ReactNode }) {
  return (
    <section className="fold">
      <button className="fold-head" aria-expanded={open} onClick={toggle}><span><b>{title}</b>{sub && (typeof sub === 'string' ? <small>{sub}</small> : <small className="dots"><Dots of={sub} /></small>)}</span><Icon name="down" size={20} /></button>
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
