// 주별 자료와 가게 위치, 금지 구역 묶음으로 사이트에 싣는 자료를 굽는다.
//   public/data/ai-index.json   AI가 권한 가게 전부 (검색, 근처 AI 추천, /s/?e=)
//   public/data/q/{질문}.json    질문별 자료 (/s/?e= 가 받는다)
//   public/data/facts/{주}.json  이번 주 숫자
//   raw/site/pages.json              정적 페이지를 만들 때 Next.js가 읽는 자료
// 쓰는 법: npm run genrank:bake [-- --week 2026-12-27]
import { existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { lineCellsAround, nearCurb, unpackCell, ZONE_NEAR, type CurbLine, type LineCell, type LinesMeta } from '../lib/curb';
import { ONE_MINUTE, amount, type ZoneKind } from '../lib/fines';
import { cellsAround, meters, walkMin, type LngLat } from '../lib/geo';
import { LOT_RADIUS, MAP_RADIUS, doorOf, hitsAt, lotsNear, unpack } from '../lib/judge';
import { fullRegion } from '../lib/groups';
import { shortSido } from '../lib/regions';
import type { Facts, QPage, RegionPage, SiteData, StoreLine, StorePage } from '../lib/site';
import { F_ADDR, F_BIG, F_CANDS, F_DASH, F_DOOR, F_PAGE, F_SCHOOL, F_SOLID, F_ZONE, KINDS, LEAF_NAME, type AiIndex, type AiRow, type Area, type Cover, type GridCell, type Places, type Regions, type WeekMeta, type WeekQ } from '../lib/types';
import { withBan } from '../lib/ai';
import { bigWon } from '../lib/text';
import { kst, type Weekend } from '../lib/when';
import { frontPool, pickFront, pickHoods, turnOf } from './front';
import { standable } from './road-check';
import { BAKED_SITE, PackReader, RAW, ROOT, SITE_DATA, WEEKS, arg, fmt, readJson, writeJson } from './lib';

const MAX_STATIC = +(process.env.MAX_STATIC || 4000);          // 정적 페이지를 만들 가게 수의 위 한계 (설계서 6.6)
const weeks = readdirSync(WEEKS).filter(n => /^\d{4}-\d{2}-\d{2}$/.test(n)).sort();
const week = arg('week') ?? weeks[weeks.length - 1];
const dir = join(WEEKS, week);
const meta = readJson<WeekMeta>(join(dir, 'meta.json'));
const places = readJson<Places>(join(dir, 'places.json'));
const cover = readJson<Cover>(join(BAKED_SITE, 'cover.json'));
const regions = readJson<Regions>(join(BAKED_SITE, 'regions.json'));
const grid = new PackReader(join(BAKED_SITE, 'grid'));
const sggLabel = new Map(regions.sido.flatMap(s => s.sgg.map(g => [g.code, `${shortSido(s.name, g.name)} ${g.name}`] as const)));


// 길가의 황색선 묶음. 자료가 있는 지역(지금은 서울)에서만 조각이 나온다. 묶음 파일이 없으면 건너뛴다.
const linePack = existsSync(join(BAKED_SITE, 'lines.idx.json')) ? new PackReader(join(BAKED_SITE, 'lines')) : null;
const lineCache = new Map<string, CurbLine[]>();
const linesOf = (k: string) => { let v = lineCache.get(k); if (!v) lineCache.set(k, v = unpackCell(k, linePack?.get<LineCell>(k))); return v; };
const curbAt = (p: LngLat) => (linePack ? nearCurb(p, lineCellsAround(p, ZONE_NEAR).flatMap(linesOf)) : null);
const cellCache = new Map<string, GridCell | undefined>();
const cell = (k: string) => { if (!cellCache.has(k)) cellCache.set(k, grid.get<GridCell>(k)); return cellCache.get(k); };
const around = (p: LngLat, r: number) => unpack(cellsAround(p, r).map(cell));

// ---- 가게를 모은다 ----
type Store = StorePage & { rank: number; score: number };
const qs = readdirSync(join(dir, 'q')).filter(n => n.endsWith('.json')).sort().map(f => readJson<WeekQ>(join(dir, 'q', f)));
const stores = new Map<string, Store>();
const leavesOf = new Map<string, Set<string>>();          // 가게가 나온 업종. 업종별 수는 나온 업종마다 센다
const regionName = new Map(meta.regions.map(r => [r.slug, r.name]));
const leafOrder = meta.leaves;
let answers = 0, park = 0, ban = 0;
const byLeaf: Record<string, { questions: number; answers: number; park: number; ban: number; stores: number; placed: number; near: number }> = {};
for (const q of qs) {
  const L = (byLeaf[q.leaf] ??= { questions: 0, answers: 0, park: 0, ban: 0, stores: 0, placed: 0, near: 0 });
  L.questions++;
  for (const a of q.answers) { answers++; L.answers++; park += a.park; L.park += a.park; ban += a.ban; L.ban += a.ban; }
  for (const s of q.stores) {
    let st = stores.get(s.slug);
    if (!st) {
      const pl = places[s.slug] ?? {};
      stores.set(s.slug, st = {
        slug: s.slug, name: s.name, region: { slug: q.region, name: regionName.get(q.region) ?? q.region }, leaf: q.leaf, where: '',
        place: pl.place, cands: pl.cands, ai: 0, total: q.models.length, m4: 0, t4: 0, from4: q.from4, week, qs: [], naver: s.naver,
        door: { amount: null, kind: null }, cover: {}, zones: [], lots: [], asOf: {}, mates: [], page: false, rank: 99, score: 0,
      });
    }
    st.qs.push({ slug: q.slug, text: q.text, leaf: q.leaf, by: withBan(q, s.by), park: s.park ?? [] });
    (leavesOf.get(s.slug) ?? leavesOf.set(s.slug, new Set()).get(s.slug)!).add(q.leaf);
    st.naver ??= s.naver;
    if (s.by.length > st.ai) { st.ai = s.by.length; st.leaf = q.leaf; }
    if (s.m4 > st.m4) { st.m4 = s.m4; st.t4 = s.t4; }
    st.rank = Math.min(st.rank, ...s.by.map(b => b.rank));
  }
}

// ---- 문 앞 판정 ----
let placed = 0, near = 0, linedOnly = 0;
const lined = { 1: 0, 2: 0, 3: 0 };                      // 가게 옆 길가에 황색 점선, 실선이 있는 가게 수, 금지 구간에 닿은 가게 수
const nearByKind: Record<string, number> = {};
for (const st of stores.values()) {
  const mine = [...leavesOf.get(st.slug)!];
  for (const l of mine) byLeaf[l].stores++;
  const p = st.place;
  if (!p) continue;
  placed++; for (const l of mine) byLeaf[l].placed++;
  const here: LngLat = [p.lng, p.lat];
  const { zones, lots, asOf } = around(here, LOT_RADIUS);
  const d = doorOf(here, zones);
  st.where = `${sggLabel.get(p.sgg) ?? ''}${p.dong ? ' ' + p.dong : ''}`.trim();
  st.cover = cover[p.sgg] ?? {};
  st.asOf = asOf;
  st.zones = hitsAt(here, zones, MAP_RADIUS).map(h => ({ k: h.k, p: h.p, n: h.n }));
  st.lots = lotsNear(here, lots).map(l => ({ p: l.p, n: l.n, pub: l.pub, fee: l.fee, hours: l.hours, street: l.street, slots: l.slots, d: Math.round(l.d) }));
  st.door = d.hit ? { amount: amount(d.hit.k), kind: d.hit.k, gap: Math.round(d.hit.gap), school: !!d.school && d.hit.k !== 'school' } : { amount: 0, kind: null, school: false };
  const curb = curbAt(here);
  if (curb) { st.door.curb = curb.k; if (curb.when) st.door.when = curb.when; lined[curb.k]++; if (!d.sure) linedOnly++; }
  if (d.sure) { near++; for (const l of mine) byLeaf[l].near++; nearByKind[d.sure.k] = (nearByKind[d.sure.k] ?? 0) + 1; }
}

// ---- 정적 페이지를 만들 가게를 고른다: 사람이 문을 찍은 가게, 위치를 정한 가게, AI가 많이 말한 가게 순 ----
for (const st of stores.values()) st.score = (st.place?.how === 'door' ? 1e9 : 0) + (st.place ? 1e6 : 0) + st.ai * 1e4 + st.m4 * 100 - leafOrder.indexOf(st.leaf) * 10 - Math.min(st.rank, 9);
const ordered = [...stores.values()].sort((a, b) => b.score - a.score || a.slug.localeCompare(b.slug));
ordered.slice(0, MAX_STATIC).forEach(st => { st.page = true; });

// ---- 사이트에 싣는 목록 ----
// 목록의 딱지에는 1분 단속 구역이 먼저다. 그런 구역이 없을 때만 가게 옆 길가의 황색선을 붙인다.
const curbOf = (st: Store) => (st.door.amount === 0 ? st.door.curb : undefined);
const line = (st: Store): StoreLine => ({ slug: st.slug, name: st.name, ai: st.ai, m4: st.m4, door: st.door.amount, kind: st.door.kind, page: st.page, where: st.where, pos: st.place ? (st.place.how === 'door' ? 'door' : 'building') : null, cands: !!st.cands?.length, park: st.qs.some(x => x.park.length > 0), ...(st.place ? { lot: st.lots[0] ? [walkMin(st.lots[0].d), st.lots[0].fee] : null } : {}), ...(curbOf(st) ? { curb: curbOf(st) } : {}) });
const regionIdx = new Map(meta.regions.map((r, i) => [r.slug, i]));
const flags = (st: Store) => (st.page ? F_PAGE : 0) | (st.place?.big ? F_BIG : 0) | (st.place?.how === 'door' ? F_DOOR : 0) | (st.door.school ? F_SCHOOL : 0) | (st.place?.how === 'addr' ? F_ADDR : 0) | (st.cands?.length ? F_CANDS : 0) | (st.door.curb === 2 ? F_SOLID : st.door.curb === 1 ? F_DASH : st.door.curb === 3 ? F_ZONE : 0);
const index: AiIndex = {
  week, models: meta.models.length,
  regions: meta.regions.map(r => [r.slug, r.name]),
  leaves: leafOrder.map(l => [l, LEAF_NAME[l] ?? l]),
  stores: ordered.map((st): AiRow => [st.slug, st.name, regionIdx.get(st.region.slug) ?? 0, leafOrder.indexOf(st.leaf), st.ai, st.m4, st.door.amount, KINDS.indexOf(st.door.kind), st.place?.lng ?? null, st.place?.lat ?? null, flags(st), ...(!st.place ? [] : st.lots[0] ? [walkMin(st.lots[0].d), st.lots[0].fee] : [0]) as [number?, (number | null)?]]),
};
writeJson(join(SITE_DATA, 'ai-index.json'), index);
rmSync(join(SITE_DATA, 'q'), { recursive: true, force: true });
mkdirSync(join(SITE_DATA, 'q'), { recursive: true });
for (const q of qs) writeJson(join(SITE_DATA, 'q', `${q.slug}.json`), { ...q, stores: q.stores.map(s => (places[s.slug]?.cands?.length ? { ...s, cands: places[s.slug].cands } : s)) });   // 위치를 못 정한 가게에는 후보를 붙인다

// ---- 함께 권한 가게: 같은 질문에서 문 앞 값이 낮은 순으로 셋 ----
const byQ = new Map(qs.map(q => [q.slug, q.stores.map(s => stores.get(s.slug)!)]));
for (const st of stores.values()) {
  const pool = (byQ.get(st.qs[0].slug) ?? []).filter(o => o.slug !== st.slug && o.door.amount !== null);
  const cost = (o: Store) => o.door.amount! || (o.door.curb ? 4 : 0);
  st.mates = pool.sort((a, b) => cost(a) - cost(b) || b.ai - a.ai).slice(0, 3).map(line);
}

// ---- 이번 주 숫자 ----
const all = [...stores.values()];
const seoul = all.filter(s => s.place && Math.floor(s.place.sgg / 1000) === 11);
const saidPark = all.filter(s => s.qs.some(x => x.park.length > 0));
const sure = (s: Store) => s.door.kind !== null && ONE_MINUTE.includes(s.door.kind as ZoneKind);
const freed = all.filter(s => sure(s) && s.qs.every(q => q.by.every(b => b.ban))).length;      // 추천한 AI가 모두 과태료를 말한 가게. 그 딱지는 취소한다
const many = all.filter(s => s.ai >= 4).sort((a, b) => b.ai - a.ai || (b.door.amount ?? -1) - (a.door.amount ?? -1));
const fresh = all.filter(s => s.m4 > 0 && s.m4 === s.ai && s.place).sort((a, b) => b.ai - a.ai || (b.door.amount ?? 0) - (a.door.amount ?? 0));   // 최근 4주 가운데 이번 주에만 나온 가게
const dates = qs.flatMap(q => q.answers.map(a => a.at)).filter(Boolean).sort();
const fined = all.filter(sure).map(s => s.door.kind as ZoneKind), total = (won: (k: ZoneKind) => number) => fined.reduce((sum, k) => sum + won(k), 0);
const facts: Facts = {
  week, measured: [dates[0], dates[dates.length - 1]], questions: qs.length, answers, park, ban, models: meta.models.map(m => m.name),
  stores: all.length, placed, near, nearByKind,
  bill: { most: total(k => amount(k)), least: total(k => (k === 'hydrant' ? 4 : amount(k))) },
  due: { tickets: near, freed },
  seoul: { placed: seoul.length, near: seoul.filter(sure).length },
  parkSaid: { stores: saidPark.length, placed: saidPark.filter(s => s.place).length, near: saidPark.filter(sure).length, list: saidPark.filter(sure).sort((a, b) => b.ai - a.ai).slice(0, 30).map(line) },
  many: many.slice(0, 40).map(line),
  manyCount: { ai4: all.filter(s => s.ai >= 4).length, ai5: all.filter(s => s.ai >= 5).length, one: all.filter(s => s.ai === 1).length },
  fresh: fresh.slice(0, 40).map(line),
  byLeaf,
};
writeJson(join(SITE_DATA, 'facts', `${week}.json`), facts);
writeJson(join(dir, 'facts.json'), facts);                 // 주별 자료와 함께 남긴다. 지난 주의 숫자를 /w/{측정 주} 에서 보여 준다
writeJson(join(SITE_DATA, 'weeks.json'), weeks);

// ---- 질문·지역 페이지 ----
const qPages: Record<string, QPage> = {};
for (const q of qs) {
  qPages[q.slug] = {
    slug: q.slug, text: q.text, leaf: q.leaf, region: { slug: q.region, name: regionName.get(q.region) ?? q.region }, week, from4: q.from4,
    models: q.models, answers: q.answers, park: q.answers.filter(a => a.park).length,
    stores: q.stores.map(s => ({ ...line(stores.get(s.slug)!), ai: s.by.length, m4: s.m4, models: s.by.map(b => b.model) })),
  };
}
const regionPages: RegionPage[] = meta.regions.map(r => {
  const mine = all.filter(s => s.region.slug === r.slug);
  const codes = [...new Set(mine.map(s => s.place?.sgg).filter((x): x is number => !!x))];
  const cov: Cover[string] = {};
  for (const c of codes) Object.assign(cov, cover[c] ?? {});
  return {
    slug: r.slug, name: r.name, level: r.level, parent: r.parent ?? null,
    qs: qs.filter(q => q.region === r.slug).map(q => ({ slug: q.slug, text: q.text, leaf: q.leaf, stores: q.stores.length })),
    stores: mine.length, placed: mine.filter(s => s.place).length, near: mine.filter(sure).length, cover: cov,
    top: mine.filter(s => (s.door.amount ?? 0) > 0).sort((a, b) => b.door.amount! - a.door.amount! || b.ai - a.ai).slice(0, 12).map(line),
  };
});

// ---- 동네 이름으로 찾기: 지역마다 부르는 이름들 ----
writeJson(join(SITE_DATA, 'areas.json'), regionPages.map((r): Area => [r.slug, fullRegion(r), r.stores, meta.regions.find(m => m.slug === r.slug)?.aliases ?? []]));

// ---- 첫 화면 ----
const weekend = readJson<Weekend>(join(ROOT, 'data', 'lots-weekend.json'));      // 토요일·공휴일의 시간이 평일과 다른 주차장. 화면에서도 받아 쓴다
writeJson(join(SITE_DATA, 'lots-weekend.json'), weekend);
const today = process.env.TODAY || kst().day, line1 = frontPool(ordered, today, weekend), stands: StorePage[] = [], seen: string[] = [];
for (const st of line1) {                                                         // 그 가게 앞 길가에 차가 설 자리가 있는지 실제 길로 본다. 차례대로 보아 오늘 몫까지만 모은다
  if (stands.length > turnOf(today)) break;
  const here: LngLat = [st.place!.lng, st.place!.lat], zone = hitsAt(here, st.zones, MAP_RADIUS).find(h => h.k === st.door.kind), r = zone ? await standable(here, zone) : null;
  if (!r || r.ok) stands.push(st);
  else seen.push(`${st.name}(${!Number.isFinite(r.gap) ? '길가에 띠 없음' : r.roof ? '건물 위' : r.gap > 35 ? `가게에서 ${Math.round(r.gap)}m` : `시설에서 ${Math.round(r.off)}m`})`);
}
const front = { ...pickFront(ordered, today, weekend, stands.length ? stands : line1), pool: line1.length };

const hoods = pickHoods(ordered, today, weekend);
writeJson(join(SITE_DATA, 'today.json'), hoods);                                // 동네마다의 오늘 딱지

const site: SiteData = {
  week, weeks, tag: BAKED_SITE.split(/[\\/]/).pop()!, shopsAsOf: regions.asOf,
  models: meta.models, leaves: leafOrder.map(l => ({ key: l, name: LEAF_NAME[l] ?? l })),
  stores: Object.fromEntries(ordered.filter(s => s.page).map(s => { const { rank: _r, score: _s, ...page } = s; return [s.slug, page]; })),
  qs: qPages, regions: regionPages, facts,
  weekFacts: Object.fromEntries(weeks.filter(w => existsSync(join(WEEKS, w, 'facts.json'))).map(w => [w, readJson<Facts>(join(WEEKS, w, 'facts.json'))])),
  sources: readJson<SiteData['sources']>(join(BAKED_SITE, 'meta.json')),
  featured: (ordered.find(s => s.place && s.door.amount && s.ai >= 3) ?? ordered.find(s => s.place && s.door.amount) ?? ordered[0]).slug,
  front, hoods: Object.keys(hoods.hoods),
  lines: existsSync(join(BAKED_SITE, 'lines.json')) ? readJson<LinesMeta>(join(BAKED_SITE, 'lines.json')) : null,
};
writeJson(join(RAW, 'site', 'pages.json'), site);

const pc = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : '-');
console.log(`- 측정 주 ${week}: 질문 ${qs.length}개, 답 ${fmt(answers)}편. 주차를 말한 답 ${park}편 (${pc(park, answers)}), 금지·과태료·단속을 말한 답 ${ban}편`);
console.log(`- AI가 권한 가게 ${fmt(all.length)}곳. 위치를 정한 곳 ${fmt(placed)}곳 (${pc(placed, all.length)}). 그 가운데 30m 안에 1분 구역이 있는 곳 ${fmt(near)}곳 (${pc(near, placed)}): ${JSON.stringify(nearByKind)}`);
if (linePack) console.log(`- 가게 옆 길가에 황색 실선이 있는 가게 ${fmt(lined[2])}곳, 점선만 있는 가게 ${fmt(lined[1])}곳, 주정차 금지 구간에 닿은 가게 ${fmt(lined[3])}곳. 그 가운데 1분 구역은 없는 가게 ${fmt(linedOnly)}곳`);
console.log(`- 이번 주 딱지 값: 많게는 ${bigWon(facts.bill!.most)}, 소방시설에 빨간 선이 없으면 ${bigWon(facts.bill!.least)}`);
console.log(`- 서울: ${fmt(facts.seoul.placed)}곳 가운데 ${fmt(facts.seoul.near)}곳 (${pc(facts.seoul.near, facts.seoul.placed)}). AI가 주차를 말한 가게 ${facts.parkSaid.stores}곳 가운데 위치를 정한 ${facts.parkSaid.placed}곳, 그중 1분 구역이 있는 곳 ${facts.parkSaid.near}곳`);
console.log(`- AI 넷 이상이 말한 가게 ${facts.manyCount.ai4}곳, 다섯 이상 ${facts.manyCount.ai5}곳, 한 곳만 말한 가게 ${fmt(facts.manyCount.one)}곳. 최근 4주 가운데 이번 주에만 나온 가게 ${fmt(fresh.length)}곳`);
console.log(`- 정적 페이지 ${fmt(Object.keys(site.stores).length)}쪽, 질문 ${qs.length}쪽, 지역 ${regionPages.length}쪽`);
const one = site.stores[front.slug];
console.log(`- ${front.day} 오늘의 가게: ${one.name} (${one.where}, ${one.door.amount}만 원, AI ${one.ai}곳, 처음 시간 ${front.hour}시). 후보 ${front.pool}곳 가운데 하나. 이번 주 딱지 ${front.rows.map(r => r.name).join(', ')} / AI가 주차를 말한 보기 ${front.said.map(r => r.name).join(', ')}`);
console.log(`- 동네마다의 오늘 딱지: 지역 ${Object.keys(hoods.hoods).length}곳 (예: ${Object.entries(hoods.hoods).slice(0, 3).map(([r, l]) => `${r} ${site.stores[l[0]!]!.name}`).join(', ')})`);
if (seen.length) console.log(`- 차가 시설의 둘레 안에 서지 못해 첫 화면에서 뺀 가게: ${seen.join(', ')}`);
