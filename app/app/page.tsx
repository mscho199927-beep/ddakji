// 첫 화면
import type { Metadata } from 'next';
import Link from 'next/link';
import HomeDoor from '@/components/HomeDoor';
import { Icon, Logo, Notice, SourceLine, StoreRow, TabBar } from '@/components/ui';
import { site } from '@/lib/data';
import { cPath, rPath, storePath } from '@/lib/links';
import { md } from '@/lib/text';
import { LEAF_NAME } from '@/lib/types';

export const metadata: Metadata = { alternates: { canonical: '/' } };

const pc = (a: number, b: number) => (b ? Math.round((a / b) * 100) : 0);

export default function Home() {
  const d = site(), f = d.facts;
  const top = d.stores[d.featured];
  const sido = d.regions.filter(r => r.level === 'sido'), seoul = d.regions.filter(r => r.parent === '서울특별시');
  return (
    <main className="page">
      <div className="top"><Logo /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>

      <h1 className="h-big">차를 세우기 전에<br />휴대폰을 세워 보세요</h1>
      <p className="lead">AI가 권한 가게 앞의 과태료가 금액만큼 솟아요. 약속 전날, 차를 어디에 댈지 미리 보세요.</p>
      <Link href="/search/" className="search" role="search"><Icon name="search" size={20} /><span>가게 이름 검색</span></Link>

      {top?.place && (
        <HomeDoor name={top.name} sub={`AI ${top.total}곳 중 ${top.ai}곳이 말한 가게`} href={storePath(top)} center={[top.place.lng, top.place.lat]} zones={top.zones} lots={top.lots} door={top.door.amount ?? 0} kind={top.door.kind} />
      )}

      <h2 className="h-sec">이번 주 숫자</h2>
      <div className="fact">
        <strong>AI 답 {f.answers.toLocaleString()}편 가운데 {f.park.toLocaleString()}편이 주차를 말했어요. 주정차 금지나 과태료를 말한 답은 {f.ban}편이에요.</strong>
        <div className="bar" role="img" aria-label={`주차를 말한 답 ${pc(f.park, f.answers)}퍼센트`}><i style={{ width: `${pc(f.park, f.answers)}%` }} /></div>
        <p>AI {f.models.length}곳에 지역 {d.regions.length}곳의 {d.leaves.map(l => l.name).join('·')} 질문 {f.questions}개를 물은 답입니다. “주차 가능”은 말해도 어디가 금지인지는 말하지 않았습니다.</p>
      </div>
      <div className="fact">
        <strong>서울에서 AI가 말한 가게 {f.seoul.placed.toLocaleString()}곳 가운데 {f.seoul.near.toLocaleString()}곳은 건물 30m 안에 1분 단속 구역이 있어요.</strong>
        <div className="bar" role="img" aria-label={`${pc(f.seoul.near, f.seoul.placed)}퍼센트`}><i style={{ width: `${pc(f.seoul.near, f.seoul.placed)}%` }} /></div>
        <p>버스정류소 10m, 횡단보도, 소방시설 5m는 1분만 서 있어도 사진 신고로 과태료가 나오는 자리입니다. 전국으로는 위치를 정한 {f.placed.toLocaleString()}곳 가운데 {f.near.toLocaleString()}곳({pc(f.near, f.placed)}%)인데, 소방시설 자료가 서울에만 있어서 서울 밖은 덜 잡힙니다.</p>
      </div>
      <div className="fact">
        <strong>AI가 “주차”를 말하며 권한 가게 가운데 {f.parkSaid.near}곳은 건물 둘레에 1분 단속 구역이 있어요.</strong>
        <p>주차를 말한 가게 {f.parkSaid.stores}곳 중 위치를 정한 {f.parkSaid.placed}곳을 세었습니다. <Link href={`/w/${d.week}/`}><u>해당 가게 보기</u></Link> · <Link href="/method/#count"><u>세는 방법</u></Link></p>
      </div>
      <SourceLine week={d.week} note={`${md(f.measured[0])} 측정분을 딱지 값이 센 값입니다`} />

      <h2 className="h-sec">이번 주에 AI가 새로 말한 가게</h2>
      <ul className="rows">{f.fresh.slice(0, 8).map(s => <StoreRow key={s.slug} s={s} total={f.models.length} />)}</ul>
      <Link href={`/w/${d.week}/`} className="more"><span>이번 주 가게 더 보기</span><Icon name="right" size={18} /></Link>

      <h2 className="h-sec">AI 여럿이 함께 말한 가게</h2>
      <ul className="rows">{f.many.slice(0, 6).map(s => <StoreRow key={s.slug} s={s} total={f.models.length} />)}</ul>

      <h2 className="h-sec">지역으로 찾기</h2>
      <div className="pills">
        {sido.map(r => <Link key={r.slug} href={rPath(r.slug)} className="pill">{r.name.replace(/(특별자치시|특별자치도|광역시)$/, '')}</Link>)}
        {seoul.slice(0, 7).map(r => <Link key={r.slug} href={rPath(r.slug)} className="pill">서울 {r.name}</Link>)}
        <Link href="/r/" className="pill">지역 {d.regions.length}곳 모두 보기 <Icon name="right" size={16} /></Link>
      </div>
      <h2 className="h-sec">업종으로 찾기</h2>
      <div className="pills">{d.leaves.map(l => <Link key={l.key} href={cPath(l.key)} className="pill">{LEAF_NAME[l.key] ?? l.name}</Link>)}</div>

      <Notice>딱지 값은 AI가 권한 가게의 둘레에 있는 주정차 금지 구역과 주차장을 공공 자료로 보여 줍니다. 단속을 피하는 방법을 알려 주지 않습니다. 과태료는 기준 금액이고 실제 부과는 현장의 표지와 단속 기관의 판단을 따릅니다.</Notice>
      <Notice>AI가 권한 가게와 답은 <a href="https://www.genrank.com/ko-kr" target="_blank" rel="noopener">GenRank.com</a>이 매주 측정한 자료입니다. 가게의 순서는 AI가 답에서 말한 순서이고 품질 순위가 아닙니다.</Notice>
      <TabBar at="/" />
    </main>
  );
}
