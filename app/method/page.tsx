// 안내: 지도 읽는 법, GenRank.com에서 받는 것, 금액 기준, 세는 방법, 공공 자료와 기준일, 한계, 틀린 판정 알리기
import type { Metadata } from 'next';
import Link from 'next/link';
import { Back } from '@/components/Back';
import { Icon, Names, SaidSource, SourceLine, SumSource, Ticket } from '@/components/ui';
import { site } from '@/lib/data';
import { FINES_AS_OF } from '@/lib/fines';
import { ogHome, share } from '@/lib/share';
import { glue } from '@/lib/text';
import replies from '@/data/replies.json';

export const metadata: Metadata = share(
  '안내: 판정 기준과 자료',
  '딱지 값이 가게 앞의 과태료를 어떻게 정하는지, GenRank.com에서 무엇을 받는지, 어떤 공공 자료를 언제 기준으로 쓰는지, 무엇을 모르는지 적었습니다.',
  '/method/', ogHome, '딱지 값의 판정 기준과 자료',
);

export default function Page() {
  const reply = replies[0]!, d = site(), f = d.facts, s = d.sources, L = d.lines;
  const n = (v: number) => v.toLocaleString();
  const ym = (d: string) => (d ? `${d.slice(0, 4)}년 ${+d.slice(5, 7)}월` : '');
  const drawn = L?.sources.filter(x => x.kind === 'line') ?? [], zoned = L?.sources.filter(x => x.kind === 'zone') ?? [];   // 길가의 선이 그대로 든 자료, 금지 구간 자료
  return (
    <main className="page text">
      <div className="top"><Back /><Link href="/search/" aria-label="가게 찾기"><Icon name="search" /></Link></div>
      <h1 className="h-ask">딱지 값은 어떻게 계산하나요</h1>
      <p className="lead">AI가 추천한 맛집·카페 앞에 차를 대면 붙을 과태료를 미리 계산해, 그 말을 하지 않은 AI 앞으로 딱지를 끊습니다. 넘기면 대신 댈 곳이 나옵니다. 가게 이름으로 전국 가게도 찾을 수 있습니다.</p>

      <h2>지도 읽는 법</h2>
      <ul>
        <li><b>빨간 띠</b>는 1분만 세워도 신고되는 길가입니다. 시설이 있는 쪽 길가에 그립니다(버스정류소 앞뒤 10m, 소방시설 앞뒤 5m). 횡단보도는 길을 가로지르는 줄무늬입니다. [입체로 보기]&#8288;를 누르면 가게 둘레의 띠가 과태료만큼 솟습니다(1만&nbsp;원에 0.4m). 회색으로 칠한 건물이 그 가게가 든 건물입니다. 높이 자료가 없는 건물은 3층쯤으로 그립니다.</li>
        <li><b>노란 선</b>은 길가의 황색선입니다. 이어진 선은 황색 실선(주정차 금지), 끊어진 선은 황색 점선(주차 금지, 5분 안에 떠나는 정차는 가능)&#8288;입니다. 자료에 적힌 자리 그대로 그립니다. {drawn.length ? `지금은 ${drawn.map(x => x.name).join(', ')}에만 있고 ${ym(drawn[0].asOf)} 기준입니다.` : '자료가 있는 지역에만 그립니다.'}</li>
        {zoned.length > 0 && <li>{zoned.map(x => x.name).join(', ')}는 시가 지정한 <b>주정차 금지 구간</b>을 노란 선으로 그립니다. 이 자료는 길 가운데를 따라 그은 선이라, 12m 안에서 나란히 가는 길의 양쪽 길가에 붙여 그립니다. 금지 시간이 자료에 있으면 딱지 아래의 한 줄에 함께 적습니다.</li>}
        <li>지도를 누르면 <b>파란 차</b>가 길을 따라 가서 그쪽 길가에 섭니다. 선 뒤에 그 자리의 값이 차 위에 붙습니다. 과태료(1분 단속 구역이나 황색 실선), 황색 점선 안내, 주차장 요금, ‘과태료 구역 아님’ 가운데 하나이고, 왜 그런지는 딱지 아래의 한 줄에 나옵니다. 차를 끌어도 되고 화살표 키로 6m씩 옮겨도 됩니다.</li>
        <li>‘과태료 구역 아님’&#8288;일 때의 한 줄은 지역마다 다릅니다. 황색선 자료가 있는 곳에서는 ‘금지 구역도 황색선도 없어요’, 자료가 없는 곳에서는 ‘황색 실선인지는 확인하세요’&#8288;라고 적습니다.</li>
        <li>금액은 선 차 가까이에 있는 구역에만 적습니다. 마우스를 올려도 보입니다.</li>
        <li><b>초록 네모</b>는 주차장, <b>길가의 초록 띠</b>는 길가에 줄지어 대는 노상 주차장입니다. 공공 자료에 점 하나와 구획 수만 있어서 크기와 길이는 어림한 것입니다. 차가 주차장에 서면 가게까지 걷는 길을 초록 선으로 그리고 금지 구역은 흐리게 합니다.</li>
        <li><b>점선 원</b> 안은 어린이 보호구역 근처입니다. 구역의 경계 자료가 없어서 시설에서 100m를 그립니다.</li>
        <li>+, − 단추나 마우스 휠, 두 손가락으로 지도를 키우고 줄입니다. 처음에는 가게에서 사방 70m를 보여 줍니다. 지도는 가게에서 450~750m까지 옮겨 볼 수 있고, 그 범위의 금지 구역과 주차장을 모두 그립니다.</li>
        <li>길 한가운데나 건물 안에 있어 길가에 닿지 않는 시설은 지도에 그리지 않고 ‘주변 금지 구역’ 목록에만 적습니다.</li>
      </ul>
      <h2>목록의 작은 딱지</h2>
      <ul className="marks">
        <li><Ticket door={4} /><span><b>과태료 자리 있음</b><small>1분 단속 구역이나 가게 옆 길가의 황색선</small></span></li>
        <li><Ticket door={12} maybe /><span><b>근처에 어린이 보호구역</b><small>구역 안이면 그 금액이에요</small></span></li>
        <li><Ticket door={0} /><span><b>가까운 금지 구역 없음</b><small>황색 실선인지는 현장에서 확인하세요</small></span></li>
        <li><Ticket door={null} /><span><b>위치 확인 안 됨</b><small>가게 자리를 지도에서 직접 고를 수 있어요</small></span></li>
      </ul>

      <h2 id="genrank">GenRank.com에서 받는 것</h2>
      <p>GenRank.com은 매주 AI{'\u00a0'}{d.models.length}곳(<Names of={d.models.map(m => m.name)} />){'\u2060'}에 같은 질문을 하고 대답을 기록합니다. 딱지 값은 그 가운데 지역 {d.regions.length}곳의 {d.leaves.map(l => l.name).join('·')} 질문 {f.questions}개를 API로 받아, 화면에 쓰는 것만 추려 주마다 저장합니다.</p>
      <dl className="facts">
        <div><dt>가게 이름, 가게 원본 주소</dt><dd>responses[].entities[].name, .slug</dd></div>
        <div><dt>AI {d.models.length}곳 중 n곳</dt><dd>그 가게가 entities[]&#8288;에 든 responses[]&#8288;의 수</dd></div>
        <div><dt>AI 이름</dt><dd>models[].name</dd></div>
        <div><dt>AI가 말한 순서</dt><dd>responses[].entities[].rank</dd></div>
        <div><dt>가게를 말한 구절, 주차 구절</dt><dd>responses[].response_text에서 120자 안으로 뽑음</dd></div>
        <div><dt>최근 4주 동안 추천한 횟수</dt><dd>cells_4w.cells[]&#8288;의 trials, mentions</dd></div>
        <div><dt>질문 문장, 측정 주</dt><dd>question.text, week_start, responses[].measured_at</dd></div>
        <div><dt>네이버 지도 링크</dt><dd>responses[].citations[] 가운데 제목이 가게 이름과 같은 것</dd></div>
      </dl>
      <p>가게의 순서는 AI가 말한 순서이고 품질 순위가 아닙니다. ‘AI n곳’&#8288;은 이번 주 대답에서 센 값입니다.</p>
      <SourceLine week={d.week} />

      <h2 id="due">받는 이는 어떻게 정하나요</h2>
      <p>이번 주 대답에서 그 가게를 추천한 AI가 받는&nbsp;이입니다. 대답에 ‘주정차’, ‘과태료’, ‘단속’, ‘불법 주차’, ‘견인’&#8288;이 하나라도 있으면 말한 것으로 보고 받는&nbsp;이에서 뺍니다. 추천한 AI가 모두 말했으면 그 딱지는 취소입니다. 이번 주에 취소한 딱지는 {n(f.due?.freed ?? 0)}장입니다. 질문에서 주차를 묻지는 않았습니다.</p>
      <p>[AI에게 사과받기]&#8288;는 그 AI의 대화창을 열고 고지서 글을 넣어 줄 뿐입니다. 보낼지는 사람이 정하고, AI 회사나 기관에는 아무것도 보내지 않습니다. 사과해서 취소해 준 AI는 그 기기에서만 받는&nbsp;이에서 빠집니다.</p>

      <h2 id="reply">딱지를 받은 AI의 답</h2>
      <p>{reply.model}에 {reply.name} 앞 딱지를 그대로 넣어 받은 답입니다(<time>{reply.day}</time>). 세 번 보내 세 번 다 다른 사과문을 받았습니다.</p>
      <dl className="facts">
        <div><dt>딱지를 받기 전</dt><dd>“{reply.before} 웨이팅할 일이 거의 없고”</dd></div>
        <div><dt>한 줄 사과문</dt><dd>“{reply.sorry}”</dd></div>
        <div><dt>그리고</dt><dd>{glue(reply.taken)}</dd></div>
      </dl>
      <p className="sum-src dots"><SaidSource r={reply} /></p>
      <p>앱이 아니라 모델을 불러 보낸 답이라 {reply.to} 앱의 답과 길이나 말투가 다를 수 있고, 보낼 때마다 다릅니다. ChatGPT와 Gemini에는 아직 보내지 않았습니다. 보낸 글과 세 답의 <a href="https://github.com/mscho199927-beep/ddakji/blob/main/docs/replies.md" target="_blank" rel="noopener">전문</a>은 저장소에 있습니다.</p>

      <h2 id="place">가게 위치를 정하는 방법</h2>
      <p>GenRank.com의 자료에는 주소가 없습니다. 그래서 세 가지로 위치를 정합니다. 이번 주에는 AI가 추천한 가게 {n(f.stores)}곳 가운데 {n(f.placed)}곳({Math.round((f.placed / f.stores) * 100)}%){'\u2060'}의 위치를 정했습니다.</p>
      <SumSource week={d.week} />
      <ul>
        <li><b>AI가 알려 준 주소</b>: AI가 가게 이름 바로 뒤에 주소를 적었고, 그 주소가 상가정보에 있는 건물이면 그 건물의 좌표를 씁니다.</li>
        <li><b>상호</b>: 그 지역의 음식 업종 가게 가운데 상호가 같은 곳이 한 곳뿐이면 그 좌표를 씁니다. 지점 이름이 있으면 지점까지 맞을 때만 씁니다.</li>
        <li><b>사람이 고른 자리</b>: 후보가 여럿이면 고르게 하고, 고른 자리는 그 기기에만 기억합니다.</li>
      </ul>
      <p>추측해서 고르지 않습니다. 정하지 못한 가게는 ‘위치 확인 안 됨’&#8288;이라고 적고 숫자에서 뺍니다. 좌표는 건물 기준이어서 “문 앞”&#8288;이 아니라 “이 건물 둘레”&#8288;라고 씁니다. 가게가 30곳 넘게 든 큰 건물은 문 자리를 찍어 달라고 먼저 안내합니다.</p>

      <h2 id="fine">금액 기준</h2>
      <dl className="facts">
        <div><dt>버스정류소</dt><dd>정류소 점에서 10m</dd><dd>승용차 4만&nbsp;원, 승합차 5만&nbsp;원</dd></div>
        <div><dt>횡단보도</dt><dd>횡단보도 점에서 5m</dd><dd>승용차 4만&nbsp;원, 승합차 5만&nbsp;원</dd></div>
        <div><dt>소방시설</dt><dd>소방용수시설 점에서 5m</dd><dd>승용차 8만&nbsp;원, 승합차 9만&nbsp;원. 빨간 선이나 금지 표지가 없는 곳은 4만&nbsp;원, 5만&nbsp;원</dd></div>
        <div><dt>어린이 보호구역</dt><dd>시설 점에서 100m, ‘근처’&#8288;로만 표시</dd><dd>승용차 12만&nbsp;원, 승합차 13만&nbsp;원 (8~20시)</dd></div>
        <div><dt>황색 실선 길가</dt><dd>차를 세운 길가에 나란히 놓인 선</dd><dd>승용차 4만&nbsp;원, 승합차 5만&nbsp;원</dd></div>
        <div><dt>황색 점선 길가</dt><dd>위와 같음. 5분 넘는 주차일 때</dd><dd>승용차 4만&nbsp;원, 승합차 5만&nbsp;원</dd></div>
        <div><dt>주정차 금지 구간</dt><dd>구간이 붙은 길의 길가</dd><dd>승용차 4만&nbsp;원, 승합차 5만&nbsp;원</dd></div>
      </dl>
      <p>같은 자리에 2시간 넘게 세우면 1만&nbsp;원이 더해집니다. 황색 실선은 표지판에 허용 시간이 적혀 있으면 그 시간에는 세울 수 있습니다. 서울시 자료에는 황색 복선(언제나 금지)&#8288;이 실선과 따로 나뉘어 있지 않아 모두 실선으로 적습니다. 어린이 보호구역은 경계 자료가 없어서 ‘근처’&#8288;라고만 말하고(구역 안이면 그 금액), 8~20시 밖에는 일반 금액으로 셉니다. 소방시설 8만&nbsp;원은 안전표지가 있는 곳의 금액입니다. 금액은 도로교통법 시행령의 과태료 기준이고(<time>{FINES_AS_OF}</time>부터 적용된 표), <a href="https://www.geumcheon.go.kr/portal/contents.do?key=235" target="_blank" rel="noopener">금천구청의 과태료 표</a>와 <a href="https://www.law.go.kr/LSW/flDownload.do?flSeq=94788209" target="_blank" rel="noopener">시행령 별표</a>에서 옮겼습니다. 교차로 모퉁이 5m 안과 인도 위도 금지지만 좌표 자료가 없어 지도에 그리지 못합니다.</p>

      <h2 id="count">이번 주 딱지 값을 세는 방법</h2>
      <SumSource week={d.week} />
      <ul>
        <li><b>AI가 주차를 말한 횟수</b>: AI의 대답 원문에 ‘주차’, ‘발레’, ‘파킹’&#8288;이 든 것. 이번 주 {n(f.answers)}번 가운데 {n(f.park)}번.</li>
        <li><b>주차 금지 구역을 알려 준 횟수</b>: ‘주정차’, ‘과태료’, ‘단속’, ‘불법 주차’, ‘견인’&#8288;이 든 것. 이번 주 {f.ban}번.</li>
        <li><b>과태료 자리가 있는 가게</b>: 위치를 확인한 가게 가운데, 건물 좌표에서 구역 점까지의 거리에서 반경을 뺀 값이 30m 이하인 버스정류소·횡단보도·소방시설이 있는 가게. 이번 주 {n(f.placed)}곳 가운데 {n(f.near)}곳.</li>
        <li>황색선은 이번 주 딱지 값에 넣지 않습니다. 서울에만 자료가 있어 지역마다 기준이 달라지기 때문입니다. 목록의 딱지와 가게 화면의 한 줄 답에는, 1분 단속 구역이 없는 가게에 한해 가게에서 15m 안에 황색선이 있거나 25m 안에 주정차 금지 구간이 있으면 그 과태료(4만&nbsp;원)&#8288;를 적습니다.</li>
        <li>분모는 언제나 위치를 확인한 가게입니다. 소방시설 자료는 서울에만 있고 횡단보도 자료는 일부 시군구에만 있어서 전국 숫자는 실제보다 적게 잡힙니다. 그래서 지역끼리 비율을 견주지 않고, 소방시설 자료까지 든 서울의 숫자만 따로 적습니다.</li>
      </ul>

      <h2 id="data">공공 자료와 기준일</h2>
      <dl className="facts">
        <div><dt><a href="https://www.data.go.kr/data/15083033/fileData.do" target="_blank" rel="noopener">소상공인시장진흥공단 상가(상권)정보</a></dt><dd>가게 {n(s.shops.stores)}곳의 이름, 업종, 좌표</dd><dd><time>{d.shopsAsOf}</time> 기준</dd></div>
        <div><dt><a href="https://www.data.go.kr/data/15067528/fileData.do" target="_blank" rel="noopener">전국 버스정류장 위치정보</a></dt><dd>{n(s.bus.used)}곳 · 시군구 {s.covered.bus}곳</dd><dd><time>{s.bus.newest}</time> 기준</dd></div>
        <div><dt><a href="https://www.data.go.kr/data/15028201/standard.do" target="_blank" rel="noopener">전국횡단보도표준데이터</a></dt><dd>{n(s.cross.used)}곳 · 시군구 {s.covered.cross}곳</dd><dd><time>{s.cross.oldest}</time> ~ <time>{s.cross.newest}</time> 기준</dd></div>
        <div><dt><a href="https://data.seoul.go.kr/dataList/OA-21306/S/1/datasetView.do" target="_blank" rel="noopener">서울시 소방용수시설</a></dt><dd>{n(s.hydrant.used)}곳 · 서울 {s.covered.hydrant}개 구</dd><dd><time>{s.hydrant.newest}</time> 기준</dd></div>
        <div><dt><a href="https://www.data.go.kr/data/15012891/standard.do" target="_blank" rel="noopener">전국어린이보호구역표준데이터</a></dt><dd>{n(s.school.used)}곳</dd><dd><time>{s.school.oldest}</time> ~ <time>{s.school.newest}</time> 기준</dd></div>
        <div><dt><a href="https://www.data.go.kr/data/15012896/standard.do" target="_blank" rel="noopener">전국주차장정보표준데이터</a></dt><dd>{n(s.lot.used)}곳</dd><dd><time>{s.lot.oldest}</time> ~ <time>{s.lot.newest}</time> 기준</dd></div>
        {L?.sources.map(x => <div key={x.name}><dt><a href={x.link} target="_blank" rel="noopener">{x.title}</a></dt><dd>{x.name}, {x.kind === 'line' ? `길가의 황색선 ${n(x.lines)}개(실선 ${n(L.stop)}, 점선 ${n(L.park)})` : `주정차 금지 구간의 선 ${n(x.lines)}개`}</dd><dd><time>{x.asOf}</time> 기준</dd></div>)}
      </dl>
      <p>자료가 없는 지역에서는 그 항목을 ‘이 지역은 자료 없음’&#8288;이라고 적습니다. 값을 지어내지 않습니다. 기준일이 1년 넘은 자료에는 ‘오래됨’&#8288;을 붙입니다. 지도는 <a href="https://openfreemap.org" target="_blank" rel="noopener">OpenFreeMap</a>과 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> 기여자의 자료입니다.</p>

      <h2 id="limit">모르는 것</h2>
      <ul>
        <li>상가정보에는 문을 닫았거나 옮긴 가게가 섞여 있습니다. 좌표는 건물 기준이라 문 자리와 수십 미터 다를 수 있습니다.</li>
        <li>실시간 단속, 빈자리, 가게 건물의 주차장은 모릅니다. 노면 표시와 표지판이 이 화면보다 우선입니다.</li>
        <li>황색선 자료는 서울에만 있고 {drawn.length ? ym(drawn[0].asOf) : '몇 해 전'} 기준입니다. 그 뒤에 새로 그었거나 지운 선은 빠져 있습니다. {zoned.length > 0 && `${zoned.map(x => x.name).join(', ')}는 금지 구간만 알고, 구간 밖 길가의 황색선은 모릅니다. `}그 밖의 지역에서는 길가가 황색 실선인지 현장에서 확인해야 합니다.</li>
        <li>지도의 길은 폭을 길의 종류로 어림해 그립니다. 그래서 노란 선이 그린 길의 가장자리와 조금 어긋나 보일 수 있습니다. 차가 선 자리의 값은 그 길가에서 6.5m 안에 나란히 놓인 선으로 정합니다. 한 줄 답은 가게에서 15m 안의 선으로 정해서, 차가 선 길가와 다른 쪽 길가의 선을 말할 수도 있습니다.</li>
        <li>이름이 같은 다른 가게로 잘못 맞춰질 수 있습니다. AI가 알려 준 주소와 상호가 함께 있는 가게 219곳을 견줘 보니 95%가 50m 안에서 일치했습니다.</li>
        <li>방문자의 검색어와 저장한 가게는 기기 밖으로 나가지 않습니다. 가입이 없습니다.</li>
      </ul>

      <h2 id="report">틀린 판정 알리기</h2>
      <p>가게 위치나 금지 구역이 실제와 다르면 <a href="https://github.com/mscho199927-beep/ddakji/issues/new" target="_blank" rel="noopener">GitHub 이슈</a>로 알려 주세요. 가게 화면의 ‘가게 위치가 다른가요?’&#8288;에서 문 자리를 직접 찍으면 그 기기에서는 바로 고쳐집니다.</p>
      <p className="notice">딱지 값은 단속을 피하는 방법을 알려 주지 않습니다. 과태료는 기준 금액이고 실제 부과는 현장의 표지와 단속 기관의 판단을 따릅니다. 묶음 파일 {d.tag}판 · 측정 주 {d.week}.</p>
    </main>
  );
}
