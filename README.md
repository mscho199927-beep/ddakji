# 딱지 값

**"거기 앞에 대지 마" 대신, 내일 붙을 과태료 딱지를 오늘 밤 미리 뜯어 친구에게 보냅니다.** 맛집을 고른 2030 직장인이 약속 전날 밤에 엽니다. AI가 추천한 맛집마다 딱지가 한 장씩 있고, 값은 고른 가게와 시간, 세울 자리를 공공데이터의 버스정류소·횡단보도·소방시설·황색선에 대어 계산합니다.

**처음 보는 것**: 단속원이 딱지를 떼어 주듯, 노란 딱지를 손가락으로 쭉 당기면 절취선이 뜯어지고 친구에게 보내는 창이 열립니다. 받은 친구가 딱지를 넘기면 8만 원이 3,840원으로 바뀝니다(영등포 예가원 앞, 제대로 댔을 때의 2시간 값). 과태료는 늘 어기고 나서야 알지만 여기서는 어기기 전날 밤에 옵니다.

**내놓는 것은 순위도 장소도 아닌 과태료 한 장입니다.** 미리 온 과태료라 내일 그 앞에 대지만 않으면 한 푼도 내지 않습니다. 순위표, AI 답 점검표, 챗봇이 아닙니다.

**찾은 사실**: 서울에서 AI가 추천한 맛집은 열 곳 중 일곱 곳 앞이 딱지 자리인데, AI는 답 2,034편에서 과태료를 한 번도 말하지 않았습니다.

[사이트 열기][site] · [친구가 받는 딱지][sent] · [시연 영상][film]

| <img src="docs/screens/first.png" width="190" alt="첫 화면"> | <img src="docs/screens/tear.png" width="190" alt="당기는 중"> | <img src="docs/screens/sent.png" width="190" alt="친구가 받은 딱지"> | <img src="docs/screens/turn.png" width="190" alt="넘긴 딱지"> |
|---|---|---|---|
| **첫 화면.** 제목 27px. 빨간 원 안에 선 파란 차, 그 위에 노란 딱지 350×148px, 값만 42px. 검은 단추는 높이 56px로 하나 | **당기는 중.** '절취선' 글자가 반으로 갈라지고 사이로 지도가 비칩니다. 놓으면 보내기 창이 열립니다 | **친구가 받은 딱지.** "친구가 오구반점 앞 딱지를 보냈어요" 아래 노란 앞면 한 장. 가입 없이 열립니다 | **넘긴 딱지.** 통째로 초록. 2시간 값과 걷는 시간, 지도에는 걷는 길만 굵은 초록 선 |

## 사람마다, 고르는 대로 다른 딱지

| 고른 것 | 끊기는 딱지 | 까닭 |
|---|---|---|
| 서울 을지로 [오구반점][a] | 최대 8만 원 | 소방시설 5m 안 |
| 경남 김해 [도도일식][b] | 4만 원 | 횡단보도 위와 그 둘레 |
| 경남 양산 [공린미방][c] 낮 12시 / 저녁 9시 | 12만 원 / 4만 원 | 어린이 보호구역 근처 |
| 충남 아산 [목화반점][d] | 없음 | 30m 안에 금지 구역이 안 보임 |

전국 가게 272만 곳을 이름으로 찾아 끊습니다. 가는 시간, 차 종류, 세울 자리를 바꿔도 값이 달라집니다([`lib/fines.ts`](lib/fines.ts)). 약속에 담으면 첫 화면이 내 약속의 딱지로, 동네를 고르면 우리 동네의 딱지로 바뀝니다.

## 화면

전날 밤 한 손에 쥔 휴대폰에서 값부터 읽히게 정했습니다. 모양과 몸짓은 진짜 주차 딱지에서 가져왔습니다. 목록은 카드가 아니라 선으로 나눈 줄입니다.

- 주소창으로 화면이 낮아지면 지도만 줄어들어 검은 보내기 단추가 가려지지 않습니다.
- "8만 원"은 줄 끝에서 갈라지지 않고, 이름이 긴 주차장은 이름만 줄고 걷는 시간은 남습니다.
- 지도가 늦으면 그려 둔 골목에 차가 먼저 서고, 그 자리에서 실제 지도로 이어집니다.
- 당기는 동안 점선이 한 마디씩 끊기며 떨리고(안드로이드), 움직임 줄이기를 켠 휴대폰에서는 날아가지 않습니다.

아래는 배포할 때마다 브라우저로 일곱 화면을 열어 잰 값이고, 하나라도 어긋나면 배포가 멈춥니다([폭마다](docs/phone.md)).

| 무엇 | 정한 것 | 잰 값 |
|---|---|---|
| 열자마자 | 답부터. 가입, 위치 허락, 안내 창을 띄우지 않음 | 뜨는 창과 묻는 허락 0 |
| 순서 | 얼마(제목), 왜(지도와 딱지), 보내기(검은 단추), 내 가게 넣기 | 390×844에서 y 52 제목, 187 지도, 423 딱지, 658 보내기, 760 가게 이름 넣는 칸 |
| 한 화면 | 보내기 단추까지 스크롤 없이 | 360×640, 375×667, 390×664, 412×783, 390×844 모두 |
| 색 | 노랑은 딱지, 초록은 넘긴 딱지와 걷는 길, 빨강은 금지 구역, 파랑은 차에만 | 이름 붙인 색 밖의 색 0 |
| 글꼴 | Pretendard 여섯 크기, 42px는 돈에만 | 그려진 글자 42 27 20 16 14 12px뿐 |
| 여백 | 4의 배수, 화면 옆 20px(360px 휴대폰은 16px) | 224곳 모두 4의 배수 |
| 누르는 칸 | 44px 이상, 검은 단추는 화면에 하나 | 아이폰 17 사파리와 안드로이드 15 크롬의 473개 가운데 작은 것 0([기록](docs/phones.md)) |
| 당겨 뜯기 | 손가락을 따라 벌어지고, 덜 당기면 도로 붙음 | 40px이면 도로 붙고, 120px이면 뜯기고 친구에게 보내는 창이 뜸 |
| 폭, 대비 | 여섯 폭(320~1280px)에서 넘치지 않고, 글자 대비 4.5:1 이상 | 넘침 0, 가장 낮은 글자 5:1 |
| 흔한 모양 | 그러데이션, 이모지, 유리 효과, 한쪽 색 띠, 카드 격자를 쓰지 않음 | 요소 28,978개를 훑어 모두 0 |

흔한 모양을 세는 [`tools/phone-check.mjs`](tools/phone-check.mjs):

```js
if (/gradient/.test(s.backgroundImage)) common['그러데이션']++;
```

첫 HTML의 `<style>`에도 그대로 든 [`app/globals.css`](app/globals.css):

```css
:root { --ink: #0e0e10; --ticket: #ffd91c; --turned: #a9e5c3; --zone: #f23f3a; --lot: #06b85c; --car: #2f6bff; } /* 글씨, 딱지, 넘긴 딱지, 금지 구역, 걷는 길, 차 */
:root { --pad: 20px; --title: 27px; --tall: 236px; --rest: 484px; --stub: 112px; } /* 화면 옆, 제목, 지도, 지도 말고 검은 단추까지, 떼는 조각 */
@media (max-width: 374px) { :root { --pad: 16px; --stub: 100px; } } /* 360px 휴대폰 */
.tk-r { transform-origin: 0 100%; transform: rotate(calc(var(--pull, 0) * 9deg)); } /* 옆으로 당긴 만큼 점선이 위에서부터 벌어진다 */
```

## 쓴 GenRank.com API와 실행

[`tools/fetch-genrank.ts`](tools/fetch-genrank.ts)가 새벽마다 `GET /api/v2/runs`로 새 측정 주를 확인하고, 새 주면 `GET /api/v2/regions`와 `GET /api/v2/questions/results`로 질문 339개의 답을 받아 `data/genrank/{주}/`에 저장합니다. 첫 화면의 답인 “AI가 추천한 ○○”과 추천 횟수, AI가 한 말, 이번 주 딱지 값에 넣은 가게 1,908곳이 모두 이 응답입니다. 키는 환경변수 `GENRANK_API_KEY`에서만 읽습니다.

```bash
npm install && npm run data   # 공공 자료 묶음 받기
npm run weekly && npm start   # 저장된 답으로 열기(키 없이) http://localhost:4173
```

## 수 옆의 GenRank.com 링크

추천 수마다 그 가게와 질문의 GenRank.com 쪽으로 가는 링크와 측정일이 붙습니다. 배포할 때마다 4,416쪽의 링크 55,401개를 세고(첫 화면에 32개), 빠진 쪽이 있으면 멈춥니다([`tools/check-site.ts`](tools/check-site.ts)). 첫 HTML의 한 줄:

```html
<a href="https://www.genrank.com/ko-kr/e/도도일식-gimhae">GenRank.com: AI 6곳 22번 추천</a> · <a href="https://www.genrank.com/ko-kr/q/places-dining-japanese--gimhae">질문</a> · <time datetime="2026-12-27">12/27</time> 측정
```

## 쪽마다 다른 제목, 설명, 공유 그림

가게 4,000쪽, 질문 339쪽, 지역 75쪽이 저마다 주소를 가진 HTML이고, 제목, 설명, 공유 그림을 그 쪽의 자료로 짓습니다. 하나라도 빠지면 배포가 멈춥니다. noindex가 없고 `/robots.txt`는 `Allow: /`입니다. [`lib/heads.ts`](lib/heads.ts):

```ts
export const storeHead = (s: StorePage) => share(`${s.name} 앞에 차를 세우면: ${headOf(s)}`, storeText(s), `/e/${enc(s.slug)}/`, ogStore(s));
export const questionHead = (q: QPage) => share(`“${q.text}”에 AI가 추천한 가게 ${q.stores.length}곳, 그 앞에 차를 대도 될까`, questionText(q), `/q/${enc(q.slug)}/`, ogQuestion(q.slug));
export const regionHead = (r: RegionPage) => share(`${fullRegion(r)}에서 AI가 추천한 가게 ${r.stores}곳, 그 앞에 차를 대도 될까`, regionText(r), `/r/${r.slug}/`, ogRegion(r.slug));
```

나온 제목: [오구반점 앞에 차를 세우면: 과태료 8만 원 구역][a]

## 안 될 때 나오는 말

3초가 넘으면 느리다고 알리고, 15초가 넘거나 실패하면 못 받았다는 말과 [다시 불러오기]를 줍니다. 화면에서 보기: [API가 응답하지 않을 때][stale], [지도를 못 받았을 때][nomap], [찾는 가게가 없을 때][none]. [`lib/load.ts`](lib/load.ts):

```ts
export const SLOW_MS = 3000, STOP_MS = 15000;
const a = setTimeout(onSlow, slow), b = setTimeout(() => { clearTimeout(a); no(new Error('timeout')); }, stop);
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
