// 기기에만 두는 것: 저장한 가게와 지역, 조건, 지난번에 본 가게, 내가 찍은 문 자리. 가입이 없다.
import { DEFAULT_COND, type Cond } from './fines';
import type { LngLat } from './geo';

export type SavedStore = { key: string; name: string; path: string; where?: string; door?: number | null; at: number; day?: string; hour?: number };   // day, hour: 약속 날짜와 시간
export type SavedRegion = { slug: string; name: string; seen: string };   // seen: 마지막으로 본 측정 주

function read<T>(key: string, fallback: T): T {
  if (typeof localStorage === 'undefined') return fallback;
  try { const v = localStorage.getItem('ddakji:' + key); return v ? (JSON.parse(v) as T) : fallback; } catch { return fallback; }
}
function write(key: string, value: unknown) {
  try { localStorage.setItem('ddakji:' + key, JSON.stringify(value)); window.dispatchEvent(new Event('ddakji')); } catch { /* 저장 공간이 없으면 넘어간다 */ }
}

export const getCond = () => read<Cond>('cond', DEFAULT_COND);
export const setCond = (c: Cond) => write('cond', c);

export const getStores = () => read<SavedStore[]>('stores', []);
export const isSaved = (key: string) => getStores().some(s => s.key === key);
export function toggleStore(s: SavedStore) {
  const all = getStores(), had = all.some(x => x.key === s.key);
  write('stores', had ? all.filter(x => x.key !== s.key) : [s, ...all].slice(0, 100));
  return !had;
}
// 약속에 담기: 이미 저장한 가게면 날짜만 바꾸고 맨 앞으로 올린다
export function keepStore(s: SavedStore) { write('stores', [s, ...getStores().filter(x => x.key !== s.key)].slice(0, 100)); }
// 첫 화면에 먼저 보여 줄 가게: 다가오는 약속이 먼저, 약속이 없으면 마지막에 저장한 가게. 지난 약속은 건너뛴다.
export function nextVisit(all: SavedStore[], today: string): SavedStore | null {
  const coming = all.filter(s => s.day && s.day >= today).sort((a, b) => a.day!.localeCompare(b.day!) || (a.hour ?? 0) - (b.hour ?? 0));
  return coming[0] ?? all.filter(s => !s.day)[0] ?? null;
}

// 내 딱지. 딱지치기처럼 넘긴 딱지는 내 것이 된다. 가게마다 한 장씩 이 기기에만 모은다.
export type WonTicket = { key: string; name: string; path: string; won: number; fee: number | null; day: string; lot?: string; min?: number; slug?: string; ai?: number; week?: string };   // won: 앞면의 과태료(만 원), fee: 넘겼을 때 나온 2시간 요금(원), day: 넘긴 날
export const getWon = () => read<WonTicket[]>('won', []);
export function winTicket(t: WonTicket) {
  const all = getWon();
  if (!all.some(x => x.key === t.key)) write('won', [t, ...all].slice(0, 300));
  return getWon().length;
}

// AI에게 보낸 딱지. 사과해서 취소해 주었으면 off다. 가게와 AI마다 한 줄씩 이 기기에만 둔다
export type SentBill = { key: string; name: string; path: string; to: string; won: number; day: string; off: boolean };   // to: 대화창 이름(ChatGPT, Gemini, Claude), won: 만 원
export const getBills = () => read<SentBill[]>('bills', []);
export function setBill(b: SentBill) { const all = [b, ...getBills().filter(x => x.key !== b.key || x.to !== b.to)].slice(0, 200); write('bills', all); return all; }

export const getRegions = () => read<SavedRegion[]>('regions', []);
export function toggleRegion(r: SavedRegion) {
  const all = getRegions(), had = all.some(x => x.slug === r.slug);
  write('regions', had ? all.filter(x => x.slug !== r.slug) : [r, ...all].slice(0, 30));
  return !had;
}

// 최근에 본 가게. 가게 찾기 화면의 첫머리에 보여 준다.
export const getRecents = () => read<SavedStore[]>('recents', []);
export function addRecent(s: SavedStore) { write('recents', [s, ...getRecents().filter(x => x.key !== s.key)].slice(0, 6)); }

// 가게마다 내가 찍은 문 자리, 여러 후보 가운데 내가 고른 자리
export const getPin = (key: string) => read<Record<string, LngLat>>('pins', {})[key];
export function setPin(key: string, p: LngLat | null) {
  const all = read<Record<string, LngLat>>('pins', {});
  if (p) all[key] = p; else delete all[key];
  write('pins', all);
}

// 내 주변 가게를 고를 때 쓴 위치. 100m쯤으로 뭉뚱그린 값을 이 기기에만 둔다.
export const getNear = () => read<{ p: LngLat; at: number } | null>('near', null);
export const setNear = (p: LngLat) => write('near', { p, at: Date.now() });

export const getRecentRegions = () => read<{ code: number; name: string }[]>('recent', []);
export function addRecentRegion(r: { code: number; name: string }) { write('recent', [r, ...getRecentRegions().filter(x => x.code !== r.code)].slice(0, 5)); }
