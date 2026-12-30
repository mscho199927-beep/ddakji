// 정적 페이지를 만들 때 쓰는 자료의 모양. tools/bake-ai.ts 가 raw/site/pages.json 에 쓰고 Next.js 가 빌드 때 읽는다.
import type { CurbKind, LinesMeta } from './curb';
import type { ZoneKind } from './fines';
import type { Lot, Zone } from './judge';
import type { Cand, Cover, Place, Pos, WeekQ } from './types';

// 목록의 한 줄
export type StoreLine = {
  slug: string; name: string; ai: number; m4: number;
  door: number | null;                 // 문 앞 값(만 원). 0은 가까운 금지 구역 없음, null은 위치 모름
  kind: ZoneKind | null; page: boolean; where: string; pos: Pos | null; cands: boolean; park: boolean;
  curb?: CurbKind;                     // 1분 단속 구역은 없지만 가게 옆 길가(15m 안)에 황색선이 있다. 1은 점선(주차 금지), 2는 실선(주정차 금지), 3은 주정차 금지 구간(25m 안)
};

export type StorePage = {
  slug: string; name: string; region: { slug: string; name: string }; leaf: string; where: string;
  place?: Place; cands?: Cand[];
  ai: number; total: number; m4: number; t4: number; from4: string; week: string;
  qs: { slug: string; text: string; leaf: string; by: { model: string; rank: number; say: string }[]; park: string[] }[];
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
  seoul: { placed: number; near: number };
  parkSaid: { stores: number; placed: number; near: number; list: StoreLine[] };
  many: StoreLine[]; manyCount: { ai4: number; ai5: number; one: number };
  fresh: StoreLine[];
  byLeaf: Record<string, { questions: number; answers: number; park: number; ban: number; stores: number; placed: number; near: number }>;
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
  lines?: LinesMeta | null;                                             // 길가의 황색선 자료(지금은 서울시 차선 자료). 묶음 파일이 없으면 null
};
