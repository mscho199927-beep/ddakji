// 첫 화면에 놓을 것을 고른다: 오늘의 가게 하나, 이번 주 딱지 여섯, AI가 주차를 말했지만 과태료는 말하지 않은 보기 셋.
// 오늘의 가게는 날마다 바뀐다. 사이트를 다시 굽는 날의 날짜로 정하므로 같은 날에는 누가 열어도 같은 가게다.
import { ONE_MINUTE, ZONE_WHY, type ZoneKind } from '../app/lib/fines';
import type { Front, FrontRow, StorePage } from '../app/lib/site';
import { addDays, lotFor, weekendKey, type Weekend } from '../app/lib/when';

const GAP = 12, WALK = 400;                                // 건물에서 이만큼 안에 구역이 있어야 '앞'이라고 하고, 주차장은 이만큼 안에 있어야 한다(m)
const sure = (s: StorePage, gap: number) => !!s.place && !!s.door.kind && ONE_MINUTE.includes(s.door.kind as ZoneKind) && (s.door.gap ?? 99) <= gap;
const hash = (t: string) => { let h = 2166136261; for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619); return h >>> 0; };

// 약속이 내일 저녁 7시여도 여는 주차장이 가까이 있으면 19시, 아니면 낮 12시를 본다. 둘 다 닫혀 있으면 고르지 않는다.
export function hourFor(s: StorePage, day: string, table: Weekend): number | null {
  for (const hour of [19, 12]) { const o = lotFor(s.lots, { day: addDays(day, 1), hour }, table); if (o?.open && o.lot.d <= WALK) return hour; }
  return null;
}
const row = (s: StorePage, say?: string): FrontRow => {
  const q = [...s.qs].sort((a, b) => b.by.length - a.by.length)[0];
  return { slug: s.slug, name: s.name, where: s.where, won: s.door.amount ?? 0, why: ZONE_WHY[s.door.kind as ZoneKind], ai: s.ai, m4: s.m4, q: { slug: q.slug, text: q.text }, ...(say ? { say } : {}) };
};

const GOOD = /주차(도|가|장이|장도)?\s?(가능|편|무료|됩|돼|있)/;    // "주차도 가능합니다", "주차가 편하고", "주차장이 있고"
// skip: 길 자료로 보니 차가 설 자리가 없던 가게. 그날 순서의 다음 가게로 넘어간다
export function pickFront(all: StorePage[], day: string, table: Weekend, skip: Set<string> = new Set()): Front {
  const by = (a: StorePage, b: StorePage) => b.ai - a.ai || b.m4 - a.m4 || a.slug.localeCompare(b.slug);
  const pages = all.filter(s => s.page).sort(by);
  const pool = pages.filter(s => s.ai >= 3 && s.name.length <= 10 && sure(s, GAP) && hourFor(s, day, table) !== null).sort((a, b) => hash(a.slug) - hash(b.slug));
  const from = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000), turn = pool.map((_, i) => pool[(from + i) % pool.length]);
  const one = turn.find(s => !skip.has(s.slug)) ?? turn[0] ?? pages.find(s => s.place && s.door.amount) ?? pages[0];
  const perRegion = new Map<string, number>(), rows: FrontRow[] = [], said: FrontRow[] = [];
  for (const s of pages) {
    const n = perRegion.get(s.region.slug) ?? 0;
    if (rows.length >= 6 || s.slug === one.slug || n >= 2 || !sure(s, 15)) continue;
    perRegion.set(s.region.slug, n + 1); rows.push(row(s));
  }
  for (const s of pages) {
    const say = s.qs.flatMap(q => q.park).find(t => GOOD.test(t) && t.length >= 14 && t.length <= 95 && !t.startsWith('…') && !t.includes('|') && !/여부/.test(t));
    if (said.length < 3 && say && sure(s, 20)) said.push(row(s, say));
  }
  const weekend: Weekend = {};
  for (const l of one.lots) { const e = table[weekendKey(l)]; if (e) weekend[weekendKey(l)] = e; }
  return { slug: one.slug, day, hour: hourFor(one, day, table) ?? 19, weekend, pool: pool.length, rows, said };
}
