// 굽는 스크립트와 화면이 함께 쓰는 자료의 모양.
import type { ZoneKind } from './fines';

export type Pos = 'door' | 'building';                 // 사람이 문을 찍었으면 door, 상가정보 좌표 그대로면 building

// 묶음 파일의 색인. 조각마다 [열쇠, 시작 위치, 길이]. shops 색인은 끝에 가게 수가 붙는다
export type PackIndex = [key: string, offset: number, length: number, count?: number][];

// names.pack 조각의 한 줄. 정렬은 띄어쓰기와 기호를 뗀 이름순, 같으면 시군구순
export type NameRow = [name: string, cat: number, sgg: number, dong: string, lng: number, lat: number, big?: 1];
// shops.pack 목록의 한 줄. 시군구는 색인의 열쇠에 있다
export type ShopRow = [name: string, cat: number, dong: string, lng: number, lat: number, big?: 1];

// grid.pack 조각
export type GridCell = {
  asOf: Record<string, string>;
  bus: [lng: number, lat: number, name: string][];
  cross: [lng: number, lat: number][];
  hydrant: [lng: number, lat: number][];
  school: [lng: number, lat: number, name: string][];
  lot: [lng: number, lat: number, name: string, pub: 0 | 1, fee2h: number | null, hours: string, street?: 0 | 1, slots?: number][];   // street: 노상(길가) 주차장, slots: 주차 구획 수
};

// regions.json
export type Regions = {
  asOf: string;                                         // 상가정보 기준일
  sido: { name: string; sgg: { code: number; name: string; n: number; food: number; lng: number; lat: number }[] }[];
};
// cover.json: 시군구 코드 -> 그 시군구에 있는 자료
export type Cover = Record<string, { bus?: 1; cross?: 1; hydrant?: 1; school?: 1; lot?: 1 }>;

// ---- GenRank.com 응답에서 추린 주별 자료 (data/genrank/{측정 주}/q/{질문 slug}.json) ----
export type WeekStore = {
  id: string; slug: string; name: string;
  by: { model: string; rank: number; say: string }[];   // AI별 순서와 그 가게를 말한 구절(120자 안)
  park?: string[];                                      // 그 가게를 말하며 주차를 말한 구절
  addr?: string;                                        // 답에서 이름 바로 뒤에 적힌 주소
  naver?: string;                                       // 답이 인용한 네이버 지도 주소(인용 제목이 가게 이름과 같을 때)
  m4: number; t4: number;                               // 최근 4주: 이 가게가 나온 답 수, 물은 답 수
  cands?: Cand[];                                       // 사이트에 싣는 질문 자료에만 붙는다: 위치를 정하지 못한 가게의 후보
};
export type WeekQ = {
  slug: string; text: string; week: string; region: string; leaf: string;
  from4: string;                                        // 4주 묶음의 첫 주
  models: { id: string; name: string }[];
  answers: { model: string; at: string; status: string; park: 0 | 1; ban: 0 | 1 }[];
  stores: WeekStore[];
};
export type WeekMeta = {
  week: string; fetchedAt: string; complete: boolean;
  leaves: string[]; questions: number; wanted: number;
  regions: { slug: string; name: string; level: string; parent?: string; aliases: string[] }[];
  models: { id: string; name: string; provider: string }[];
};

// ---- 가게 위치 (data/genrank/{측정 주}/places.json) ----
export type Place = {
  how: 'addr' | 'name' | 'door';                        // 답에 적힌 주소로, 상호로, 사람이 문을 찍어서
  lng: number; lat: number; sgg: number; dong?: string; shop?: string; big?: 1;
};
export type Cand = { name: string; sgg: number; dong: string; lng: number; lat: number; big?: 1 };
export type Places = Record<string, { place?: Place; cands?: Cand[] }>;   // 가게 slug -> 위치 또는 후보

// ---- 사이트에 싣는 AI 가게 목록 (ai-index.json) ----
export const KINDS: (ZoneKind | null)[] = [null, 'bus', 'cross', 'hydrant', 'school'];
export const F_PAGE = 1, F_BIG = 2, F_DOOR = 4, F_SCHOOL = 8, F_ADDR = 16, F_CANDS = 32, F_DASH = 64, F_SOLID = 128, F_ZONE = 256;   // F_DASH, F_SOLID: 가게 옆 길가의 황색 점선, 실선. F_ZONE: 가게 옆 길이 주정차 금지 구간
// [slug, 이름, 지역 차례, 업종 차례, 이번 주 AI 수, 4주 답 수, 문 앞 값(만 원. 0은 없음, null은 위치 모름), 구역 종류 차례, 경도, 위도, 표시, 가까운 주차장까지 걸어서 몇 분(0은 자료 없음), 그 2시간 요금(원)]
export type AiRow = [slug: string, name: string, r: number, l: number, ai: number, m4: number, door: number | null, kind: number, lng: number | null, lat: number | null, flags: number, min?: number, fee?: number | null];
export type AiIndex = {
  week: string; models: number;
  regions: [slug: string, name: string][];
  leaves: [key: string, name: string][];
  stores: AiRow[];
};

// 업종(leaf)의 이름. GenRank.com의 leaf 열쇠 -> 화면에 쓰는 말
export const LEAF_NAME: Record<string, string> = {
  'places-dining': '맛집',
  'places-cafes': '카페',
  'places-dining-korean': '한식',
  'places-dining-western': '양식',
  'places-dining-chinese': '중식',
  'places-dining-japanese': '일식',
};

// AI 추천을 측정하는 지역. words는 그 지역을 부르는 다른 이름(을지로, 남포동)이다. data/areas.json
export type Area = [slug: string, name: string, stores: number, words: string[]];
