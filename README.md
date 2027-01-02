# 딱지 값

**"거기 앞에 대지 마" 대신, 내일 붙을 과태료 딱지를 오늘 밤 미리 뜯어 친구에게 보냅니다.** 맛집을 고른 2030 직장인이 약속 전날 밤에 엽니다. AI가 추천한 맛집마다 딱지가 한 장씩 있고, 값은 고른 가게와 시간, 세울 자리를 공공데이터의 버스정류소·횡단보도·소방시설·황색선에 대어 계산합니다.

**처음 보는 것**: 단속원이 딱지를 떼어 주듯, 노란 딱지를 손가락으로 쭉 당기면 절취선이 뜯어지고 친구에게 보내는 창이 열립니다. 주차 앱은 댈 곳을 찾아 주고, 이 딱지는 친구가 거기 대지 않게 합니다. 받은 친구가 넘기면 초록으로 바뀌며 "7만 6,160원 덜 내요"가 나옵니다(영등포 예가원).

**내놓는 것은 순위도 장소도 아닌 과태료 한 장입니다.** 순위표, AI 답 점검표, 챗봇이 아닙니다.

**찾은 사실**: 서울에서 AI가 추천한 맛집은 열 곳 중 일곱 곳 앞이 딱지 자리인데, AI는 답 2,034편에서 과태료를 한 번도 말하지 않았습니다. "주차가 편하고"라던 어나더사이드 앞도 8만 원 자리입니다.

[사이트 열기][site] · [친구가 받는 딱지][sent] · [시연 영상][film]

![아이폰 17 사파리로 찍은 네 장: 첫 화면, 당기는 중, 친구가 받은 딱지, 넘긴 딱지](docs/screens.png)

## 당겨 뜯어 보내기

40px이면 도로 붙고, 120px이면 뜯기고 친구에게 보내는 창이 뜹니다. [`components/BigTicket.tsx`](components/BigTicket.tsx):

```tsx
if (e.type === 'pointerup' && g.at === 1) { off(1); onTear?.(); } // 다 당기고 놓으면 뜯겨 친구에게 간다
else pull(0); // 덜 당기고 놓으면 도로 붙는다
```

## 사람마다, 고르는 대로 다른 딱지

| 고른 것 | 끊기는 딱지 |
|---|---|
| 서울 을지로 [오구반점][a] | 최대 8만 원, 소방시설 5m 안 |
| 경남 김해 [도도일식][b] | 4만 원, 횡단보도 |
| 경남 양산 [공린미방][c] 낮 12시 / 저녁 9시 | 12만 원 / 4만 원, 어린이 보호구역 |
| 충남 아산 [목화반점][d] | 없음 |

전국 가게 272만 곳을 이름으로 찾아 끊고, 가는 시간, 차 종류, 세울 자리를 바꿔도 값이 달라집니다([`lib/fines.ts`](lib/fines.ts)). 약속에 담으면 첫 화면이 내 약속의 딱지로 바뀝니다.

## 화면

진짜 과태료 딱지를 휴대폰에 옮겼습니다. 흰 화면과 옅은 회색 지도 위에서 넓게 색이 찬 것은 노란 종이 한 장뿐이라, 전날 밤 한 손에 쥐어도 8만 원부터 읽힙니다.

배포할 때마다 일곱 화면을 열어 재고, 어긋나면 멈춥니다([폭마다](docs/phone.md), [아이폰과 안드로이드](docs/phones.md)).

| 정한 것 | 잰 값 |
|---|---|
| 순서: 얼마(제목), 왜(지도와 딱지), 보내기, 내 가게 넣기 | 390×844에서 y 52 제목(27px), 126 한 줄 설명(14px), 187 지도(390×400), 423 딱지(350×148, 값 42px), 515 딱지 넘기기(96×44), 658 보내기(238×56)와 약속에 담기(104×56), 760 가게 이름 넣는 칸(350×56) |
| 보내기 단추까지 스크롤 없이 | 360×640, 375×667, 390×664, 412×783, 390×844 모두 |
| 글꼴 Pretendard 여섯 크기: 딱지 값, 제목, 대목 제목, 본문, 설명, 출처 | 그려진 글자 42 27 20 16 14 12px뿐 |
| 여백은 4의 배수: 화면 옆 20, 딱지 안 16, 단추 사이 8, 대목 사이 36px | 226곳 모두 4의 배수 |
| 색은 이름 붙인 것만 | 이름 붙인 색 밖의 색 0 |
| 누르는 칸 44px 이상, 검은 단추는 하나 | 아이폰 17 사파리와 안드로이드 15 크롬의 471개 가운데 작은 것 0 |
| 320~1280px에서 넘치지 않고, 글자 대비 4.5:1 이상 | 넘침 0, 가장 낮은 글자 5:1 |
| 열자마자 답부터 | 뜨는 창과 묻는 허락 0 |
| 구글 Lighthouse의 휴대폰 검사 | 다섯 화면의 접근성, 권장 사항, 검색 모두 100점 |

[`app/globals.css`](app/globals.css):

```css
:root { --ink: #0e0e10; --ticket: #ffd91c; --turned: #a9e5c3; --zone: #f23f3a; --lot: #06b85c; --car: #2f6bff; } /* 글씨, 딱지, 넘긴 딱지, 금지 구역, 걷는 길, 차 */
.tk-face { --paper: var(--ticket); display: grid; grid-template-columns: var(--stub) 1fr; min-height: 148px; } /* 노란 종이. 왼쪽은 떼는 조각 */
.tk-r { transform-origin: 0 100%; transform: rotate(calc(var(--pull, 0) * 9deg)); } /* 옆으로 당긴 만큼 점선이 위에서부터 벌어진다 */
.tk-back { --paper: var(--turned); transform: rotateX(180deg); } /* 넘기면 초록 종이 */
.btn { height: 56px; border-radius: 16px; background: var(--ink); color: #fff; font-size: 16px; font-weight: 600; } /* 보내기. 검은 단추는 화면에 하나 */
@supports (height: 100svh) { :root { --map: clamp(172px, 100svh - var(--rest), var(--tall)); } } /* 주소창으로 화면이 낮아지면 지도만 줄여 검은 단추까지 보인다 */
```

흔한 모양을 세는 [`tools/phone-check.mjs`](tools/phone-check.mjs):

```js
'그러데이션': s => /gradient/.test(s.backgroundImage),
'유리 효과': s => s.backdropFilter !== 'none',
'한쪽 색 띠': s => strip(s), // 한쪽에만 두른 3px 이상의 색
'이모지': (s, el) => emoji(el),
'카드 격자': (s, el) => boxes(el) >= 3,
// 마지막 결과: 화면의 요소 29,026개에서 모두 0
```

## 쓴 GenRank.com API와 실행

[`tools/fetch-genrank.ts`](tools/fetch-genrank.ts)가 새벽마다 `GET /api/v2/runs`로 새 측정 주를 확인하고, 새 주면 `GET /api/v2/regions`와 `GET /api/v2/questions/results`로 질문 339개의 답을 받아 `data/genrank/{주}/`에 저장합니다. 첫 화면의 “AI가 추천한 ○○”, 추천 횟수, AI가 한 말이 모두 이 응답이고, 응답이 없으면 끊을 딱지도 없습니다. 키는 환경변수 `GENRANK_API_KEY`에서만 읽습니다.

```bash
npm install && npm run data   # 공공 자료 묶음 받기
npm run weekly && npm start   # 저장된 답으로 열기(키 없이) http://localhost:4173
```

## 수 옆의 GenRank.com 링크

추천 수마다 그 가게와 질문의 GenRank.com 링크와 측정일이 붙습니다. 배포할 때마다 4,416쪽의 링크 55,401개를 세고(첫 화면에 32개), 빠진 쪽이 있으면 멈춥니다([`tools/check-site.ts`](tools/check-site.ts)). 첫 HTML 한 줄:

```html
<a href="https://www.genrank.com/ko-kr/e/도도일식-gimhae">GenRank.com: AI 6곳 22번 추천</a> · <a href="https://www.genrank.com/ko-kr/q/places-dining-japanese--gimhae">질문</a> · <time datetime="2026-12-27">12/27</time> 측정
```

## 쪽마다 다른 제목, 설명, 공유 그림

가게 4,000쪽(`/e/…`), 질문 339쪽(`/q/…`), 지역 75쪽(`/r/…`)이 저마다 주소를 가진 HTML입니다. noindex가 없고 [`app/robots.ts`](app/robots.ts)는 `allow: '/'`입니다. 제목, 설명, 공유 그림은 [`lib/heads.ts`](lib/heads.ts):

```ts
가게: s => [`${s.name} 앞에 차를 세우면: ${headOf(s)}`, storeText(s), ogStore(s)],
질문: q => [`“${q.text}”에 AI가 추천한 가게 ${q.stores.length}곳, 그 앞에 차를 대도 될까`, questionText(q), ogQuestion(q.slug)],
지역: r => [`${fullRegion(r)}에서 AI가 추천한 가게 ${r.stores}곳, 그 앞에 차를 대도 될까`, regionText(r), ogRegion(r.slug)],
```

## 안 될 때

느리면 알리고, 못 받으면 [다시 불러오기], API가 답하지 않으면 [지난 답][stale], 없는 가게면 [못 찾았다고][none] 말합니다. [`components/HomeTicket.tsx`](components/HomeTicket.tsx):

```tsx
{slow && <Say text={SAY.mapSlow} on="net" />}
{fail && <Say text={SAY.mapFail} more={SAY.mapFailMore} again={again} />}
{gone && <Say text={SAY.gone} />}
{old && data.ai && <Say text={SAY.stale(data.ai.week)} />}
```

## 자료에서 찾은 것

2026-12-27 측정에서 서울의 추천 가게 가운데 위치를 정한 1,634곳 중 1,191곳(73%)은 건물 30m 안에 1분만 세워도 신고되는 자리가 있습니다. AI 6곳의 답 2,034편 중 주차를 말한 답은 627편, 주정차 금지나 과태료를 말한 답은 0편입니다(질문에서 주차를 묻지는 않았습니다). "주차가 편하고"라며 추천한 어나더사이드 앞도 소방시설 5m 안, 최대 8만 원입니다. 전국의 그런 가게 1,908곳 앞에 한 번씩 세우면 많게는 1억 1,836만 원이고, 매주 다시 셉니다.

화면마다의 설명, 판정 기준, 자료 출처, 구조, 아직 못 한 것은 [docs/details.md](docs/details.md)에 있습니다.

[site]: https://mscho199927-beep.github.io/ddakji/
[sent]: https://mscho199927-beep.github.io/ddakji/e/예가원-seoul-yeongdeungpo/?sent=1
[film]: https://youtu.be/4arglUZgIyQ
[a]: https://mscho199927-beep.github.io/ddakji/e/오구반점-seoul-jung/
[b]: https://mscho199927-beep.github.io/ddakji/e/도도일식-gimhae/
[c]: https://mscho199927-beep.github.io/ddakji/e/공린미방-yangsan/
[d]: https://mscho199927-beep.github.io/ddakji/e/목화반점-asan/
[q]: https://mscho199927-beep.github.io/ddakji/q/places-dining--seoul-seocho/
[r]: https://mscho199927-beep.github.io/ddakji/r/seoul-jung/
[nomap]: https://mscho199927-beep.github.io/ddakji/?demo=nomap
[stale]: https://mscho199927-beep.github.io/ddakji/?demo=stale
[none]: https://mscho199927-beep.github.io/ddakji/search/?q=없는가게
