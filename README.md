# 딱지 값

**맛집은 추천하면서 "그 앞에 차를 대면 과태료"라는 말은 쏙 뺀 AI 앞으로 딱지를 끊고, 사과문을 받습니다.** 맛집을 고른 2030 직장인이 약속 전날 밤에 엽니다. 뜯은 조각은 차 가져올 친구에게, 남은 고지서는 그 AI에게 갑니다. 값은 고른 가게와 시간, 세울 자리를 공공데이터의 버스정류소·횡단보도·소방시설·황색선에 대어 계산합니다.

**처음 보는 것**: 딱지의 받는 이가 사람이 아니라 AI입니다. Claude Haiku 5.5는 카페 어나더사이드를 "주차가 편하고"라며 추천했는데, 그 앞은 소방시설 5m 안이라 차를 대면 최대 8만 원입니다. 딱지를 보내니 "죄송합니다"라고 쓰고 "그 말은 철회합니다"라고 했습니다([세 번 보내 받은 세 답][replies]).

[사이트 열기][site] · [친구가 받는 딱지][sent] · [뜯어 보내는 영상][film]

![아이폰 17 사파리: 첫 화면, AI에게 사과받기, 넘긴 딱지](docs/screens.png)

## 같은 가게라도 사람마다, 때마다 다른 딱지

첫 화면은 내 약속이나 내 동네의 딱지로 열립니다([`components/HomeTicket.tsx`][f11]).

```tsx
const next = slug ? null : nextVisit(myStores(), day); // 담아 둔 내 약속의 딱지로 연다
const hood = slug || next ? undefined : myRegions()[0]; // 없으면 내가 고른 동네의 딱지로 연다
```

값은 가는 시간마다, 사과문은 보낼 때마다 다르고, 내가 사과를 받아 준 AI는 빠집니다([`lib/ai.ts`][f12]).

```ts
const who = all.filter(id => !off.includes(inbox(id))); // 내가 사과받고 취소해 준 AI는 받는 이에서 빠진다
```

## 쓴 GenRank.com API와 실행

[`tools/fetch-genrank.ts`][f7]가 새벽마다 `GET /api/v2/runs`로 새 측정 주를 확인하고, 새 주면 `GET /api/v2/regions`와 `GET /api/v2/questions/results`로 답을 받아 `data/genrank/{주}/`에 저장합니다. 키는 환경변수 `GENRANK_API_KEY`에서만 읽습니다.

```bash
npm install && npm run data # 공공 자료
npm run weekly && npm start # 키 없이 http://localhost:4173
```

## 쪽마다 다른 제목, 설명, 공유 그림

가게 4,000쪽(`/e/…`), 카테고리 6쪽(`/c/…`), 질문 339쪽(`/q/…`)이 저마다 주소를 가진 HTML입니다. noindex가 없고 [`app/robots.ts`][f9]는 `allow: '/'`입니다. [`lib/heads.ts`][f10]가 쪽마다 [제목, 설명, 그림]을 짓습니다:

```ts
가게: s => [`${s.name} 앞에 차를 세우면: ${headOf(s)}`, storeText(s), ogStore(s)],
카테고리: c => [`AI가 추천한 ${c.name} ${c.stores.toLocaleString()}곳, 그 앞의 과태료`, leafText(c), ogLeaf(c.key)],
질문: q => [`“${q.text}”에 AI가 추천한 가게 ${q.stores.length}곳, 그 앞에 차를 대도 될까`, questionText(q), ogQuestion(q.slug)],
```

실제 제목: [오구반점 앞에 차를 세우면: 과태료 8만 원 구역][a], [“강서 카페 추천해 줘”에 AI가 추천한 가게 34곳, 그 앞에 차를 대도 될까][q1]

## 빈 결과, 느린 응답, 요청 실패

[`components/HomeTicket.tsx`][f11]:

```tsx
{slow && <Say text={SAY.mapSlow} on="net" />}{/* 3초 넘게 느리면 */}
{fail && <Say text={SAY.mapFail} more={SAY.mapFailMore} again={again} />}{/* 요청이 실패하면 [다시 불러오기] */}
{gone && <Say text={SAY.gone} />}{/* 찾는 가게가 자료에 없으면 */}
{old && data.ai && <Say text={SAY.stale(data.ai.week)} />}{/* GenRank.com API가 응답하지 않으면 지난 답 */}
```

## 화면

진짜 과태료 딱지를 휴대폰에 옮겨, 넓게 색이 찬 것은 노란 종이 한 장뿐입니다. 글꼴은 여섯 크기(42, 27, 20, 16, 14, 12px), 여백은 모두 4의 배수, 누르는 칸은 44px 이상이고, 잘리거나 겹친 글자는 0입니다. 360×640에서도 제목, 딱지, 누를 단추가 스크롤 없이 보입니다. 배포 때마다 아홉 화면에서 잽니다([폭마다][f2], [기기마다][f3], [`tools/measure.mjs`][f6]).

```js
'그러데이션': s => /gradient/.test(s.backgroundImage),
'유리 효과': s => s.backdropFilter !== 'none',
'한쪽 색 띠': s => strip(s),
'이모지': (s, el) => emoji(el),
'카드 격자': (s, el) => boxes(el) >= 3,
// 출력: 훑은 요소 39,742개: 그러데이션 0, 유리 효과 0, 한쪽 색 띠 0, 이모지 0, 카드 격자 0
// 출력: 폭 6가지 × 화면 9개: 가로 넘침 0곳, 가장 낮은 누르는 칸 44px, 가장 낮은 글자 대비 5:1
```

폭마다 바뀌는 배치는 [`app/globals.css`][f5]:

```css
:root { --ink: #0e0e10; --ticket: #ffd91c; --turned: #a9e5c3; --zone: #f23f3a; --lot: #06b85c; --car: #2f6bff; } /* 글씨, 딱지, 넘긴 딱지, 금지, 걷는 길, 차 */
@media (max-width: 359px) { :root { --title: 24px; --tall: 220px; --rest: 526px; --stub: 92px; } } /* 좁은 휴대폰 */
@media (min-width: 430px) { :root { --title: 30px; --tall: 280px; --rest: 526px; --stub: 120px; } } /* 큰 휴대폰 */
.tdy-h { font-size: var(--title); font-weight: 800; line-height: 1.3; } /* 제목. 얼마인지부터 읽힌다 */
.tk-stub b { font-size: 42px; font-weight: 800; line-height: 1; } /* 딱지 값 */
.tk-face { --paper: var(--ticket); display: grid; grid-template-columns: minmax(var(--stub), max-content) 1fr; min-height: 148px; } /* 노란 종이 한 장 */
@supports (height: 100svh) { :root { --map: clamp(172px, 100svh - var(--rest), var(--tall)); } } /* 화면이 낮으면 지도만 줄인다 */
.tk-r { transform-origin: 0 100%; transform: rotate(calc(var(--pull, 0) * 9deg)); } /* 당긴 만큼 점선이 벌어진다 */
.tk-back { --paper: var(--turned); transform: rotateX(180deg); } /* 넘기면 초록 종이 */
.btn { height: 56px; border-radius: 16px; background: var(--ink); color: #fff; font-size: 16px; font-weight: 600; } /* 보내기 */
```

| 정한 것 | 잰 값 |
|---|---|
| 순서: 얼마(제목), 누구 앞(설명), 왜(지도와 딱지), 보내기 | 390×844에서 왼쪽 20px, 오른쪽 370px 두 선에 맞춰 y 52 제목(27px), 126 한 줄 설명(14px)과 갈 가게로 바꾸기, 187 지도(390×404), 423 딱지(350×152, 값 42px), 519 딱지 넘기기(96×44), 662 보내기(171×56)와 사과받기(171×56), 847 가게 이름 넣는 칸(350×56) |
| 보내기 단추까지 스크롤 없이 | 360×640, 375×667, 390×664, 402×714, 412×783, 390×844 모두 |
| 글꼴 Pretendard 여섯 크기: 딱지 값, 제목, 대목 제목, 본문, 설명, 출처 | 그려진 글자 42 27 20 16 14 12px뿐 |
| 여백은 4의 배수: 화면 옆 20, 딱지 안 16, 단추 사이 8, 대목 사이 36px | 257곳 모두 4의 배수 |
| 색은 이름 붙인 것만 | 이름 붙인 색 밖의 색 0 |
| 누르는 칸 44px 이상, 검은 단추는 하나 | 아이폰 17 사파리와 안드로이드 15 크롬의 475개 가운데 작은 것 0 |
| 320~1280px에서 넘치지 않고, 글자 대비 4.5:1 이상 | 넘침 0, 가장 낮은 글자 5:1 |
| 글줄: 잘린 글자, 겹친 글자, 틀 밖으로 나간 글자, 세로로 선 글, 한두 글자만 남은 줄, 갈라진 금액과 날짜 | 아홉 화면을 여섯 폭에서 훑어 모두 0 |
| 글자를 크게 해 둔 휴대폰 | 1.3배로 키워도, 280px까지 좁혀도 잘리거나 겹치지 않음 |
| 지도 위 말풍선 | 차를 곳곳에 옮겨 봐도 글자가 한 줄로 제 틀 안에 들고, 단추나 딱지에 가리지 않음 |
| 손맛: 점선을 당겨 뜯고 쳐서 넘김 | 40px이면 도로 붙고, 120px이면 뜯김. 단추는 0.07초에 눌리고 딱지는 0.52초에 넘어감 |
| 구글 Lighthouse 휴대폰 검사 | 다섯 화면의 접근성, 권장 사항, 검색 모두 100점. 첫 화면의 글은 1.1초에 나오고 밀림 0.022 |

## 수 옆의 GenRank.com 링크

추천 수마다 그 가게와 질문의 GenRank.com 링크와 측정일이 붙습니다. 가게, 카테고리, 질문 쪽까지 4,416쪽의 링크 55,399개를 배포 때마다 세고, 빠지면 멈춥니다([`tools/check-site.ts`][f8]). 첫 HTML:

```html
<a href="https://www.genrank.com/ko-kr/e/도도일식-gimhae">GenRank.com: AI 6곳 22번 추천</a> · <a href="https://www.genrank.com/ko-kr/q/places-dining-japanese--gimhae">질문</a> · <time datetime="2026-12-27">12/27</time> 측정
```

## 고르는 대로 다른 딱지

| 고른 것 | 끊기는 딱지 |
|---|---|
| 서울 을지로 [오구반점][a] | 최대 8만 원, 소방시설 5m 안 |
| 경남 양산 [공린미방][c] 낮 12시 / 저녁 9시 | 12만 원 / 4만 원, 어린이 보호구역 |
| 충남 아산 [목화반점][d] | 없음 |

제목 아래 [갈 가게로 바꾸기]로 전국 가게 272만 곳을 이름으로 찾아 끊고, 시간, 차 종류, 세울 자리를 바꿔도 값이 달라집니다([`lib/fines.ts`][f4]). 친구가 받은 딱지를 넘기면 초록으로 바뀌며 "7만 6,160원 덜 내요"가 나옵니다(예가원). 약속에 담으면 첫 화면이 내 약속의 딱지로 바뀝니다.

## 자료에서 찾은 것

2026-12-27 측정에서 서울의 추천 가게 가운데 위치를 정한 1,634곳 중 1,191곳(73%)은 건물 30m 안에 1분만 세워도 신고되는 자리가 있습니다. 열 곳 중 일곱 곳입니다. AI 6곳의 답 2,034편 중 주차를 말한 답은 627편, 주정차 금지나 과태료를 말한 답은 0편입니다(질문에서 주차를 묻지는 않았습니다). 전국의 그런 가게 1,908곳 앞에 한 번씩 세우면 많게는 1억 1,836만 원이고, 매주 다시 셉니다.

안 될 때의 화면: [지도를 못 받을 때][nomap] · [API가 응답하지 않을 때][stale] · [없는 가게를 찾을 때][none].

화면마다의 설명, 판정 기준, 자료 출처, 구조, 아직 못 한 것은 [docs/details.md](docs/details.md)에 있습니다.

[site]: https://mscho199927-beep.github.io/ddakji/
[sent]: https://mscho199927-beep.github.io/ddakji/e/예가원-seoul-yeongdeungpo/?sent=1
[film]: https://youtu.be/4arglUZgIyQ
[a]: https://mscho199927-beep.github.io/ddakji/e/오구반점-seoul-jung/
[q1]: https://mscho199927-beep.github.io/ddakji/q/places-cafes--seoul-gangseo/
[c]: https://mscho199927-beep.github.io/ddakji/e/공린미방-yangsan/
[d]: https://mscho199927-beep.github.io/ddakji/e/목화반점-asan/
[nomap]: https://mscho199927-beep.github.io/ddakji/?demo=nomap
[stale]: https://mscho199927-beep.github.io/ddakji/?demo=stale
[none]: https://mscho199927-beep.github.io/ddakji/search/?q=없는가게
[f2]: docs/phone.md
[f3]: docs/phones.md
[f4]: lib/fines.ts
[f5]: app/globals.css
[f6]: tools/measure.mjs
[f7]: tools/fetch-genrank.ts
[f8]: tools/check-site.ts
[f9]: app/robots.ts
[f10]: lib/heads.ts
[f11]: components/HomeTicket.tsx
[f12]: lib/ai.ts
[replies]: docs/replies.md
