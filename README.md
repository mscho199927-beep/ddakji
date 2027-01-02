# 딱지 값

**"거기 앞에 대지 마" 대신, 내일 붙을 과태료 딱지를 오늘 밤 미리 뜯어 친구에게 보냅니다.** 맛집을 고른 2030 직장인이 약속 전날 밤에 엽니다. AI가 추천한 가게의 자리를 공공데이터의 버스정류소·횡단보도·소방시설·황색선과 겹쳐 값을 매깁니다.

**처음 보는 것**: 단속원이 딱지를 떼어 주듯, 화면 속 노란 딱지를 손가락으로 쭉 당기면 점선이 뜯어지고 친구에게 보내는 창이 열립니다. 아직 대지도 않은 차에 과태료가 먼저 도착하는 것입니다. 받은 친구가 딱지를 넘기면 8만 원이 3,840원으로 바뀝니다(영등포 예가원 앞, 제대로 댔을 때의 2시간 값). 과태료는 늘 어기고 나서야 알지만 여기서는 어기기 전날 밤에 옵니다.

**내놓는 것은 순위도 장소도 아닌 과태료 한 장입니다.** 미리 온 과태료라 내일 그 앞에 대지만 않으면 한 푼도 내지 않습니다. 순위표, AI 답 점검표, 챗봇이 아닙니다.

**찾은 사실**: 서울에서 AI가 추천한 맛집은 열 곳 중 일곱 곳 앞이 딱지 자리인데, AI는 답 2,034편에서 과태료를 한 번도 말하지 않았습니다. "주차가 편하고"라며 추천한 어나더사이드 앞도 소방시설 5m 안, 최대 8만 원입니다.

[사이트 열기][site] · [친구가 받는 딱지][sent] · [시연 영상][film]

![휴대폰 다섯 화면. ① 흰 바탕에 굵은 제목 “AI가 추천한 ○○ 앞에 내일 차 대면 딱지 최대 8만 원”, 지도의 빨간 원 안에 선 파란 차, 지도에 얹힌 노란 딱지, 검은 보내기 단추 하나 ② 손가락으로 당긴 딱지. 점선이 위에서부터 벌어지고 그 사이로 지도가 보임 ③ “친구가 오구반점 앞 딱지를 보냈어요” 아래 노란 딱지 한 장 ④ 넘긴 딱지는 통째로 초록, 걷는 길만 굵은 초록 선 ⑤ 덜 내는 돈의 합이 가장 크게 맨 위에, 그 아래 넘긴 초록 딱지](docs/phones.png)

## 사람마다, 고르는 대로 다른 딱지

| 고른 것 | 끊기는 딱지 | 까닭 |
|---|---|---|
| 서울 을지로 [오구반점][a] | 최대 8만 원 | 소방시설 5m 안 |
| 경남 김해 [도도일식][b] | 4만 원 | 횡단보도 위와 그 둘레 |
| 경남 양산 [공린미방][c] 낮 12시 / 저녁 9시 | 12만 원 / 4만 원 | 어린이 보호구역 근처 |
| 충남 아산 [목화반점][d] | 없음 | 30m 안에 금지 구역이 안 보임 |

전국 가게 272만 곳을 이름으로 찾아 끊습니다. 가는 시간, 차 종류, 세울 자리를 바꿔도 값이 달라집니다([`lib/fines.ts`](lib/fines.ts)). 약속에 담으면 첫 화면이 내 약속의 딱지로, 동네를 고르면 우리 동네의 딱지로 바뀝니다.

딱지를 뜯거나 [친구에게 딱지 보내기]를 눌러 보내면 대화창에 노란 딱지 그림이 먼저 뜨고, 친구는 가입 없이 앞면부터 받습니다. 넘기면 제대로 댔을 때의 값과 [여기로 길찾기]가 나옵니다. [약속에 담기]는 전날 저녁 8시에 캘린더로 알려 줍니다. 약속이 없는 날에도 새 딱지가 날마다 붙습니다.

## 화면

전날 밤 한 손에 쥔 휴대폰에서 값부터 읽히게 정했습니다. 모양과 몸짓은 진짜 주차 딱지에서 가져왔습니다. 노란 종이 한 장이고, 당긴 만큼 점선이 위에서부터 벌어지다 톱니를 남기고 뜯어지고, 넘기면 통째로 초록이 됩니다. 목록은 카드가 아니라 선으로 나눈 줄입니다. 390×844 휴대폰의 첫 화면을 브라우저로 잰 자리:

```
위에서 52px  AI가 추천한 ○○ 앞에
            내일 차 대면 딱지 최대 8만 원   (제목 27px 굵게)
      187px  지도. 빨간 원 안에 선 파란 차   (390×400, 아래쪽은 딱지가 덮음)
      423px  노란 딱지. 세우면 최대 8만 원   (350×148, 값만 42px)
      658px  [친구에게 딱지 보내기] [약속에 담기]   (검은 단추 238×56 하나, 그 옆 104×56)
      760px  내가 갈 가게는 얼마일까요?   (누르는 칸 350×56)
```

| 무엇 | 정한 것 | 잰 값 |
|---|---|---|
| 색 | 노랑은 딱지, 초록은 넘긴 딱지와 걷는 길, 빨강은 금지 구역, 파랑은 차에만 | 이름 붙인 색 밖의 색 0 |
| 글꼴 | Pretendard 여섯 크기, 42px는 돈에만 | 그려진 글자 42 27 20 16 14 12px뿐 |
| 여백 | 4의 배수, 화면 옆 20px(360px 휴대폰은 16px) | 215곳 모두 4의 배수 |
| 누르는 칸 | 44px 이상, 검은 단추는 화면에 하나 | 아이폰 17 사파리와 안드로이드 15 크롬의 473개 가운데 작은 것 0([기록](docs/phones.md)) |

아래 시험은 배포할 때마다 돌고, 하나라도 어긋나면 배포가 멈춥니다([`tools/phone-check.mjs`](tools/phone-check.mjs), [폭마다](docs/phone.md)).

```
$ npm run check:phone
- 폭 6가지 × 화면 7개: 가로 넘침 0곳, 가장 낮은 누르는 칸 44px, 가장 낮은 글자 대비 5:1, 이름 없는 색 0, 눌림 0.07초, 넘김 0.52초
- 훑은 요소 28,966개: 그러데이션 0, 이모지 0, 유리 효과 0, 한쪽 색 띠 0, 카드 격자 0
- 보내기 단추까지 한 화면: 360×640, 375×667, 390×664, 412×783, 390×844
- 손가락으로 당기기: 40px이면 도로 붙음, 120px이면 점선이 뜯기고 친구에게 보내는 창이 뜸
```

첫 HTML의 `<style>`에도 그대로 들어 있는 [`app/globals.css`](app/globals.css):

```css
:root { --ink: #0e0e10; --ticket: #ffd91c; --turned: #a9e5c3; --zone: #f23f3a; --lot: #06b85c; --car: #2f6bff; } /* 글씨, 딱지, 넘긴 딱지, 금지 구역, 걷는 길, 차 */
:root { --pad: 20px; --title: 27px; --tall: 236px; --rest: 484px; --stub: 112px; } /* 화면 옆, 제목, 지도, 지도 말고 검은 단추까지, 떼는 조각 */
@media (max-width: 374px) { :root { --pad: 16px; --stub: 100px; } } /* 360px 휴대폰 */
@supports (height: 100svh) { :root { --map: clamp(172px, 100svh - var(--rest), var(--tall)); } } /* 주소창으로 화면이 낮아지면 지도만 줄여 검은 단추까지 보인다 */
.tk-r { transform-origin: 0 100%; transform: rotate(calc(var(--pull, 0) * 9deg)); } /* 옆으로 당긴 만큼 점선이 위에서부터 벌어진다 */
.tk-stub b { font-size: 42px; font-weight: 800; line-height: 1; } /* 딱지 값 */
.tk-in { display: grid; transform-style: preserve-3d; transition: transform 0.52s cubic-bezier(0.3, 0.75, 0.25, 1); } /* 종이처럼 넘어간다 */
```

## 쓴 GenRank.com API와 실행

[`tools/fetch-genrank.ts`](tools/fetch-genrank.ts)가 새벽마다 `GET /api/v2/runs`로 새 측정 주를 확인하고, 새 주면 `GET /api/v2/regions`와 `GET /api/v2/questions/results`로 질문 339개의 답을 받아 `data/genrank/{주}/`에 저장합니다. 첫 화면의 답인 “AI가 추천한 ○○”과 추천 횟수, AI가 한 말, 이번 주 딱지 값에 넣은 가게 1,908곳이 모두 이 응답입니다. 키는 환경변수 `GENRANK_API_KEY`에서만 읽습니다.

```bash
npm install && npm run data   # 공공 자료 묶음 받기
npm run weekly && npm start   # 저장된 답으로 열기(키 없이) http://localhost:4173
```

## 수 옆의 GenRank.com 링크

추천 수마다 그 가게와 질문의 GenRank.com 쪽으로 가는 링크와 측정일이 붙습니다(첫 화면에 32개). 링크가 빠진 쪽이 있으면 배포가 멈춥니다([`tools/check-site.ts`](tools/check-site.ts)). 첫 HTML의 한 줄:

```html
<a href="https://www.genrank.com/ko-kr/e/도도일식-gimhae">GenRank.com: AI 6곳 22번 추천</a> · <a href="https://www.genrank.com/ko-kr/q/places-dining-japanese--gimhae">질문</a> · <time datetime="2026-12-27">12/27</time> 측정
```

## 쪽마다 다른 제목, 설명, 공유 그림

가게 4,000쪽, 질문 339쪽, 지역 75쪽이 저마다 주소를 가진 HTML이고, 제목, 설명, 공유 그림을 그 쪽의 자료로 짓습니다. 하나라도 빠지면 배포가 멈춥니다. noindex가 없고 `/robots.txt`는 `Allow: /`입니다. [`app/e/[slug]/page.tsx`](app/e/%5Bslug%5D/page.tsx):

```tsx
const title = `${s.name} 앞에 차를 세우면: ${headOf(s)}`;
return share(title, description, `/e/${encodeURIComponent(s.slug)}/`, ogStore(s), title); // 제목, 설명, 주소, 공유 그림
```

나온 제목: [오구반점 앞에 차를 세우면: 과태료 8만 원 구역][a] · [“서초 맛집 추천해 줘”에 AI가 추천한 가게 50곳, 그 앞에 차를 대도 될까][q]

## 안 될 때 나오는 말

3초가 넘으면 느리다고 알리고, 15초가 넘거나 실패하면 못 받았다는 말과 [다시 불러오기]를 줍니다. 화면에서 보기: [API가 응답하지 않을 때][stale], [지도를 못 받았을 때][nomap], [찾는 가게가 없을 때][none]. [`lib/load.ts`](lib/load.ts):

```ts
export const SLOW_MS = 3000, STOP_MS = 15000;
const a = setTimeout(onSlow, slow), b = setTimeout(() => { clearTimeout(a); no(new Error('timeout')); }, stop);
```

## 자료에서 찾은 것

2026-12-27 측정에서 서울의 추천 가게 가운데 위치를 정한 1,634곳 중 1,191곳(73%)은 건물 30m 안에 1분만 세워도 신고되는 자리가 있습니다. AI 6곳의 답 2,034편 중 주차를 말한 답은 627편, 주정차 금지나 과태료를 말한 답은 0편입니다(질문에서 주차를 묻지는 않았습니다). 전국의 그런 가게 1,908곳 앞에 한 번씩 세우면 많게는 1억 1,836만 원이고, 매주 다시 셉니다.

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
