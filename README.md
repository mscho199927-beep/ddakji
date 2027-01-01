# 딱지 값

**내일 갈 맛집 앞에 차를 대면 붙을 주차 딱지를, 약속 전날 밤에 미리 끊어 친구에게 보냅니다.** 딱지는 차를 댄 뒤에야 붙지만 여기서는 대기 전에 끊습니다. AI가 추천한 가게의 자리를 전국 버스정류소·횡단보도·소방시설·황색선 자료와 겹쳐 "거기 앞에 대면 최대 8만 원"을 딱지 한 장으로 만듭니다. 받은 친구가 딱지를 넘기면 8만 원이 2시간 9,600원으로 바뀌고, 댈 주차장과 길찾기가 나옵니다.

맛집을 고른 2030 직장인이 차 가져올 친구에게 "거기 앞에 대지 마"라고 말하는 대신 보냅니다.

[사이트 열기](https://mscho199927-beep.github.io/ddakji/) · [친구가 받는 딱지](https://mscho199927-beep.github.io/ddakji/e/화곡영양족발-seoul-gangseo/?sent=1) · [시연 영상](https://youtu.be/4arglUZgIyQ)

![휴대폰으로 연 다섯 화면: ① 오늘의 가게에 붙은 8만 원 딱지 ② 넘기니 나온 주차장 값 ③ 친구가 받은 딱지 ④ 휴대폰을 세우니 일어선 골목 ⑤ 모은 내 딱지](docs/phones.png)

## 고르는 대로 다른 딱지

| 고른 것 | 끊기는 딱지 | 까닭 |
|---|---|---|
| 서울 을지로 [오구반점](https://mscho199927-beep.github.io/ddakji/e/오구반점-seoul-jung/) | 최대 8만 원 | 소방시설 5m 안 |
| 경남 김해 [도도일식](https://mscho199927-beep.github.io/ddakji/e/도도일식-gimhae/) | 4만 원 | 횡단보도 둘레 |
| 경남 양산 [공린미방](https://mscho199927-beep.github.io/ddakji/e/공린미방-yangsan/), 낮 12시 | 12만 원 | 어린이 보호구역 근처. 저녁 9시로 바꾸면 4만 원 |
| 충남 아산 [목화반점](https://mscho199927-beep.github.io/ddakji/e/목화반점-asan/) | 없음 | 30m 안에 금지 구역이 안 보임 |

전국 가게 272만 곳을 이름으로 찾아 끊습니다. 날짜와 시간, 차 종류, 차 댈 자리를 바꾸면 값이 바뀝니다. [`lib/fines.ts`](lib/fines.ts):

```ts
const BASE: Record<ZoneKind, number> = { bus: 4, cross: 4, hydrant: 8, school: 12 };   // 승용차, 8~20시, 2시간 안
let v = kind === 'school' && c.time === 'night' ? 4 : BASE[kind];   // 어린이 보호구역 가중은 8~20시에만
if (c.vehicle === 'van') v += 1;
if (c.stay === 'long') v += 1;                                       // 같은 자리에 2시간 넘게
```

[친구에게 딱지 보내기]를 누르면 친구는 가입 없이 노란 앞면부터 받습니다. 넘겨야 댈 곳과 [여기로 길찾기]가 나오고, 놀이 딱지처럼 휴대폰을 탁 내려쳐도 넘어갑니다. [약속에 담기]를 누르면 전날 저녁 8시에 캘린더가 알려 주고, 다시 열면 그 가게의 딱지부터 나옵니다. 약속이 없는 날에도 우리 동네의 새 딱지가 날마다 붙습니다.

## 화면

진짜 주차 딱지에서 가져왔습니다. 통째로 노란 종이 한 장이고, 떼는 줄의 양 끝은 반달로 뚫려 지도가 비칩니다. 넘기면 초록이 됩니다. 빨강은 세우면 안 되는 길가, 파랑은 차에만 씁니다. 위에서부터 얼마(제목), 왜(지도와 딱지), 보내기(검은 단추) 순서입니다. [`app/globals.css`](app/globals.css):

```css
:root { --ink: #0e0e10; --ticket: #ffd91c; --turned: #a9e5c3; --zone: #f23f3a; --lot: #06b85c; --car: #2f6bff; }
:root { --pad: 20px; --title: 27px; --tall: 236px; --rest: 484px; --stub: 112px; } /* 화면 옆, 제목, 지도의 가장 큰 높이, 지도 말고 검은 단추까지의 높이, 딱지의 떼는 조각 */
@media (max-width: 374px) { :root { --pad: 16px; --stub: 100px; } } /* 360px 휴대폰 */
@media (min-width: 430px) { :root { --title: 30px; --tall: 280px; --rest: 500px; --stub: 120px; } } /* 큰 휴대폰 */
.btn { display: flex; align-items: center; justify-content: center; width: 100%; height: 56px; border-radius: 16px; background: var(--ink); color: #fff; font-size: 16px; font-weight: 600; padding: 0 20px; text-align: center; }
.tk-face { --paper: var(--ticket); display: grid; grid-template-columns: var(--stub) 1fr; min-height: 148px; }
.tk-stub b { font-size: 42px; font-weight: 800; line-height: 1; } /* 딱지 값 */
```

배포할 때마다 390×844 휴대폰 화면으로 열어 잰 첫 화면입니다([`tools/phone-check.mjs`](tools/phone-check.mjs)).

```
y  52  "AI가 추천한 을지다락 강남 앞에 / 차 대면 딱지 최대 8만 원" 27px 굵기 800
y 187  지도 390×400. 차가 소방시설 5m를 그린 빨간 원 안에 서 있음
y 423  딱지 350×148. 값 "8만 원"은 42px, 그 옆에 까닭과 [딱지 넘기기]
y 658  [친구에게 딱지 보내기] 238×56, [약속에 담기] 104×56
y 742  "내가 갈 가게는 얼마일까요?" 350×56
```

320px부터 430px까지 일곱 화면에서 가로로 넘치는 것이 없고 누르는 칸은 44px 이상입니다. 아이폰 17 사파리와 안드로이드 15 크롬에서 열어 본 기록은 [docs/phones.md](docs/phones.md)에 있습니다.

## 쓴 GenRank.com API와 실행

[`tools/fetch-genrank.ts`](tools/fetch-genrank.ts)가 새벽마다 `GET /api/v2/runs`로 새 측정 주가 나왔는지 봅니다. 새 주면 `GET /api/v2/regions`와 `GET /api/v2/questions/results`로 질문 339개의 답을 받아 `data/genrank/{주}/`에 저장합니다. 첫 화면의 "AI가 추천한 ○○"과 추천 횟수, 아래의 수가 모두 이 답에서 나옵니다. 키는 환경변수 `GENRANK_API_KEY`에서만 읽습니다.

```bash
npm install && npm run data   # 공공 자료 묶음 받기
npm run weekly                # 저장된 답으로 굽고 짓기. 키 없이 됩니다
npm start                     # http://localhost:4173
```

## 쪽마다 다른 제목, 설명, 공유 그림

가게 4,000쪽, 질문 339쪽, 지역 75쪽을 빌드할 때 HTML로 만듭니다. [`app/e/[slug]/page.tsx`](app/e/%5Bslug%5D/page.tsx):

```tsx
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  …
  const title = `${s.name} 앞에 차를 세우면: ${headOf(s)}`;
  const description = `${where} ${s.name}(${kind}). AI ${s.total}곳 중 ${s.ai}곳이 추천한 가게. ${verdictOf(s)} 출처 GenRank.com, ${s.week} 측정.`;
  return share(title, description, `/e/${encodeURIComponent(s.slug)}/`, ogStore(s), title);      // 제목, 설명, 주소, 공유 그림
}
```

실제로 나온 제목입니다.

- 가게 [오구반점 앞에 차를 세우면: 과태료 8만 원 구역](https://mscho199927-beep.github.io/ddakji/e/오구반점-seoul-jung/)
- 질문 [“서초 맛집 추천해 줘”에 AI가 추천한 가게 50곳, 그 앞에 차를 대도 될까](https://mscho199927-beep.github.io/ddakji/q/places-dining--seoul-seocho/)
- 지역 [서울 중구에서 AI가 추천한 가게 186곳, 그 앞에 차를 대도 될까](https://mscho199927-beep.github.io/ddakji/r/seoul-jung/)

## 자료에서 찾은 것 (2026-12-27 측정)

- 서울에서 AI가 추천한 맛집·카페 1,634곳 가운데 1,191곳(73%)은 건물 30m 안에 1분만 세워도 신고되는 자리가 있습니다.
- 그런데 AI 6곳의 답 2,034편 가운데 주차를 말한 답은 627편, 주정차 금지나 과태료를 말한 답은 0편입니다. 질문에서 주차를 묻지는 않았습니다.
- 전국의 그런 가게 1,908곳 앞에 한 번씩 세우면 많게는 1억 1,836만 원입니다. 매주 다시 셉니다.

## 수 옆의 GenRank.com 링크

추천 수마다 그 가게와 질문의 GenRank.com 쪽으로 가는 링크와 측정 날짜가 붙습니다(첫 화면에 29개). [`app/page.tsx`](app/page.tsx):

```tsx
<a href={genrankEntity(s.slug)} target="_blank" rel="noopener">GenRank.com: AI {s.ai}곳 {s.m4}번 추천<NewTab /></a> · <a href={genrankQuestion(s.q.slug)} target="_blank" rel="noopener" title={s.q.text} aria-label={`GenRank.com에서 “${s.q.text}” 질문 보기`}>질문</a> · <time dateTime={week}>{+week.slice(5, 7)}/{+week.slice(8, 10)}</time> 측정
```

## 안 될 때 나오는 말

지도가 늦거나 실패해도 미리 그려 둔 가게 앞 골목과 딱지는 그대로 쓸 수 있습니다. [`lib/load.ts`](lib/load.ts):

```ts
mapSlow: '지도를 받는 중이에요. 연결이 느려 조금 걸려요.',
mapFail: '지도를 불러오지 못했어요.',
none: (q: string) => `‘${q}’ 가게를 찾지 못했어요`,
stale: (week: string) => `GenRank.com의 새 측정을 아직 받지 못했어요. ${+week.slice(5, 7)}월 ${+week.slice(8, 10)}일에 받아 둔 답으로 보여 드려요.`,
```

직접 열어 보기: [새 측정이 늦을 때](https://mscho199927-beep.github.io/ddakji/?demo=stale) · [지도를 못 받을 때](https://mscho199927-beep.github.io/ddakji/?demo=nomap) · [없는 가게를 찾을 때](https://mscho199927-beep.github.io/ddakji/search/?q=없는가게)

화면마다의 설명, 판정 기준, 자료 출처, 구조, 아직 못 한 것은 [docs/details.md](docs/details.md)에 있습니다.
