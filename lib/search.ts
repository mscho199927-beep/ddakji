// 가게 검색. 모두 기기 안에서 끝나고 검색어는 밖으로 나가지 않는다.
//   AI가 권한 가게: ai-index.json, 이름 어디든 일치
//   전국 가게, 지역을 골랐을 때: shops.pack의 그 시군구 목록, 이름 어디든 일치
//   전국 가게, 지역이 없을 때: names.pack의 이름순 조각, 이름 앞부분 일치
import { meters } from './geo';
import { chunk, chunkAt, packIndex, packJson, siteJson } from './pack';
import { SIDO_SHORT, shortSido } from './regions';
import type { StoreLine } from './site';
import { lineOf } from './storeData';
import { norm } from './text';
import type { AiIndex, Area, NameRow, Regions, ShopRow } from './types';

export type ShopHit = { name: string; cat: string; sgg: number; where: string; dong: string; lng: number; lat: number; big: boolean };
export type Base = { index: AiIndex; areas: Area[]; regions: Regions; cats: string[]; aliases: Record<string, string>; sggName: Map<number, string>; words: Map<string, number[]>; sidoWords: Map<string, string> };
export const MAX_CHUNKS = 12;       // 이름순 조각이 이보다 많이 걸리면 받지 않고 지역을 고르게 한다
const LIMIT = 60;

const GENERIC_GU = new Set(['중', '동', '서', '남', '북', '강서', '고성']);     // 여러 시도에 같은 이름이 있는 곳은 시도와 함께 쳤을 때만 지역으로 본다

export async function loadBase(): Promise<Base> {
  const [index, regions, cats, aliases, areas] = await Promise.all([
    siteJson<AiIndex>('ai-index.json'), packJson<Regions>('regions.json'), packJson<string[]>('cats.json'), siteJson<Record<string, string>>('aliases.json').catch(() => ({})), siteJson<Area[]>('areas.json').catch(() => []),
    packIndex('names'), packIndex('shops'),
  ]);
  const sggName = new Map<number, string>(), words = new Map<string, number[]>(), sidoWords = new Map<string, string>();
  const add = (w: string, code: number) => { if (w.length >= 2) words.set(w, [...(words.get(w) ?? []), code]); };
  for (const s of regions.sido) {
    for (const [re, shorts] of SIDO_SHORT) if (re.test(s.name)) for (const w of shorts) sidoWords.set(w, s.name);
    for (const g of s.sgg) {
      sggName.set(g.code, `${shortSido(s.name, g.name)} ${g.name}`);
      for (const part of g.name.split(' ')) { add(part, g.code); const bare = part.replace(/(시|군|구)$/, ''); if (bare !== part && !GENERIC_GU.has(bare)) add(bare, g.code); }
    }
  }
  return { index, regions, cats, aliases, areas, sggName, words, sidoWords };
}
// 줄임말 표에 있는 낱말이면 찾을 말을 하나 더한다. "CU" -> "씨유"
export function variants(base: Base, q: string): string[] {
  const out = [q];
  const swapped = q.split(/\s+/).map(w => base.aliases[norm(w)] ?? w).join(' ');
  if (swapped !== q) out.push(swapped);
  const whole = base.aliases[norm(q)];
  if (whole && !out.includes(whole)) out.push(whole);
  return out;
}

// 동네 이름을 쳤을 때: 그 이름으로 부르는 지역의 AI 추천 목록으로 보낸다. "을지로"는 서울 중구, "남포동"은 부산
export function searchAreas(areas: Area[], q: string): Area[] {
  const k = norm(q).replace(/맛집$|카페$/, '');
  if (k.length < 2) return [];
  const hit = (w: string) => { const x = norm(w); return x === k || x.startsWith(k) || (x.length >= 2 && k.startsWith(x) && k.length - x.length <= 1); };
  return areas.filter(a => [a[1], ...a[1].split(' '), ...a[3]].some(hit)).sort((a, b) => b[2] - a[2]).slice(0, 4);
}

export function searchAi(base: Base, q: string): StoreLine[] {
  const keys = variants(base, q).map(norm).filter(k => k.length >= 1);
  if (!keys.length) return [];
  return base.index.stores.filter(r => { const n = norm(r[1]); return keys.some(k => n.includes(k)); }).slice(0, 30)
    .map(r => ({ ...lineOf(r), where: `${base.index.leaves[r[3]]?.[1] ?? ''} · ${base.index.regions[r[2]]?.[1] ?? ''}` }));
}

// 검색어에서 지역을 찾는다. 시군구 이름이 있으면 그 시군구들, 시도 이름뿐이면 구를 고르게 한다.
export function findRegion(base: Base, q: string): { codes: number[]; rest: string[]; sido?: string } {
  const toks = q.trim().split(/\s+/).filter(Boolean);
  let codes: number[] = [], sido: string | undefined;
  const rest: string[] = [];
  for (const t of toks) {
    const hit = base.words.get(t), s = base.sidoWords.get(t);
    if (hit && toks.length > 1) codes = codes.length ? codes.filter(c => hit.includes(c)) : hit;
    else if (s && toks.length > 1) sido = s;
    else rest.push(t);
  }
  if (sido && codes.length) { const inSido = new Set(base.regions.sido.find(x => x.name === sido)?.sgg.map(g => g.code)); const f = codes.filter(c => inSido.has(c)); if (f.length) codes = f; }
  return { codes: [...new Set(codes)].slice(0, 8), rest, sido: codes.length ? undefined : sido };
}

const toHit = (base: Base, name: string, cat: number, sgg: number, dong: string, lng: number, lat: number, big?: 1): ShopHit => ({ name, cat: base.cats[cat] ?? '', sgg, where: base.sggName.get(sgg) ?? '', dong, lng, lat, big: !!big });

// 지역 안에서 이름 일부로 찾는다. 낱말이 여럿이면 모두 들어 있어야 한다.
export async function searchInRegion(base: Base, codes: number[], words: string[], others: boolean): Promise<ShopHit[]> {
  const keys = words.flatMap(w => [norm(base.aliases[norm(w)] ?? w)]).filter(Boolean);
  const kinds = others ? ['f', 'x'] : ['f'];
  const lists = await Promise.all(codes.flatMap(code => kinds.map(async k => ({ code, rows: (await chunk<ShopRow[]>('shops', `${code}-${k}`)) ?? [] }))));
  const out: ShopHit[] = [];
  for (const { code, rows } of lists) for (const r of rows) {
    const n = norm(r[0]) + '|' + norm(r[2]);
    if (keys.every(k => n.includes(k))) { out.push(toHit(base, r[0], r[1], code, r[2], r[3], r[4], r[5])); if (out.length >= LIMIT) return out; }
  }
  return out;
}

// 지역 없이 이름 앞부분으로 찾는다. 띄어쓰기와 기호를 떼고 견준다.
export async function searchPrefix(base: Base, q: string): Promise<{ hits: ShopHit[]; tooMany: boolean }> {
  const { idx } = await packIndex('names');
  const hits: ShopHit[] = [];
  let tooMany = false;
  for (const key of [...new Set(variants(base, q).map(norm))].filter(k => k.length >= 2)) {
    const last = (k: string) => { let lo = 0, hi = idx.length - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (idx[m][0] <= k) lo = m; else hi = m - 1; } return lo; };
    const from = last(key), to = last(key + '\uffff');
    if (to - from + 1 > MAX_CHUNKS) { tooMany = true; continue; }
    const parts = await Promise.all(Array.from({ length: to - from + 1 }, (_, i) => chunkAt<NameRow[]>('names', from + i)));
    for (const rows of parts) for (const r of rows) if (norm(r[0]).startsWith(key) && hits.length < LIMIT) hits.push(toHit(base, r[0], r[1], r[2], r[3], r[4], r[5], r[6]));
  }
  return { hits, tooMany: tooMany && !hits.length };
}

// 아래 묶음에서 AI가 권한 가게와 같은 곳은 뺀다. 이름과 좌표가 같으면 같은 곳이다.
export function withoutAi(base: Base, hits: ShopHit[], ai: StoreLine[]): ShopHit[] {
  if (!ai.length) return hits;
  const rows = base.index.stores.filter(r => r[8] !== null && ai.some(a => a.slug === r[0]));
  return hits.filter(h => !rows.some(r => meters([r[8]!, r[9]!], [h.lng, h.lat]) < 30 && (norm(h.name).includes(norm(r[1])) || norm(r[1]).includes(norm(h.name)))));
}
