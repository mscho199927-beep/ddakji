# 딱지 값 (ddakji) 작업 안내

AI가 권한 가게 앞에 차를 세우면 과태료가 얼마인지 보여 주는 정적 사이트다. GenRank.com 공모전 개발 트랙 출품작.
설계는 `C:\personal\딱지값-최종-설계.md`에 있다. 구현이 설계와 다르면 설계서의 "구현하며 바뀐 것"을 본다.

이 폴더는 `C:\personal`의 다른 프로젝트(상담일지 앱)와 따로다. 맨 위 폴더의 `app\`, `tools\`, `docs\`, `CLAUDE.md`는 그 프로젝트의 것이니 건드리지 않는다.

## 지킬 것

- **키를 드러내지 않는다.** GenRank.com API 키는 `.env.local`(git 밖)과 GitHub 비밀값 `GENRANK_API_KEY`에만 있다. 출력하거나 커밋하지 않는다. 화면 코드(`app/`)에서 읽지 않는다.
- **GenRank.com 약관**: 출처를 밝힌다. 답 원문 전체를 저장하거나 올리지 않는다(120자 안의 구절만). 순서를 품질 순위처럼 쓰지 않는다. 키는 계정 주인만 쓴다.
- **API 한도를 아낀다.** `/questions/results`는 질문 하나에 한도 1을 쓴다. `npm run genrank:fetch`는 이미 받은 질문을 다시 받지 않는다. 시험할 때는 `--from-raw`나 저장된 `data/genrank/`를 쓴다.
- **근거가 있는 것만 말한다.** 자료가 없으면 "확인 안 됨", "이 지역은 자료 없음"이라고 적는다. 건물 기준 좌표에는 "문 앞"이라고 쓰지 않는다. 가게 탓으로 쓰지 않는다.
- **디자인 규칙**: 글자는 검정과 회색만. 노랑은 로고와 딱지에만, 빨강·초록·파랑은 지도에만. 그러데이션·이모지·유리 효과·카드 격자 금지. 휴대폰 폭 기준, 누르는 칸 44px 이상.
- 올릴 결과물은 GitHub Actions(리눅스)에서만 만든다. 윈도우에서 `next build`한 결과물은 올리지 않는다(`npm run dev`는 괜찮다).
- 답변과 주석, 커밋 메시지는 한국어로 쓴다.

## 자주 쓰는 명령

```bash
npm install && npm run fonts
npm run dev                  # 개발 서버 (app/public/data 에 구운 자료가 있어야 한다)
npm test                     # 금액, 판정, 이름 규칙
npm run typecheck
npm run genrank:match && npm run genrank:bake   # 받아 둔 주별 자료로 다시 굽기 (API를 부르지 않는다)
npm run build && npm run check:site && node tools/serve-out.mjs
```

구운 묶음 파일(`app/public/data/20260930/`, `raw/build/20260930/`)은 git에 없다. Release `data-20260930`의 `site.zip`, `build.zip`을 받아 풀거나 `npm run bake:shops`, `npm run bake:grid`로 직접 굽는다.

## 어디에 무엇이 있나

- `app/lib/judge.ts`, `fines.ts`: 판정과 금액. 빌드와 브라우저가 함께 쓴다. 바꾸면 `app/tests`를 돌린다.
- `app/components/DoorMap.tsx`: 지도, 금지 구역, 차. `StoreView.tsx`: 가게 화면 전체.
- `tools/match-address.ts`, `names.ts`: AI가 쓴 이름을 상가정보와 맞추는 규칙.
- `tools/bake-ai.ts`: 이번 주 숫자와 정적 페이지 자료(`raw/site/pages.json`).
- `data/doors.json`: 사람이 확인한 문 자리(`{ "가게 slug": { "lng": …, "lat": … } }`). 넣으면 그 가게는 "문 위치 확인함"이 된다.
