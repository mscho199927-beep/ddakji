'use client';
// 내 딱지와 담아 둔 가게. 넘긴 딱지는 넘긴 모양 그대로 쌓아 보여 준다. 넘긴 딱지, AI에게 끊은 딱지, 저장한 가게와 지역은 이 기기에만 있다.
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { lotShort } from '@/lib/judge';
import { genrankEntity, rPath } from '@/lib/links';
import { getBills, myRegions, myStores, getWon, toggleRegion, toggleStore, type SavedRegion, type SavedStore, type SentBill, type WonTicket } from '@/lib/local';
import { moneyText } from '@/lib/text';
import { dateText, hourText } from '@/lib/when';
import { Dots, Icon, ListSource, LogoMark, Ticket } from './ui';

const Paper = () => <><i className="tk-edge" aria-hidden="true" /><i className="tk-paper" aria-hidden="true" /></>;
const Tear = () => <svg className="tk-tear" aria-hidden="true"><line x1="1" y1="0" x2="1" y2="100%" /></svg>;
// 아직 비어 있는 자리. 무엇이 들어오는지 한 줄로 적고, 누르면 그것을 하러 간다
const Empty = ({ href, icon, title, sub }: { href: string; icon: 'bookmark' | 'pin'; title: string; sub: string }) => (
  <ul className="rows"><li className="row"><Link className="row-main" href={href}><Icon name={icon} /><span className="row-text"><b>{title}</b><small>{sub}</small></span><Icon name="right" size={18} /></Link></li></ul>
);

export default function SavedView({ week }: { week: string }) {
  const [stores, setStores] = useState<SavedStore[]>([]);
  const [regions, setRegions] = useState<SavedRegion[]>([]);
  const [won, setWon] = useState<WonTicket[]>([]), [bills, setBills] = useState<SentBill[]>([]);       // bills: AI에게 보낸 딱지
  const [ready, setReady] = useState(false);
  const refresh = () => { setStores(myStores()); setRegions(myRegions()); setWon(getWon()); setBills(getBills()); };
  useEffect(() => { refresh(); setReady(true); }, []);
  const less = won.reduce((n, t) => n + (t.fee === null ? 0 : Math.max(0, t.won * 10000 - t.fee)), 0);       // 주차장 값을 아는 딱지만 더한다
  return (
    <>
      {won.length > 0 && <p className="wk-sum won-sum"><small>넘긴 딱지 {won.length}장{less > 0 ? '으로 덜 내는 돈' : ', 과태료로 치면'}</small>{less > 0 ? moneyText(less) : `${won.reduce((n, t) => n + t.won, 0)}만 원`}</p>}
      <ul className="won">
        {won.map(t => (
          <li key={t.key}>
            <div className="tk-face">
              <span className="tk-l"><Paper /><span className="tk-stub">{t.fee === null ? <b>{t.won}만<i> 원</i></b> : <><s>{t.won}만 원</s><b>{t.fee ? <>{t.fee.toLocaleString()}<i>원</i></> : '무료'}</b></>}</span></span>
              <span className="tk-r"><Paper /><Tear /><span className="tk-body">
                <span className="won-top"><Link className="row-go" href={t.path}><b>{t.name}</b></Link><small className="day">{dateText(t.day).replace(/\(.\)$/, '')}에 넘김</small></span><small className="dots"><Dots of={t.lot ? [lotShort(t.lot), `걸어서 ${t.min}분`] : [t.fee ? '2시간 요금' : '가까운 주차장 자료 없음']} /></small>
                {t.slug && <small className="from"><a href={genrankEntity(t.slug)} target="_blank" rel="noopener" title={`GenRank.com에서 ${t.name} 보기`}>AI {t.ai}곳 추천</a>{t.week !== week && <> · <time dateTime={t.week}>{t.week} 측정</time></>}</small>}
              </span></span>
            </div>
          </li>
        ))}
        {ready && !won.length && <li><Link className="tk-face none" href="/"><span className="tk-l"><span className="tk-stub"><LogoMark size={44} /></span></span><span className="tk-r"><span className="tk-body"><b>첫 딱지를 넘겨 보세요</b><small>첫 화면의 딱지를 넘기면 여기에 쌓여요</small></span></span></Link></li>}
      </ul>
      {won.length > 0 && <ListSource week={week} label="AI 추천 가게" />}
      {won.length > 0 && <Link className="more" href="/"><span>날마다 새 딱지가 붙어요. <span className="keep">오늘의 딱지 보기</span></span><Icon name="right" size={18} /></Link>}
      {bills.length > 0 && (<>
        <h2 className="h-sec">AI에게 끊은 딱지 <span className="dim">{bills.length}장</span></h2>
        <ul className="rows">
          {bills.map(b => (
            <li className="row" key={`${b.key} ${b.to}`}><Link className="row-main" href={b.path}><Icon name="ticket" /><span className="row-text"><b>{b.to}</b><small className="dots"><Dots of={[b.name, `${b.won}만 원`, b.off ? '사과해서 취소' : '사과 기다리는 중']} /></small></span><Icon name="right" size={18} /></Link></li>
          ))}
        </ul>
      </>)}
      <h2 className="h-sec">저장한 가게 {stores.length > 0 && <span className="dim">{stores.length}곳</span>}</h2>
      {ready && !stores.length && <Empty href="/search/" icon="bookmark" title="갈 가게 찾아 저장하기" sub="약속에 담은 가게도 여기에 모여요" />}
      <ul className="rows">
        {stores.map(s => (
          <li className="row" key={s.key}>
            <Link className="row-main" href={s.path}><Ticket door={s.door ?? null} /><span className="row-text"><b>{s.name}</b><small>{s.day ? `${dateText(s.day)} ${hourText(s.hour ?? 19)} 약속` : s.where}</small></span></Link>
            <button onClick={() => { toggleStore(s); refresh(); }} aria-label={`${s.name} 저장 풀기`} style={{ minWidth: 44, minHeight: 44 }}><Icon name="close" size={18} /></button>
          </li>
        ))}
      </ul>
      <h2 className="h-sec">우리 동네 {regions.length > 0 && <span className="dim">{regions.length}곳</span>}</h2>
      {ready && !regions.length && <Empty href="/r/" icon="pin" title="우리 동네 정하기" sub="첫 화면에 날마다 그 동네의 새 딱지가 붙어요" />}
      <ul className="rows">
        {regions.map(r => (
          <li className="row" key={r.slug}>
            <Link className="row-main" href={rPath(r.slug)}><span className="row-text"><b>{r.name}</b><small>{r.seen < week ? `새 측정(${week})\u2060이 올라왔어요` : `${r.seen} 측정까지 봤어요`}</small></span></Link>
            <button onClick={() => { toggleRegion(r); refresh(); }} aria-label={`${r.name} 저장 풀기`} style={{ minWidth: 44, minHeight: 44 }}><Icon name="close" size={18} /></button>
          </li>
        ))}
      </ul>
      <p className="dim gap">가입 없이 이 휴대폰에만 모여요.</p>
    </>
  );
}
