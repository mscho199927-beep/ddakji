// 첫 화면에 놓을 것을 고른다: 오늘의 가게 하나, 이번 주 딱지 여섯, AI가 주차를 말했지만 과태료는 말하지 않은 보기 셋.
// 오늘의 가게는 날마다 바뀐다. 비싼 딱지, 여러 AI가 추천한 가게, 금지 구역이 가까운 가게부터 하루에 한 곳씩 돌린다. 굽는 날의 날짜로 정하므로 같은 날에는 누가 열어도 같은 가게다.
//   딱지를 넘기면 싼 값이 나와야 하므로, 그 시간에 여는 가장 가까운 주차장의 2시간 요금이 1만 원을 넘지 않는 가게만 돌린다. 요금을 모르는 곳도 뺀다.
import { dueOf } from '../lib/ai';
import { DEFAULT_COND, ONE_MINUTE, ZONE_WHY, amount, type ZoneKind } from '../lib/fines';
import type { Front, FrontRow, Hoods, StorePage } from '../lib/site';
import { fitsHead } from '../lib/verdict';
import { addDays, lotFor, weekendKey, type Weekend } from '../lib/when';

const GAP = 12, WALK = 400, MOST = 10000, FIRST = '2026-12-31';      // 건물에서 이만큼 안에 구역이 있어야 '앞'이라고 하고, 주차장은 이만큼 안에 있어야 한다(m). 2시간 요금의 위쪽 끝(원). 돌리기 시작한 날
const sure = (s: StorePage, gap: number) => !!s.place && !!s.door.kind && ONE_MINUTE.includes(s.door.kind as ZoneKind) && (s.door.gap ?? 99) <= gap;

// 약속이 내일 저녁 7시여도 여는 주차장이 가까이 있으면 19시, 아니면 낮 12시를 본다. 둘 다 닫혀 있으면 고르지 않는다.
export function hourFor(s: StorePage, day: string, table: Weekend, most = Infinity): number | null {
  for (const hour of [19, 12]) { const o = lotFor(s.lots, { day: addDays(day, 1), hour }, table); if (o?.open && o.lot.d <= WALK && (most === Infinity || (o.lot.fee ?? Infinity) <= most)) return hour; }
  return null;
}
// 동네마다 날마다 한 곳씩: 앞에 1분 단속 구역이 있고 여는 주차장이 가까운 가게를, AI가 많이 추천한 차례로 돌린다.
//   사흘치를 적어 두어, 하루 굽지 못해도 다음 날 새 딱지가 붙는다.
export function pickHoods(all: StorePage[], day: string, table: Weekend, days = 3): Hoods {
  const pools = new Map<string, StorePage[]>();
  for (const s of all) if (s.page && s.name.length <= 12 && sure(s, 15)) pools.set(s.region.slug, [...(pools.get(s.region.slug) ?? []), s]);
  const from = Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${FIRST}T00:00:00Z`)) / 86400000), hoods: Hoods['hoods'] = {};
  for (const [slug, pool] of [...pools].sort((a, b) => a[0].localeCompare(b[0]))) {
    const open = pool.filter(s => hourFor(s, day, table) !== null), list = (open.length >= 3 ? open : pool).sort((a, b) => b.ai - a.ai || b.m4 - a.m4 || a.slug.localeCompare(b.slug));
    hoods[slug] = Array.from({ length: days }, (_, i) => list[(((from + i) % list.length) + list.length) % list.length]!.slug);
  }
  return { day, hoods };
}
const row = (s: StorePage, say?: string): FrontRow => {
  const q = [...s.qs].sort((a, b) => b.by.length - a.by.length)[0];
  return { slug: s.slug, name: s.name, where: s.where, won: s.door.amount ?? 0, why: ZONE_WHY[s.door.kind as ZoneKind], ai: s.ai, m4: s.m4, q: { slug: q.slug, text: q.text }, ...(say ? { say } : {}) };
};

const GOOD = /주차(도|가|장이|장도)?\s?(가능|편|무료|됩|돼|있)/;    // "주차도 가능합니다", "주차가 편하고", "주차장이 있고"
const by = (a: StorePage, b: StorePage) => b.ai - a.ai || b.m4 - a.m4 || a.slug.localeCompare(b.slug);
export const turnOf = (day: string) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${FIRST}T00:00:00Z`)) / 86400000);      // 돌리기 시작한 날부터 며칠째인가
// 오늘의 가게가 될 수 있는 가게를 차례대로. 제목 첫 줄에 이름이 들어가고("AI가 추천한 ○○ 앞에"), 추천한 AI 가운데 고지서를 받을 대화창이 있는 곳이 있는 가게만 둔다. 비싼 딱지, ChatGPT가 받을 딱지부터다
export function frontPool(all: StorePage[], day: string, table: Weekend): StorePage[] {
  const week = [0, 1, 2, 3, 4, 5, 6].map(i => addDays(day, i)), open = (s: StorePage) => week.every(d => hourFor(s, d, table, MOST) !== null);      // 요일에 따라 후보가 들쭉날쭉하면 같은 가게가 잇달아 나온다
  const boxes = new Map(all.map(s => [s.slug, dueOf({ qs: s.qs, models: [] }, { tone: 'fine' })?.boxes.map(b => b.name) ?? []])), gpt = (s: StorePage) => +boxes.get(s.slug)!.includes('ChatGPT'), many = (s: StorePage) => boxes.get(s.slug)!.length;       // 고지서를 보낼 대화창이 있는 AI
  return all.filter(s => s.page && s.ai >= 2 && many(s) > 0 && fitsHead(`AI가 추천한 ${s.name}`) && sure(s, GAP) && open(s)).sort((a, b) => b.door.amount! - a.door.amount! || gpt(b) - gpt(a) || many(b) - many(a) || b.ai - a.ai || b.m4 - a.m4 || (a.door.gap ?? 99) - (b.door.gap ?? 99) || a.slug.localeCompare(b.slug));
}
// pool: 실제 길로 보아 차가 설 자리가 있는 가게만 차례대로 추린 것(bake-ai.ts). 날마다 그다음 가게로 넘어간다
export function pickFront(all: StorePage[], day: string, table: Weekend, pool: StorePage[] = frontPool(all, day, table)): Front {
  const pages = all.filter(s => s.page).sort(by), from = turnOf(day);
  const one = pool[((from % pool.length) + pool.length) % pool.length] ?? pages.find(s => s.place && s.door.amount) ?? pages[0];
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
  // 찾기 칸 아래에 놓는 보기: 8만 원, 없음, 낮과 밤이 다른 어린이 보호구역 12만 원 하나씩. 여러 AI가 추천한 가게부터
  const tries = [8, 0, 12].flatMap(won => pages.find(s => s.slug !== one.slug && s.place && s.door.amount === won && !(won === 0 && s.door.curb) && s.name.length <= 5) ?? []).map(s => ({ slug: s.slug, name: s.name, won: s.door.amount ?? 0, ...(s.door.kind === 'school' ? { night: amount('school', { ...DEFAULT_COND, time: 'night' }) } : {}) }));
  return { slug: one.slug, day, hour: hourFor(one, day, table, MOST) ?? hourFor(one, day, table) ?? 19, weekend, pool: pool.length, rows, said, tries };
}
