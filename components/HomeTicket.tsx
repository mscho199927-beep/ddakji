'use client';
// 첫 화면의 딱지. 열자마자 가게 한 곳의 답이 나온다: 차가 가게 앞 길가로 달려와 서면 딱지가 붙고, 휴대폰을 탁 내려치면 딱지가 넘어가며 차가 댈 곳으로 간다.
// 맛집을 고른 사람이 전날 밤에 열어, 차를 가져오는 친구에게 떼어 보낸다. 약속에 담아 둔 가게가 있으면 그 가게가 먼저, 동네를 정해 두었으면 그 동네의 오늘 딱지가, 없으면 빌드 때 고른 오늘의 가게가 나온다. 글과 링크는 빌드 때 HTML에 들어가고 지도는 그 뒤에 얹는다.
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { dueSay, noticeText } from '@/lib/ai';
import { carText } from '@/lib/carText';
import { DEFAULT_COND, ONE_MINUTE, type Cond } from '@/lib/fines';
import { walkMin, type LngLat } from '@/lib/geo';
import { lotName } from '@/lib/judge';
import { leanOk } from '@/lib/lean';
import { HOME } from '@/lib/look';
import { SAY, SLOW_MS, isStale } from '@/lib/load';
import { absolute, calendar, kakaoMap, kakaoRoute, sentPath } from '@/lib/links';
import { getCond, getPin, myRegions, myStores, getWon, keepStore, nextVisit, winTicket } from '@/lib/local';
import { siteJson } from '@/lib/pack';
import { sendTicket, ticketText, TORN } from '@/lib/send';
import type { Hoods } from '@/lib/site';
import { loadAiStore, loadPath } from '@/lib/storeData';
import { nb } from '@/lib/text';
import { useAppoint } from '@/lib/useAppoint';
import { heardSay, sentSay, useDue } from '@/lib/useDue';
import { askLines, lotLines, remindText } from '@/lib/verdict';
import { useAround } from '@/lib/useAround';
import { condAt, dayText, dayWord, formatWhen, hoursText, lotFor, remind, whenText, type Weekend, type When } from '@/lib/when';
import AiSheet from './AiSheet';
import BigTicket, { HitHint, nearSay, type Slap } from './BigTicket';
import FirstMap, { type Drawn } from './FirstMap';
import type { MapApi } from './DoorMap';
import MiniMap from './MiniMap';
import type { StoreData } from './StoreView';
import SendSheet from './SendSheet';
import WhenSheet from './WhenSheet';
import { Icon, Legend, Origin, Say, curbsNear } from './ui';

const DoorMap = dynamic(() => import('./DoorMap'), { ssr: false });

export default function HomeTicket({ data, first, builtDay, weekend, scene, reply }: { data: StoreData; first: When; builtDay: string; weekend: Weekend; scene: Drawn | null; reply: { to: string; before: string } }) {      // reply: 이 딱지를 먼저 받아 본 AI와, 그 AI가 거둬들인 말(data/replies.json)
  const [mine, setMine] = useState<{ data: StoreData; day?: string; hood?: string } | null>(null);        // 약속에 담아 둔 가게. hood가 있으면 그 동네의 오늘 딱지
  const [guest, setGuest] = useState<StoreData | null>(null);                             // 주소에 ?e={slug} 가 있으면 그 가게로 첫 화면을 연다
  const [other, setOther] = useState(false);                                              // 내 것 대신 오늘의 가게를 보고 있는가
  const { now, today, when: asked, setWhen, table } = useAppoint(first, builtDay, weekend);
  const [base, setBase] = useState<Cond>(DEFAULT_COND);
  const [pin, setPin] = useState<LngLat | null>(null);
  const [on, setOn] = useState(false);                                                    // 지도를 부르기 시작했는가
  const [ready, setReady] = useState(false);
  const [slow, setSlow] = useState(false);
  const [fail, setFail] = useState(false);
  const [gone, setGone] = useState(false);                                                // 담아 둔 가게나 주소로 연 가게를 이번 주 자료에서 못 찾아, 오늘의 가게로 여는 중인가
  const [old, setOld] = useState(false);                                                  // GenRank.com API가 응답하지 않거나 새 측정이 늦어, 받아 둔 지난 답을 보여 주는 중인가
  const [parked, setParked] = useState(false);                                            // 밑그림의 차가 다 섰는가
  const [placed, setPlaced] = useState(false);                                            // 실제 지도의 차가 제자리에 놓였는가
  const [turn, setTurn] = useState(0);                                                    // 지도를 다시 부른 횟수
  const [tilt, setTilt] = useState(false);
  const [sensor, setSensor] = useState(false);
  const [back, setBack] = useState(false);
  const [hit, setHit] = useState(0);
  const [sheet, setSheet] = useState(false), [torn, setTorn] = useState(false), [box, setBox] = useState(false);                              // torn: 뜯은 딱지를 들고 보낼 친구를 고르는 중, box: 고지서를 보낼 AI를 고르는 중
  const [said, setSaid] = useState(''), [carSay, setCarSay] = useState('');                  // carSay: 지도에서 차를 옮겨 세운 자리가 어떤 곳인지
  const [slap, setSlap] = useState<Slap | null>(null);                                    // 휴대폰이 움직임을 읽는가
  const [many, setMany] = useState(0);                                                    // 넘겨서 내 것이 된 딱지 수

  const cur = guest ?? (mine && !other ? mine.data : data), when = asked ?? first, cond = useMemo(() => condAt(base, when), [base, when.day, when.hour]);      // 값이 같으면 같은 것을 넘긴다. 지도가 그때마다 다시 그리지 않게
 
  const a = useAround(cur, pin, cond, on), { v, center } = a, alt = lotFor(a.lots, when, table), { due, toAi, billed, put } = useDue(cur, v, today);      // due: 받는 이(추천만 하고 과태료라는 말은 하지 않은 AI), toAi: 그 가운데 고지서를 보낼 대화창이 있는 곳이 있는가

  const drawn = scene && !pin && cur.key === data.key ? scene : null, live = ready && !fail && (!drawn || (parked && placed));       // 밑그림이 있으면 그 차가 다 선 뒤에 실제 지도를 겹쳐 띄운다

  useEffect(() => {
    setBase(getCond()); setMany(getWon().length);
    const slug = new URLSearchParams(location.search).get('e'), day = new Date(Date.now() + 9 * 3600000).toISOString().slice(0, 10);
    const next = slug ? null : nextVisit(myStores(), day);                                // 담아 둔 내 약속의 딱지로 연다
    const hood = slug || next ? undefined : myRegions()[0];                               // 없으면 내가 고른 동네의 딱지로 연다
    if (slug) loadAiStore(slug).then(d => (d ? setGuest(d) : setGone(true))).catch(() => setGone(true));
    if (next) loadPath(next.path).then(d => { if (!d) { setGone(true); return; } setMine({ data: d, day: next.day }); if (next.day) setWhen({ day: next.day, hour: next.hour ?? 19 }); }).catch(() => setGone(true));
    if (hood) siteJson<Hoods>('today.json').then(t => {                                    // 사흘치 가운데 오늘 것
      const list = t.hoods[hood.slug], one = list?.[Math.min(Math.max(Math.round((Date.parse(day) - Date.parse(t.day)) / 86400000), 0), list.length - 1)];
      return one ? loadAiStore(one) : null;
    }).then(d => d && setMine({ data: d, hood: hood.name })).catch(() => undefined);
    const demo = new URLSearchParams(location.search).get('demo');                         // 안 될 때의 화면을 일부러 보는 주소: ?demo=nomap, ?demo=stale
    setOld(demo === 'stale' || (!!data.ai && isStale(data.ai.week)));
    if (demo === 'nomap') { setFail(true); return; }
    const go = () => setOn(true), idle = window.requestIdleCallback as typeof window.requestIdleCallback | undefined;                       // 글이 먼저 보이고, 손이 비면 지도를 부른다
    const t = idle ? idle(go, { timeout: 1200 }) : window.setTimeout(go, 300);
    return () => { if (idle) cancelIdleCallback(t); else clearTimeout(t); };
  }, []);   // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setPin(getPin(cur.key) ?? null); setReady(false); setPlaced(false); setBack(false); }, [cur.key]);
  useEffect(() => {
    setSlow(false);
    if (!on || ready || fail) return;
    const t = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(t);
  }, [on, ready, fail, turn, cur.key]);

  // 딱지를 넘기면 차가 그 주차장으로 달려가고, 다시 넘기면 가게 앞으로 돌아온다. 넘긴 채로 시간을 바꿔 댈 곳이 달라지면 그리로 간다.
  const tear = useRef<(() => void) | null>(null);                                         // 딱지를 뜯는 모습. 아래의 [친구에게 딱지 보내기]를 눌러도 뜯긴다
  const tk = useRef<HTMLDivElement>(null);                                                // 지도 위에 얹은 딱지. 그 높이만큼 지도의 가운데를 위로 올린다
  const api = useRef<MapApi | null>(null), away = useRef(false), lotAt = back && alt ? alt.lot.p : null;
  useEffect(() => {
    if (!ready || fail) return;
    if (lotAt) { away.current = true; api.current?.driveTo(lotAt); }
    else if (away.current) { away.current = false; api.current?.goBack(); }
  }, [lotAt?.[0], lotAt?.[1], ready, fail]);   // eslint-disable-line react-hooks/exhaustive-deps

  const again = () => { setFail(false); setReady(false); setPlaced(false); setOn(true); setTurn(t => t + 1); };
  const stand = async () => {                                                              // 휴대폰에서는 세우는 만큼 지도가 일어서고, 기울기를 못 읽으면 입체로만 바꾼다
    if (tilt) { setSensor(false); setTilt(false); return; }
    setTilt(true); setSensor(await leanOk());
  };
  const lotSay = alt ? `${lotName(alt.lot.n)}, 걸어서 ${walkMin(alt.lot.d)}분` : '', hours = alt ? hoursText(alt, when) : '';
  const cal = calendar(...remindText(cur.name, v, whenText(when, today), back && alt && { name: lotName(alt.lot.n), min: walkMin(alt.lot.d), fee: alt.lot.fee }), absolute(cur.path), remind(when, now).at, now);
  const keep = () => { keepStore({ key: cur.key, name: cur.name, path: cur.path, where: cur.sub, door: v.won, at: Date.now(), day: when.day, hour: when.hour }); setSaid('이 휴대폰에 담아 뒀어요. 다음에 열면 맨 위에 나와요.'); };
  const sent = absolute(sentPath(cur.path, formatWhen(when))), card = { name: cur.name, v, when: whenText(when, today), url: sent, ai: !!due?.many };
  const send = async (pulled = false) => { setTorn(false); const r = await sendTicket(card, pulled); if (r === TORN) setTorn(true); else setSaid(r); };
  const flip = (power?: number) => {                                                       // 딱지치기처럼, 넘긴 딱지는 내 것이 된다
    const over = !back; setBack(over); setCarSay(''); if (over && alt) { setTilt(false); setSensor(false); }      // 댈 곳까지의 길은 평면에서 가게와 함께 보인다
    if (over && v.tone === 'fine') setMany(winTicket({ key: cur.key, name: cur.name, path: cur.path, won: v.won, fee: alt && alt.open !== false ? alt.lot.fee : null, day: today, ...(alt && alt.open !== false ? { lot: lotName(alt.lot.n), min: walkMin(alt.lot.d) } : {}), ...(cur.ai ? { slug: cur.ai.slug, ai: cur.ai.ai, week: cur.ai.week } : {}) }));
    setSaid(!over ? '' : `${power ? `${power.toFixed(1)}m/s로 쳐서 ` : ''}${v.tone === 'fine' ? '내 딱지가 됐어요' : '넘겼어요.'}`);
  };

  const near = !!mine?.hood && !other && !guest, own = !!mine && !mine.hood && !other && !guest;
  const head = (back && lotLines(alt, v)) || askLines(own ? `${mine!.day ? `${dayText(mine!.day, today)} 가는` : '담아 둔'} ${cur.name}` : `AI가 추천한 ${cur.name}`, v, own && mine!.day ? '' : dayWord(when.day, today));      // 딱지를 넘기면 제목도 댈 곳의 값으로 바뀐다
  return (
    <section className="tdy" aria-label={own ? '내 약속의 딱지' : near ? '우리 동네의 오늘 딱지' : '오늘의 딱지'}>
      <h1 className="tdy-h">{nb(head[0])}<br />{nb(head[1])}</h1>
      <p className="tdy-sub">{near ? `${mine!.hood}의 오늘 딱지예요.` : due ? dueSay(due) : '어기기 전날 밤, 차 가져올 친구에게 먼저 보내는 과태료예요.'}{' '}{mine ? <button onClick={() => setOther(o => !o)}>{!other ? '다른 딱지 보기' : mine.hood ? '우리 동네 딱지 보기' : '내 약속 보기'}</button> : <Link href="/search/">갈 가게로 바꾸기</Link>}</p>
      {cur.ai ? <Origin of={cur.ai} /> : <p className="tdy-src">AI 추천 목록에는 없는 가게예요.</p>}

      <div className="tdy-stage" data-back={back || undefined}>
      <div className={`map-wrap tdy-map${live ? ' live' : ''}`}>
        {drawn ? <FirstMap s={drawn} name={cur.name} won={v.won} why={v.title} back={back} onPark={() => { setParked(true); setHit(h => h + 1); }} /> : <MiniMap name={cur.name} won={v.tone === 'fine' ? v.won : 0} why={v.title} />}
        {on && !fail && center && !a.loading && (
          <DoorMap key={`${cur.key}:${turn}`} center={center} name={cur.name} zones={a.mapZones} lots={a.mapLots} lines={a.mapLines} range={a.range} cond={cond} tilt={tilt} sensor={sensor} pin={pin} view={HOME} lift={(tk.current?.offsetHeight ?? 134) + 8} bare told
            arrive={a.doorHit && ONE_MINUTE.includes(a.doorHit.k) ? a.doorHit.p : null} stand={drawn?.stand} onArrive={() => (drawn ? setPlaced(true) : setHit(h => h + 1))} onReady={() => setReady(true)} onFail={() => setFail(true)} onCar={c => { setCarSay(c.mine ? carText(c, cond) : ''); if (c.mine) setSaid(''); }} api={x => { api.current = x; }} />
        )}
        <div className="map-ui l"><button className="chip" onClick={() => setSheet(true)} aria-haspopup="dialog"><Icon name="clock" size={18} />{whenText(when, today)}</button></div>
        <div className="map-ui r" hidden={!live || (back && !!alt)}><button className="chip" onClick={stand} aria-pressed={tilt}><Icon name={tilt ? 'flat' : 'cube'} size={18} />{tilt ? '평면으로 보기' : '입체로 보기'}</button></div>
        {slow && <Say text={SAY.mapSlow} on="net" />}{/* 3초 넘게 느리면 */}
      </div>
      <div ref={tk}><BigTicket v={v} alt={alt} when={when} back={back} onFlip={flip} hit={hit} noLot={!!a.cover && !a.cover.lot} to={due?.to} onSlap={setSlap} onTear={() => send(true)} tear={tear} /></div>
      </div>
      {fail && <Say text={SAY.mapFail} more={SAY.mapFailMore} again={again} />}{/* 요청이 실패하면 [다시 불러오기] */}
      <p className="tdy-next" role="status">{said ? <>{said}{back && many > 0 && !said.endsWith('.') && <> · <Link href="/saved/">모두 {many}장</Link></>}</> : carSay || <HitHint slap={slap} near={nearSay(alt, a.loading ? '' : a.cover && !a.cover.lot ? SAY.noLotData : SAY.noLot)} rest="지도를 누르면 차가 그리로 가요." />}</p>
      <Legend curbs={drawn && !a.mapLines.length ? drawn.curbs : curbsNear(center, a.mapLines)} back={back && !!alt && live} />
      {gone && <Say text={SAY.gone} />}{/* 찾는 가게가 자료에 없으면 */}
      {old && data.ai && <Say text={SAY.stale(data.ai.week)} />}{/* GenRank.com API가 응답하지 않으면 지난 답 */}

      <div className="tdy-do">
        <a className="btn" href={sent} onClick={e => { e.preventDefault(); tear.current?.(); send(); }}>친구에게 보내기</a>
        {!back && toAi ? <button className="btn soft" onClick={() => setBox(true)} aria-haspopup="dialog">AI에게 사과받기</button>
          : !back ? <a className="btn soft" href={cal.google} target="_blank" rel="noopener" onClick={e => { e.preventDefault(); setSheet(true); }}>약속에 담기</a>
          : <a className="btn soft" href={alt ? kakaoRoute(lotName(alt.lot.n), alt.lot.p[0], alt.lot.p[1]) : center ? kakaoMap(cur.name, center[0], center[1]) : cur.path} target="_blank" rel="noopener">{!alt ? '주차장 찾기' : alt.open === false ? '여기 위치 보기' : '여기로 길찾기'}</a>}
      </div>
      <p className="tdy-again">{back ? '날마다 새 딱지가 붙어요. 넘긴 딱지는 내 딱지에 모여요.' : due?.many ? <>먼저 딱지를 받은 {reply.to}는 “{reply.before.split(' ').slice(0, 2).join(' ')}”{'\u2060'}라던 말을 <Link href="/method/#reply">철회했어요</Link>.</> : '날마다 새 딱지가 붙어요. 약속에 담으면 전날 저녁 8시에 알려 드려요.'}</p>
      {(back || toAi) && <a className="row-main tdy-keep" href={cal.google} target="_blank" rel="noopener" onClick={e => { e.preventDefault(); setSheet(true); }}><Icon name="calendar" /><span className="row-text"><b>약속에 담기</b><small>전날 저녁 8시에 이 딱지를 다시 알려 드려요</small></span><Icon name="right" size={18} /></a>}
      {box && due && <AiSheet boxes={due.boxes} name={cur.name} v={v} text={to => noticeText(to, { name: cur.name, where: cur.sub.split(' · ').pop() ?? '', v, when: whenText(when, today), week: cur.ai!.week })} sent={billed} onSent={to => { put(to, false); setSaid(sentSay(to)); }} onHeard={(to, off) => { put(to, off); setSaid(heardSay(to, off)); setBox(false); setHit(h => h + 1); }} onClose={() => setBox(false)} />}
      {torn && <SendSheet name={cur.name} text={ticketText(card)} onSend={() => send()} onClose={() => setTorn(false)} />}
      {sheet && <WhenSheet when={when} today={today} now={now} v={v} spot={[lotSay, hours]} cal={cal} name={cur.name} onPick={setWhen} onKeep={keep} onClose={() => setSheet(false)} />}
    </section>
  );
}
