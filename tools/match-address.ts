// AI가 권한 가게의 위치를 찾는다. 결과는 data/genrank/{측정 주}/places.json 에 적는다.
//   1) 사람이 문을 찍어 둔 가게 (data/doors.json)
//   2) 답에 적힌 주소가 상가정보에 있는 건물이면 그 건물의 좌표
//   3) 그 지역의 음식 업종 가게 가운데 상호가 같은 곳이 한 곳뿐이면 그 좌표
//   여러 곳이거나 앞부분만 같으면 후보로 둔다. 추측해서 고르지 않는다.
// 쓰는 법: npm run genrank:match [-- --week 2026-12-27]
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { meters } from '../app/lib/geo';
import { norm } from '../app/lib/text';
import type { Cand, Place, Places, Regions, WeekMeta, WeekQ } from '../app/lib/types';
import { JIBUN, ROAD } from './genrank';
import { CAFE_LIKE, NOT_BRANCH, core, hintTokens, parse } from './names';
import { BAKED_BUILD, BAKED_SITE, PackReader, ROOT, WEEKS, arg, fmt, readJson, writeJson } from './lib';

type Shop = { n0: string; br: string; cat: number; dong: string; lng: number; lat: number; big?: 1; sgg: number };
type AddrChunk = { r: Record<string, [number, number]>; j: Record<string, [number, number]> };

const week = arg('week') ?? readdirSync(WEEKS).filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort().pop()!;
const dir = join(WEEKS, week);
const meta = readJson<WeekMeta>(join(dir, 'meta.json'));
const regions = readJson<Regions>(join(BAKED_SITE, 'regions.json'));
const cats = readJson<string[]>(join(BAKED_SITE, 'cats.json'));
const doors = existsSync(join(ROOT, 'data', 'doors.json')) ? readJson<Record<string, { lng: number; lat: number }>>(join(ROOT, 'data', 'doors.json')) : {};
const foodPack = new PackReader(join(BAKED_BUILD, 'food'));
const addrPack = new PackReader(join(BAKED_BUILD, 'addr'));

// ---- GenRank.com의 지역 -> 상가정보의 시군구 코드 ----
const allSgg = regions.sido.flatMap(s => s.sgg.map(g => ({ sido: s.name, ...g })));
const sggName = new Map(allSgg.map(g => [g.code, g.name]));
const sidoNames = new Set(regions.sido.map(s => s.name));
// 2026-09 상가정보에는 광주와 전남이 '전남광주통합특별시'로 묶여 있다
const sidoOf = (n: string) => (sidoNames.has(n) ? n : (n === '광주광역시' || n === '전라남도') && sidoNames.has('전남광주통합특별시') ? '전남광주통합특별시' : n);
function codesOf(r: WeekMeta['regions'][number]): number[] {
  if (r.level === 'sido') {
    const sido = sidoOf(r.name);
    if (r.name === '광주광역시' && sido !== r.name) return allSgg.filter(g => g.sido === sido && /구$/.test(g.name)).map(g => g.code);
    return allSgg.filter(g => g.sido === sido).map(g => g.code);
  }
  const sido = sidoOf(r.parent ?? '');
  return allSgg.filter(g => g.sido === sido && (g.name === r.name || g.name.startsWith(r.name + ' '))).map(g => g.code);
}

class RegionShops {
  rows: Shop[] = [];
  byName = new Map<string, Shop[]>();
  byFull = new Map<string, Shop[]>();
  byCore = new Map<string, Shop[]>();
  constructor(public codes: number[], public places: string[]) {
    for (const code of codes) for (const r of foodPack.get<[string, string, number, string, number, number, 1?][]>(String(code)) ?? []) {
      const s: Shop = { n0: r[0], br: r[1], cat: r[2], dong: r[3], lng: r[4], lat: r[5], big: r[6], sgg: code };
      this.rows.push(s);
      push(this.byName, norm(s.n0), s);
      if (s.br) push(this.byFull, norm(s.n0 + s.br), s);
      push(this.byCore, core(s.n0, places), s);
    }
  }
}
function push<K, V>(m: Map<K, V[]>, k: K, v: V) { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); }

// 50m 안에 모여 있는 후보는 한 자리로 본다
function spots(c: Shop[]): Shop[] {
  const out: Shop[] = [];
  for (const s of c) if (!out.some(o => meters([o.lng, o.lat], [s.lng, s.lat]) <= 50)) out.push(s);
  return out;
}

type Found = { shop?: Shop; cands: Shop[]; tier: string };
function byName(name: string, leaf: string, R: RegionShops): Found {
  const { base, branch, hint } = parse(name);
  const full = norm(base + branch), b = norm(base);
  if (!b) return { cands: [], tier: 'none' };
  const toks = hintTokens(branch + ' ' + hint);
  const hits = (s: Shop) => { const hay = `${norm(s.br)}|${norm(s.dong.replace(/\d+/g, ''))}|${norm(sggName.get(s.sgg) ?? '')}`; return toks.some(t => hay.includes(t)); };
  const one = (c: Shop[]) => (spots(c).length === 1 ? c[0] : undefined);
  const wantsMain = /본점/.test(branch + hint);

  // 1) 상호와 지점이 모두 같다
  let c = branch ? R.byFull.get(full) ?? [] : [];
  if (c.length && one(c)) return { shop: c[0], cands: c, tier: '상호와 지점이 같음' };
  // 2) 상호가 통째로 같다
  if (!c.length) c = R.byName.get(full) ?? [];
  if (c.length) {
    if (one(c)) return plausible(c[0], name, leaf) ? { shop: c[0], cands: c, tier: '상호가 같음' } : { cands: c, tier: '상호는 같지만 업종이 다름' };
    const n = toks.length ? c.filter(hits) : [];
    if (n.length && one(n)) return { shop: n[0], cands: c, tier: '상호가 같고 동네가 맞음' };
    if (wantsMain) { const m = c.filter(s => s.br.includes('본점')); if (m.length && one(m)) return { shop: m[0], cands: c, tier: '상호가 같고 본점' }; }
    return { cands: c, tier: '상호가 같은 곳이 여럿' };
  }
  // 3) 지점 꼬리말을 뗀 상호가 같다. 지점을 확인할 수 있을 때만 확정한다.
  let rest = branch;
  c = branch ? R.byName.get(b) ?? [] : [];
  if (!c.length) {                       // "부타캣강서점"처럼 붙여 쓴 지점
    for (let cut = full.length - 2; cut >= 2 && !c.length; cut--) {
      const tail = full.slice(cut);
      if (!tail.endsWith('점') || tail.length > 10 || NOT_BRANCH.some(x => tail.endsWith(x))) continue;
      c = R.byName.get(full.slice(0, cut)) ?? []; rest = tail;
    }
  }
  if (c.length) {
    const t2 = hintTokens(rest + ' ' + hint);
    const n = t2.length ? c.filter(s => { const hay = `${norm(s.br)}|${norm(s.dong.replace(/\d+/g, ''))}|${norm(sggName.get(s.sgg) ?? '')}`; return t2.some(t => hay.includes(t)); }) : [];
    if (n.length && one(n)) return { shop: n[0], cands: c, tier: '상호가 같고 지점이 맞음' };
    if (/본점/.test(rest + hint)) { const m = c.filter(s => s.br.includes('본점')); if (m.length && one(m)) return { shop: m[0], cands: c, tier: '상호가 같고 본점' }; }
    const bare = c.filter(s => !s.br);     // 지점명 없이 올라 있는 가게가 그 지역에 한 곳뿐이면 그 가게로 본다
    if (c.length === bare.length && one(bare)) return { shop: bare[0], cands: c, tier: '지점을 뗀 상호가 한 곳' };
    return { cands: c, tier: '지점을 확인하지 못함' };
  }
  // 4) 군말과 지역 이름을 뗀 꼴이 같다
  const k = core(name, R.places);
  c = k.length >= 3 ? R.byCore.get(k) ?? [] : [];
  if (c.length) return one(c) && plausible(c[0], name, leaf) ? { shop: c[0], cands: c, tier: '군말을 뗀 상호가 같음' } : { cands: c, tier: '군말을 뗀 상호가 여럿' };
  // 5) 앞부분만 같다. 후보로만 둔다.
  if (b.length >= 3) {
    c = [];
    for (const [key, list] of R.byName) if (key.length >= 3 && (key.startsWith(b) || b.startsWith(key)) && Math.min(key.length, b.length) * 2 >= Math.max(key.length, b.length)) c.push(...list);
    if (c.length) return { cands: c, tier: '앞부분만 같음' };
  }
  return { cands: [], tier: 'none' };
}
// 카페 질문의 짧은 이름이 카페가 아닌 업종에 맞으면 우연히 같은 이름일 수 있다
function plausible(s: Shop, name: string, leaf: string) {
  return !(leaf === 'places-cafes' && norm(name).length <= 3 && !CAFE_LIKE.has(cats[s.cat]));
}

// ---- 답에 적힌 주소 -> 건물 좌표 ----
const addrCache = new Map<number, AddrChunk | undefined>();
function byAddr(text: string, codes: number[]): { lng: number; lat: number; sgg: number } | undefined {
  const r = ROAD.exec(text), j = JIBUN.exec(text);
  for (const code of codes) {
    if (!addrCache.has(code)) addrCache.set(code, addrPack.get<AddrChunk>(String(code)));
    const a = addrCache.get(code);
    if (!a) continue;
    const xy = (r && a.r[`${r[1].replace(/\s/g, '')}|${r[2]}|${r[3] ?? ''}`]) || (j && a.j[`${j[1]}|${j[2]}|${j[3] ?? ''}`]);
    if (xy) return { lng: xy[0], lat: xy[1], sgg: code };
  }
}

// ---- 돌린다 ----
const regionShops = new Map<string, RegionShops>();
const regionOf = new Map(meta.regions.map(r => [r.slug, r]));
function shopsOf(slug: string): RegionShops {
  let R = regionShops.get(slug);
  if (!R) {
    const r = regionOf.get(slug)!;
    const codes = codesOf(r);
    if (!codes.length) console.log(`시군구를 찾지 못한 지역: ${slug} (${r.name})`);
    const short = r.name.replace(/(특별자치시|특별자치도|광역시|특별시|시|군|구)$/, '');
    regionShops.set(slug, R = new RegionShops(codes, [...new Set([...r.aliases, r.name, short].map(norm))].filter(x => x.length >= 2)));
  }
  return R;
}

const out: Places = {};
const tiers = new Map<string, number>();
const count = { stores: 0, door: 0, addr: 0, name: 0, cands: 0, none: 0, clash: 0 };
const perLeaf = new Map<string, [number, number]>();
const firstLeaf = new Map<string, string>();
const toCand = (s: Shop): Cand => ({ name: s.br ? `${s.n0} ${s.br}` : s.n0, sgg: s.sgg, dong: s.dong, lng: s.lng, lat: s.lat, ...(s.big ? { big: 1 as const } : {}) });

for (const f of readdirSync(join(dir, 'q')).filter(n => n.endsWith('.json')).sort()) {
  const q = readJson<WeekQ>(join(dir, 'q', f));
  const R = shopsOf(q.region);
  for (const s of q.stores) {
    const had = out[s.slug];
    if (had?.place) continue;                                   // 다른 질문에서 이미 찾았다
    if (!had) { count.stores++; firstLeaf.set(s.slug, q.leaf); const l = perLeaf.get(q.leaf) ?? [0, 0]; l[0]++; perLeaf.set(q.leaf, l); }
    let place: Place | undefined;
    const found = byName(s.name, q.leaf, R);
    const a = s.addr ? byAddr(s.addr, R.codes) : undefined;
    if (doors[s.slug]) {
      const d = doors[s.slug], near = found.shop ?? found.cands[0];
      place = { how: 'door', lng: d.lng, lat: d.lat, sgg: near?.sgg ?? R.codes[0], dong: near?.dong, shop: near ? toCand(near).name : undefined };
    } else if (a && found.shop && meters([a.lng, a.lat], [found.shop.lng, found.shop.lat]) > 300) {
      count.clash++;                                            // 주소와 상호가 서로 다른 곳을 가리킨다. 둘 다 후보로 둔다
      found.cands = [found.shop, { ...found.shop, n0: s.name, br: '', dong: '답에 적힌 주소', lng: a.lng, lat: a.lat, sgg: a.sgg, big: undefined }];
      found.shop = undefined;
    } else if (a) {
      const same = R.rows.find(x => x.lng === a.lng && x.lat === a.lat);
      place = { how: 'addr', lng: a.lng, lat: a.lat, sgg: a.sgg, dong: found.shop?.dong ?? same?.dong, shop: found.shop ? toCand(found.shop).name : undefined, ...(same?.big ? { big: 1 as const } : {}) };
    } else if (found.shop) {
      const x = found.shop;
      place = { how: 'name', lng: x.lng, lat: x.lat, sgg: x.sgg, dong: x.dong, shop: toCand(x).name, ...(x.big ? { big: 1 as const } : {}) };
    }
    tiers.set(place ? `${place.how}: ${place.how === 'name' ? found.tier : ''}` : `후보: ${found.tier}`, (tiers.get(place ? `${place.how}: ${place.how === 'name' ? found.tier : ''}` : `후보: ${found.tier}`) ?? 0) + 1);
    if (place) {
      if (had?.cands) count.cands--; else if (had) count.none--;
      out[s.slug] = { place }; count[place.how]++;
      perLeaf.get(firstLeaf.get(s.slug)!)![1]++;
    } else if (!had) {
      const cands = spots(found.cands).slice(0, 8).map(toCand);
      out[s.slug] = cands.length ? { cands } : {};
      if (cands.length) count.cands++; else count.none++;
    }
  }
}
writeJson(join(dir, 'places.json'), out);
const placed = count.door + count.addr + count.name, pc = (n: number) => `${((n / count.stores) * 100).toFixed(1)}%`;
console.log(`- 측정 주 ${week}. 가게 ${fmt(count.stores)}곳 가운데 위치를 정한 곳 ${fmt(placed)}곳 (${pc(placed)}): 문을 찍은 곳 ${count.door}, 답의 주소 ${fmt(count.addr)}, 상호 ${fmt(count.name)}`);
console.log(`- 후보만 있는 곳 ${fmt(count.cands)}곳 (${pc(count.cands)}), 찾지 못한 곳 ${fmt(count.none)}곳 (${pc(count.none)}), 주소와 상호가 어긋난 곳 ${count.clash}곳`);
console.log('- 업종별: ' + [...perLeaf].map(([l, v]) => `${l.replace('places-', '')} ${v[1]}/${v[0]} (${((v[1] / v[0]) * 100).toFixed(0)}%)`).join(', '));
if (process.argv.includes('--tiers')) for (const [k, v] of [...tiers].sort((a, b) => b[1] - a[1])) console.log(`    ${k} ${v}`);
