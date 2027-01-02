// 정적 페이지를 만들 때 쓰는 자료의 모양. tools/bake-ai.ts 가 raw/site/pages.json 에 쓰고 Next.js 가 빌드 때 읽는다.
import type { CurbKind, LinesMeta } from './curb';
import type { ZoneKind } from './fines';
import type { LngLat } from './geo';
import type { Lot, Zone } from './judge';
import type { Cand, Cover, Place, Pos, WeekQ } from './types';
import type { Weekend } from './when';

// 목록의 한 줄
export type StoreLine = {
  slug: string; name: string; ai: number; m4: number;
  door: number | null;                 // 문 앞 값(만 원). 0은 가까운 금지 구역 없음, null은 위치 모름
  kind: ZoneKind | null; page: boolean; where: string; pos: Pos | null; cands: boolean; park: boolean;
  lot?: [min: number, fee: number | null] | null;   // 가장 가까운 주차장까지 걸어서 몇 분, 2시간 요금(원. 모르면 null). null이면 600m 안에 자료가 없다. 위치를 모르는 가게에는 없다
  curb?: CurbKind;                     // 1분 단속 구역은 없지만 가게 옆 길가(15m 안)에 황색선이 있다. 1은 점선(주차 금지), 2는 실선(주정차 금지), 3은 주정차 금지 구간(25m 안)
};

export type StorePage = {
  slug: string; name: string; region: { slug: string; name: string }; leaf: string; where: string;
  place?: Place; cands?: Cand[];
  ai: number; total: number; m4: number; t4: number; from4: string; week: string;
  qs: { slug: string; text: string; leaf: string; by: { model: string; rank: number; say: string; ban?: 1 }[]; park: string[] }[];      // ban: 그 답에서 주정차 금지나 과태료를 말했다. 말한 AI의 딱지는 취소한다
  naver?: string;
  door: { amount: number | null; kind: ZoneKind | null; gap?: number; school?: boolean; curb?: CurbKind; when?: string };   // curb: 가게 옆 길가의 황색선이나 금지 구간(1분 단속 구역이 있어도 적어 둔다). when: 금지 구간의 금지 시간
  cover: Cover[string];
  zones: Zone[];                        // 지도에 그릴 구역 (150m 안)
  lots: (Lot & { d: number })[];        // 가까운 주차장 (600m 안, 다섯 곳까지)
  asOf: Record<string, string>;
  mates: StoreLine[];
  page: boolean;
};

export type QPage = {
  slug: string; text: string; leaf: string; region: { slug: string; name: string }; week: string; from4: string;
  models: WeekQ['models']; answers: WeekQ['answers']; park: number;
  stores: (StoreLine & { models: string[] })[];
};

export type RegionPage = {
  slug: string; name: string; level: string; parent: string | null;
  qs: { slug: string; text: string; leaf: string; stores: number }[];
  stores: number; placed: number; near: number; cover: Cover[string];
  top: StoreLine[];
};

export type Facts = {
  week: string; measured: string[]; questions: number; answers: number; park: number; ban: number; models: string[];
  stores: number; placed: number; near: number; nearByKind: Record<string, number>;
  bill?: { most: number; least: number };                               // 그런 가게 앞에 한 번씩 세웠을 때의 과태료 합계(만 원). least는 소방시설에 빨간 선이 하나도 없다고 쳤을 때
  due?: { tickets: number; freed: number };                             // AI 앞으로 끊은 딱지 수(그런 가게 수)와, 추천한 AI가 모두 과태료를 말해 취소한 수
  seoul: { placed: number; near: number };
  parkSaid: { stores: number; placed: number; near: number; list: StoreLine[] };
  many: StoreLine[]; manyCount: { ai4: number; ai5: number; one: number };
  fresh: StoreLine[];
  byLeaf: Record<string, { questions: number; answers: number; park: number; ban: number; stores: number; placed: number; near: number }>;
};

// 첫 화면에 바로 놓는 것
export type FrontRow = { slug: string; name: string; where: string; won: number; why: string; ai: number; m4: number; q: { slug: string; text: string }; say?: string };   // say: AI가 주차에 대해 한 말
export type Front = {
  slug: string; day: string; hour: number; weekend: Weekend;            // 오늘의 가게, 고른 날(한국 시간), 처음 보여 줄 약속 시간, 그 둘레 주차장의 토요일·공휴일 시간
  pool: number;                                                         // 오늘의 가게가 될 수 있는 가게 수
  rows: FrontRow[];                                                     // 이번 주 딱지: AI가 많이 추천했고 앞에 1분 단속 구역이 있는 가게
  said: FrontRow[];                                                     // AI가 주차를 말하며 추천했는데 앞에 1분 단속 구역이 있는 가게
  tries: { slug: string; name: string; won: number; night?: number }[]; // 찾기 칸 아래의 보기: 딱지가 8만 원, 없음, 낮과 밤이 다른 12만 원인 가게 하나씩
};

export type Hoods = { day: string; hoods: Record<string, string[]> };      // 동네마다 그날부터 사흘치의 가게(slug). 첫 화면에 동네를 정해 둔 사람에게 나온다

// 첫 화면 지도의 밑그림(tools/scene.ts). 자리는 지도의 가운데를 원점으로 한 px이다. svg(길과 건물의 그림)는 page.tsx가 쪽의 맨 아래에 한 번 넣고, 나머지는 첫 화면의 지도 칸(FirstMap)이 쓴다
export type Scene = {
  slug: string; svg: string;
  pose: string; steps: string;                                          // 차가 선 모습(transform)과 거기까지 달려오는 움직임(@keyframes의 안쪽)
  car: number; dot: [number, number];                                   // 차의 길이, 가게 자리. 지도와 함께 커지고 작아진다
  name: [number, number]; why: [x: number, y: number, dx: number, dy: number];   // 이름표의 가운데(가게 자리에서 몇 px)와 까닭 표시의 가운데(지도의 자리, 거기서 몇 px). 글씨는 늘 같은 크기라 px로 떼어 둔다
  curbs: CurbKind[];                                                    // 보이는 범위에 있는 황색선의 종류
  stand: { at: LngLat; dir: number; focus: LngLat };                    // 실제 지도가 이어받을 것: 차가 선 자리와 방향, 지도의 가운데
};

export type SiteData = {
  week: string; weeks: string[]; tag: string; shopsAsOf: string;
  models: { id: string; name: string; provider: string }[];
  leaves: { key: string; name: string }[];
  stores: Record<string, StorePage>;
  qs: Record<string, QPage>;
  regions: RegionPage[];
  facts: Facts;
  weekFacts: Record<string, Facts>;                                     // 저장된 주마다의 숫자
  sources: { tag: string; bakedAt: string; shops: { lines: number; stores: number; big: number; sgg: number }; covered: Record<string, number> } & Record<string, { file: string; rows: number; used: number; newest: string; oldest: string }>;
  featured: string;
  front: Front;
  hoods: string[];                                                      // 오늘 딱지가 있는 동네. 이 동네의 화면에만 [이 동네 딱지를 날마다 받기]가 나온다
  lines?: LinesMeta | null;                                             // 길가의 황색선 자료(지금은 서울시 차선 자료). 묶음 파일이 없으면 null
};
