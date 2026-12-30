// 기기에만 두는 것: 저장한 가게와 지역, 조건, 지난번에 본 가게, 내가 찍은 문 자리. 가입이 없다.
import { DEFAULT_COND, type Cond } from './fines';
import type { LngLat } from './geo';

export type SavedStore = { key: string; name: string; path: string; where?: string; door?: number | null; at: number; day?: string };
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
export function setDay(key: string, day: string) { write('stores', getStores().map(s => (s.key === key ? { ...s, day } : s))); }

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
